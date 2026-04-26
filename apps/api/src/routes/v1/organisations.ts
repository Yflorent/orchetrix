import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { eq, and, isNull, ilike, count } from "drizzle-orm";
import { getDatabase, organisations, agents } from "@orchestrix/db";
import { ORGANISATION_TEMPLATES, type AgentNode } from "@orchestrix/shared";
import { authenticate } from "../../middleware/auth.js";
import { validate } from "../../middleware/validation.js";
import { ApiError } from "../../errors/index.js";
import { auditWrite } from "../../middleware/audit-write.js";

const router = Router();

const TEMPLATES: Record<string, { settings: Record<string, unknown> }> = {
  startup: {
    settings: {
      theme: "default",
      locale: "fr",
      maxAgents: 10,
      features: ["missions", "agents", "objectifs"],
    },
  },
  agence: {
    settings: {
      theme: "default",
      locale: "fr",
      maxAgents: 25,
      features: ["missions", "agents", "objectifs", "projects", "clients"],
    },
  },
  enterprise: {
    settings: {
      theme: "default",
      locale: "fr",
      maxAgents: 100,
      features: [
        "missions",
        "agents",
        "objectifs",
        "projects",
        "governance",
        "audit",
        "notifications",
      ],
    },
  },
};

const templateEnum = z.enum(["startup", "agence", "enterprise"]);

const createOrganisationSchema = z.object({
  name: z.string().min(1).max(255),
  slug: z
    .string()
    .min(1)
    .max(63)
    .regex(/^[a-z0-9-]+$/, "Slug must contain only lowercase letters, numbers, and hyphens"),
  template: templateEnum.optional().default("startup"),
  logoUrl: z.string().url().nullish(),
  workspacePath: z.string().max(1024).optional(),
  repoUrl: z.string().url().max(2048).optional(),
});

const updateOrganisationSchema = z.object({
  name: z.string().min(1).max(255).optional(),
  slug: z
    .string()
    .min(1)
    .max(63)
    .regex(/^[a-z0-9-]+$/, "Slug must contain only lowercase letters, numbers, and hyphens")
    .optional(),
  settings: z.record(z.string(), z.unknown()).optional(),
  logoUrl: z.string().url().nullish(),
});

const orgIdParams = z.object({
  id: z.string().uuid(),
});

const listQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().optional(),
  template: templateEnum.optional(),
});

router.use(authenticate);

router.post(
  "/",
  validate({ body: createOrganisationSchema }),
  auditWrite("organisation"),
  async (req: Request, res: Response) => {
    const { name, slug, template, logoUrl, workspacePath, repoUrl } = req.body;
    const db = getDatabase();

    const existing = await db
      .select({ id: organisations.id })
      .from(organisations)
      .where(eq(organisations.slug, slug))
      .limit(1);

    if (existing.length > 0) {
      throw ApiError.conflict(
        "ORGANISATION_SLUG_CONFLICT",
        `Slug "${slug}" is already taken`,
      );
    }

    const templateConfig = TEMPLATES[template as string] ?? TEMPLATES["startup"];

    const settings: Record<string, unknown> = { ...templateConfig!.settings };
    if (workspacePath || repoUrl) {
      settings.workspace = {
        ...(workspacePath ? { cwd: workspacePath } : {}),
        ...(repoUrl ? { repoUrl } : {}),
      };
    }

    const [org] = await db
      .insert(organisations)
      .values({
        name,
        slug,
        templateType: template,
        settings,
        logoUrl: logoUrl ?? null,
      })
      .returning();

    const tpl = ORGANISATION_TEMPLATES.find((t) => t.id === template);
    if (tpl) {
      const agentIdMap = new Map<string, string>();
      const flattenAgents = (
        node: AgentNode,
        parentKey: string | null,
      ): { name: string; role: string; reportsToKey: string | null; key: string }[] => {
        const result = [{ name: node.name, role: node.role, reportsToKey: parentKey, key: node.id }];
        for (const child of node.children ?? []) {
          result.push(...flattenAgents(child, node.id));
        }
        return result;
      };
      const flat = flattenAgents(tpl.orgChart, null);
      for (const a of flat) {
        const [inserted] = await db
          .insert(agents)
          .values({
            organisationId: org!.id,
            name: a.name,
            role: a.role,
            adapterType: "claude",
            adapterConfig: {},
            reportsTo: a.reportsToKey ? agentIdMap.get(a.reportsToKey) ?? null : null,
          })
          .returning();
        agentIdMap.set(a.key, inserted!.id);
      }
    }

    res.status(201).json(org);
  },
);

