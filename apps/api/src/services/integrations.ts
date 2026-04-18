import crypto from "node:crypto";
import { and, desc, eq, isNull, sql, type SQL } from "drizzle-orm";
import {
  getDatabase,
  integrationChannels,
  integrationDeliveries,
  integrationInstalls,
  integrationInteractions,
} from "@orchestrix/db";
import { ApiError } from "../errors/index.js";
import { getEnv } from "../config/index.js";
import { logger } from "../utils/logger.js";

export type IntegrationProvider = "slack" | "discord";

export const INTEGRATION_PROVIDERS: IntegrationProvider[] = ["slack", "discord"];

export interface OutboundMessage {
  title: string;
  body?: string | null;
  severity?: string;
  eventType?: string;
  data?: Record<string, unknown>;
  actions?: InteractiveAction[];
}

export interface InteractiveAction {
  id: string;
  label: string;
  style?: "primary" | "danger" | "default";
  targetType?: "mission" | "approval" | "pulse" | "comment";
  targetId?: string;
}

// ── Channels CRUD ───────────────────────────────────────────

export interface CreateChannelInput {
  organisationId: string;
  provider: IntegrationProvider;
  name: string;
  webhookUrl?: string;
  externalChannelId?: string;
  signingSecret?: string;
  installId?: string;
  defaultChannel?: boolean;
  enabled?: boolean;
  config?: Record<string, unknown>;
}

export async function createChannel(input: CreateChannelInput) {
  if (!input.webhookUrl && !input.externalChannelId) {
    throw new ApiError(
      400,
      "VALIDATION_ERROR",
      "Either webhookUrl or externalChannelId is required",
    );
  }
  const db = getDatabase();
  const [row] = await db
    .insert(integrationChannels)
    .values({
      organisationId: input.organisationId,
      provider: input.provider,
      name: input.name,
      webhookUrl: input.webhookUrl ?? null,
      externalChannelId: input.externalChannelId ?? null,
      signingSecret: input.signingSecret ?? null,
      installId: input.installId ?? null,
      defaultChannel: input.defaultChannel ?? false,
      enabled: input.enabled ?? true,
      config: input.config ?? {},
    })
    .returning();
  return row!;
}

export interface UpdateChannelInput {
  name?: string;
  webhookUrl?: string | null;
  externalChannelId?: string | null;
  signingSecret?: string | null;
  defaultChannel?: boolean;
  enabled?: boolean;
  config?: Record<string, unknown>;
}

export async function updateChannel(
  channelId: string,
  orgId: string,
  updates: UpdateChannelInput,
) {
  const db = getDatabase();
  const [existing] = await db
    .select()
    .from(integrationChannels)
    .where(
      and(
        eq(integrationChannels.id, channelId),
        eq(integrationChannels.organisationId, orgId),
      ),
    )
    .limit(1);
  if (!existing) throw ApiError.notFound("NOT_FOUND", "Integration channel not found");

  const patch: Record<string, unknown> = { updatedAt: new Date() };
  if (updates.name !== undefined) patch.name = updates.name;
  if (updates.webhookUrl !== undefined) patch.webhookUrl = updates.webhookUrl;
  if (updates.externalChannelId !== undefined)
    patch.externalChannelId = updates.externalChannelId;
  if (updates.signingSecret !== undefined) patch.signingSecret = updates.signingSecret;
  if (updates.defaultChannel !== undefined) patch.defaultChannel = updates.defaultChannel;
  if (updates.enabled !== undefined) patch.enabled = updates.enabled;
  if (updates.config !== undefined) patch.config = updates.config;

  const [updated] = await db
    .update(integrationChannels)
    .set(patch)
    .where(eq(integrationChannels.id, channelId))
    .returning();
  return updated!;
}

export async function deleteChannel(channelId: string, orgId: string) {
  const db = getDatabase();
  const [existing] = await db
    .select({ id: integrationChannels.id })
    .from(integrationChannels)
    .where(
      and(
        eq(integrationChannels.id, channelId),
        eq(integrationChannels.organisationId, orgId),
      ),
    )
    .limit(1);
  if (!existing) throw ApiError.notFound("NOT_FOUND", "Integration channel not found");
  await db.delete(integrationChannels).where(eq(integrationChannels.id, channelId));
}

