import type { Server as IoServer, Namespace, Socket } from "socket.io";
import * as Y from "yjs";
import { logger } from "../utils/logger.js";
import { loadDoc, persistUpdate, postChatMessage, recordChange } from "../services/collab.js";
import type { CollabPresence, CollabChatMessage, CursorPosition, ActivityState, CollabChangeEntry } from "@orchestrix/shared";

interface CollabSocketData {
  userId: string;
  organisationId?: string;
  role?: string;
}

interface RoomState {
  doc: Y.Doc;
  presences: Map<string, CollabPresence>;
  updateCount: number;
}

const rooms = new Map<string, RoomState>();
const COMPACT_THRESHOLD = 100;

function missionRoom(missionId: string): string {
  return `mission:${missionId}`;
}

async function getOrLoadRoom(missionId: string): Promise<RoomState> {
  let room = rooms.get(missionId);
  if (room) return room;

  const { doc } = await loadDoc(missionId);
  room = { doc, presences: new Map(), updateCount: 0 };
  rooms.set(missionId, room);
  return room;
}

function cleanupRoom(missionId: string, nsp: Namespace): void {
  const roomName = missionRoom(missionId);
  const sockets = nsp.adapter.rooms?.get(roomName);
  if (sockets && sockets.size > 0) return;

  const room = rooms.get(missionId);
  if (room) {
    room.doc.destroy();
    rooms.delete(missionId);
    logger.debug({ missionId }, "Collab room cleaned up");
  }
}

