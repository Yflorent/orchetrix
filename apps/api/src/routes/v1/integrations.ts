import express, { Router, type Request, type Response } from "express";
import { z } from "zod";
import { authenticate } from "../../middleware/auth.js";
import { tenantContext } from "../../middleware/tenant.js";
import { validate } from "../../middleware/validation.js";
import { ApiError } from "../../errors/index.js";
import { logger } from "../../utils/logger.js";
import {
  buildDiscordAuthUrl,
  buildSlackAuthUrl,
  countActiveChannelsByProvider,
  createChannel,
  deleteChannel,
  dispatchToProvider,
  exchangeDiscordCode,
  exchangeSlackCode,
  getChannel,
  INTEGRATION_PROVIDERS,
  listChannels,
  listDeliveries,
  listInstalls,
  parseDiscordAction,
  parseSlackAction,
  recordInteraction,
  revokeInstall,
  updateChannel,
  verifyDiscordSignature,
  verifySlackSignature,
  verifyState,
  type IntegrationProvider,
} from "../../services/integrations.js";

const router = Router();

const providerEnum = z.enum(INTEGRATION_PROVIDERS as [IntegrationProvider, ...IntegrationProvider[]]);

const orgParams = z.object({ orgId: z.string().uuid() });
const channelIdParams = z.object({
  orgId: z.string().uuid(),
  channelId: z.string().uuid(),
});
const installIdParams = z.object({
  orgId: z.string().uuid(),
  installId: z.string().uuid(),
});

const createChannelBody = z.object({
  provider: providerEnum,
  name: z.string().min(1).max(255),
  webhookUrl: z.string().url().optional(),
  externalChannelId: z.string().max(128).optional(),
  signingSecret: z.string().optional(),
  installId: z.string().uuid().optional(),
  defaultChannel: z.boolean().default(false),
  enabled: z.boolean().default(true),
  config: z.record(z.string(), z.unknown()).optional(),
});

const updateChannelBody = z.object({
  name: z.string().min(1).max(255).optional(),
  webhookUrl: z.string().url().nullable().optional(),
  externalChannelId: z.string().max(128).nullable().optional(),
  signingSecret: z.string().nullable().optional(),
  defaultChannel: z.boolean().optional(),
  enabled: z.boolean().optional(),
  config: z.record(z.string(), z.unknown()).optional(),
});

const listChannelsQuery = z.object({ provider: providerEnum.optional() });
const testChannelBody = z.object({
  title: z.string().min(1).max(500).default("Orchestrix test"),
  body: z.string().optional(),
});
const oauthStartQuery = z.object({ returnTo: z.string().url().optional() });

// ── Authenticated CRUD ──────────────────────────────────────

router.get(
  "/organisations/:orgId/integrations/channels",
  authenticate,
  validate({ params: orgParams, query: listChannelsQuery }),
  tenantContext,
  async (req: Request, res: Response) => {
    const { provider } = listChannelsQuery.parse(req.query);
    const rows = await listChannels(req.organisationId!, provider);
    res.json({ data: rows });
  },
);

router.post(
  "/organisations/:orgId/integrations/channels",
  authenticate,
  validate({ params: orgParams, body: createChannelBody }),
  tenantContext,
  async (req: Request, res: Response) => {
    const body = createChannelBody.parse(req.body);
    const row = await createChannel({ organisationId: req.organisationId!, ...body });
    res.status(201).json(row);
  },
);

router.get(
  "/organisations/:orgId/integrations/channels/:channelId",
  authenticate,
  validate({ params: channelIdParams }),
  tenantContext,
  async (req: Request, res: Response) => {
    const { channelId } = channelIdParams.parse(req.params);
    const row = await getChannel(channelId, req.organisationId!);
    res.json(row);
  },
);

