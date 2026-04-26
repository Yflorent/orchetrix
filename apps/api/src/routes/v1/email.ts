import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { and, desc, eq } from "drizzle-orm";
import {
  emailBounces,
  emailDeliveries,
  emailUnsubscribes,
  getDatabase,
} from "@orchestrix/db";
import { authenticate } from "../../middleware/auth.js";
import { resolveDefaultOrgId, tenantContext } from "../../middleware/tenant.js";
import { validate } from "../../middleware/validation.js";
import { ApiError } from "../../errors/index.js";
import { auditWrite } from "../../middleware/audit-write.js";
import {
  getDigestPreference,
  listUserUnsubscribes,
  recordBounce,
  recordUnsubscribe,
  retryQueuedEmails,
  runDigestCycle,
  updateDeliveryStatus,
  upsertDigestPreference,
} from "../../email/service.js";
import { verifyUnsubscribeToken } from "../../email/unsubscribe.js";

const router = Router();
router.param("orgId", resolveDefaultOrgId);

const orgParams = z.object({ orgId: z.string().uuid() });

const digestPreferenceBody = z.object({
  cadence: z.enum(["instant", "daily", "weekly"]),
  hourOfDayUtc: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
    .optional(),
  dayOfWeek: z
    .enum(["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"])
    .optional(),
});

// ── Digest preferences (authenticated) ─────────────────────

router.get(
  "/organisations/:orgId/email/digest-preference",
  authenticate,
  validate({ params: orgParams }),
  tenantContext,
  async (req: Request, res: Response) => {
    const row = await getDigestPreference(req.user!.sub, req.organisationId!);
    res.json({ data: row });
  },
);

router.put(
  "/organisations/:orgId/email/digest-preference",
  authenticate,
  validate({ params: orgParams, body: digestPreferenceBody }),
  tenantContext,
  auditWrite("email_digest", "upsert"),
  async (req: Request, res: Response) => {
    const body = digestPreferenceBody.parse(req.body);
    const row = await upsertDigestPreference({
      userId: req.user!.sub,
      organisationId: req.organisationId!,
      ...body,
    });
    res.json(row);
  },
);

// ── Delivery log (authenticated, per-org) ──────────────────

const listDeliveriesQuery = z.object({
  status: z.string().max(30).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(200).default(50),
});

router.get(
  "/organisations/:orgId/email/deliveries",
  authenticate,
  validate({ params: orgParams, query: listDeliveriesQuery }),
  tenantContext,
  async (req: Request, res: Response) => {
    const { status, page, limit } = listDeliveriesQuery.parse(req.query);
    const db = getDatabase();
    const offset = (page - 1) * limit;
    const conditions = [eq(emailDeliveries.organisationId, req.organisationId!)];
    if (status) conditions.push(eq(emailDeliveries.status, status));
    const rows = await db
      .select()
      .from(emailDeliveries)
      .where(and(...conditions))
      .orderBy(desc(emailDeliveries.createdAt))
      .limit(limit)
      .offset(offset);
    res.json({ data: rows, pagination: { page, limit } });
  },
);

// ── Unsubscribes (authenticated, self) ─────────────────────

router.get(
  "/email/unsubscribes",
  authenticate,
  async (req: Request, res: Response) => {
    const rows = await listUserUnsubscribes(req.user!.sub);
    res.json({ data: rows });
  },
);

const deleteUnsubscribeBody = z.object({
  scope: z.enum(["all", "event_type", "organisation"]),
  eventType: z.string().max(100).optional(),
  organisationId: z.string().uuid().optional(),
});

router.delete(
  "/email/unsubscribes",
  authenticate,
  validate({ body: deleteUnsubscribeBody }),
  auditWrite("email_unsubscribe"),
  async (req: Request, res: Response) => {
    const body = deleteUnsubscribeBody.parse(req.body);
    const db = getDatabase();
    const conditions = [eq(emailUnsubscribes.userId, req.user!.sub), eq(emailUnsubscribes.scope, body.scope)];
    if (body.eventType) conditions.push(eq(emailUnsubscribes.eventType, body.eventType));
    if (body.organisationId) conditions.push(eq(emailUnsubscribes.organisationId, body.organisationId));
    await db.delete(emailUnsubscribes).where(and(...conditions));
    res.status(204).end();
  },
);