export async function listChannels(orgId: string, provider?: IntegrationProvider) {
  const db = getDatabase();
  const conditions: SQL[] = [eq(integrationChannels.organisationId, orgId)];
  if (provider) conditions.push(eq(integrationChannels.provider, provider));
  return db
    .select()
    .from(integrationChannels)
    .where(and(...conditions))
    .orderBy(integrationChannels.provider, integrationChannels.name);
}

export async function getChannel(channelId: string, orgId: string) {
  const db = getDatabase();
  const [row] = await db
    .select()
    .from(integrationChannels)
    .where(
      and(
        eq(integrationChannels.id, channelId),
        eq(integrationChannels.organisationId, orgId),
      ),
    )
    .limit(1);
  if (!row) throw ApiError.notFound("NOT_FOUND", "Integration channel not found");
  return row;
}

// ── Delivery ────────────────────────────────────────────────

export async function dispatchToProvider(
  orgId: string,
  provider: IntegrationProvider,
  message: OutboundMessage,
  notificationId?: string,
): Promise<{ sent: number; failed: number }> {
  const db = getDatabase();
  const rows = await db
    .select()
    .from(integrationChannels)
    .where(
      and(
        eq(integrationChannels.organisationId, orgId),
        eq(integrationChannels.provider, provider),
        eq(integrationChannels.enabled, true),
      ),
    );

  let sent = 0;
  let failed = 0;

  for (const channel of rows) {
    const payload =
      provider === "slack"
        ? buildSlackPayload(message)
        : buildDiscordPayload(message);

    try {
      let messageId: string | null;
      if (channel.webhookUrl) {
        messageId = await postWebhook(channel.webhookUrl, payload);
      } else if (channel.installId && channel.externalChannelId) {
        messageId = await postViaBotToken(
          channel.installId,
          channel.externalChannelId,
          provider,
          message,
          payload,
        );
      } else {
        throw new Error("Channel has no webhookUrl and no bot install configured");
      }
      await db.insert(integrationDeliveries).values({
        organisationId: orgId,
        channelId: channel.id,
        notificationId: notificationId ?? null,
        provider,
        status: "sent",
        payload: payload as Record<string, unknown>,
        providerMessageId: messageId,
        sentAt: new Date(),
      });
      sent++;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      logger.warn({ provider, channelId: channel.id, err: msg }, "integration delivery failed");
      await db.insert(integrationDeliveries).values({
        organisationId: orgId,
        channelId: channel.id,
        notificationId: notificationId ?? null,
        provider,
        status: "failed",
        errorMessage: msg,
        payload: payload as Record<string, unknown>,
      });
      failed++;
    }
  }
  return { sent, failed };
}

async function postViaBotToken(
  installId: string,
  externalChannelId: string,
  provider: IntegrationProvider,
  message: OutboundMessage,
  payload: Record<string, unknown>,
): Promise<string | null> {
  if (provider === "slack") {
    const install = await getInstallForBot(installId);
    if (!install?.accessToken) throw new Error("No bot token available");

    const body: Record<string, unknown> = {
      channel: externalChannelId,
      text: message.title,
      ...payload,
    };
    const res = await fetch("https://slack.com/api/chat.postMessage", {
      method: "POST",
      headers: {
        "content-type": "application/json; charset=utf-8",
        authorization: `Bearer ${install.accessToken}`,
      },
      body: JSON.stringify(body),
    });
    const json = (await res.json()) as { ok: boolean; ts?: string; error?: string };
    if (!json.ok) throw new Error(`Slack bot post failed: ${json.error ?? "unknown"}`);
    return json.ts ?? null;
  }

  const env = getEnv();
  const token = env.DISCORD_BOT_TOKEN;
  if (!token) throw new Error("DISCORD_BOT_TOKEN not configured");

  const res = await fetch(
    `https://discord.com/api/v10/channels/${externalChannelId}/messages`,
    {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bot ${token}`,
      },
      body: JSON.stringify(payload),
    },
  );
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Discord bot post failed: HTTP ${res.status} ${text.slice(0, 200)}`);
  }
  const json = (await res.json()) as { id?: string };
  return json.id ?? null;
}

