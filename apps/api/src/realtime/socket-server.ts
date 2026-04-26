import type { Server as HttpServer } from "node:http";
import { Server as IoServer, type Socket } from "socket.io";
import jwt from "jsonwebtoken";
import { getEnv } from "../config/index.js";
import { logger } from "../utils/logger.js";
import type { JwtPayload } from "../middleware/auth.js";
import { initCollabNamespace } from "./collab-namespace.js";
import { initMeshNamespace } from "./mesh-namespace.js";

interface SocketData {
  userId: string;
  organisationId?: string;
  role?: string;
}

let io: IoServer<ClientToServerEvents, ServerToClientEvents, object, SocketData> | null = null;

export interface NotificationPayload {
  id: string;
  organisationId: string;
  recipientUserId: string | null;
  recipientAgentId: string | null;
  type: string;
  title: string;
  body: string | null;
  data: unknown;
  createdAt: string;
  readAt: string | null;
}

export interface CommentEventPayload {
  missionId: string;
  commentId: string;
  actorUserId: string;
}

export interface CommentNewPayload extends CommentEventPayload {
  body: string;
  parentId: string | null;
  authorName: string;
}

export interface CommentUpdatePayload extends CommentEventPayload {
  body: string;
}

export interface CommentReactionPayload extends CommentEventPayload {
  emoji: string;
  action: "add" | "remove";
}

export interface BudgetUpdatePayload {
  orgId: string;
  spentCents: number;
  monthlyCents: number;
  percentUsed: number;
  period: string;
}

export interface BudgetAlertPayload {
  orgId: string;
  level: "warning" | "critical";
  percentUsed: number;
  message: string;
  agentId?: string;
  agentName?: string;
}

export interface PulseUpdatePayload {
  pulseId: string;
  agentId: string;
  organisationId: string;
  missionId: string | null;
  status: string;
  finishedAt: string | null;
}

export interface MissionUpdatePayload {
  missionId: string;
  organisationId: string;
  status?: string;
  assigneeAgentId?: string | null;
}

export interface AgentUpdatePayload {
  agentId: string;
  organisationId: string;
  status: string;
  lastPulseAt?: string | null;
}

export interface PulseLogChunkPayload {
  pulseId: string;
  stream: "stdout" | "stderr";
  chunk: string;
  at: string;
}

export interface ServerToClientEvents {
  "notification:new": (payload: NotificationPayload) => void;
  "notification:read": (payload: { id: string; readAt: string }) => void;
  "notification:unread": (payload: { id: string }) => void;
  "notification:archived": (payload: { id: string; archivedAt: string }) => void;
  "notification:all_read": (payload: { readAt: string }) => void;
  "notification:unread_count": (payload: { count: number }) => void;
  "comment:new": (payload: CommentNewPayload) => void;
  "comment:update": (payload: CommentUpdatePayload) => void;
  "comment:delete": (payload: CommentEventPayload) => void;
  "comment:reaction": (payload: CommentReactionPayload) => void;
  "budget:updated": (payload: BudgetUpdatePayload) => void;
  "budget:alert": (payload: BudgetAlertPayload) => void;
  "pulse:updated": (payload: PulseUpdatePayload) => void;
  "pulse:log:chunk": (payload: PulseLogChunkPayload) => void;
  "mission:updated": (payload: MissionUpdatePayload) => void;
  "agent:updated": (payload: AgentUpdatePayload) => void;
}

export interface ClientToServerEvents {
  "notification:ack": (id: string) => void;
  "mission:join": (missionId: string) => void;
  "mission:leave": (missionId: string) => void;
}

function userRoom(userId: string): string {
  return `user:${userId}`;
}

function orgRoom(orgId: string): string {
  return `org:${orgId}`;
}

function missionRoom(missionId: string): string {
  return `mission:${missionId}`;
}

function authenticateSocket(socket: Socket, next: (err?: Error) => void): void {
  const env = getEnv();
  const token =
    (socket.handshake.auth as { token?: string } | undefined)?.token ??
    (typeof socket.handshake.headers.authorization === "string" &&
    socket.handshake.headers.authorization.startsWith("Bearer ")
      ? socket.handshake.headers.authorization.slice(7)
      : undefined);

  if (!token) {
    next(new Error("AUTH_MISSING_TOKEN"));
    return;
  }

  try {
    const payload = jwt.verify(token, env.JWT_SECRET) as JwtPayload;
    const data = socket.data as SocketData;
    data.userId = payload.sub;
    data.organisationId = payload.organisationId;
    data.role = payload.role;
    next();
  } catch (err) {
    logger.warn({ err }, "Socket auth failed");
    next(new Error("AUTH_INVALID_TOKEN"));
  }
}

