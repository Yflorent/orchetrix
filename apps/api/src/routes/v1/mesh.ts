import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { authenticate } from "../../middleware/auth.js";
import { validate } from "../../middleware/validation.js";
import { auditWrite } from "../../middleware/audit-write.js";
import {
  createConversation,
  listConversations,
  getConversation,
  updateConversation,
  addParticipant,
  removeParticipant,
  sendMessage,
  listMessages,
  editMessage,
  deleteMessage,
} from "../../services/mesh.js";
import { emitMeshMessage, emitMeshParticipantJoin, emitMeshParticipantLeave, emitMeshConversationStatus } from "../../realtime/mesh-namespace.js";

const router = Router();

const conversationIdParams = z.object({
  id: z.string().uuid(),
});

const messageIdParams = z.object({
  id: z.string().uuid(),
  mid: z.string().uuid(),
});

const participantIdParams = z.object({
  id: z.string().uuid(),
  pid: z.string().uuid(),
});

const createConversationBody = z.object({
  title: z.string().min(1).max(500),
  missionId: z.string().uuid().optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
  participants: z.array(
    z.object({
      agentId: z.string().uuid().optional(),
      userId: z.string().uuid().optional(),
      role: z.enum(["initiator", "participant", "observer"]).optional(),
    }),
  ).min(1),
});