// ── Public unsubscribe link (no auth, token-based) ─────────

const tokenParams = z.object({ token: z.string().min(10) });

router.get(
  "/email/unsubscribe/:token",
  validate({ params: tokenParams }),
  async (req: Request, res: Response) => {
    const { token } = tokenParams.parse(req.params);
    const payload = verifyUnsubscribeToken(token);
    if (!payload) throw ApiError.badRequest("INVALID_TOKEN", "Lien de désabonnement invalide ou expiré");
    res.type("html").send(renderUnsubscribeConfirmPage(token, payload));
  },
);

router.post(
  "/email/unsubscribe/:token",
  validate({ params: tokenParams }),
  auditWrite("email_unsubscribe", "unsubscribe"),
  async (req: Request, res: Response) => {
    const { token } = tokenParams.parse(req.params);
    const payload = verifyUnsubscribeToken(token);
    if (!payload) throw ApiError.badRequest("INVALID_TOKEN", "Lien de désabonnement invalide ou expiré");
    await recordUnsubscribe({
      userId: payload.userId,
      organisationId: payload.organisationId,
      scope: payload.scope,
      eventType: payload.eventType,
      reason: "user_request",
    });
    res.type("html").send(renderUnsubscribeSuccessPage());
  },
);

// RFC 8058 one-click unsubscribe
router.post(
  "/email/one-click-unsubscribe/:token",
  validate({ params: tokenParams }),
  auditWrite("email_unsubscribe", "unsubscribe"),
  async (req: Request, res: Response) => {
    const { token } = tokenParams.parse(req.params);
    const payload = verifyUnsubscribeToken(token);
    if (!payload) throw ApiError.badRequest("INVALID_TOKEN", "Invalid token");
    await recordUnsubscribe({
      userId: payload.userId,
      organisationId: payload.organisationId,
      scope: payload.scope,
      eventType: payload.eventType,
      reason: "one_click",
    });
    res.status(200).end();
  },
);

// ── SendGrid webhook ───────────────────────────────────────

router.post(
  "/email/webhooks/sendgrid",
  async (req: Request, res: Response) => {
    const body = Array.isArray(req.body) ? req.body : [];
    for (const evt of body as Array<Record<string, unknown>>) {
      await handleSendGridEvent(evt);
    }
    res.status(204).end();
  },
);

// ── Maintenance endpoints (admin) ──────────────────────────

router.post(
  "/email/admin/run-digest",
  authenticate,
  async (_req: Request, res: Response) => {
    const result = await runDigestCycle();
    res.json(result);
  },
);

router.post(
  "/email/admin/retry-queue",
  authenticate,
  async (_req: Request, res: Response) => {
    const result = await retryQueuedEmails();
    res.json(result);
  },
);

// ── Delivery log (lookup by provider message id) ──────────

const providerMessageIdParams = z.object({ providerMessageId: z.string().min(1) });

router.get(
  "/email/deliveries/by-provider/:providerMessageId",
  authenticate,
  validate({ params: providerMessageIdParams }),
  async (req: Request, res: Response) => {
    const { providerMessageId } = providerMessageIdParams.parse(req.params);
    const db = getDatabase();
    const [row] = await db
      .select()
      .from(emailDeliveries)
      .where(eq(emailDeliveries.providerMessageId, providerMessageId))
      .limit(1);
    if (!row) throw ApiError.notFound("NOT_FOUND", "Delivery not found");
    res.json(row);
  },
);

// ── Bounces list (authenticated, per org) ──────────────────

router.get(
  "/organisations/:orgId/email/bounces",
  authenticate,
  validate({ params: orgParams }),
  tenantContext,
  async (req: Request, res: Response) => {
    const db = getDatabase();
    const rows = await db
      .select()
      .from(emailBounces)
      .where(eq(emailBounces.organisationId, req.organisationId!))
      .orderBy(desc(emailBounces.occurredAt))
      .limit(200);
    res.json({ data: rows });
  },
);