export function initCollabNamespace(io: IoServer): void {
  const nsp = io.of("/collab");

  nsp.on("connection", (socket: Socket) => {
    const data = socket.data as CollabSocketData;
    const userId = data.userId;
    let currentMissionId: string | null = null;

    logger.debug({ userId, socketId: socket.id }, "Collab socket connected");

    socket.on("join", async (payload: { missionId: string; presence: CollabPresence }) => {
      const { missionId, presence } = payload;

      if (currentMissionId && currentMissionId !== missionId) {
        await leaveCurrentRoom(socket, nsp);
      }

      currentMissionId = missionId;
      const roomName = missionRoom(missionId);
      await socket.join(roomName);

      try {
        const room = await getOrLoadRoom(missionId);
        room.presences.set(socket.id, presence);

        const stateVector = Y.encodeStateVector(room.doc);
        socket.emit("sync-step-1", { stateVector: bufferFrom(stateVector) });

        const existingPresences = Array.from(room.presences.values());
        socket.emit("presence:snapshot", { presences: existingPresences });

        socket.to(roomName).emit("presence:join", { presence });

        logger.debug({ missionId, userId, clientId: presence.clientId }, "Joined collab room");
      } catch (err) {
        logger.error({ err, missionId }, "Failed to join collab room");
        socket.emit("error", { message: "Failed to join collaboration session" });
      }
    });

    socket.on("sync-step-1", async (payload: { stateVector: ArrayBuffer }) => {
      if (!currentMissionId) return;
      try {
        const room = await getOrLoadRoom(currentMissionId);
        const sv = new Uint8Array(payload.stateVector);
        const update = Y.encodeStateAsUpdate(room.doc, sv);
        socket.emit("sync-step-2", { update: bufferFrom(update) });
      } catch (err) {
        logger.error({ err, missionId: currentMissionId }, "Sync step 1 failed");
      }
    });

    socket.on("sync-step-2", async (payload: { update: ArrayBuffer }) => {
      if (!currentMissionId) return;
      try {
        const room = await getOrLoadRoom(currentMissionId);
        const update = new Uint8Array(payload.update);
        Y.applyUpdate(room.doc, update);
      } catch (err) {
        logger.error({ err, missionId: currentMissionId }, "Sync step 2 failed");
      }
    });

    socket.on("update", async (payload: { update: ArrayBuffer }) => {
      if (!currentMissionId) return;
      const roomName = missionRoom(currentMissionId);
      try {
        const room = await getOrLoadRoom(currentMissionId);
        const update = new Uint8Array(payload.update);
        Y.applyUpdate(room.doc, update);

        const presence = room.presences.get(socket.id);
        const clientId = presence?.clientId ?? socket.id;
        await persistUpdate(currentMissionId, update, clientId);

        room.updateCount++;
        if (room.updateCount >= COMPACT_THRESHOLD) {
          const { compactSnapshot } = await import("../services/collab.js");
          await compactSnapshot(currentMissionId);
          room.updateCount = 0;
          logger.debug({ missionId: currentMissionId }, "Auto-compacted collab snapshot");
        }

        socket.to(roomName).emit("update", { update: bufferFrom(update), clientId });

        if (presence) {
          try {
            const changeType = update.length > 10 ? "insert" : "delete";
            const row = await recordChange({
              missionId: currentMissionId,
              clientId,
              authorUserId: presence.userId ?? null,
              authorAgentId: presence.agentId ?? null,
              authorName: presence.name,
              authorColor: presence.color,
              authorKind: presence.kind,
              changeType,
              contentPreview: null,
            });
            const entry: CollabChangeEntry = {
              id: row.id,
              missionId: row.missionId,
              clientId: row.clientId,
              authorUserId: row.authorUserId,
              authorAgentId: row.authorAgentId,
              authorName: row.authorName,
              authorColor: row.authorColor,
              authorKind: row.authorKind as "human" | "agent",
              changeType: row.changeType as "insert" | "delete" | "format",
              contentPreview: row.contentPreview,
              createdAt: row.createdAt.toISOString(),
            };
            nsp.to(roomName).emit("history:entry", { entry });
          } catch (histErr) {
            logger.warn({ err: histErr, missionId: currentMissionId }, "Failed to record change history");
          }
        }
      } catch (err) {
        logger.error({ err, missionId: currentMissionId }, "Update failed");
      }
    });

    socket.on("awareness", (payload: { states: ArrayBuffer }) => {
      if (!currentMissionId) return;
      socket.to(missionRoom(currentMissionId)).emit("awareness", { states: payload.states });
    });

    socket.on("cursor:update", (payload: { cursor: CursorPosition | null }) => {
      if (!currentMissionId) return;
      const room = rooms.get(currentMissionId);
      if (!room) return;
      const presence = room.presences.get(socket.id);
      if (!presence) return;
      presence.cursor = payload.cursor;
      presence.lastActiveAt = new Date().toISOString();
      if (presence.activity !== "active") {
        presence.activity = "active";
      }
      socket.to(missionRoom(currentMissionId)).emit("presence:update", { presence });
    });

    socket.on("activity:update", (payload: { activity: ActivityState }) => {
      if (!currentMissionId) return;
      const room = rooms.get(currentMissionId);
      if (!room) return;
      const presence = room.presences.get(socket.id);
      if (!presence) return;
      presence.activity = payload.activity;
      presence.lastActiveAt = new Date().toISOString();
      socket.to(missionRoom(currentMissionId)).emit("presence:update", { presence });
    });

    socket.on("chat:message", async (payload: { body: string }) => {
      if (!currentMissionId || !payload.body?.trim()) return;
      try {
        const row = await postChatMessage({
          missionId: currentMissionId,
          authorUserId: userId,
          body: payload.body.trim(),
        });
        const message: CollabChatMessage = {
          id: row.id,
          missionId: row.missionId,
          authorUserId: row.authorUserId,
          authorAgentId: row.authorAgentId,
          body: row.body,
          createdAt: row.createdAt.toISOString(),
        };
        nsp.to(missionRoom(currentMissionId)).emit("chat:message", { message });
      } catch (err) {
        logger.error({ err, missionId: currentMissionId }, "Chat message failed");
      }
    });

    socket.on("leave", async () => {
      await leaveCurrentRoom(socket, nsp);
    });

    socket.on("disconnect", async () => {
      await leaveCurrentRoom(socket, nsp);
      logger.debug({ userId, socketId: socket.id }, "Collab socket disconnected");
    });

    async function leaveCurrentRoom(sock: Socket, ns: Namespace): Promise<void> {
      if (!currentMissionId) return;
      const missionId = currentMissionId;
      const roomName = missionRoom(missionId);

      const room = rooms.get(missionId);
      if (room) {
        const presence = room.presences.get(sock.id);
        room.presences.delete(sock.id);
        if (presence) {
          sock.to(roomName).emit("presence:leave", { clientId: presence.clientId });
        }
      }

      await sock.leave(roomName);
      currentMissionId = null;

      setTimeout(() => cleanupRoom(missionId, ns), 5000);
    }
  });

  logger.info("Collab namespace /collab initialized");
}

function bufferFrom(data: Uint8Array): ArrayBuffer {
  const buf = new ArrayBuffer(data.byteLength);
  new Uint8Array(buf).set(data);
  return buf;
}