async function getInstallForBot(installId: string) {
  const db = getDatabase();
  const [row] = await db
    .select({
      accessToken: integrationInstalls.accessToken,
      provider: integrationInstalls.provider,
    })
    .from(integrationInstalls)
    .where(
      and(
        eq(integrationInstalls.id, installId),
        isNull(integrationInstalls.revokedAt),
      ),
    )
    .limit(1);
  return row;
}

async function postWebhook(
  url: string | null,
  body: Record<string, unknown>,
): Promise<string | null> {
  if (!url) throw new Error("Channel has no webhookUrl configured");
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`HTTP ${res.status}: ${text.slice(0, 200)}`);
  }
  return res.headers.get("x-slack-req-id") ?? res.headers.get("x-discord-message-id") ?? null;
}

function severityColour(severity?: string): string {
  switch (severity) {
    case "critical":
    case "error":
      return "#d93025";
    case "warning":
      return "#f29900";
    case "success":
      return "#1e8e3e";
    default:
      return "#1a73e8";
  }
}

function severityDiscordColour(severity?: string): number {
  switch (severity) {
    case "critical":
    case "error":
      return 0xd93025;
    case "warning":
      return 0xf29900;
    case "success":
      return 0x1e8e3e;
    default:
      return 0x1a73e8;
  }
}

function buildSlackPayload(msg: OutboundMessage): Record<string, unknown> {
  const blocks: Record<string, unknown>[] = [
    {
      type: "section",
      text: {
        type: "mrkdwn",
        text: `*${msg.title}*${msg.body ? `\n${msg.body}` : ""}`,
      },
    },
  ];
  if (msg.actions && msg.actions.length > 0) {
    blocks.push({
      type: "actions",
      elements: msg.actions.map((a) => ({
        type: "button",
        text: { type: "plain_text", text: a.label },
        value: JSON.stringify({
          id: a.id,
          targetType: a.targetType,
          targetId: a.targetId,
        }),
        style: a.style === "primary" ? "primary" : a.style === "danger" ? "danger" : undefined,
        action_id: `orchestrix_${a.id}`,
      })),
    });
  }
  return {
    text: msg.title,
    attachments: [{ color: severityColour(msg.severity), blocks }],
  };
}

function buildDiscordPayload(msg: OutboundMessage): Record<string, unknown> {
  const embed: Record<string, unknown> = {
    title: msg.title,
    description: msg.body ?? undefined,
    color: severityDiscordColour(msg.severity),
    timestamp: new Date().toISOString(),
  };
  const payload: Record<string, unknown> = { embeds: [embed] };
  if (msg.actions && msg.actions.length > 0) {
    payload.components = [
      {
        type: 1,
        components: msg.actions.slice(0, 5).map((a) => ({
          type: 2,
          style: a.style === "primary" ? 1 : a.style === "danger" ? 4 : 2,
          label: a.label,
          custom_id: `orchestrix:${a.id}:${a.targetType ?? ""}:${a.targetId ?? ""}`,
        })),
      },
    ];
  }
  return payload;
}

// ── Signature verification ──────────────────────────────────

export function verifySlackSignature(
  headers: Record<string, string | string[] | undefined>,
  rawBody: Buffer,
): boolean {
  const env = getEnv();
  const secret = env.SLACK_SIGNING_SECRET;
  if (!secret) return false;

  const timestamp = String(headers["x-slack-request-timestamp"] ?? "");
  const signature = String(headers["x-slack-signature"] ?? "");
  if (!timestamp || !signature) return false;

  const fiveMinutes = 60 * 5;
  const now = Math.floor(Date.now() / 1000);
  if (Math.abs(now - Number(timestamp)) > fiveMinutes) return false;

  const baseString = `v0:${timestamp}:${rawBody.toString("utf8")}`;
  const expected = `v0=${crypto.createHmac("sha256", secret).update(baseString).digest("hex")}`;
  try {
    return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(signature));
  } catch {
    return false;
  }
}