router.patch(
  "/organisations/:orgId/integrations/channels/:channelId",
  authenticate,
  validate({ params: channelIdParams, body: updateChannelBody }),
  tenantContext,
  async (req: Request, res: Response) => {
    const { channelId } = channelIdParams.parse(req.params);
    const updates = updateChannelBody.parse(req.body);
    const row = await updateChannel(channelId, req.organisationId!, updates);
    res.json(row);
  },
);

router.delete(
  "/organisations/:orgId/integrations/channels/:channelId",
  authenticate,
  validate({ params: channelIdParams }),
  tenantContext,
  async (req: Request, res: Response) => {
    const { channelId } = channelIdParams.parse(req.params);
    await deleteChannel(channelId, req.organisationId!);
    res.status(204).send();
  },
);

router.post(
  "/organisations/:orgId/integrations/channels/:channelId/test",
  authenticate,
  validate({ params: channelIdParams, body: testChannelBody }),
  tenantContext,
  async (req: Request, res: Response) => {
    const { channelId } = channelIdParams.parse(req.params);
    const body = testChannelBody.parse(req.body);
    const channel = await getChannel(channelId, req.organisationId!);
    const result = await dispatchToProvider(
      req.organisationId!,
      channel.provider as IntegrationProvider,
      {
        title: body.title,
        body: body.body ?? "This is a test from Orchestrix.",
        severity: "info",
        eventType: "integration.test",
      },
    );
    res.json(result);
  },
);

router.get(
  "/organisations/:orgId/integrations/installs",
  authenticate,
  validate({ params: orgParams, query: listChannelsQuery }),
  tenantContext,
  async (req: Request, res: Response) => {
    const { provider } = listChannelsQuery.parse(req.query);
    const rows = await listInstalls(req.organisationId!, provider);
    res.json({ data: rows });
  },
);

router.delete(
  "/organisations/:orgId/integrations/installs/:installId",
  authenticate,
  validate({ params: installIdParams }),
  tenantContext,
  async (req: Request, res: Response) => {
    const { installId } = installIdParams.parse(req.params);
    const row = await revokeInstall(installId, req.organisationId!);
    res.json(row);
  },
);

router.get(
  "/organisations/:orgId/integrations/deliveries",
  authenticate,
  validate({ params: orgParams }),
  tenantContext,
  async (req: Request, res: Response) => {
    const rows = await listDeliveries(req.organisationId!, 100);
    const counts = await Promise.all(
      INTEGRATION_PROVIDERS.map((p) =>
        countActiveChannelsByProvider(req.organisationId!, p).then((c) => [p, c] as const),
      ),
    );
    res.json({
      data: rows,
      summary: Object.fromEntries(counts),
    });
  },
);

// ── OAuth install flow ──────────────────────────────────────

router.get(
  "/organisations/:orgId/integrations/slack/oauth/start",
  authenticate,
  validate({ params: orgParams, query: oauthStartQuery }),
  tenantContext,
  async (req: Request, res: Response) => {
    const url = buildSlackAuthUrl(req.organisationId!, req.user?.sub);
    res.json({ url });
  },
);

router.get(
  "/organisations/:orgId/integrations/discord/oauth/start",
  authenticate,
  validate({ params: orgParams, query: oauthStartQuery }),
  tenantContext,
  async (req: Request, res: Response) => {
    const url = buildDiscordAuthUrl(req.organisationId!, req.user?.sub);
    res.json({ url });
  },
);

const oauthCallbackQuery = z.object({
  code: z.string().min(1),
  state: z.string().min(1),
});

router.get(
  "/integrations/slack/oauth/callback",
  validate({ query: oauthCallbackQuery }),
  async (req: Request, res: Response) => {
    const { code, state } = oauthCallbackQuery.parse(req.query);
    const parsed = verifyState(state);
    if (!parsed || parsed.provider !== "slack") {
      throw new ApiError(400, "VALIDATION_ERROR", "Invalid or expired OAuth state");
    }
    const install = await exchangeSlackCode(code, parsed.orgId, parsed.userId);
    res.json({ ok: true, provider: "slack", installId: install.id });
  },
);

