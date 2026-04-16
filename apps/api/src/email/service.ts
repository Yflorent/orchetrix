import { and, eq, gte, isNull, or, inArray, asc, desc } from "drizzle-orm";
import {
  emailBounces,
  emailDeliveries,
  emailDigestPreferences,
  emailUnsubscribes,
  getDatabase,
  notifications,
  organisations,
  users,
} from "@orchestrix/db";
import { getEnv } from "../config/index.js";
import { logger } from "../utils/logger.js";
import { getEmailProvider } from "./providers/index.js";
import type { EmailMessage } from "./providers/base.js";
import { renderDigestEmail, renderNotificationEmail } from "./templates.js";
import { buildPreferencesUrl, buildUnsubscribeUrl } from "./unsubscribe.js";

type NotificationRow = typeof notifications.$inferSelect;

export interface QueueNotificationEmailInput {
  notification: NotificationRow;
  cadence?: "instant" | "daily" | "weekly";
}

export type DigestCadence = "daily" | "weekly";

async function resolveRecipient(userId: string): Promise<{ email: string; name: string } | null> {
  const db = getDatabase();
  const [row] = await db
    .select({ email: users.email, name: users.name, verified: users.emailVerified })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  if (!row?.email) return null;
  return { email: row.email, name: row.name };
}

async function resolveOrgName(orgId: string): Promise<string> {
  const db = getDatabase();
  const [row] = await db
    .select({ name: organisations.name })
    .from(organisations)
    .where(eq(organisations.id, orgId))
    .limit(1);
  return row?.name ?? "Orchestrix";
}

async function isUnsubscribed(params: {
  userId: string;
  organisationId: string;
  eventType: string;
}): Promise<boolean> {
  const db = getDatabase();
  const rows = await db
    .select({ scope: emailUnsubscribes.scope, eventType: emailUnsubscribes.eventType })
    .from(emailUnsubscribes)
    .where(
      and(
        eq(emailUnsubscribes.userId, params.userId),
        or(
          isNull(emailUnsubscribes.organisationId),
          eq(emailUnsubscribes.organisationId, params.organisationId),
        ),
      ),
    );
  for (const row of rows) {
    if (row.scope === "all" || row.scope === "organisation") return true;
    if (row.scope === "event_type" && row.eventType === params.eventType) return true;
  }
  return false;
}

async function isEmailHardBounced(email: string): Promise<boolean> {
  const db = getDatabase();
  const [row] = await db
    .select({ id: emailBounces.id })
    .from(emailBounces)
    .where(and(eq(emailBounces.email, email.toLowerCase()), eq(emailBounces.bounceType, "hard")))
    .limit(1);
  return !!row;
}

async function getDigestCadence(userId: string, organisationId: string): Promise<DigestCadence | "instant"> {
  const db = getDatabase();
  const [row] = await db
    .select({ cadence: emailDigestPreferences.cadence })
    .from(emailDigestPreferences)
    .where(
      and(
        eq(emailDigestPreferences.userId, userId),
        eq(emailDigestPreferences.organisationId, organisationId),
      ),
    )
    .limit(1);
  const cadence = row?.cadence ?? "instant";
  if (cadence === "daily" || cadence === "weekly") return cadence;
  return "instant";
}

function notificationActionUrl(notification: NotificationRow): string | undefined {
  const data = (notification.data ?? {}) as Record<string, unknown>;
  if (typeof data.actionUrl === "string") return data.actionUrl;
  if (typeof data.url === "string") return data.url;
  const env = getEnv();
  const base = env.EMAIL_APP_URL.replace(/\/$/, "");
  return `${base}/organisations/${notification.organisationId}/notifications`;
}