export function verifyDiscordSignature(
  headers: Record<string, string | string[] | undefined>,
  rawBody: Buffer,
): boolean {
  const env = getEnv();
  const publicKey = env.DISCORD_PUBLIC_KEY;
  if (!publicKey) return false;

  const signature = String(headers["x-signature-ed25519"] ?? "");
  const timestamp = String(headers["x-signature-timestamp"] ?? "");
  if (!signature || !timestamp) return false;

  try {
    const keyBuf = Buffer.from(publicKey, "hex");
    const sigBuf = Buffer.from(signature, "hex");
    const message = Buffer.concat([Buffer.from(timestamp, "utf8"), rawBody]);
    const keyObj = crypto.createPublicKey({
      key: Buffer.concat([
        Buffer.from("302a300506032b6570032100", "hex"),
        keyBuf,
      ]),
      format: "der",
      type: "spki",
    });
    return crypto.verify(null, message, keyObj, sigBuf);
  } catch (err) {
    logger.warn({ err: (err as Error).message }, "discord signature verification failed");
    return false;
  }
}

// ── OAuth ───────────────────────────────────────────────────

export function buildSlackAuthUrl(orgId: string, userId?: string): string {
  const env = getEnv();
  if (!env.SLACK_CLIENT_ID) {
    throw new ApiError(400, "VALIDATION_ERROR", "Slack client not configured");
  }
  const state = signState({ orgId, userId, provider: "slack" });
  const params = new URLSearchParams({
    client_id: env.SLACK_CLIENT_ID,
    scope: env.SLACK_SCOPES,
    redirect_uri: `${env.APP_BASE_URL}/api/v1/integrations/slack/oauth/callback`,
    state,
  });
  return `https://slack.com/oauth/v2/authorize?${params.toString()}`;
}

export function buildDiscordAuthUrl(orgId: string, userId?: string): string {
  const env = getEnv();
  if (!env.DISCORD_CLIENT_ID) {
    throw new ApiError(400, "VALIDATION_ERROR", "Discord client not configured");
  }
  const state = signState({ orgId, userId, provider: "discord" });
  const params = new URLSearchParams({
    client_id: env.DISCORD_CLIENT_ID,
    scope: env.DISCORD_SCOPES,
    response_type: "code",
    permissions: "2147600384",
    redirect_uri: `${env.APP_BASE_URL}/api/v1/integrations/discord/oauth/callback`,
    state,
  });
  return `https://discord.com/oauth2/authorize?${params.toString()}`;
}

interface StatePayload {
  orgId: string;
  userId?: string;
  provider: IntegrationProvider;
  ts: number;
}

function signState(payload: Omit<StatePayload, "ts">): string {
  const env = getEnv();
  const body: StatePayload = { ...payload, ts: Date.now() };
  const json = JSON.stringify(body);
  const sig = crypto
    .createHmac("sha256", env.INTEGRATIONS_STATE_SECRET)
    .update(json)
    .digest("hex");
  return `${Buffer.from(json).toString("base64url")}.${sig}`;
}

export function verifyState(state: string): StatePayload | null {
  const env = getEnv();
  const [b64, sig] = state.split(".");
  if (!b64 || !sig) return null;
  let json: string;
  try {
    json = Buffer.from(b64, "base64url").toString("utf8");
  } catch {
    return null;
  }
  const expected = crypto
    .createHmac("sha256", env.INTEGRATIONS_STATE_SECRET)
    .update(json)
    .digest("hex");
  try {
    if (!crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(sig))) return null;
  } catch {
    return null;
  }
  const parsed = JSON.parse(json) as StatePayload;
  if (Date.now() - parsed.ts > 10 * 60 * 1000) return null;
  return parsed;
}

