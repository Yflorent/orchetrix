import { and, eq, isNull } from "drizzle-orm";
import {
  getDatabase,
  integrationInstalls,
  integrationChannels,
  missions,
} from "@orchestrix/db";
import { getEnv } from "../config/index.js";
import { logger } from "../utils/logger.js";
import { acknowledgeAlert } from "./alerting.js";
import { getRequest } from "./approvals.js";
import { markAsRead } from "./notifications.js";
import { type IntegrationProvider, type ParsedInteraction } from "./integrations.js";

// ── Bot API posting ────────────────────────────────────────

interface BotPostOptions {
  installId: string;
  externalChannelId: string;
  text: string;
  blocks?: Record<string, unknown>[];
  embeds?: Record<string, unknown>[];
  components?: Record<string, unknown>[];
}

async function getInstallToken(installId: string): Promise<{ token: string; provider: string } | null> {
  const db = getDatabase();
  const [install] = await db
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
  if (!install?.accessToken) return null;
  return { token: install.accessToken, provider: install.provider };
}

export async function postSlackMessage(opts: BotPostOptions): Promise<string | null> {
  const creds = await getInstallToken(opts.installId);
  if (!creds || creds.provider !== "slack") {
    throw new Error("No valid Slack install found");
  }

  const body: Record<string, unknown> = {
    channel: opts.externalChannelId,
    text: opts.text,
  };
  if (opts.blocks) body.blocks = opts.blocks;

  const res = await fetch("https://slack.com/api/chat.postMessage", {
    method: "POST",
    headers: {
      "content-type": "application/json; charset=utf-8",
      authorization: `Bearer ${creds.token}`,
    },
    body: JSON.stringify(body),
  });
  const json = (await res.json()) as { ok: boolean; ts?: string; error?: string };
  if (!json.ok) {
    throw new Error(`Slack chat.postMessage failed: ${json.error ?? "unknown"}`);
  }
  return json.ts ?? null;
}

export async function postDiscordMessage(opts: BotPostOptions): Promise<string | null> {
  const env = getEnv();
  const token = env.DISCORD_BOT_TOKEN;
  if (!token) throw new Error("DISCORD_BOT_TOKEN not configured");

  const body: Record<string, unknown> = { content: opts.text };
  if (opts.embeds) body.embeds = opts.embeds;
  if (opts.components) body.components = opts.components;

  const res = await fetch(
    `https://discord.com/api/v10/channels/${opts.externalChannelId}/messages`,
    {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bot ${token}`,
      },
      body: JSON.stringify(body),
    },
  );
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Discord message failed: HTTP ${res.status} ${text.slice(0, 200)}`);
  }
  const json = (await res.json()) as { id?: string };
  return json.id ?? null;
}

export async function postBotMessage(
  orgId: string,
  provider: IntegrationProvider,
  channelId: string,
  text: string,
  payload?: { blocks?: Record<string, unknown>[]; embeds?: Record<string, unknown>[]; components?: Record<string, unknown>[] },
): Promise<string | null> {
  const db = getDatabase();
  const [channel] = await db
    .select()
    .from(integrationChannels)
    .where(
      and(
        eq(integrationChannels.id, channelId),
        eq(integrationChannels.organisationId, orgId),
        eq(integrationChannels.enabled, true),
      ),
    )
    .limit(1);
  if (!channel) throw new Error("Channel not found or disabled");
  if (!channel.installId || !channel.externalChannelId) {
    throw new Error("Channel has no install or external channel ID for bot posting");
  }

  const opts: BotPostOptions = {
    installId: channel.installId,
    externalChannelId: channel.externalChannelId,
    text,
    ...payload,
  };

  return provider === "slack" ? postSlackMessage(opts) : postDiscordMessage(opts);
}

// ── Channel discovery ──────────────────────────────────────

export interface DiscoveredChannel {
  id: string;
  name: string;
  type: string;
  isPrivate: boolean;
  memberCount?: number;
}

export async function discoverSlackChannels(installId: string): Promise<DiscoveredChannel[]> {
  const creds = await getInstallToken(installId);
  if (!creds || creds.provider !== "slack") {
    throw new Error("No valid Slack install found");
  }

  const channels: DiscoveredChannel[] = [];
  let cursor: string | undefined;

  do {
    const params = new URLSearchParams({
      types: "public_channel,private_channel",
      exclude_archived: "true",
      limit: "200",
    });
    if (cursor) params.set("cursor", cursor);

    const res = await fetch(`https://slack.com/api/conversations.list?${params}`, {
      headers: { authorization: `Bearer ${creds.token}` },
    });
    const json = (await res.json()) as {
      ok: boolean;
      channels?: Array<{
        id: string;
        name: string;
        is_private?: boolean;
        is_channel?: boolean;
        is_group?: boolean;
        num_members?: number;
      }>;
      response_metadata?: { next_cursor?: string };
    };
    if (!json.ok) break;

    for (const ch of json.channels ?? []) {
      channels.push({
        id: ch.id,
        name: ch.name,
        type: ch.is_private ? "private" : "public",
        isPrivate: !!ch.is_private,
        memberCount: ch.num_members,
      });
    }
    cursor = json.response_metadata?.next_cursor || undefined;
  } while (cursor);

  return channels;
}