export async function queueNotificationEmail(input: QueueNotificationEmailInput): Promise<void> {
  const { notification } = input;
  if (!notification.recipientUserId) return;
  const channels = Array.isArray(notification.channelsSent) ? notification.channelsSent : [];
  if (!channels.includes("email")) return;

  const recipient = await resolveRecipient(notification.recipientUserId);
  if (!recipient) {
    logger.debug({ notificationId: notification.id }, "[email] skip: recipient has no email");
    return;
  }
  if (await isEmailHardBounced(recipient.email)) {
    logger.info({ email: recipient.email }, "[email] skip: email previously hard-bounced");
    return;
  }
  if (
    await isUnsubscribed({
      userId: notification.recipientUserId,
      organisationId: notification.organisationId,
      eventType: notification.type,
    })
  ) {
    logger.debug({ notificationId: notification.id }, "[email] skip: user unsubscribed");
    return;
  }

  const cadence = input.cadence ?? (await getDigestCadence(notification.recipientUserId, notification.organisationId));
  const db = getDatabase();

  if (cadence !== "instant") {
    await db.insert(emailDeliveries).values({
      organisationId: notification.organisationId,
      notificationId: notification.id,
      recipientUserId: notification.recipientUserId,
      recipientEmail: recipient.email,
      subject: notification.title,
      templateKey: "notification.digest",
      provider: getEmailProvider().name,
      status: "queued",
      digestBucket: cadence,
    });
    return;
  }

  await sendNotificationEmailNow(notification, recipient);
}

