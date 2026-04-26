import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { authenticate } from "../../middleware/auth.js";
import { resolveDefaultOrgId, tenantContext } from "../../middleware/tenant.js";
import { validate } from "../../middleware/validation.js";
import { auditWrite } from "../../middleware/audit-write.js";
import {
  CHANNELS,
  archiveNotification,
  createRoutingRule,
  deleteRoutingRule,
  emitEvent,
  getRoutingRule,
  getUnreadCount,
  listEvents,
  listNotifications,
  listPreferences,
  listRoutingRules,
  markAllAsRead,
  markAsRead,
  markAsUnread,
  updateRoutingRule,
  upsertPreference,
  type Channel,
} from "../../services/notifications.js";

const router = Router();

router.param("orgId", resolveDefaultOrgId);

const orgParams = z.object({ orgId: z.string().uuid() });
const ruleIdParams = z.object({ orgId: z.string().uuid(), ruleId: z.string().uuid() });
const notifIdParams = z.object({ orgId: z.string().uuid(), notificationId: z.string().uuid() });

const channelEnum = z.enum(CHANNELS as [Channel, ...Channel[]]);
const severityEnum = z.enum(["info", "warning", "critical"]);

const emitBody = z.object({
  eventType: z.string().min(1).max(100),
  severity: severityEnum.default("info"),
  source: z.string().max(100).optional(),
  payload: z.record(z.string(), z.unknown()).default({}),
  title: z.string().max(500).optional(),
  body: z.string().optional(),
  recipientUserIds: z.array(z.string().uuid()).optional(),
  recipientAgentIds: z.array(z.string().uuid()).optional(),
});

const listEventsQuery = z.object({
  eventType: z.string().max(100).optional(),
  severity: severityEnum.optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(200).default(50),
});

const createRuleBody = z.object({
  eventType: z.string().min(1).max(100),
  name: z.string().min(1).max(255),
  description: z.string().optional(),
  channels: z.array(channelEnum).min(1),
  conditions: z.record(z.string(), z.unknown()).optional(),
  recipients: z.record(z.string(), z.unknown()).optional(),
  enabled: z.boolean().default(true),
  priority: z.enum(["low", "medium", "high", "critical"]).default("medium"),
});

const updateRuleBody = z.object({
  eventType: z.string().min(1).max(100).optional(),
  name: z.string().min(1).max(255).optional(),
  description: z.string().optional(),
  channels: z.array(channelEnum).min(1).optional(),
  conditions: z.record(z.string(), z.unknown()).optional(),
  recipients: z.record(z.string(), z.unknown()).optional(),
  enabled: z.boolean().optional(),
  priority: z.enum(["low", "medium", "high", "critical"]).optional(),
});

const listRulesQuery = z.object({
  eventType: z.string().max(100).optional(),
});

const listNotificationsQuery = z.object({
  userId: z.string().uuid().optional(),
  agentId: z.string().uuid().optional(),
  type: z.string().max(100).optional(),
  unreadOnly: z.enum(["true", "false"]).transform((v) => v === "true").optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(200).default(50),
});

const preferenceBody = z.object({
  channel: channelEnum,
  eventType: z.string().min(1).max(100),
  enabled: z.boolean(),
});

router.use(authenticate);

// ── Events ─────────────────────────────────────────────────

router.post(
  "/organisations/:orgId/notifications/events",
  validate({ params: orgParams, body: emitBody }),
  tenantContext,
  auditWrite("notification_event"),
  async (req: Request, res: Response) => {
    const result = await emitEvent({
      organisationId: req.organisationId!,
      ...req.body,
    });
    res.status(201).json(result);
  },
);

router.get(
  "/organisations/:orgId/notifications/events",
  validate({ params: orgParams, query: listEventsQuery }),
  tenantContext,
  async (req: Request, res: Response) => {
    const filters = listEventsQuery.parse(req.query);
    const result = await listEvents({ ...filters, organisationId: req.organisationId! });
    res.json(result);
  },
);

// ── Routing rules CRUD ─────────────────────────────────────

router.post(
  "/organisations/:orgId/notifications/rules",
  validate({ params: orgParams, body: createRuleBody }),
  tenantContext,
  auditWrite("notification_rule"),
  async (req: Request, res: Response) => {
    const rule = await createRoutingRule({
      organisationId: req.organisationId!,
      ...req.body,
    });
    res.status(201).json(rule);
  },
);

