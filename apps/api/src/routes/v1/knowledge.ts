import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { authenticate } from "../../middleware/auth.js";
import { resolveDefaultOrgId, tenantContext } from "../../middleware/tenant.js";
import { validate } from "../../middleware/validation.js";
import { ApiError } from "../../errors/index.js";
import { auditWrite } from "../../middleware/audit-write.js";
import {
  createDocument,
  getDocument,
  listDocuments,
  updateDocument,
  deleteDocument,
  indexDocument,
  semanticSearch,
  ragContext,
  createTag,
  listTags,
  updateTag,
  deleteTag,
  getDocumentChunks,
} from "../../services/knowledge.js";

const router = Router();

router.param("orgId", resolveDefaultOrgId);

const orgParams = z.object({ orgId: z.string().uuid() });
const docIdParams = z.object({ id: z.string().uuid() });
const tagIdParams = z.object({ tagId: z.string().uuid() });

// ---------------------------------------------------------------------------
// Validation Schemas
// ---------------------------------------------------------------------------

const createDocumentSchema = z.object({
  title: z.string().min(1).max(500),
  slug: z.string().min(1).max(255).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  content: z.string().optional(),
  summary: z.string().optional(),
  sourceType: z.enum(["manual", "import", "crawl", "api"]).default("manual"),
  sourceUrl: z.string().url().optional(),
  mimeType: z.string().max(100).optional(),
  language: z.string().max(10).default("fr"),
  metadata: z.record(z.string(), z.unknown()).optional(),
  tagIds: z.array(z.string().uuid()).optional(),
  autoIndex: z.boolean().default(false),
});

const updateDocumentSchema = z.object({
  title: z.string().min(1).max(500).optional(),
  slug: z
    .string()
    .min(1)
    .max(255)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
    .optional(),
  content: z.string().optional(),
  summary: z.string().optional(),
  sourceType: z.enum(["manual", "import", "crawl", "api"]).optional(),
  sourceUrl: z.string().url().nullable().optional(),
  mimeType: z.string().max(100).nullable().optional(),
  language: z.string().max(10).optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
  tagIds: z.array(z.string().uuid()).optional(),
  autoIndex: z.boolean().default(false),
});

const listDocumentsQuery = z.object({
  status: z.string().optional(),
  sourceType: z.string().optional(),
  tagIds: z.string().optional(),
  createdByAgentId: z.string().uuid().optional(),
  q: z.string().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(200).default(50),
});

const searchSchema = z.object({
  query: z.string().min(1).max(2000),
  tagIds: z.array(z.string().uuid()).optional(),
  agentId: z.string().uuid().optional(),
  fromDate: z.string().optional(),
  toDate: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(50).default(10),
  threshold: z.coerce.number().min(0).max(1).default(0.3),
});

const ragSchema = z.object({
  query: z.string().min(1).max(2000),
  agentId: z.string().uuid().optional(),
  tagIds: z.array(z.string().uuid()).optional(),
  maxChunks: z.coerce.number().int().min(1).max(30).default(10),
  maxTokens: z.coerce.number().int().min(100).max(16000).default(4000),
});

const createTagSchema = z.object({
  name: z.string().min(1).max(100),
  slug: z.string().min(1).max(100).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#6366f1"),
  description: z.string().optional(),
});

const updateTagSchema = z.object({
  name: z.string().min(1).max(100).optional(),
  slug: z
    .string()
    .min(1)
    .max(100)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
    .optional(),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  description: z.string().nullable().optional(),
});

router.use(authenticate);

// ===== Documents =====

// POST /organisations/:orgId/knowledge/documents
router.post(
  "/organisations/:orgId/knowledge/documents",
  validate({ params: orgParams, body: createDocumentSchema }),
  tenantContext,
  auditWrite("knowledge_document"),
  async (req: Request, res: Response) => {
    const orgId = req.organisationId!;
    const { autoIndex, ...data } = req.body;

    try {
      const doc = await createDocument({
        organisationId: orgId,
        ...data,
        createdByUserId: req.user?.sub,
      });

      if (autoIndex && data.content) {
        await indexDocument(doc.id, orgId);
        const indexed = await getDocument(doc.id, orgId);
        res.status(201).json(indexed);
        return;
      }

      res.status(201).json(doc);
    } catch (err: unknown) {
      if (
        err instanceof Error &&
        err.message.includes("uq_knowledge_docs_org_slug")
      ) {
        throw ApiError.conflict(
          "KNOWLEDGE_DOC_SLUG_CONFLICT",
          `A document with slug "${data.slug}" already exists`,
        );
      }
      throw err;
    }
  },
);