const updateConversationBody = z.object({
  title: z.string().min(1).max(500).optional(),
  status: z.enum(["active", "paused", "archived"]).optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

const addParticipantBody = z.object({
  agentId: z.string().uuid().optional(),
  userId: z.string().uuid().optional(),
  role: z.enum(["initiator", "participant", "observer"]).optional(),
});

const sendMessageBody = z.object({
  messageType: z.enum([
    "request",
    "offer",
    "question",
    "approval_request",
    "response",
    "status_update",
    "human_directive",
  ]),
  body: z.string().min(1).max(10000),
  citations: z.array(
    z.object({
      type: z.enum(["mission", "knowledge", "message", "external"]),
      missionId: z.string().uuid().optional(),
      missionIdentifier: z.string().optional(),
      documentId: z.string().uuid().optional(),
      documentTitle: z.string().optional(),
      chunkIndex: z.number().int().optional(),
      messageId: z.string().uuid().optional(),
      url: z.string().url().optional(),
      excerpt: z.string().max(500).optional(),
    }),
  ).max(20).optional(),
  parentId: z.string().uuid().optional(),
});

const editMessageBody = z.object({
  body: z.string().min(1).max(10000),
});

const listQuery = z.object({
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(200).optional(),
  status: z.enum(["active", "paused", "archived"]).optional(),
});

router.use(authenticate);

// ── Conversations ──

router.post(
  "/organisations/:orgId/mesh/conversations",
  validate({ body: createConversationBody }),
  auditWrite("mesh_conversation", "create"),
  async (req: Request, res: Response) => {
    const conversation = await createConversation({
      organisationId: req.params.orgId as string,
      title: req.body.title,
      missionId: req.body.missionId,
      createdByUserId: req.user?.sub ?? null,
      metadata: req.body.metadata,
      participants: req.body.participants,
    });
    res.status(201).json(conversation);
  },
);

router.get(
  "/organisations/:orgId/mesh/conversations",
  validate({ query: listQuery }),
  async (req: Request, res: Response) => {
    const result = await listConversations({
      organisationId: req.params.orgId as string,
      status: req.query.status as "active" | "paused" | "archived" | undefined,
      cursor: req.query.cursor as string | undefined,
      limit: req.query.limit ? Number(req.query.limit) : undefined,
    });
    res.json(result);
  },
);

router.get(
  "/organisations/:orgId/mesh/conversations/:id",
  validate({ params: conversationIdParams }),
  async (req: Request, res: Response) => {
    const conversation = await getConversation(req.params.id as string);
    if (!conversation) {
      res.status(404).json({ message: "Conversation not found" });
      return;
    }
    res.json(conversation);
  },
);

router.patch(
  "/organisations/:orgId/mesh/conversations/:id",
  validate({ params: conversationIdParams, body: updateConversationBody }),
  auditWrite("mesh_conversation", "update"),
  async (req: Request, res: Response) => {
    const updated = await updateConversation(req.params.id as string, req.body);
    if (!updated) {
      res.status(404).json({ message: "Conversation not found" });
      return;
    }
    if (req.body.status) {
      emitMeshConversationStatus(updated.id, updated.status);
    }
    res.json(updated);
  },
);

// ── Participants ──

router.post(
  "/organisations/:orgId/mesh/conversations/:id/participants",
  validate({ params: conversationIdParams, body: addParticipantBody }),
  auditWrite("mesh_participant", "add"),
  async (req: Request, res: Response) => {
    const participant = await addParticipant({
      conversationId: req.params.id as string,
      agentId: req.body.agentId,
      userId: req.body.userId,
      role: req.body.role,
    });
    emitMeshParticipantJoin(req.params.id as string, participant);
    res.status(201).json(participant);
  },
);

router.delete(
  "/organisations/:orgId/mesh/conversations/:id/participants/:pid",
  validate({ params: participantIdParams }),
  auditWrite("mesh_participant", "remove"),
  async (req: Request, res: Response) => {
    const removed = await removeParticipant(req.params.pid as string);
    if (!removed) {
      res.status(404).json({ message: "Participant not found" });
      return;
    }
    emitMeshParticipantLeave(req.params.id as string, removed.id, removed.leftAt!);
    res.json(removed);
  },
);

// ── Messages ──

router.post(
  "/organisations/:orgId/mesh/conversations/:id/messages",
  validate({ params: conversationIdParams, body: sendMessageBody }),
  auditWrite("mesh_message", "send"),
  async (req: Request, res: Response) => {
    const message = await sendMessage({
      conversationId: req.params.id as string,
      authorUserId: req.user?.sub ?? null,
      messageType: req.body.messageType,
      body: req.body.body,
      citations: req.body.citations,
      parentId: req.body.parentId,
    });
    const payload = {
      id: message.id,
      conversationId: message.conversationId,
      messageType: message.messageType as any,
      authorAgentId: message.authorAgentId,
      authorUserId: message.authorUserId,
      authorName: "User",
      authorKind: "human" as const,
      body: message.body,
      citations: (message.citations ?? []) as any[],
      parentId: message.parentId,
      metadata: (message.metadata ?? {}) as Record<string, unknown>,
      createdAt: message.createdAt,
    };
    emitMeshMessage(req.params.id as string, payload);
    res.status(201).json(payload);
  },
);

router.get(
  "/organisations/:orgId/mesh/conversations/:id/messages",
  validate({ params: conversationIdParams, query: listQuery }),
  async (req: Request, res: Response) => {
    const result = await listMessages({
      conversationId: req.params.id as string,
      cursor: req.query.cursor as string | undefined,
      limit: req.query.limit ? Number(req.query.limit) : undefined,
    });
    res.json(result);
  },
);

router.patch(
  "/organisations/:orgId/mesh/conversations/:id/messages/:mid",
  validate({ params: messageIdParams, body: editMessageBody }),
  auditWrite("mesh_message", "edit"),
  async (req: Request, res: Response) => {
    const updated = await editMessage(req.params.mid as string, req.body.body);
    if (!updated) {
      res.status(404).json({ message: "Message not found" });
      return;
    }
    res.json(updated);
  },
);

router.delete(
  "/organisations/:orgId/mesh/conversations/:id/messages/:mid",
  validate({ params: messageIdParams }),
  auditWrite("mesh_message", "delete"),
  async (req: Request, res: Response) => {
    const deleted = await deleteMessage(req.params.mid as string);
    if (!deleted) {
      res.status(404).json({ message: "Message not found" });
      return;
    }
    res.json(deleted);
  },
);

export default router;