export async function discoverDiscordChannels(installId: string): Promise<DiscoveredChannel[]> {
  const env = getEnv();
  const token = env.DISCORD_BOT_TOKEN;
  if (!token) throw new Error("DISCORD_BOT_TOKEN not configured");

  const creds = await getInstallToken(installId);
  if (!creds || creds.provider !== "discord") {
    throw new Error("No valid Discord install found");
  }

  const db = getDatabase();
  const [install] = await db
    .select({ externalId: integrationInstalls.externalId })
    .from(integrationInstalls)
    .where(eq(integrationInstalls.id, installId))
    .limit(1);
  if (!install) throw new Error("Install not found");

  const res = await fetch(
    `https://discord.com/api/v10/guilds/${install.externalId}/channels`,
    {
      headers: { authorization: `Bot ${token}` },
    },
  );
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Discord channels fetch failed: HTTP ${res.status} ${text.slice(0, 200)}`);
  }

  const raw = (await res.json()) as Array<{
    id: string;
    name: string;
    type: number;
    permission_overwrites?: unknown[];
  }>;

  const textTypes = new Set([0, 5, 15]);
  return raw
    .filter((ch) => textTypes.has(ch.type))
    .map((ch) => ({
      id: ch.id,
      name: ch.name,
      type: ch.type === 5 ? "announcement" : ch.type === 15 ? "forum" : "text",
      isPrivate: false,
    }));
}

export async function discoverChannels(
  installId: string,
  provider: IntegrationProvider,
): Promise<DiscoveredChannel[]> {
  return provider === "slack"
    ? discoverSlackChannels(installId)
    : discoverDiscordChannels(installId);
}

// ── Interactive action handlers ────────────────────────────

interface ActionResult {
  text: string;
  success: boolean;
}

export async function handleInteractiveAction(
  parsed: ParsedInteraction,
  orgId?: string,
): Promise<ActionResult> {
  const { actionId, targetType, targetId } = parsed;

  try {
    switch (actionId) {
      case "approve":
        return await handleApproveAction(orgId, targetType, targetId);
      case "reject":
        return await handleRejectAction(orgId, targetType, targetId);
      case "acknowledge":
        return await handleAcknowledgeAction(orgId, targetType, targetId);
      case "view":
        return handleViewAction(targetType, targetId);
      case "mark_read":
        return await handleMarkReadAction(orgId, targetId);
      default:
        return { text: `Unknown action: ${actionId}`, success: false };
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    logger.warn({ actionId, targetType, targetId, err: msg }, "interactive action failed");
    return { text: `Action failed: ${msg}`, success: false };
  }
}

async function handleApproveAction(
  orgId: string | undefined,
  targetType: string | undefined,
  targetId: string | undefined,
): Promise<ActionResult> {
  if (targetType !== "approval" || !targetId || !orgId) {
    return { text: "Invalid approval target", success: false };
  }
  const result = await getRequest(orgId, targetId);
  if (!result) return { text: "Approval request not found", success: false };
  if (result.request.status !== "pending") {
    return { text: `Request already ${result.request.status}`, success: false };
  }
  return { text: `Approval request noted. Please approve via the Orchestrix dashboard for security.`, success: true };
}

async function handleRejectAction(
  orgId: string | undefined,
  targetType: string | undefined,
  targetId: string | undefined,
): Promise<ActionResult> {
  if (targetType !== "approval" || !targetId || !orgId) {
    return { text: "Invalid rejection target", success: false };
  }
  const result = await getRequest(orgId, targetId);
  if (!result) return { text: "Approval request not found", success: false };
  if (result.request.status !== "pending") {
    return { text: `Request already ${result.request.status}`, success: false };
  }
  return { text: `Rejection noted. Please confirm via the Orchestrix dashboard for security.`, success: true };
}

async function handleAcknowledgeAction(
  orgId: string | undefined,
  targetType: string | undefined,
  targetId: string | undefined,
): Promise<ActionResult> {
  if (!targetId || !orgId) {
    return { text: "Missing target for acknowledgement", success: false };
  }
  if (targetType === "alert") {
    await acknowledgeAlert(targetId, orgId, "system");
    return { text: "Alert acknowledged successfully.", success: true };
  }
  return { text: `Cannot acknowledge ${targetType ?? "unknown"} target`, success: false };
}

function handleViewAction(
  targetType: string | undefined,
  targetId: string | undefined,
): ActionResult {
  if (!targetType || !targetId) {
    return { text: "Missing target for view action", success: false };
  }
  const env = getEnv();
  const base = env.APP_BASE_URL.replace(/\/api$/, "").replace(/:\d+$/, ":3000");
  const paths: Record<string, string> = {
    mission: `/missions/${targetId}`,
    approval: `/approvals/${targetId}`,
    pulse: `/pulses/${targetId}`,
    alert: `/alerts/${targetId}`,
  };
  const path = paths[targetType] ?? `/${targetType}s/${targetId}`;
  return { text: `View in Orchestrix: ${base}${path}`, success: true };
}

async function handleMarkReadAction(
  orgId: string | undefined,
  targetId: string | undefined,
): Promise<ActionResult> {
  if (!orgId || !targetId) {
    return { text: "Missing notification target", success: false };
  }
  try {
    await markAsRead(targetId, orgId, "system");
    return { text: "Notification marked as read.", success: true };
  } catch {
    return { text: "Could not mark notification as read.", success: false };
  }
}

// ── Slash command handlers ─────────────────────────────────

interface SlashCommandResult {
  text: string;
  responseType?: "ephemeral" | "in_channel";
}

export async function handleSlashCommand(
  _provider: IntegrationProvider,
  command: string,
  args: string,
  orgId?: string,
): Promise<SlashCommandResult> {
  const cmd = command.replace(/^\//, "").toLowerCase();

  switch (cmd) {
    case "orchestrix":
    case "orch":
      return handleOrcheCommand(args, orgId);
    default:
      return { text: `Unknown command: /${cmd}. Try \`/orchestrix help\`.`, responseType: "ephemeral" };
  }
}