export async function exchangeSlackCode(code: string, orgId: string, userId?: string) {
  const env = getEnv();
  if (!env.SLACK_CLIENT_ID || !env.SLACK_CLIENT_SECRET) {
    throw new ApiError(400, "VALIDATION_ERROR", "Slack client not configured");
  }
  const body = new URLSearchParams({
    client_id: env.SLACK_CLIENT_ID,
    client_secret: env.SLACK_CLIENT_SECRET,
    code,
    redirect_uri: `${env.APP_BASE_URL}/api/v1/integrations/slack/oauth/callback`,
  });
  const res = await fetch("https://slack.com/api/oauth.v2.access", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  });
  const json = (await res.json()) as {
    ok: boolean;
    error?: string;
    access_token?: string;
    bot_user_id?: string;
    scope?: string;
    team?: { id: string; name?: string };
    incoming_webhook?: { url?: string; channel_id?: string; channel?: string };
  };
  if (!json.ok) {
    throw new ApiError(400, "VALIDATION_ERROR", `Slack OAuth failed: ${json.error ?? "unknown"}`);
  }

  const db = getDatabase();
  const teamId = json.team?.id ?? "unknown";
  const [install] = await db
    .insert(integrationInstalls)
    .values({
      organisationId: orgId,
      provider: "slack",
      externalId: teamId,
      externalName: json.team?.name ?? null,
      accessToken: json.access_token ?? null,
      botUserId: json.bot_user_id ?? null,
      scopes: (json.scope ?? "").split(","),
      installedByUserId: userId ?? null,
    })
    .onConflictDoUpdate({
      target: [
        integrationInstalls.organisationId,
        integrationInstalls.provider,
        integrationInstalls.externalId,
      ],
      set: {
        accessToken: json.access_token ?? null,
        botUserId: json.bot_user_id ?? null,
        scopes: (json.scope ?? "").split(","),
        externalName: json.team?.name ?? null,
        revokedAt: null,
      },
    })
    .returning();

  if (json.incoming_webhook?.url) {
    await db.insert(integrationChannels).values({
      organisationId: orgId,
      provider: "slack",
      installId: install?.id ?? null,
      name: json.incoming_webhook.channel ?? "slack",
      webhookUrl: json.incoming_webhook.url,
      externalChannelId: json.incoming_webhook.channel_id ?? null,
      defaultChannel: true,
    });
  }

  return install!;
}

export async function exchangeDiscordCode(code: string, orgId: string, userId?: string) {
  const env = getEnv();
  if (!env.DISCORD_CLIENT_ID || !env.DISCORD_CLIENT_SECRET) {
    throw new ApiError(400, "VALIDATION_ERROR", "Discord client not configured");
  }
  const body = new URLSearchParams({
    client_id: env.DISCORD_CLIENT_ID,
    client_secret: env.DISCORD_CLIENT_SECRET,
    grant_type: "authorization_code",
    code,
    redirect_uri: `${env.APP_BASE_URL}/api/v1/integrations/discord/oauth/callback`,
  });
  const res = await fetch("https://discord.com/api/oauth2/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new ApiError(400, "VALIDATION_ERROR", `Discord OAuth failed: ${text.slice(0, 200)}`);
  }
  const json = (await res.json()) as {
    access_token: string;
    scope: string;
    guild?: { id: string; name?: string };
    webhook?: { url?: string; channel_id?: string; name?: string };
  };

  const db = getDatabase();
  const guildId = json.guild?.id ?? "unknown";
  const [install] = await db
    .insert(integrationInstalls)
    .values({
      organisationId: orgId,
      provider: "discord",
      externalId: guildId,
      externalName: json.guild?.name ?? null,
      accessToken: json.access_token,
      scopes: (json.scope ?? "").split(" "),
      installedByUserId: userId ?? null,
    })
    .onConflictDoUpdate({
      target: [
        integrationInstalls.organisationId,
        integrationInstalls.provider,
        integrationInstalls.externalId,
      ],
      set: {
        accessToken: json.access_token,
        scopes: (json.scope ?? "").split(" "),
        externalName: json.guild?.name ?? null,
        revokedAt: null,
      },
    })
    .returning();

  if (json.webhook?.url) {
    await db.insert(integrationChannels).values({
      organisationId: orgId,
      provider: "discord",
      installId: install?.id ?? null,
      name: json.webhook.name ?? "discord",
      webhookUrl: json.webhook.url,
      externalChannelId: json.webhook.channel_id ?? null,
      defaultChannel: true,
    });
  }

  return install!;
}

// ── Interactions ────────────────────────────────────────────

export interface InteractionRecord {
  organisationId?: string | null;
  provider: IntegrationProvider;
  kind: string;
  action?: string;
  externalUserId?: string;
  targetType?: string;
  targetId?: string;
  payload: Record<string, unknown>;
  responseStatus?: "ok" | "error" | "ignored";
  responseMessage?: string;
}