async function sendNotificationEmailNow(
  notification: NotificationRow,
  recipient: { email: string; name: string },
): Promise<void> {
  const env = getEnv();
  const provider = getEmailProvider();
  const db = getDatabase();
  const orgName = await resolveOrgName(notification.organisationId);

  const unsubscribeUrl = buildUnsubscribeUrl(notification.recipientUserId!, notification.organisationId, {
    scope: "event_type",
    eventType: notification.type,
  });
  const preferencesUrl = buildPreferencesUrl(notification.organisationId);

  const rendered = renderNotificationEmail({
    title: notification.title,
    body: notification.body,
    recipientName: recipient.name,
    organisationName: orgName,
    eventType: notification.type,
    actionUrl: notificationActionUrl(notification),
    actionLabel: "Ouvrir dans Orchestrix",
    unsubscribeUrl,
    preferencesUrl,
    data: (notification.data ?? {}) as Record<string, unknown>,
  });

  const [delivery] = await db
    .insert(emailDeliveries)
    .values({
      organisationId: notification.organisationId,
      notificationId: notification.id,
      recipientUserId: notification.recipientUserId,
      recipientEmail: recipient.email,
      subject: rendered.subject,
      templateKey: "notification.instant",
      provider: provider.name,
      status: "queued",
    })
    .returning();

  if (!delivery) return;

  try {
    const message = buildMessage(recipient.email, rendered, {
      unsubscribeUrl,
      eventType: notification.type,
      organisationId: notification.organisationId,
      notificationId: notification.id,
      deliveryId: delivery.id,
    });
    const result = await provider.send(message);
    await db
      .update(emailDeliveries)
      .set({
        status: "sent",
        providerMessageId: result.providerMessageId ?? null,
        sentAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(emailDeliveries.id, delivery.id));
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const attempts = (typeof delivery.attempts === "number" ? delivery.attempts : 0) + 1;
    const canRetry = attempts < env.EMAIL_MAX_ATTEMPTS;
    await db
      .update(emailDeliveries)
      .set({
        status: canRetry ? "queued" : "failed",
        attempts,
        errorMessage: message.slice(0, 2000),
        updatedAt: new Date(),
      })
      .where(eq(emailDeliveries.id, delivery.id));
    logger.error({ err, deliveryId: delivery.id, attempts }, "[email] send failed");
  }
}

function buildMessage(
  to: string,
  rendered: { subject: string; text: string; html: string },
  meta: {
    unsubscribeUrl: string;
    eventType: string;
    organisationId: string;
    notificationId?: string;
    deliveryId: string;
  },
): EmailMessage {
  const env = getEnv();
  return {
    to,
    from: env.EMAIL_FROM,
    replyTo: env.EMAIL_REPLY_TO,
    subject: rendered.subject,
    text: rendered.text,
    html: rendered.html,
    headers: {
      "List-Unsubscribe": `<${meta.unsubscribeUrl}>`,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
      "X-Orchestrix-Delivery-Id": meta.deliveryId,
      "X-Orchestrix-Event-Type": meta.eventType,
    },
    categories: [meta.eventType, `org:${meta.organisationId}`],
    customArgs: {
      deliveryId: meta.deliveryId,
      organisationId: meta.organisationId,
      ...(meta.notificationId ? { notificationId: meta.notificationId } : {}),
    },
  };
}

export interface RetryFailedOptions {
  limit?: number;
}

export async function retryQueuedEmails(opts: RetryFailedOptions = {}): Promise<{ retried: number; failed: number }> {
  const db = getDatabase();
  const env = getEnv();
  const limit = Math.min(opts.limit ?? 50, 200);
  const rows = await db
    .select()
    .from(emailDeliveries)
    .where(and(eq(emailDeliveries.status, "queued"), isNull(emailDeliveries.digestBucket)))
    .orderBy(asc(emailDeliveries.createdAt))
    .limit(limit);

  let retried = 0;
  let failed = 0;
  for (const row of rows) {
    const attempts = typeof row.attempts === "number" ? row.attempts : 0;
    if (attempts >= env.EMAIL_MAX_ATTEMPTS) {
      await db
        .update(emailDeliveries)
        .set({ status: "failed", updatedAt: new Date() })
        .where(eq(emailDeliveries.id, row.id));
      failed += 1;
      continue;
    }
    if (!row.recipientUserId) continue;
    const notif = row.notificationId
      ? (
          await db.select().from(notifications).where(eq(notifications.id, row.notificationId)).limit(1)
        )[0]
      : null;
    const recipient = await resolveRecipient(row.recipientUserId);
    if (!notif || !recipient) {
      await db
        .update(emailDeliveries)
        .set({ status: "failed", errorMessage: "Missing notification or recipient", updatedAt: new Date() })
        .where(eq(emailDeliveries.id, row.id));
      failed += 1;
      continue;
    }
    await sendNotificationEmailNow(notif, recipient);
    retried += 1;
  }
  return { retried, failed };
}

export async function runDigestCycle(now: Date = new Date()): Promise<{ sent: number; skipped: number }> {
  const db = getDatabase();
  const candidates = await db
    .select({
      userId: emailDigestPreferences.userId,
      organisationId: emailDigestPreferences.organisationId,
      cadence: emailDigestPreferences.cadence,
      hourOfDayUtc: emailDigestPreferences.hourOfDayUtc,
      dayOfWeek: emailDigestPreferences.dayOfWeek,
      lastSentAt: emailDigestPreferences.lastSentAt,
    })
    .from(emailDigestPreferences)
    .where(inArray(emailDigestPreferences.cadence, ["daily", "weekly"]));

  let sent = 0;
  let skipped = 0;
  for (const pref of candidates) {
    if (!shouldSendDigest(pref, now)) {
      skipped += 1;
      continue;
    }
    const ok = await sendDigestFor(pref.userId, pref.organisationId, pref.cadence as DigestCadence, now);
    if (ok) {
      sent += 1;
      await db
        .update(emailDigestPreferences)
        .set({ lastSentAt: now, updatedAt: now })
        .where(
          and(
            eq(emailDigestPreferences.userId, pref.userId),
            eq(emailDigestPreferences.organisationId, pref.organisationId),
          ),
        );
    } else {
      skipped += 1;
    }
  }
  return { sent, skipped };
}

const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"] as const;

function shouldSendDigest(
  pref: {
    cadence: string;
    hourOfDayUtc: string;
    dayOfWeek: string;
    lastSentAt: Date | null;
  },
  now: Date,
): boolean {
  const [hourStr] = pref.hourOfDayUtc.split(":");
  const targetHour = Math.max(0, Math.min(23, Number.parseInt(hourStr ?? "8", 10) || 8));
  if (now.getUTCHours() < targetHour) return false;
  if (pref.cadence === "weekly") {
    const dayName = WEEKDAYS[now.getUTCDay()];
    if (dayName !== pref.dayOfWeek) return false;
  }
  if (pref.lastSentAt) {
    const minIntervalMs = pref.cadence === "weekly" ? 6 * 24 * 3600_000 : 20 * 3600_000;
    if (now.getTime() - pref.lastSentAt.getTime() < minIntervalMs) return false;
  }
  return true;
}

async function sendDigestFor(
  userId: string,
  organisationId: string,
  cadence: DigestCadence,
  now: Date,
): Promise<boolean> {
  const db = getDatabase();
  const recipient = await resolveRecipient(userId);
  if (!recipient) return false;
  if (await isEmailHardBounced(recipient.email)) return false;

  const windowStart = new Date(
    now.getTime() - (cadence === "weekly" ? 7 * 24 * 3600_000 : 24 * 3600_000),
  );

  const pending = await db
    .select()
    .from(emailDeliveries)
    .where(
      and(
        eq(emailDeliveries.recipientUserId, userId),
        eq(emailDeliveries.organisationId, organisationId),
        eq(emailDeliveries.digestBucket, cadence),
        eq(emailDeliveries.status, "queued"),
        gte(emailDeliveries.createdAt, windowStart),
      ),
    )
    .orderBy(desc(emailDeliveries.createdAt))
    .limit(100);

  if (pending.length === 0) return false;

  const notifRows = await db
    .select()
    .from(notifications)
    .where(
      inArray(
        notifications.id,
        pending.map((p) => p.notificationId).filter((v): v is string => !!v),
      ),
    );

  const orgName = await resolveOrgName(organisationId);
  const unsubscribeUrl = buildUnsubscribeUrl(userId, organisationId, { scope: "organisation" });
  const preferencesUrl = buildPreferencesUrl(organisationId);

  const rendered = renderDigestEmail({
    recipientName: recipient.name,
    organisationName: orgName,
    cadence,
    items: notifRows.map((n) => ({
      title: n.title,
      body: n.body,
      createdAt: n.createdAt.toISOString(),
      eventType: n.type,
      actionUrl: notificationActionUrl(n),
    })),
    unsubscribeUrl,
    preferencesUrl,
  });

  const provider = getEmailProvider();
  const [delivery] = await db
    .insert(emailDeliveries)
    .values({
      organisationId,
      recipientUserId: userId,
      recipientEmail: recipient.email,
      subject: rendered.subject,
      templateKey: `digest.${cadence}`,
      provider: provider.name,
      status: "queued",
    })
    .returning();

  if (!delivery) return false;

  try {
    const result = await provider.send(
      buildMessage(recipient.email, rendered, {
        unsubscribeUrl,
        eventType: `digest.${cadence}`,
        organisationId,
        deliveryId: delivery.id,
      }),
    );
    await db
      .update(emailDeliveries)
      .set({
        status: "sent",
        providerMessageId: result.providerMessageId ?? null,
        sentAt: now,
        updatedAt: now,
      })
      .where(eq(emailDeliveries.id, delivery.id));

    await db
      .update(emailDeliveries)
      .set({ status: "sent", sentAt: now, updatedAt: now })
      .where(
        and(
          inArray(
            emailDeliveries.id,
            pending.map((p) => p.id),
          ),
          eq(emailDeliveries.status, "queued"),
        ),
      );
    return true;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await db
      .update(emailDeliveries)
      .set({ status: "failed", errorMessage: message.slice(0, 2000), updatedAt: now })
      .where(eq(emailDeliveries.id, delivery.id));
    logger.error({ err, userId, organisationId }, "[email] digest send failed");
    return false;
  }
}

// ── Unsubscribe / bounce helpers ───────────────────────────

export interface RecordUnsubscribeInput {
  userId: string;
  organisationId: string | null;
  scope: "all" | "event_type" | "organisation";
  eventType?: string;
  reason?: string;
}

export async function recordUnsubscribe(input: RecordUnsubscribeInput): Promise<void> {
  const db = getDatabase();
  await db
    .insert(emailUnsubscribes)
    .values({
      userId: input.userId,
      organisationId: input.organisationId,
      scope: input.scope,
      eventType: input.eventType ?? null,
      reason: input.reason ?? null,
    })
    .onConflictDoNothing();
}

export interface RecordBounceInput {
  email: string;
  bounceType: "hard" | "soft" | "complaint" | "spam" | "drop";
  reason?: string;
  provider: "smtp" | "sendgrid" | "console";
  organisationId?: string | null;
  rawEvent?: Record<string, unknown>;
}

export async function recordBounce(input: RecordBounceInput): Promise<void> {
  const db = getDatabase();
  await db.insert(emailBounces).values({
    email: input.email.toLowerCase(),
    bounceType: input.bounceType,
    reason: input.reason ?? null,
    provider: input.provider,
    organisationId: input.organisationId ?? null,
    rawEvent: input.rawEvent ?? {},
  });

  await db
    .update(emailDeliveries)
    .set({
      status: input.bounceType === "complaint" ? "complained" : "bounced",
      bouncedAt: input.bounceType === "complaint" ? null : new Date(),
      complainedAt: input.bounceType === "complaint" ? new Date() : null,
      errorMessage: input.reason?.slice(0, 2000) ?? null,
      updatedAt: new Date(),
    })
    .where(eq(emailDeliveries.recipientEmail, input.email.toLowerCase()));
}

export async function updateDeliveryStatus(
  providerMessageId: string,
  patch: Partial<{
    status: string;
    deliveredAt: Date;
    openedAt: Date;
    clickedAt: Date;
    bouncedAt: Date;
    complainedAt: Date;
    errorMessage: string;
  }>,
): Promise<void> {
  const db = getDatabase();
  const values: Record<string, unknown> = { updatedAt: new Date() };
  Object.assign(values, patch);
  await db
    .update(emailDeliveries)
    .set(values)
    .where(eq(emailDeliveries.providerMessageId, providerMessageId));
}

// ── Preferences ────────────────────────────────────────────

export interface UpsertDigestPreferenceInput {
  userId: string;
  organisationId: string;
  cadence: "instant" | "daily" | "weekly";
  hourOfDayUtc?: string;
  dayOfWeek?: string;
}

export async function upsertDigestPreference(input: UpsertDigestPreferenceInput) {
  const db = getDatabase();
  const [existing] = await db
    .select({ id: emailDigestPreferences.id })
    .from(emailDigestPreferences)
    .where(
      and(
        eq(emailDigestPreferences.userId, input.userId),
        eq(emailDigestPreferences.organisationId, input.organisationId),
      ),
    )
    .limit(1);

  const values = {
    cadence: input.cadence,
    hourOfDayUtc: input.hourOfDayUtc ?? "08:00",
    dayOfWeek: input.dayOfWeek ?? "monday",
    updatedAt: new Date(),
  };

  if (existing) {
    const [row] = await db
      .update(emailDigestPreferences)
      .set(values)
      .where(eq(emailDigestPreferences.id, existing.id))
      .returning();
    return row!;
  }
  const [row] = await db
    .insert(emailDigestPreferences)
    .values({
      userId: input.userId,
      organisationId: input.organisationId,
      ...values,
    })
    .returning();
  return row!;
}

export async function getDigestPreference(userId: string, organisationId: string) {
  const db = getDatabase();
  const [row] = await db
    .select()
    .from(emailDigestPreferences)
    .where(
      and(
        eq(emailDigestPreferences.userId, userId),
        eq(emailDigestPreferences.organisationId, organisationId),
      ),
    )
    .limit(1);
  return row ?? null;
}

export async function listUserUnsubscribes(userId: string) {
  const db = getDatabase();
  return db
    .select()
    .from(emailUnsubscribes)
    .where(eq(emailUnsubscribes.userId, userId));
}

// ── Digest scheduler ───────────────────────────────────────

let _schedulerHandle: ReturnType<typeof setInterval> | null = null;

export function startDigestScheduler(): void {
  if (_schedulerHandle) return;
  const env = getEnv();
  if (env.NODE_ENV === "test") return;
  _schedulerHandle = setInterval(() => {
    void runDigestCycle().catch((err) => logger.error({ err }, "[email] digest cycle failed"));
  }, env.EMAIL_DIGEST_CRON_MS);
  if (typeof _schedulerHandle === "object" && _schedulerHandle && "unref" in _schedulerHandle) {
    (_schedulerHandle as { unref?: () => void }).unref?.();
  }
  logger.info({ intervalMs: env.EMAIL_DIGEST_CRON_MS }, "[email] digest scheduler started");
}

export function stopDigestScheduler(): void {
  if (_schedulerHandle) {
    clearInterval(_schedulerHandle);
    _schedulerHandle = null;
  }
}

// re-export helpers useful to routes
export { buildUnsubscribeUrl, buildPreferencesUrl };
export type { NotificationRow };
export { emailDeliveries, emailUnsubscribes, emailBounces, emailDigestPreferences };