router.get(
  "/",
  validate({ query: listQuerySchema }),
  async (req: Request, res: Response) => {
    const { page, limit, search, template } = listQuerySchema.parse(req.query);
    const db = getDatabase();
    const offset = (page - 1) * limit;

    const conditions = [isNull(organisations.archivedAt)];

    if (search) {
      conditions.push(ilike(organisations.name, `%${search}%`));
    }
    if (template) {
      conditions.push(eq(organisations.templateType, template));
    }

    const where = and(...conditions);

    const [items, countResult] = await Promise.all([
      db
        .select()
        .from(organisations)
        .where(where)
        .orderBy(organisations.createdAt)
        .limit(limit)
        .offset(offset),
      db
        .select({ total: count() })
        .from(organisations)
        .where(where),
    ]);

    const total = countResult[0]?.total ?? 0;

    res.json({
      data: items,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  },
);

router.get(
  "/:id",
  validate({ params: orgIdParams }),
  async (req: Request, res: Response) => {
    const db = getDatabase();

    const [org] = await db
      .select()
      .from(organisations)
      .where(
        and(
          eq(organisations.id, req.params.id as string),
          isNull(organisations.archivedAt),
        ),
      )
      .limit(1);

    if (!org) {
      throw ApiError.notFound(
        "ORGANISATION_NOT_FOUND",
        "Organisation not found",
      );
    }

    res.json(org);
  },
);

router.patch(
  "/:id",
  validate({ params: orgIdParams, body: updateOrganisationSchema }),
  auditWrite("organisation"),
  async (req: Request, res: Response) => {
    const db = getDatabase();
    const { name, slug, settings, logoUrl } = req.body;

    const [existing] = await db
      .select()
      .from(organisations)
      .where(
        and(
          eq(organisations.id, req.params.id as string),
          isNull(organisations.archivedAt),
        ),
      )
      .limit(1);

    if (!existing) {
      throw ApiError.notFound(
        "ORGANISATION_NOT_FOUND",
        "Organisation not found",
      );
    }

    if (slug && slug !== existing.slug) {
      const conflict = await db
        .select({ id: organisations.id })
        .from(organisations)
        .where(eq(organisations.slug, slug))
        .limit(1);

      if (conflict.length > 0) {
        throw ApiError.conflict(
          "ORGANISATION_SLUG_CONFLICT",
          `Slug "${slug}" is already taken`,
        );
      }
    }

    const updates: Record<string, unknown> = { updatedAt: new Date() };
    if (name !== undefined) updates.name = name;
    if (slug !== undefined) updates.slug = slug;
    if (settings !== undefined) updates.settings = settings;
    if (logoUrl !== undefined) updates.logoUrl = logoUrl;

    const [updated] = await db
      .update(organisations)
      .set(updates)
      .where(eq(organisations.id, req.params.id as string))
      .returning();

    res.json(updated);
  },
);

router.delete(
  "/:id",
  validate({ params: orgIdParams }),
  auditWrite("organisation"),
  async (req: Request, res: Response) => {
    const db = getDatabase();

    const [existing] = await db
      .select({ id: organisations.id, archivedAt: organisations.archivedAt })
      .from(organisations)
      .where(eq(organisations.id, req.params.id as string))
      .limit(1);

    if (!existing || existing.archivedAt) {
      throw ApiError.notFound(
        "ORGANISATION_NOT_FOUND",
        "Organisation not found",
      );
    }

    await db
      .update(organisations)
      .set({ archivedAt: new Date(), updatedAt: new Date() })
      .where(eq(organisations.id, req.params.id as string));

    res.status(204).end();
  },
);

router.get(
  "/:id/dashboard",
  validate({ params: orgIdParams }),
  async (_req: Request, res: Response) => {
    res.status(501).json({ message: "Not implemented" });
  },
);

export default router;