export async function recordInteraction(record: InteractionRecord) {
  const db = getDatabase();
  const [row] = await db
    .insert(integrationInteractions)
    .values({
      organisationId: record.organisationId ?? null,
      provider: record.provider,
      kind: record.kind,
      action: record.action ?? null,
      externalUserId: record.externalUserId ?? null,
      targetType: record.targetType ?? null,
      targetId: record.targetId ?? null,
      payload: record.payload,
      responseStatus: record.responseStatus ?? "ok",
      responseMessage: record.responseMessage ?? null,
    })
    .returning();
  return row!;
}

export interface ParsedInteraction {
  actionId: string;
  targetType?: string;
  targetId?: string;
  externalUserId?: string;
  provider: IntegrationProvider;
  raw: Record<string, unknown>;
}

export function parseSlackAction(body: Record<string, unknown>): ParsedInteraction | null {
  const actions = (body.actions ?? []) as Array<{
    action_id?: string;
    value?: string;
  }>;
  if (actions.length === 0) return null;
  const first = actions[0]!;
  const actionId = (first.action_id ?? "").replace(/^orchestrix_/, "");
  let meta: { id?: string; targetType?: string; targetId?: string } = {};
  if (first.value) {
    try {
      meta = JSON.parse(first.value);
    } catch {
      /* ignore */
    }
  }
  const user = body.user as { id?: string } | undefined;
  return {
    actionId: meta.id ?? actionId,
    targetType: meta.targetType,
    targetId: meta.targetId,
    externalUserId: user?.id,
    provider: "slack",
    raw: body,
  };
}

export function parseDiscordAction(body: Record<string, unknown>): ParsedInteraction | null {
  const data = body.data as { custom_id?: string } | undefined;
  if (!data?.custom_id) return null;
  const parts = data.custom_id.split(":");
  if (parts[0] !== "orchestrix") return null;
  const member = body.member as { user?: { id?: string } } | undefined;
  const userBlock = body.user as { id?: string } | undefined;
  return {
    actionId: parts[1] ?? "",
    targetType: parts[2] || undefined,
    targetId: parts[3] || undefined,
    externalUserId: member?.user?.id ?? userBlock?.id,
    provider: "discord",
    raw: body,
  };
}

// ── Listings ────────────────────────────────────────────────

export async function listDeliveries(orgId: string, limit = 50) {
  const db = getDatabase();
  return db
    .select()
    .from(integrationDeliveries)
    .where(eq(integrationDeliveries.organisationId, orgId))
    .orderBy(desc(integrationDeliveries.createdAt))
    .limit(Math.min(limit, 200));
}

export async function listInstalls(orgId: string, provider?: IntegrationProvider) {
  const db = getDatabase();
  const conditions: SQL[] = [
    eq(integrationInstalls.organisationId, orgId),
    isNull(integrationInstalls.revokedAt),
  ];
  if (provider) conditions.push(eq(integrationInstalls.provider, provider));
  return db
    .select()
    .from(integrationInstalls)
    .where(and(...conditions))
    .orderBy(desc(integrationInstalls.installedAt));
}

export async function revokeInstall(installId: string, orgId: string) {
  const db = getDatabase();
  const [row] = await db
    .update(integrationInstalls)
    .set({ revokedAt: new Date() })
    .where(
      and(
        eq(integrationInstalls.id, installId),
        eq(integrationInstalls.organisationId, orgId),
      ),
    )
    .returning();
  if (!row) throw ApiError.notFound("NOT_FOUND", "Install not found");
  return row;
}

export async function countActiveChannelsByProvider(
  orgId: string,
  provider: IntegrationProvider,
): Promise<number> {
  const db = getDatabase();
  const [row] = await db
    .select({ c: sql<number>`count(*)::int` })
    .from(integrationChannels)
    .where(
      and(
        eq(integrationChannels.organisationId, orgId),
        eq(integrationChannels.provider, provider),
        eq(integrationChannels.enabled, true),
      ),
    );
  return Number(row?.c ?? 0);
}