// GET /organisations/:orgId/knowledge/documents
router.get(
  "/organisations/:orgId/knowledge/documents",
  validate({ params: orgParams, query: listDocumentsQuery }),
  tenantContext,
  async (req: Request, res: Response) => {
    const orgId = req.organisationId!;
    const query = listDocumentsQuery.parse(req.query);
    const tagIds = query.tagIds
      ? query.tagIds.split(",").filter(Boolean)
      : undefined;

    const result = await listDocuments({
      organisationId: orgId,
      status: query.status,
      sourceType: query.sourceType,
      tagIds,
      createdByAgentId: query.createdByAgentId,
      q: query.q,
      page: query.page,
      limit: query.limit,
    });

    res.json(result);
  },
);

// GET /knowledge/documents/:id
router.get(
  "/knowledge/documents/:id",
  validate({ params: docIdParams }),
  tenantContext,
  async (req: Request, res: Response) => {
    const orgId = req.organisationId!;
    const doc = await getDocument((req.params.id as string), orgId);
    if (!doc) {
      throw ApiError.notFound(
        "KNOWLEDGE_DOC_NOT_FOUND",
        "Knowledge document not found",
      );
    }
    res.json(doc);
  },
);

// PATCH /knowledge/documents/:id
router.patch(
  "/knowledge/documents/:id",
  validate({ params: docIdParams, body: updateDocumentSchema }),
  tenantContext,
  auditWrite("knowledge_document"),
  async (req: Request, res: Response) => {
    const orgId = req.organisationId!;
    const { autoIndex, ...data } = req.body;

    try {
      const updated = await updateDocument((req.params.id as string), orgId, data);
      if (!updated) {
        throw ApiError.notFound(
          "KNOWLEDGE_DOC_NOT_FOUND",
          "Knowledge document not found",
        );
      }

      if (autoIndex && data.content !== undefined) {
        await indexDocument((req.params.id as string), orgId);
        const indexed = await getDocument((req.params.id as string), orgId);
        res.json(indexed);
        return;
      }

      res.json(updated);
    } catch (err: unknown) {
      if (err instanceof ApiError) throw err;
      if (
        err instanceof Error &&
        err.message.includes("uq_knowledge_docs_org_slug")
      ) {
        throw ApiError.conflict(
          "KNOWLEDGE_DOC_SLUG_CONFLICT",
          `A document with slug "${data.slug}" already exists`,
        );
      }
      throw err;
    }
  },
);

// DELETE /knowledge/documents/:id
router.delete(
  "/knowledge/documents/:id",
  validate({ params: docIdParams }),
  tenantContext,
  auditWrite("knowledge_document"),
  async (req: Request, res: Response) => {
    const orgId = req.organisationId!;
    const deleted = await deleteDocument((req.params.id as string), orgId);
    if (!deleted) {
      throw ApiError.notFound(
        "KNOWLEDGE_DOC_NOT_FOUND",
        "Knowledge document not found",
      );
    }
    res.status(204).send();
  },
);

// POST /knowledge/documents/:id/index
router.post(
  "/knowledge/documents/:id/index",
  validate({ params: docIdParams }),
  tenantContext,
  auditWrite("knowledge_document", "index"),
  async (req: Request, res: Response) => {
    const orgId = req.organisationId!;
    const result = await indexDocument((req.params.id as string), orgId);
    if (!result) {
      throw ApiError.notFound(
        "KNOWLEDGE_DOC_NOT_FOUND",
        "Document not found or has no content to index",
      );
    }
    res.json({ status: "indexed", ...result });
  },
);

// GET /knowledge/documents/:id/chunks
router.get(
  "/knowledge/documents/:id/chunks",
  validate({ params: docIdParams }),
  tenantContext,
  async (req: Request, res: Response) => {
    const orgId = req.organisationId!;
    const doc = await getDocument((req.params.id as string), orgId);
    if (!doc) {
      throw ApiError.notFound(
        "KNOWLEDGE_DOC_NOT_FOUND",
        "Knowledge document not found",
      );
    }
    const chunks = await getDocumentChunks((req.params.id as string));
    res.json({ data: chunks });
  },
);

// ===== Semantic Search =====