router.get(
  "/organisations/:orgId/notifications/rules",
  validate({ params: orgParams, query: listRulesQuery }),
  tenantContext,
  async (req: Request, res: Response) => {
    const { eventType } = listRulesQuery.parse(req.query);
    const rules = await listRoutingRules(req.organisationId!, eventType);
    res.json({ data: rules });
  },
);

router.get(
  "/organisations/:orgId/notifications/rules/:ruleId",
  validate({ params: ruleIdParams }),
  tenantContext,
  async (req: Request, res: Response) => {
    const { ruleId } = ruleIdParams.parse(req.params);
    const rule = await getRoutingRule(ruleId, req.organisationId!);
    res.json(rule);
  },
);

router.patch(
  "/organisations/:orgId/notifications/rules/:ruleId",
  validate({ params: ruleIdParams, body: updateRuleBody }),
  tenantContext,
  auditWrite("notification_rule"),
  async (req: Request, res: Response) => {
    const { ruleId } = ruleIdParams.parse(req.params);
    const rule = await updateRoutingRule(ruleId, req.organisationId!, req.body);
    res.json(rule);
  },
);

router.delete(
  "/organisations/:orgId/notifications/rules/:ruleId",
  validate({ params: ruleIdParams }),
  tenantContext,
  auditWrite("notification_rule"),
  async (req: Request, res: Response) => {
    const { ruleId } = ruleIdParams.parse(req.params);
    await deleteRoutingRule(ruleId, req.organisationId!);
    res.status(204).end();
  },
);

// ── Preferences ────────────────────────────────────────────

router.get(
  "/organisations/:orgId/notifications/preferences",
  validate({ params: orgParams }),
  tenantContext,
  async (req: Request, res: Response) => {
    const prefs = await listPreferences(req.user!.sub, req.organisationId!);
    res.json({ data: prefs });
  },
);

router.put(
  "/organisations/:orgId/notifications/preferences",
  validate({ params: orgParams, body: preferenceBody }),
  tenantContext,
  auditWrite("notification_preference", "upsert"),
  async (req: Request, res: Response) => {
    const pref = await upsertPreference({
      userId: req.user!.sub,
      organisationId: req.organisationId!,
      ...req.body,
    });
    res.json(pref);
  },
);

// ── Delivered notifications ────────────────────────────────

router.get(
  "/organisations/:orgId/notifications",
  validate({ params: orgParams, query: listNotificationsQuery }),
  tenantContext,
  async (req: Request, res: Response) => {
    const filters = listNotificationsQuery.parse(req.query);
    const result = await listNotifications({
      organisationId: req.organisationId!,
      userId: filters.userId ?? req.user!.sub,
      agentId: filters.agentId,
      type: filters.type,
      unreadOnly: filters.unreadOnly,
      page: filters.page,
      limit: filters.limit,
    });
    res.json(result);
  },
);

router.get(
  "/organisations/:orgId/notifications/unread-count",
  validate({ params: orgParams }),
  tenantContext,
  async (req: Request, res: Response) => {
    const result = await getUnreadCount(req.organisationId!, req.user!.sub);
    res.json(result);
  },
);

router.post(
  "/organisations/:orgId/notifications/:notificationId/read",
  validate({ params: notifIdParams }),
  tenantContext,
  auditWrite("notification", "read"),
  async (req: Request, res: Response) => {
    const { notificationId } = notifIdParams.parse(req.params);
    const row = await markAsRead(notificationId, req.organisationId!, req.user!.sub);
    res.json(row);
  },
);

router.post(
  "/organisations/:orgId/notifications/read-all",
  validate({ params: orgParams }),
  tenantContext,
  auditWrite("notification", "read_all"),
  async (req: Request, res: Response) => {
    const result = await markAllAsRead(req.organisationId!, req.user!.sub);
    res.json(result);
  },
);

router.post(
  "/organisations/:orgId/notifications/:notificationId/unread",
  validate({ params: notifIdParams }),
  tenantContext,
  auditWrite("notification", "unread"),
  async (req: Request, res: Response) => {
    const { notificationId } = notifIdParams.parse(req.params);
    const row = await markAsUnread(notificationId, req.organisationId!, req.user!.sub);
    res.json(row);
  },
);

router.post(
  "/organisations/:orgId/notifications/:notificationId/archive",
  validate({ params: notifIdParams }),
  tenantContext,
  auditWrite("notification", "archive"),
  async (req: Request, res: Response) => {
    const { notificationId } = notifIdParams.parse(req.params);
    const row = await archiveNotification(notificationId, req.organisationId!, req.user!.sub);
    res.json(row);
  },
);

export default router;