export function initSocketServer(httpServer: HttpServer): IoServer {
  if (io) return io;

  const env = getEnv();
  io = new IoServer<ClientToServerEvents, ServerToClientEvents, object, SocketData>(
    httpServer,
    {
      path: "/ws",
      cors: {
        origin: env.CORS_ORIGINS.split(",").map((o) => o.trim()),
        credentials: true,
      },
      serveClient: false,
      // Replay missed events for short disconnects (tab switch, flaky wifi).
      // skipMiddlewares so the auth handshake isn't re-run for a session
      // that was already authenticated.
      connectionStateRecovery: {
        maxDisconnectionDuration: 2 * 60 * 1000,
        skipMiddlewares: true,
      },
    },
  );

  io.use(authenticateSocket);

  const collabNsp = io.of("/collab");
  collabNsp.use(authenticateSocket);
  initCollabNamespace(io);

  const meshNsp = io.of("/mesh");
  meshNsp.use(authenticateSocket);
  initMeshNamespace(io);

  io.on("connection", (socket) => {
    const { userId, organisationId } = socket.data;
    socket.join(userRoom(userId));
    if (organisationId) socket.join(orgRoom(organisationId));

    logger.debug({ userId, organisationId, socketId: socket.id }, "Socket connected");

    socket.on("mission:join", (mid: string) => {
      socket.join(missionRoom(mid));
    });

    socket.on("mission:leave", (mid: string) => {
      socket.leave(missionRoom(mid));
    });

    socket.on("disconnect", (reason) => {
      logger.debug({ userId, socketId: socket.id, reason }, "Socket disconnected");
    });
  });

  return io;
}

export function getSocketServer(): IoServer | null {
  return io;
}

export function emitToUser(userId: string, notification: NotificationPayload): void {
  if (!io) return;
  io.to(userRoom(userId)).emit("notification:new", notification);
}

export function emitToOrganisation(orgId: string, notification: NotificationPayload): void {
  if (!io) return;
  io.to(orgRoom(orgId)).emit("notification:new", notification);
}

export function emitReadToUser(userId: string, id: string): void {
  if (!io) return;
  io.to(userRoom(userId)).emit("notification:read", { id, readAt: new Date().toISOString() });
}

export function emitUnreadToUser(userId: string, id: string): void {
  if (!io) return;
  io.to(userRoom(userId)).emit("notification:unread", { id });
}

export function emitArchivedToUser(userId: string, id: string): void {
  if (!io) return;
  io.to(userRoom(userId)).emit("notification:archived", { id, archivedAt: new Date().toISOString() });
}

export function emitAllReadToUser(userId: string): void {
  if (!io) return;
  io.to(userRoom(userId)).emit("notification:all_read", { readAt: new Date().toISOString() });
}

export function emitUnreadCountToUser(userId: string, count: number): void {
  if (!io) return;
  io.to(userRoom(userId)).emit("notification:unread_count", { count });
}

export function emitCommentNew(missionId: string, payload: CommentNewPayload): void {
  if (!io) return;
  io.to(missionRoom(missionId)).emit("comment:new", payload);
}

export function emitCommentUpdate(missionId: string, payload: CommentUpdatePayload): void {
  if (!io) return;
  io.to(missionRoom(missionId)).emit("comment:update", payload);
}

export function emitCommentDelete(missionId: string, payload: CommentEventPayload): void {
  if (!io) return;
  io.to(missionRoom(missionId)).emit("comment:delete", payload);
}

export function emitCommentReaction(missionId: string, payload: CommentReactionPayload): void {
  if (!io) return;
  io.to(missionRoom(missionId)).emit("comment:reaction", payload);
}

export function emitBudgetUpdate(orgId: string, payload: BudgetUpdatePayload): void {
  if (!io) return;
  io.to(orgRoom(orgId)).emit("budget:updated", payload);
}

export function emitBudgetAlert(orgId: string, payload: BudgetAlertPayload): void {
  if (!io) return;
  io.to(orgRoom(orgId)).emit("budget:alert", payload);
}

export function emitPulseUpdate(orgId: string, payload: PulseUpdatePayload): void {
  if (!io) return;
  io.to(orgRoom(orgId)).emit("pulse:updated", payload);
}

export function emitMissionUpdate(orgId: string, payload: MissionUpdatePayload): void {
  if (!io) return;
  io.to(orgRoom(orgId)).emit("mission:updated", payload);
  if (payload.missionId) {
    io.to(missionRoom(payload.missionId)).emit("mission:updated", payload);
  }
}

export function emitAgentUpdate(orgId: string, payload: AgentUpdatePayload): void {
  if (!io) return;
  io.to(orgRoom(orgId)).emit("agent:updated", payload);
}

export function emitPulseLogChunk(orgId: string, payload: PulseLogChunkPayload): void {
  if (!io) return;
  io.to(orgRoom(orgId)).emit("pulse:log:chunk", payload);
}

export async function closeSocketServer(): Promise<void> {
  if (!io) return;
  await io.close();
  io = null;
}