// POST /organisations/:orgId/knowledge/search
router.post(
  "/organisations/:orgId/knowledge/search",
  validate({ params: orgParams, body: searchSchema }),
  tenantContext,
  auditWrite("knowledge_document", "search"),
  async (req: Request, res: Response) => {
    const orgId = req.organisationId!;
    const body = req.body;

    try {
      const results = await semanticSearch({
        organisationId: orgId,
        query: body.query,
        tagIds: body.tagIds,
        agentId: body.agentId,
        fromDate: body.fromDate ? new Date(body.fromDate) : undefined,
        toDate: body.toDate ? new Date(body.toDate) : undefined,
        limit: body.limit,
        threshold: body.threshold,
      });

      const rows = Array.isArray(results) ? results : [];
      res.json({ data: rows, total: rows.length });
    } catch (err: unknown) {
      if (err instanceof Error && err.message.includes("Embedding")) {
        throw ApiError.badRequest(
          "KNOWLEDGE_EMBEDDING_FAILED",
          err.message,
        );
      }
      throw err;
    }
  },
);

// ===== RAG =====

// POST /organisations/:orgId/knowledge/rag
router.post(
  "/organisations/:orgId/knowledge/rag",
  validate({ params: orgParams, body: ragSchema }),
  tenantContext,
  auditWrite("knowledge_document", "rag"),
  async (req: Request, res: Response) => {
    const orgId = req.organisationId!;
    const body = req.body;

    try {
      const result = await ragContext({
        organisationId: orgId,
        query: body.query,
        agentId: body.agentId,
        tagIds: body.tagIds,
        maxChunks: body.maxChunks,
        maxTokens: body.maxTokens,
      });

      res.json(result);
    } catch (err: unknown) {
      if (err instanceof Error && err.message.includes("Embedding")) {
        throw ApiError.badRequest(
          "KNOWLEDGE_EMBEDDING_FAILED",
          err.message,
        );
      }
      throw err;
    }
  },
);

// ===== Tags =====

// POST /organisations/:orgId/knowledge/tags
router.post(
  "/organisations/:orgId/knowledge/tags",
  validate({ params: orgParams, body: createTagSchema }),
  tenantContext,
  auditWrite("knowledge_tag"),
  async (req: Request, res: Response) => {
    const orgId = req.organisationId!;
    try {
      const tag = await createTag({ organisationId: orgId, ...req.body });
      res.status(201).json(tag);
    } catch (err: unknown) {
      if (
        err instanceof Error &&
        err.message.includes("uq_knowledge_tags_org_slug")
      ) {
        throw ApiError.conflict(
          "KNOWLEDGE_TAG_SLUG_CONFLICT",
          `A tag with slug "${req.body.slug}" already exists`,
        );
      }
      throw err;
    }
  },
);

// GET /organisations/:orgId/knowledge/tags
router.get(
  "/organisations/:orgId/knowledge/tags",
  validate({ params: orgParams }),
  tenantContext,
  async (req: Request, res: Response) => {
    const orgId = req.organisationId!;
    const tags = await listTags(orgId);
    res.json({ data: tags });
  },
);

// PATCH /knowledge/tags/:tagId
router.patch(
  "/knowledge/tags/:tagId",
  validate({ params: tagIdParams, body: updateTagSchema }),
  tenantContext,
  auditWrite("knowledge_tag"),
  async (req: Request, res: Response) => {
    const orgId = req.organisationId!;
    try {
      const updated = await updateTag((req.params.tagId as string), orgId, req.body);
      if (!updated) {
        throw ApiError.notFound(
          "KNOWLEDGE_TAG_NOT_FOUND",
          "Knowledge tag not found",
        );
      }
      res.json(updated);
    } catch (err: unknown) {
      if (err instanceof ApiError) throw err;
      if (
        err instanceof Error &&
        err.message.includes("uq_knowledge_tags_org_slug")
      ) {
        throw ApiError.conflict(
          "KNOWLEDGE_TAG_SLUG_CONFLICT",
          `A tag with that slug already exists`,
        );
      }
      throw err;
    }
  },
);

// DELETE /knowledge/tags/:tagId
router.delete(
  "/knowledge/tags/:tagId",
  validate({ params: tagIdParams }),
  tenantContext,
  auditWrite("knowledge_tag"),
  async (req: Request, res: Response) => {
    const orgId = req.organisationId!;
    const deleted = await deleteTag((req.params.tagId as string), orgId);
    if (!deleted) {
      throw ApiError.notFound(
        "KNOWLEDGE_TAG_NOT_FOUND",
        "Knowledge tag not found",
      );
    }
    res.status(204).send();
  },
);

export default router;