router.get(
  "/integrations/discord/oauth/callback",
  validate({ query: oauthCallbackQuery }),
  async (req: Request, res: Response) => {
    const { code, state } = oauthCallbackQuery.parse(req.query);
    const parsed = verifyState(state);
    if (!parsed || parsed.provider !== "discord") {
      throw new ApiError(400, "VALIDATION_ERROR", "Invalid or expired OAuth state");
    }
    const install = await exchangeDiscordCode(code, parsed.orgId, parsed.userId);
    res.json({ ok: true, provider: "discord", installId: install.id });
  },
);

// ── Inbound interactions (signed, no auth) ──────────────────

const rawJson = express.raw({ type: "*/*", limit: "1mb" });

router.post(
  "/integrations/slack/events",
  rawJson,
  async (req: Request, res: Response) => {
    const buf = req.body as Buffer;
    if (!verifySlackSignature(req.headers, buf)) {
      res.status(401).json({ ok: false, error: "bad_signature" });
      return;
    }

    const contentType = req.headers["content-type"] ?? "";
    let body: Record<string, unknown>;
    try {
      if (String(contentType).includes("application/x-www-form-urlencoded")) {
        const params = new URLSearchParams(buf.toString("utf8"));
        const payload = params.get("payload");
        body = payload
          ? (JSON.parse(payload) as Record<string, unknown>)
          : Object.fromEntries(params.entries());
      } else {
        body = JSON.parse(buf.toString("utf8") || "{}") as Record<string, unknown>;
      }
    } catch {
      res.status(400).json({ ok: false, error: "invalid_body" });
      return;
    }

    if (body["type"] === "url_verification") {
      res.json({ challenge: body["challenge"] });
      return;
    }

    const parsed = parseSlackAction(body);
    if (parsed) {
      await recordInteraction({
        provider: "slack",
        kind: "action",
        action: parsed.actionId,
        externalUserId: parsed.externalUserId,
        targetType: parsed.targetType,
        targetId: parsed.targetId,
        payload: body,
      });
      res.json({
        response_type: "ephemeral",
        text: `Received ${parsed.actionId}`,
      });
      return;
    }

    const event = body["event"] as { type?: string; text?: string } | undefined;
    await recordInteraction({
      provider: "slack",
      kind: "event",
      action: event?.type,
      payload: body,
    });
    res.json({ ok: true });
  },
);

router.post(
  "/integrations/discord/interactions",
  rawJson,
  async (req: Request, res: Response) => {
    const buf = req.body as Buffer;
    if (!verifyDiscordSignature(req.headers, buf)) {
      res.status(401).json({ error: "bad_signature" });
      return;
    }
    let body: Record<string, unknown>;
    try {
      body = JSON.parse(buf.toString("utf8") || "{}") as Record<string, unknown>;
    } catch {
      res.status(400).json({ error: "invalid_body" });
      return;
    }

    // Discord PING (type 1) must be ack'd with PONG (type 1)
    if (body["type"] === 1) {
      res.json({ type: 1 });
      return;
    }

    const parsed = parseDiscordAction(body);
    if (parsed) {
      await recordInteraction({
        provider: "discord",
        kind: "action",
        action: parsed.actionId,
        externalUserId: parsed.externalUserId,
        targetType: parsed.targetType,
        targetId: parsed.targetId,
        payload: body,
      });
      res.json({
        type: 4,
        data: { content: `Received ${parsed.actionId}`, flags: 64 },
      });
      return;
    }

    if (body["type"] === 2) {
      const data = body["data"] as { name?: string } | undefined;
      await recordInteraction({
        provider: "discord",
        kind: "command",
        action: data?.name,
        payload: body,
      });
      res.json({
        type: 4,
        data: { content: `Command "${data?.name ?? "?"}" received.`, flags: 64 },
      });
      return;
    }

    logger.info({ type: body["type"] }, "[discord] unhandled interaction type");
    res.json({ type: 5 });
  },
);

export default router;