async function handleOrcheCommand(args: string, orgId?: string): Promise<SlashCommandResult> {
  const parts = args.trim().split(/\s+/);
  const subcommand = (parts[0] ?? "help").toLowerCase();

  switch (subcommand) {
    case "help":
      return {
        text: [
          "*Orchestrix Bot Commands*",
          "`/orchestrix status` - View system status summary",
          "`/orchestrix missions` - List active missions",
          "`/orchestrix alerts` - View recent alerts",
          "`/orchestrix help` - Show this help message",
        ].join("\n"),
        responseType: "ephemeral",
      };

    case "status":
      return await getStatusSummary(orgId);

    case "missions":
      return await getMissionsSummary(orgId);

    case "alerts":
      return { text: "View alerts in the Orchestrix dashboard.", responseType: "ephemeral" };

    default:
      return { text: `Unknown subcommand: \`${subcommand}\`. Try \`/orchestrix help\`.`, responseType: "ephemeral" };
  }
}

async function getStatusSummary(orgId?: string): Promise<SlashCommandResult> {
  if (!orgId) {
    return { text: "Organisation context not available.", responseType: "ephemeral" };
  }
  const db = getDatabase();
  const statusCounts = await db
    .select({
      status: missions.status,
      count: missions.id,
    })
    .from(missions)
    .where(eq(missions.organisationId, orgId));

  const counts: Record<string, number> = {};
  for (const row of statusCounts) {
    counts[row.status] = (counts[row.status] ?? 0) + 1;
  }

  const lines = [
    "*Orchestrix Status*",
    `Active missions: ${counts["active"] ?? 0}`,
    `Pending missions: ${counts["pending"] ?? 0}`,
    `Completed missions: ${counts["completed"] ?? 0}`,
  ];
  return { text: lines.join("\n"), responseType: "ephemeral" };
}

async function getMissionsSummary(orgId?: string): Promise<SlashCommandResult> {
  if (!orgId) {
    return { text: "Organisation context not available.", responseType: "ephemeral" };
  }
  const db = getDatabase();
  const active = await db
    .select({ id: missions.id, title: missions.title, status: missions.status })
    .from(missions)
    .where(
      and(
        eq(missions.organisationId, orgId),
        eq(missions.status, "active"),
      ),
    )
    .limit(10);

  if (active.length === 0) {
    return { text: "No active missions.", responseType: "ephemeral" };
  }

  const lines = ["*Active Missions*", ...active.map((m) => `• ${m.title}`)];
  return { text: lines.join("\n"), responseType: "ephemeral" };
}
