import type { Server as IoServer, Namespace, Socket } from "socket.io";
import { logger } from "../utils/logger.js";
import { isConversationParticipant, sendMessage } from "../services/mesh.js";
import type { MeshMessagePayload, MeshMessageType, MeshCitation } from "@orchestrix/shared";

interface MeshSocketData {
  userId: string;
  organisationId?: string;
  role?: string;
}

interface MeshSendPayload {
  conversationId: string;
  messageType: MeshMessageType;
  body: string;
  citations?: MeshCitation[];
  parentId?: string | null;
}

function conversationRoom(id: string): string {
  return `conversation:${id}`;
}

function orgMeshRoom(orgId: string): string {
  return `org:${orgId}:mesh`;
}

let meshNamespace: Namespace | null = null;

export function initMeshNamespace(io: IoServer): void {
  const nsp = io.of("/mesh");
  meshNamespace = nsp;

  nsp.use((socket, next) => {
    const data = socket.data as MeshSocketData;
    if (!data.userId) {
      next(new Error("AUTH_REQUIRED"));
      return;
    }
    next();
  });

  nsp.on("connection", (socket: Socket) => {
    const data = socket.data as MeshSocketData;
    const { userId, organisationId } = data;

    logger.debug({ userId, socketId: socket.id }, "Mesh socket connected");

    if (organisationId) {
      socket.join(orgMeshRoom(organisationId));
    }

    socket.on("mesh:join", (payload: { conversationId: string }) => {
      socket.join(conversationRoom(payload.conversationId));
      logger.debug({ userId, conversationId: payload.conversationId }, "Joined mesh conversation");
    });

    socket.on("mesh:leave", (payload: { conversationId: string }) => {
      socket.leave(conversationRoom(payload.conversationId));
      logger.debug({ userId, conversationId: payload.conversationId }, "Left mesh conversation");
    });

    socket.on("mesh:typing", (payload: { conversationId: string; isTyping: boolean }) => {
      socket.to(conversationRoom(payload.conversationId)).emit("mesh:typing", {
        conversationId: payload.conversationId,
        userId,
        isTyping: payload.isTyping,
      });
    });

    socket.on("mesh:send", async (payload: MeshSendPayload) => {
      try {
        // Socket auth proves *who* the user is, not *where* they can post.
        // Without this check anyone who guesses a conversation UUID could
        // inject messages into it.
        const allowed = await isConversationParticipant(
          payload.conversationId,
          userId,
        );
        if (!allowed) {
          logger.warn(
            { userId, conversationId: payload.conversationId },
            "mesh:send rejected — user is not a participant",
          );
          socket.emit("mesh:error", {
            message: "You are not a participant of this conversation",
            code: "NOT_PARTICIPANT",
          });
          return;
        }

        const message = await sendMessage({
          conversationId: payload.conversationId,
          authorUserId: userId,
          messageType: payload.messageType,
          body: payload.body,
          citations: payload.citations,
          parentId: payload.parentId,
        });

        const meshPayload: MeshMessagePayload = {
          id: message.id,
          conversationId: message.conversationId,
          messageType: message.messageType as MeshMessageType,
          authorAgentId: message.authorAgentId,
          authorUserId: message.authorUserId,
          authorName: "User",
          authorKind: "human",
          body: message.body,
          citations: (message.citations ?? []) as MeshCitation[],
          parentId: message.parentId,
          metadata: (message.metadata ?? {}) as Record<string, unknown>,
          createdAt: message.createdAt,
        };

        nsp.to(conversationRoom(payload.conversationId)).emit("mesh:message", meshPayload);
      } catch (err) {
        logger.error({ err, userId }, "Failed to send mesh message");
        socket.emit("mesh:error", { message: "Failed to send message" });
      }
    });

    socket.on("disconnect", (reason) => {
      logger.debug({ userId, socketId: socket.id, reason }, "Mesh socket disconnected");
    });
  });
}

export function emitMeshMessage(conversationId: string, payload: MeshMessagePayload): void {
  if (!meshNamespace) return;
  meshNamespace.to(conversationRoom(conversationId)).emit("mesh:message", payload);
}

export function emitMeshParticipantJoin(
  conversationId: string,
  participant: { id: string; agentId?: string | null; userId?: string | null; role: string },
): void {
  if (!meshNamespace) return;
  meshNamespace.to(conversationRoom(conversationId)).emit("mesh:participant:join", {
    conversationId,
    participant,
  });
}

export function emitMeshParticipantLeave(conversationId: string, participantId: string, leftAt: string): void {
  if (!meshNamespace) return;
  meshNamespace.to(conversationRoom(conversationId)).emit("mesh:participant:leave", {
    conversationId,
    participantId,
    leftAt,
  });
}

export function emitMeshConversationStatus(conversationId: string, status: string): void {
  if (!meshNamespace) return;
  meshNamespace.to(conversationRoom(conversationId)).emit("mesh:conversation:status", {
    conversationId,
    status,
  });
}