export default router;

// ── Helpers ────────────────────────────────────────────────

async function handleSendGridEvent(evt: Record<string, unknown>): Promise<void> {
  const type = String(evt.event ?? "");
  const email = String(evt.email ?? "").toLowerCase();
  const messageId =
    (typeof evt.sg_message_id === "string" ? evt.sg_message_id.split(".")[0] : undefined) ??
    (typeof evt["smtp-id"] === "string" ? (evt["smtp-id"] as string) : undefined);
  const reason = typeof evt.reason === "string" ? (evt.reason as string) : undefined;
  const now = new Date();

  switch (type) {
    case "delivered":
      if (messageId) {
        await updateDeliveryStatus(messageId, { status: "delivered", deliveredAt: now });
      }
      return;
    case "open":
      if (messageId) {
        await updateDeliveryStatus(messageId, { openedAt: now });
      }
      return;
    case "click":
      if (messageId) {
        await updateDeliveryStatus(messageId, { clickedAt: now });
      }
      return;
    case "bounce":
    case "blocked":
    case "dropped":
      if (email) {
        const isHard = type === "bounce" && evt.type === "bounce";
        await recordBounce({
          email,
          bounceType: isHard ? "hard" : type === "dropped" ? "drop" : "soft",
          reason,
          provider: "sendgrid",
          rawEvent: evt,
        });
      }
      return;
    case "spamreport":
      if (email) {
        await recordBounce({
          email,
          bounceType: "complaint",
          reason: "spam_report",
          provider: "sendgrid",
          rawEvent: evt,
        });
      }
      return;
    case "unsubscribe":
    case "group_unsubscribe":
      // Captured externally; we rely on our own unsubscribe flow.
      return;
    default:
      return;
  }
}

function renderUnsubscribeConfirmPage(
  token: string,
  payload: ReturnType<typeof verifyUnsubscribeToken>,
): string {
  const scopeLabel =
    payload?.scope === "all"
      ? "tous les emails Orchestrix"
      : payload?.scope === "organisation"
        ? "tous les emails de cette organisation"
        : `les emails du type « ${payload?.eventType ?? "inconnu"} »`;
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"/><title>Se désabonner</title>
<style>body{font-family:-apple-system,Segoe UI,Roboto,sans-serif;background:#f4f5f7;color:#111827;margin:0;padding:48px 16px;}
.card{max-width:480px;margin:0 auto;background:#fff;border-radius:12px;padding:32px;box-shadow:0 4px 16px rgba(0,0,0,.06);}
h1{font-size:20px;margin:0 0 12px;}p{color:#4b5563;line-height:1.5;}button{background:#4f46e5;color:#fff;border:0;padding:12px 24px;border-radius:8px;font-weight:600;cursor:pointer;font-size:14px;margin-top:16px;}button:hover{background:#4338ca;}</style></head>
<body><div class="card"><h1>Confirmer le désabonnement</h1>
<p>Voulez-vous vous désabonner de ${scopeLabel} ?</p>
<form method="POST" action="/api/v1/email/unsubscribe/${encodeURIComponent(token)}">
<button type="submit">Me désabonner</button>
</form></div></body></html>`;
}

function renderUnsubscribeSuccessPage(): string {
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"/><title>Désabonnement confirmé</title>
<style>body{font-family:-apple-system,Segoe UI,Roboto,sans-serif;background:#f4f5f7;color:#111827;margin:0;padding:48px 16px;}
.card{max-width:480px;margin:0 auto;background:#fff;border-radius:12px;padding:32px;box-shadow:0 4px 16px rgba(0,0,0,.06);}
h1{font-size:20px;margin:0 0 12px;}p{color:#4b5563;line-height:1.5;}</style></head>
<body><div class="card"><h1>✓ Désabonnement confirmé</h1>
<p>Vous ne recevrez plus ces emails. Vous pouvez modifier vos préférences à tout moment depuis votre espace Orchestrix.</p></div></body></html>`;
}
