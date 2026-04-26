import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { authenticate } from "../../middleware/auth.js";
import { validate } from "../../middleware/validation.js";
import { auditWrite } from "../../middleware/audit-write.js";
import {
  loadDoc,
  compactSnapshot,
  postChatMessage,
  queryChatMessages,
  queryChanges,
} from "../../services/collab.js";
import * as Y from "yjs";

const router = Router();

const missionIdParams = z.object({
  missionId: z.string().uuid(),
});

const chatQuery = z.object({
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(200).optional(),
});

const chatBody = z.object({
  body: z.string().min(1).max(10000),
});

router.use(authenticate);

router.get(
  "/missions/:missionId/collab/snapshot",
  validate({ params: missionIdParams }),
  async (req: Request, res: Response) => {
    const missionId = req.params.missionId as string;
    const { doc, version } = await loadDoc(missionId);
    const state = Buffer.from(Y.encodeStateAsUpdate(doc));
    doc.destroy();
    res.json({ version, state: state.toString("base64") });
  },
);

router.post(
  "/missions/:missionId/collab/compact",
  validate({ params: missionIdParams }),
  auditWrite("collab", "compact"),
  async (req: Request, res: Response) => {
    const missionId = req.params.missionId as string;
    const result = await compactSnapshot(missionId);
    res.json(result);
  },
);

router.get(
  "/missions/:missionId/chat",
  validate({ params: missionIdParams, query: chatQuery }),
  async (req: Request, res: Response) => {
    const missionId = req.params.missionId as string;
    const result = await queryChatMessages({
      missionId,
      cursor: req.query.cursor as string | undefined,
      limit: req.query.limit ? Number(req.query.limit) : undefined,
    });
    res.json(result);
  },
);

router.post(
  "/missions/:missionId/chat",
  validate({ params: missionIdParams, body: chatBody }),
  auditWrite("chat_message"),
  async (req: Request, res: Response) => {
    const missionId = req.params.missionId as string;
    const message = await postChatMessage({
      missionId,
      authorUserId: req.user?.sub ?? null,
      authorAgentId: null,
      body: req.body.body,
    });
    res.status(201).json(message);
  },
);

router.get(
  "/missions/:missionId/collab/history",
  validate({ params: missionIdParams, query: chatQuery }),
  async (req: Request, res: Response) => {
    const missionId = req.params.missionId as string;
    const result = await queryChanges({
      missionId,
      cursor: req.query.cursor as string | undefined,
      limit: req.query.limit ? Number(req.query.limit) : undefined,
    });
    res.json(result);
  },
);

export default router;
