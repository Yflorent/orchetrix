import { eq, and, inArray, or, ilike } from "drizzle-orm";
import {
  getDatabase,
  missionCommentMentions,
  missions,
  users,
  agents,
  notifications,
  organisationMembers,
} from "@orchestrix/db";

export interface ParsedMention {
  raw: string;
  handle: string;
}

const MENTION_REGEX = /@([a-zA-Z0-9][a-zA-Z0-9._-]{0,63})/g;

export function extractMentions(body: string): ParsedMention[] {
  const seen = new Set<string>();
  const out: ParsedMention[] = [];
  for (const m of body.matchAll(MENTION_REGEX)) {
    const handle = m[1]!.toLowerCase();
    if (seen.has(handle)) continue;
    seen.add(handle);
    out.push({ raw: m[0], handle });
  }
  return out;
}

function normalizeHandle(s: string | null | undefined): string {
  return (s ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
}

export interface ResolvedMention {
  handle: string;
  userId?: string;
  agentId?: string;
}

export async function resolveMentions(
  organisationId: string,
  handles: string[],
): Promise<ResolvedMention[]> {
  if (handles.length === 0) return [];
  const db = getDatabase();

  const lowered = handles.map((h) => h.toLowerCase());

  const agentRows = await db
    .select({ id: agents.id, name: agents.name })
    .from(agents)
    .where(eq(agents.organisationId, organisationId));

  const memberRows = await db
    .select({
      userId: organisationMembers.userId,
      email: users.email,
      name: users.name,
    })
    .from(organisationMembers)
    .innerJoin(users, eq(organisationMembers.userId, users.id))
    .where(eq(organisationMembers.organisationId, organisationId));

  const resolved: ResolvedMention[] = [];
  for (const handle of lowered) {
    const agent = agentRows.find(
      (a) => normalizeHandle(a.name) === handle.replace(/[^a-z0-9]/g, ""),
    );
    if (agent) {
      resolved.push({ handle, agentId: agent.id });
      continue;
    }
    const member = memberRows.find((u) => {
      const emailHandle = (u.email ?? "").split("@")[0] ?? "";
      return (
        normalizeHandle(emailHandle) === handle.replace(/[^a-z0-9]/g, "") ||
        normalizeHandle(u.name) === handle.replace(/[^a-z0-9]/g, "")
      );
    });
    if (member) {
      resolved.push({ handle, userId: member.userId });
    }
  }
  return resolved;
}

export async function persistMentions(
  commentId: string,
  mentions: ResolvedMention[],
): Promise<void> {
  if (mentions.length === 0) return;
  const db = getDatabase();
  await db.insert(missionCommentMentions).values(
    mentions.map((m) => ({
      commentId,
      mentionedUserId: m.userId ?? null,
      mentionedAgentId: m.agentId ?? null,
    })),
  );
}

export async function replaceMentions(
  commentId: string,
  mentions: ResolvedMention[],
): Promise<void> {
  const db = getDatabase();
  await db.delete(missionCommentMentions).where(eq(missionCommentMentions.commentId, commentId));
  await persistMentions(commentId, mentions);
}

export async function notifyMentions(params: {
  organisationId: string;
  missionId: string;
  commentId: string;
  commentBody: string;
  actorName: string;
  mentions: ResolvedMention[];
}): Promise<void> {
  const { organisationId, missionId, commentId, commentBody, actorName, mentions } = params;
  if (mentions.length === 0) return;
  const db = getDatabase();

  const [mission] = await db
    .select({ identifier: missions.identifier, title: missions.title })
    .from(missions)
    .where(eq(missions.id, missionId))
    .limit(1);
  const missionLabel = mission ? `${mission.identifier} - ${mission.title}` : "une mission";

  const snippet = commentBody.slice(0, 240);

  const rows = mentions.map((m) => ({
    organisationId,
    recipientUserId: m.userId ?? null,
    recipientAgentId: m.agentId ?? null,
    type: "comment_mention",
    title: `${actorName} vous a mentionne dans ${missionLabel}`,
    body: snippet,
    data: { missionId, commentId },
  }));

  if (rows.length > 0) {
    await db.insert(notifications).values(rows);
  }
}

export interface MentionableCandidate {
  kind: "user" | "agent";
  id: string;
  name: string;
  handle: string;
  icon?: string | null;
  title?: string | null;
}

export async function searchMentionables(
  organisationId: string,
  query: string,
  limit = 10,
): Promise<MentionableCandidate[]> {
  const db = getDatabase();
  const q = query.trim();

  const agentsQ = q
    ? db
        .select({
          id: agents.id,
          name: agents.name,
          icon: agents.icon,
          title: agents.title,
        })
        .from(agents)
        .where(
          and(
            eq(agents.organisationId, organisationId),
            ilike(agents.name, `%${q}%`),
          ),
        )
        .limit(limit)
    : db
        .select({
          id: agents.id,
          name: agents.name,
          icon: agents.icon,
          title: agents.title,
        })
        .from(agents)
        .where(eq(agents.organisationId, organisationId))
        .limit(limit);

  const usersQ = q
    ? db
        .select({
          id: users.id,
          name: users.name,
          email: users.email,
          avatarUrl: users.avatarUrl,
        })
        .from(organisationMembers)
        .innerJoin(users, eq(organisationMembers.userId, users.id))
        .where(
          and(
            eq(organisationMembers.organisationId, organisationId),
            or(ilike(users.name, `%${q}%`), ilike(users.email, `%${q}%`)),
          ),
        )
        .limit(limit)
    : db
        .select({
          id: users.id,
          name: users.name,
          email: users.email,
          avatarUrl: users.avatarUrl,
        })
        .from(organisationMembers)
        .innerJoin(users, eq(organisationMembers.userId, users.id))
        .where(eq(organisationMembers.organisationId, organisationId))
        .limit(limit);

  const [agentList, userList] = await Promise.all([agentsQ, usersQ]);

  const out: MentionableCandidate[] = [];
  for (const a of agentList) {
    out.push({
      kind: "agent",
      id: a.id,
      name: a.name,
      handle: normalizeHandle(a.name) || a.name.toLowerCase(),
      icon: a.icon,
      title: a.title,
    });
  }
  for (const u of userList) {
    const handle = (u.email ?? "").split("@")[0] ?? normalizeHandle(u.name);
    out.push({
      kind: "user",
      id: u.id,
      name: u.name,
      handle: handle.toLowerCase(),
      icon: u.avatarUrl,
    });
  }
  return out.slice(0, limit);
}

export async function getAuthorName(userId: string): Promise<string> {
  const db = getDatabase();
  const [u] = await db
    .select({ name: users.name })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  return u?.name ?? "Utilisateur";
}

export async function getCommentAuthorNames(
  userIds: string[],
  agentIds: string[],
): Promise<{
  users: Map<string, string>;
  agents: Map<string, { name: string; icon: string | null }>;
}> {
  const db = getDatabase();
  const userMap = new Map<string, string>();
  const agentMap = new Map<string, { name: string; icon: string | null }>();

  if (userIds.length > 0) {
    const rows = await db
      .select({ id: users.id, name: users.name })
      .from(users)
      .where(inArray(users.id, userIds));
    for (const r of rows) userMap.set(r.id, r.name);
  }

  if (agentIds.length > 0) {
    const rows = await db
      .select({ id: agents.id, name: agents.name, icon: agents.icon })
      .from(agents)
      .where(inArray(agents.id, agentIds));
    for (const r of rows) agentMap.set(r.id, { name: r.name, icon: r.icon });
  }

  return { users: userMap, agents: agentMap };
}
