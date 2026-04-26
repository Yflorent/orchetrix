import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { eq, and, or, ilike, count, desc, asc, inArray } from "drizzle-orm";
import {
  getDatabase,
  capacites,
  capaciteVersions,
  agentCapacites,
  capaciteDependencies,
} from "@orchestrix/db";
import { authenticate } from "../../middleware/auth.js";
import { resolveDefaultOrgId, tenantContext } from "../../middleware/tenant.js";
import { validate } from "../../middleware/validation.js";
import { ApiError } from "../../errors/index.js";
import { auditWrite } from "../../middleware/audit-write.js";
import { BUILTIN_TEMPLATES, getTemplate, generateSdkScaffold } from "../../services/capacite-templates.js";

const router = Router();
router.param("orgId", resolveDefaultOrgId);

// --- Zod schemas ---

const orgScopedParams = z.object({ orgId: z.string().uuid() });
const capaciteIdParams = z.object({ id: z.string().uuid() });
const versionIdParams = z.object({ id: z.string().uuid(), versionId: z.string().uuid() });
const depIdParams = z.object({ id: z.string().uuid(), depId: z.string().uuid() });

const semverRegex = /^\d+\.\d+\.\d+(-[a-zA-Z0-9.]+)?$/;

function parseSemver(v: string) {
  const match = v.match(/^(\d+)\.(\d+)\.(\d+)(?:-(.+))?$/);
  if (!match) return null;
  return { major: Number(match[1]), minor: Number(match[2]), patch: Number(match[3]), prerelease: match[4] ?? null };
}

const createCapaciteSchema = z.object({
  name: z.string().min(1).max(255),
  slug: z.string().min(1).max(100).regex(/^[a-z0-9-]+$/),
  description: z.string().optional(),
  version: z.string().regex(semverRegex).default("1.0.0"),
  type: z.enum(["custom", "tool", "knowledge", "integration", "template", "skill"]).default("custom"),
  category: z.string().max(100).optional(),
  body: z.string().max(100_000).optional(),
  configSchema: z.record(z.string(), z.unknown()).optional(),
  sourceUrl: z.string().url().optional(),
  icon: z.string().max(10).optional(),
  isPublic: z.boolean().default(false),
});

const updateCapaciteSchema = z.object({
  name: z.string().min(1).max(255).optional(),
  description: z.string().optional(),
  type: z.enum(["custom", "tool", "knowledge", "integration", "template", "skill"]).optional(),
  category: z.string().max(100).nullable().optional(),
  body: z.string().max(100_000).nullable().optional(),
  configSchema: z.record(z.string(), z.unknown()).nullable().optional(),
  sourceUrl: z.string().url().nullable().optional(),
  icon: z.string().max(10).nullable().optional(),
  isPublic: z.boolean().optional(),
  deprecated: z.boolean().optional(),
});

const listCapacitesQuery = z.object({
  type: z.string().optional(),
  category: z.string().optional(),
  isPublic: z.coerce.boolean().optional(),
  deprecated: z.coerce.boolean().optional(),
  q: z.string().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

const createVersionSchema = z.object({
  version: z.string().regex(semverRegex),
  changelog: z.string().optional(),
  configSchema: z.record(z.string(), z.unknown()).optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
  sourceUrl: z.string().url().optional(),
  checksum: z.string().max(128).optional(),
});

const addDependencySchema = z.object({
  dependsOnId: z.string().uuid(),
  versionConstraint: z.string().max(100).optional(),
  optional: z.boolean().default(false),
});

const importCapaciteSchema = z.object({
  format: z.enum(["json", "yaml"]).default("json"),
  data: z.union([z.string(), z.record(z.string(), z.unknown())]),
});

const capaciteExportShape = z.object({
  name: z.string(),
  slug: z.string(),
  description: z.string().nullable().optional(),
  version: z.string(),
  type: z.string(),
  category: z.string().nullable().optional(),
  configSchema: z.record(z.string(), z.unknown()).nullable().optional(),
  sourceUrl: z.string().nullable().optional(),
  icon: z.string().nullable().optional(),
  isPublic: z.boolean().optional(),
  dependencies: z.array(z.object({
    slug: z.string(),
    versionConstraint: z.string().optional(),
    optional: z.boolean().optional(),
  })).optional(),
  versions: z.array(z.object({
    version: z.string(),
    changelog: z.string().optional(),
    configSchema: z.record(z.string(), z.unknown()).optional(),
    metadata: z.record(z.string(), z.unknown()).optional(),
    sourceUrl: z.string().optional(),
    checksum: z.string().optional(),
    status: z.string().optional(),
  })).optional(),
});

router.use(authenticate);

// ========== CRUD ==========

// POST /organisations/:orgId/capacites
router.post(
  "/organisations/:orgId/capacites",
  validate({ params: orgScopedParams, body: createCapaciteSchema }),
  tenantContext,
  auditWrite("capacite"),
  async (req: Request, res: Response) => {
    const orgId = req.organisationId!;
    const { name, slug, description, version, type, category, body, configSchema, sourceUrl, icon, isPublic } = req.body;
    const db = getDatabase();

    const existing = await db
      .select({ id: capacites.id })
      .from(capacites)
      .where(and(eq(capacites.organisationId, orgId), eq(capacites.slug, slug)))
      .limit(1);

    if (existing.length > 0) {
      throw ApiError.conflict("CAPACITE_SLUG_CONFLICT", `Slug "${slug}" already exists in this organisation`);
    }

    const parsed = parseSemver(version);
    if (!parsed) {
      throw ApiError.badRequest("CAPACITE_VERSION_INVALID", "Invalid semver format");
    }

    const result = await db.transaction(async (tx) => {
      const [cap] = await tx
        .insert(capacites)
        .values({
          organisationId: orgId,
          name,
          slug,
          description: description ?? null,
          body: body ?? null,
          version,
          type,
          category: category ?? null,
          configSchema: configSchema ?? null,
          sourceUrl: sourceUrl ?? null,
          icon: icon ?? null,
          isPublic,
          createdByUserId: req.user!.sub,
        })
        .returning();

      await tx.insert(capaciteVersions).values({
        capaciteId: cap!.id,
        version,
        major: parsed.major,
        minor: parsed.minor,
        patch: parsed.patch,
        prerelease: parsed.prerelease,
        configSchema: configSchema ?? null,
        status: "published",
        publishedAt: new Date(),
      });

      return cap!;
    });

    res.status(201).json(result);
  },
);

// GET /organisations/:orgId/capacites
router.get(
  "/organisations/:orgId/capacites",
  validate({ params: orgScopedParams, query: listCapacitesQuery }),
  tenantContext,
  async (req: Request, res: Response) => {
    const orgId = req.organisationId!;
    const { type, category, isPublic, deprecated, q, page, limit } = listCapacitesQuery.parse(req.query);
    const db = getDatabase();
    const offset = (page - 1) * limit;

    const conditions = [eq(capacites.organisationId, orgId)];
    if (type) conditions.push(eq(capacites.type, type));
    if (category) conditions.push(eq(capacites.category, category));
    if (isPublic !== undefined) conditions.push(eq(capacites.isPublic, isPublic));
    if (deprecated !== undefined) conditions.push(eq(capacites.deprecated, deprecated));
    if (q) {
      conditions.push(
        or(ilike(capacites.name, `%${q}%`), ilike(capacites.slug, `%${q}%`), ilike(capacites.description, `%${q}%`))!,
      );
    }

    const where = and(...conditions);

    const [items, countResult] = await Promise.all([
      db.select().from(capacites).where(where).orderBy(desc(capacites.createdAt)).limit(limit).offset(offset),
      db.select({ total: count() }).from(capacites).where(where),
    ]);

    res.json({
      data: items,
      pagination: { page, limit, total: countResult[0]?.total ?? 0, totalPages: Math.ceil((countResult[0]?.total ?? 0) / limit) },
    });
  },
);

// GET /capacites/:id
router.get(
  "/capacites/:id",
  validate({ params: capaciteIdParams }),
  async (req: Request, res: Response) => {
    const db = getDatabase();
    const id = req.params.id as string;

    const [cap] = await db.select().from(capacites).where(eq(capacites.id, id)).limit(1);
    if (!cap) throw ApiError.notFound("CAPACITE_NOT_FOUND", "Capacite not found");

    const [versions, deps, depsCount, agentCount] = await Promise.all([
      db.select().from(capaciteVersions).where(eq(capaciteVersions.capaciteId, id)).orderBy(desc(capaciteVersions.createdAt)),
      db
        .select({ id: capaciteDependencies.id, dependsOnId: capaciteDependencies.dependsOnId, versionConstraint: capaciteDependencies.versionConstraint, optional: capaciteDependencies.optional, depName: capacites.name, depSlug: capacites.slug })
        .from(capaciteDependencies)
        .innerJoin(capacites, eq(capaciteDependencies.dependsOnId, capacites.id))
        .where(eq(capaciteDependencies.capaciteId, id)),
      db.select({ total: count() }).from(capaciteDependencies).where(eq(capaciteDependencies.capaciteId, id)),
      db.select({ total: count() }).from(agentCapacites).where(eq(agentCapacites.capaciteId, id)),
    ]);

    res.json({
      ...cap,
      versions,
      dependencies: deps,
      dependenciesCount: depsCount[0]?.total ?? 0,
      agentInstallCount: agentCount[0]?.total ?? 0,
    });
  },
);

// PATCH /capacites/:id
router.patch(
  "/capacites/:id",
  validate({ params: capaciteIdParams, body: updateCapaciteSchema }),
  auditWrite("capacite"),
  async (req: Request, res: Response) => {
    const db = getDatabase();
    const id = req.params.id as string;

    const [existing] = await db.select().from(capacites).where(eq(capacites.id, id)).limit(1);
    if (!existing) throw ApiError.notFound("CAPACITE_NOT_FOUND", "Capacite not found");

    const { name, description, type, category, body, configSchema, sourceUrl, icon, isPublic, deprecated } = req.body;
    const updates: Record<string, unknown> = { updatedAt: new Date() };
    if (name !== undefined) updates.name = name;
    if (description !== undefined) updates.description = description;
    if (type !== undefined) updates.type = type;
    if (category !== undefined) updates.category = category;
    if (body !== undefined) updates.body = body;
    if (configSchema !== undefined) updates.configSchema = configSchema;
    if (sourceUrl !== undefined) updates.sourceUrl = sourceUrl;
    if (icon !== undefined) updates.icon = icon;
    if (isPublic !== undefined) updates.isPublic = isPublic;
    if (deprecated !== undefined) updates.deprecated = deprecated;

    const [updated] = await db.update(capacites).set(updates).where(eq(capacites.id, id)).returning();
    res.json(updated);
  },
);

// DELETE /capacites/:id
router.delete(
  "/capacites/:id",
  validate({ params: capaciteIdParams }),
  auditWrite("capacite"),
  async (req: Request, res: Response) => {
    const db = getDatabase();
    const id = req.params.id as string;

    const [existing] = await db.select({ id: capacites.id }).from(capacites).where(eq(capacites.id, id)).limit(1);
    if (!existing) throw ApiError.notFound("CAPACITE_NOT_FOUND", "Capacite not found");

    await db.delete(capacites).where(eq(capacites.id, id));
    res.status(204).end();
  },
);

// ========== VERSIONING ==========

// GET /capacites/:id/versions
router.get(
  "/capacites/:id/versions",
  validate({ params: capaciteIdParams }),
  async (req: Request, res: Response) => {
    const db = getDatabase();
    const id = req.params.id as string;

    const [cap] = await db.select({ id: capacites.id }).from(capacites).where(eq(capacites.id, id)).limit(1);
    if (!cap) throw ApiError.notFound("CAPACITE_NOT_FOUND", "Capacite not found");

    const versions = await db
      .select()
      .from(capaciteVersions)
      .where(eq(capaciteVersions.capaciteId, id))
      .orderBy(desc(capaciteVersions.major), desc(capaciteVersions.minor), desc(capaciteVersions.patch));

    res.json({ data: versions });
  },
);

// POST /capacites/:id/versions
router.post(
  "/capacites/:id/versions",
  validate({ params: capaciteIdParams, body: createVersionSchema }),
  auditWrite("capacite_version"),
  async (req: Request, res: Response) => {
    const db = getDatabase();
    const id = req.params.id as string;
    const { version, changelog, configSchema, metadata, sourceUrl, checksum } = req.body;

    const [cap] = await db.select().from(capacites).where(eq(capacites.id, id)).limit(1);
    if (!cap) throw ApiError.notFound("CAPACITE_NOT_FOUND", "Capacite not found");

    const parsed = parseSemver(version);
    if (!parsed) throw ApiError.badRequest("CAPACITE_VERSION_INVALID", "Invalid semver format");

    const existing = await db
      .select({ id: capaciteVersions.id })
      .from(capaciteVersions)
      .where(and(eq(capaciteVersions.capaciteId, id), eq(capaciteVersions.version, version)))
      .limit(1);

    if (existing.length > 0) {
      throw ApiError.conflict("CAPACITE_VERSION_CONFLICT", `Version "${version}" already exists`);
    }

    const [created] = await db
      .insert(capaciteVersions)
      .values({
        capaciteId: id,
        version,
        major: parsed.major,
        minor: parsed.minor,
        patch: parsed.patch,
        prerelease: parsed.prerelease,
        changelog: changelog ?? null,
        configSchema: configSchema ?? null,
        metadata: metadata ?? {},
        sourceUrl: sourceUrl ?? null,
        checksum: checksum ?? null,
        status: "draft",
      })
      .returning();

    res.status(201).json(created);
  },
);

// POST /capacites/:id/versions/:versionId/publish
router.post(
  "/capacites/:id/versions/:versionId/publish",
  validate({ params: versionIdParams }),
  auditWrite("capacite_version", "publish"),
  async (req: Request, res: Response) => {
    const db = getDatabase();
    const { id, versionId } = req.params as { id: string; versionId: string };

    const [ver] = await db
      .select()
      .from(capaciteVersions)
      .where(and(eq(capaciteVersions.id, versionId), eq(capaciteVersions.capaciteId, id)))
      .limit(1);

    if (!ver) throw ApiError.notFound("CAPACITE_VERSION_NOT_FOUND", "Version not found");

    if (ver.status === "published") {
      res.json(ver);
      return;
    }

    const now = new Date();

    const result = await db.transaction(async (tx) => {
      const [published] = await tx
        .update(capaciteVersions)
        .set({ status: "published", publishedAt: now })
        .where(eq(capaciteVersions.id, versionId))
        .returning();

      await tx
        .update(capacites)
        .set({ version: ver.version, updatedAt: now })
        .where(eq(capacites.id, id));

      return published!;
    });

    res.json(result);
  },
);

// GET /capacites/:id/versions/:versionId
router.get(
  "/capacites/:id/versions/:versionId",
  validate({ params: versionIdParams }),
  async (req: Request, res: Response) => {
    const db = getDatabase();
    const { id, versionId } = req.params as { id: string; versionId: string };

    const [ver] = await db
      .select()
      .from(capaciteVersions)
      .where(and(eq(capaciteVersions.id, versionId), eq(capaciteVersions.capaciteId, id)))
      .limit(1);

    if (!ver) throw ApiError.notFound("CAPACITE_VERSION_NOT_FOUND", "Version not found");
    res.json(ver);
  },
);

// ========== DEPENDENCIES ==========

// GET /capacites/:id/dependencies
router.get(
  "/capacites/:id/dependencies",
  validate({ params: capaciteIdParams }),
  async (req: Request, res: Response) => {
    const db = getDatabase();
    const id = req.params.id as string;

    const [cap] = await db.select({ id: capacites.id }).from(capacites).where(eq(capacites.id, id)).limit(1);
    if (!cap) throw ApiError.notFound("CAPACITE_NOT_FOUND", "Capacite not found");

    const deps = await db
      .select({
        id: capaciteDependencies.id,
        dependsOnId: capaciteDependencies.dependsOnId,
        versionConstraint: capaciteDependencies.versionConstraint,
        optional: capaciteDependencies.optional,
        createdAt: capaciteDependencies.createdAt,
        depName: capacites.name,
        depSlug: capacites.slug,
        depVersion: capacites.version,
      })
      .from(capaciteDependencies)
      .innerJoin(capacites, eq(capaciteDependencies.dependsOnId, capacites.id))
      .where(eq(capaciteDependencies.capaciteId, id));

    res.json({ data: deps });
  },
);

// POST /capacites/:id/dependencies
router.post(
  "/capacites/:id/dependencies",
  validate({ params: capaciteIdParams, body: addDependencySchema }),
  auditWrite("capacite_dependency"),
  async (req: Request, res: Response) => {
    const db = getDatabase();
    const id = req.params.id as string;
    const { dependsOnId, versionConstraint, optional } = req.body;

    const [cap] = await db.select({ id: capacites.id }).from(capacites).where(eq(capacites.id, id)).limit(1);
    if (!cap) throw ApiError.notFound("CAPACITE_NOT_FOUND", "Capacite not found");

    if (dependsOnId === id) {
      throw ApiError.badRequest("CAPACITE_DEPENDENCY_CYCLE", "A capacite cannot depend on itself");
    }

    const [target] = await db.select({ id: capacites.id }).from(capacites).where(eq(capacites.id, dependsOnId)).limit(1);
    if (!target) throw ApiError.notFound("CAPACITE_DEPENDENCY_NOT_FOUND", "Dependency target not found");

    // Cycle detection: check if dependsOnId already depends on id (direct or transitive)
    const visited = new Set<string>();
    const queue = [dependsOnId];
    while (queue.length > 0) {
      const current = queue.pop()!;
      if (current === id) {
        throw ApiError.badRequest("CAPACITE_DEPENDENCY_CYCLE", "Adding this dependency would create a cycle");
      }
      if (visited.has(current)) continue;
      visited.add(current);
      const transitive = await db
        .select({ dependsOnId: capaciteDependencies.dependsOnId })
        .from(capaciteDependencies)
        .where(eq(capaciteDependencies.capaciteId, current));
      for (const t of transitive) queue.push(t.dependsOnId);
    }

    const existing = await db
      .select({ id: capaciteDependencies.id })
      .from(capaciteDependencies)
      .where(and(eq(capaciteDependencies.capaciteId, id), eq(capaciteDependencies.dependsOnId, dependsOnId)))
      .limit(1);

    if (existing.length > 0) {
      const [updated] = await db
        .update(capaciteDependencies)
        .set({ versionConstraint: versionConstraint ?? null, optional })
        .where(eq(capaciteDependencies.id, existing[0]!.id))
        .returning();
      res.json(updated);
      return;
    }

    const [created] = await db
      .insert(capaciteDependencies)
      .values({
        capaciteId: id,
        dependsOnId,
        versionConstraint: versionConstraint ?? null,
        optional,
      })
      .returning();

    res.status(201).json(created);
  },
);

// DELETE /capacites/:id/dependencies/:depId
router.delete(
  "/capacites/:id/dependencies/:depId",
  validate({ params: depIdParams }),
  auditWrite("capacite_dependency"),
  async (req: Request, res: Response) => {
    const db = getDatabase();
    const { id, depId } = req.params as { id: string; depId: string };

    const [dep] = await db
      .select({ id: capaciteDependencies.id })
      .from(capaciteDependencies)
      .where(and(eq(capaciteDependencies.id, depId), eq(capaciteDependencies.capaciteId, id)))
      .limit(1);

    if (!dep) throw ApiError.notFound("CAPACITE_DEPENDENCY_NOT_FOUND", "Dependency not found");

    await db.delete(capaciteDependencies).where(eq(capaciteDependencies.id, depId));
    res.status(204).end();
  },
);

// ========== IMPORT / EXPORT ==========

// GET /capacites/:id/export
router.get(
  "/capacites/:id/export",
  validate({ params: capaciteIdParams }),
  async (req: Request, res: Response) => {
    const db = getDatabase();
    const id = req.params.id as string;
    const format = (req.query.format as string) === "yaml" ? "yaml" : "json";

    const [cap] = await db.select().from(capacites).where(eq(capacites.id, id)).limit(1);
    if (!cap) throw ApiError.notFound("CAPACITE_NOT_FOUND", "Capacite not found");

    const [versions, deps] = await Promise.all([
      db.select().from(capaciteVersions).where(eq(capaciteVersions.capaciteId, id)).orderBy(asc(capaciteVersions.major), asc(capaciteVersions.minor), asc(capaciteVersions.patch)),
      db
        .select({ slug: capacites.slug, versionConstraint: capaciteDependencies.versionConstraint, optional: capaciteDependencies.optional })
        .from(capaciteDependencies)
        .innerJoin(capacites, eq(capaciteDependencies.dependsOnId, capacites.id))
        .where(eq(capaciteDependencies.capaciteId, id)),
    ]);

    const payload = {
      name: cap.name,
      slug: cap.slug,
      description: cap.description,
      version: cap.version,
      type: cap.type,
      category: cap.category,
      configSchema: cap.configSchema,
      sourceUrl: cap.sourceUrl,
      icon: cap.icon,
      isPublic: cap.isPublic,
      dependencies: deps.map((d) => ({
        slug: d.slug,
        versionConstraint: d.versionConstraint ?? undefined,
        optional: d.optional,
      })),
      versions: versions.map((v) => ({
        version: v.version,
        changelog: v.changelog ?? undefined,
        configSchema: v.configSchema ?? undefined,
        metadata: v.metadata ?? undefined,
        sourceUrl: v.sourceUrl ?? undefined,
        checksum: v.checksum ?? undefined,
        status: v.status,
      })),
    };

    if (format === "yaml") {
      const yamlStr = jsonToYaml(payload);
      res.setHeader("Content-Type", "text/yaml");
      res.setHeader("Content-Disposition", `attachment; filename="${cap.slug}.yaml"`);
      res.send(yamlStr);
    } else {
      res.setHeader("Content-Disposition", `attachment; filename="${cap.slug}.json"`);
      res.json(payload);
    }
  },
);

// POST /organisations/:orgId/capacites/import
router.post(
  "/organisations/:orgId/capacites/import",
  validate({ params: orgScopedParams, body: importCapaciteSchema }),
  tenantContext,
  auditWrite("capacite", "import"),
  async (req: Request, res: Response) => {
    const orgId = req.organisationId!;
    const { format, data } = req.body;
    const db = getDatabase();

    let parsed: unknown;
    if (typeof data === "string") {
      if (format === "yaml") {
        parsed = yamlToJson(data);
      } else {
        try { parsed = JSON.parse(data); } catch { throw ApiError.badRequest("CAPACITE_IMPORT_INVALID", "Invalid JSON"); }
      }
    } else {
      parsed = data;
    }

    const result = capaciteExportShape.safeParse(parsed);
    if (!result.success) {
      throw ApiError.badRequest("CAPACITE_IMPORT_INVALID", "Import data validation failed", result.error.flatten().fieldErrors);
    }
    const imp = result.data;

    const existing = await db
      .select({ id: capacites.id })
      .from(capacites)
      .where(and(eq(capacites.organisationId, orgId), eq(capacites.slug, imp.slug)))
      .limit(1);

    if (existing.length > 0) {
      throw ApiError.conflict("CAPACITE_SLUG_CONFLICT", `Slug "${imp.slug}" already exists — use update or choose a different slug`);
    }

    const semver = parseSemver(imp.version);
    if (!semver) throw ApiError.badRequest("CAPACITE_VERSION_INVALID", "Invalid version in import data");

    const cap = await db.transaction(async (tx) => {
      const [created] = await tx
        .insert(capacites)
        .values({
          organisationId: orgId,
          name: imp.name,
          slug: imp.slug,
          description: imp.description ?? null,
          version: imp.version,
          type: imp.type ?? "custom",
          category: imp.category ?? null,
          configSchema: imp.configSchema ?? null,
          sourceUrl: imp.sourceUrl ?? null,
          icon: imp.icon ?? null,
          isPublic: imp.isPublic ?? false,
          createdByUserId: req.user!.sub,
        })
        .returning();

      // Import versions
      const versionEntries = imp.versions ?? [{ version: imp.version, status: "published" }];
      for (const v of versionEntries) {
        const sv = parseSemver(v.version);
        if (!sv) continue;
        await tx.insert(capaciteVersions).values({
          capaciteId: created!.id,
          version: v.version,
          major: sv.major,
          minor: sv.minor,
          patch: sv.patch,
          prerelease: sv.prerelease,
          changelog: v.changelog ?? null,
          configSchema: v.configSchema ?? null,
          metadata: v.metadata ?? {},
          sourceUrl: v.sourceUrl ?? null,
          checksum: v.checksum ?? null,
          status: v.status ?? "draft",
          publishedAt: v.status === "published" ? new Date() : null,
        });
      }

      // Resolve and import dependencies by slug
      if (imp.dependencies?.length) {
        for (const dep of imp.dependencies) {
          const [target] = await tx
            .select({ id: capacites.id })
            .from(capacites)
            .where(and(eq(capacites.organisationId, orgId), eq(capacites.slug, dep.slug)))
            .limit(1);

          if (target) {
            await tx.insert(capaciteDependencies).values({
              capaciteId: created!.id,
              dependsOnId: target.id,
              versionConstraint: dep.versionConstraint ?? null,
              optional: dep.optional ?? false,
            });
          }
        }
      }

      return created!;
    });

    res.status(201).json(cap);
  },
);

// POST /organisations/:orgId/capacites/bulk-export
router.post(
  "/organisations/:orgId/capacites/bulk-export",
  validate({ params: orgScopedParams }),
  tenantContext,
  auditWrite("capacite", "bulk_export"),
  async (req: Request, res: Response) => {
    const orgId = req.organisationId!;
    const format = (req.query.format as string) === "yaml" ? "yaml" : "json";
    const ids: string[] | undefined = req.body.ids;
    const db = getDatabase();

    const conditions = [eq(capacites.organisationId, orgId)];
    if (ids?.length) conditions.push(inArray(capacites.id, ids));
    const where = and(...conditions);

    const caps = await db.select().from(capacites).where(where).orderBy(asc(capacites.name));
    const capIds = caps.map((c) => c.id);

    const [allVersions, allDeps] = capIds.length
      ? await Promise.all([
          db.select().from(capaciteVersions).where(inArray(capaciteVersions.capaciteId, capIds)),
          db
            .select({ capaciteId: capaciteDependencies.capaciteId, slug: capacites.slug, versionConstraint: capaciteDependencies.versionConstraint, optional: capaciteDependencies.optional })
            .from(capaciteDependencies)
            .innerJoin(capacites, eq(capaciteDependencies.dependsOnId, capacites.id))
            .where(inArray(capaciteDependencies.capaciteId, capIds)),
        ])
      : [[], []];

    const versionsByCapId = new Map<string, typeof allVersions>();
    for (const v of allVersions) {
      const arr = versionsByCapId.get(v.capaciteId) ?? [];
      arr.push(v);
      versionsByCapId.set(v.capaciteId, arr);
    }

    const depsByCapId = new Map<string, typeof allDeps>();
    for (const d of allDeps) {
      const arr = depsByCapId.get(d.capaciteId) ?? [];
      arr.push(d);
      depsByCapId.set(d.capaciteId, arr);
    }

    const payload = caps.map((cap) => ({
      name: cap.name,
      slug: cap.slug,
      description: cap.description,
      version: cap.version,
      type: cap.type,
      category: cap.category,
      configSchema: cap.configSchema,
      sourceUrl: cap.sourceUrl,
      icon: cap.icon,
      isPublic: cap.isPublic,
      dependencies: (depsByCapId.get(cap.id) ?? []).map((d) => ({
        slug: d.slug,
        versionConstraint: d.versionConstraint ?? undefined,
        optional: d.optional,
      })),
      versions: (versionsByCapId.get(cap.id) ?? []).map((v) => ({
        version: v.version,
        changelog: v.changelog ?? undefined,
        configSchema: v.configSchema ?? undefined,
        metadata: v.metadata ?? undefined,
        sourceUrl: v.sourceUrl ?? undefined,
        checksum: v.checksum ?? undefined,
        status: v.status,
      })),
    }));

    if (format === "yaml") {
      const yamlStr = jsonToYaml({ capacites: payload });
      res.setHeader("Content-Type", "text/yaml");
      res.send(yamlStr);
    } else {
      res.json({ capacites: payload });
    }
  },
);

// ========== YAML helpers (lightweight, no external dep) ==========

function jsonToYaml(obj: unknown, indent = 0): string {
  const pad = "  ".repeat(indent);
  if (obj === null || obj === undefined) return "null";
  if (typeof obj === "string") {
    if (obj.includes("\n") || obj.includes(":") || obj.includes("#") || obj.includes("'") || obj.includes('"')) {
      return `"${obj.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\n/g, "\\n")}"`;
    }
    return obj;
  }
  if (typeof obj === "number" || typeof obj === "boolean") return String(obj);
  if (Array.isArray(obj)) {
    if (obj.length === 0) return "[]";
    return obj.map((item) => {
      const val = jsonToYaml(item, indent + 1);
      if (typeof item === "object" && item !== null && !Array.isArray(item)) {
        const lines = val.split("\n");
        return `${pad}- ${lines[0]}\n${lines.slice(1).map((l) => `${pad}  ${l}`).join("\n")}`;
      }
      return `${pad}- ${val}`;
    }).join("\n");
  }
  if (typeof obj === "object") {
    const entries = Object.entries(obj).filter(([, v]) => v !== undefined);
    if (entries.length === 0) return "{}";
    return entries.map(([key, value]) => {
      if (typeof value === "object" && value !== null) {
        return `${pad}${key}:\n${jsonToYaml(value, indent + 1)}`;
      }
      return `${pad}${key}: ${jsonToYaml(value, indent)}`;
    }).join("\n");
  }
  return String(obj);
}

function yamlToJson(yaml: string): unknown {
  // Lightweight YAML parser for simple structured data
  // For production, consider js-yaml, but this covers the import/export contract
  try {
    // Try JSON first (YAML is a superset of JSON)
    return JSON.parse(yaml);
  } catch {
    // Basic YAML parsing for key: value structures
    const lines = yaml.split("\n");
    return parseYamlLines(lines, 0, 0).value;
  }
}

function parseYamlLines(lines: string[], start: number, baseIndent: number): { value: unknown; nextLine: number } {
  const result: Record<string, unknown> = {};
  let i = start;

  while (i < lines.length) {
    const line = lines[i]!;
    if (line.trim() === "" || line.trim().startsWith("#")) { i++; continue; }

    const lineIndent = line.length - line.trimStart().length;
    if (lineIndent < baseIndent) break;

    const trimmed = line.trimStart();

    if (trimmed.startsWith("- ")) {
      const arr: unknown[] = [];
      while (i < lines.length) {
        const curr = lines[i]!;
        if (curr.trim() === "" || curr.trim().startsWith("#")) { i++; continue; }
        const ci = curr.length - curr.trimStart().length;
        if (ci < baseIndent) break;
        const ct = curr.trimStart();
        if (!ct.startsWith("- ")) break;
        arr.push(parseYamlValue(ct.slice(2)));
        i++;
      }
      return { value: arr, nextLine: i };
    }

    const colonIdx = trimmed.indexOf(":");
    if (colonIdx === -1) { i++; continue; }

    const key = trimmed.slice(0, colonIdx).trim();
    const afterColon = trimmed.slice(colonIdx + 1).trim();

    if (afterColon === "" || afterColon === "|" || afterColon === ">") {
      const nextNonEmpty = findNextNonEmpty(lines, i + 1);
      if (nextNonEmpty < lines.length) {
        const nextIndent = lines[nextNonEmpty]!.length - lines[nextNonEmpty]!.trimStart().length;
        if (nextIndent > lineIndent) {
          const sub = parseYamlLines(lines, i + 1, nextIndent);
          result[key] = sub.value;
          i = sub.nextLine;
          continue;
        }
      }
      result[key] = null;
      i++;
    } else {
      result[key] = parseYamlValue(afterColon);
      i++;
    }
  }

  return { value: result, nextLine: i };
}

function findNextNonEmpty(lines: string[], start: number): number {
  for (let i = start; i < lines.length; i++) {
    if (lines[i]!.trim() !== "" && !lines[i]!.trim().startsWith("#")) return i;
  }
  return lines.length;
}

function parseYamlValue(s: string): unknown {
  if (s === "null" || s === "~") return null;
  if (s === "true") return true;
  if (s === "false") return false;
  if (s === "[]") return [];
  if (s === "{}") return {};
  if (/^-?\d+$/.test(s)) return parseInt(s, 10);
  if (/^-?\d+\.\d+$/.test(s)) return parseFloat(s);
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) {
    return s.slice(1, -1);
  }
  return s;
}

// ========== TEMPLATES ==========

// GET /capacites/templates — List all built-in templates
router.get(
  "/capacites/templates",
  async (_req: Request, res: Response) => {
    res.json({ data: BUILTIN_TEMPLATES });
  },
);

// GET /capacites/templates/:slug — Get template detail
router.get(
  "/capacites/templates/:slug",
  async (req: Request, res: Response) => {
    const slug = req.params.slug as string;
    const template = getTemplate(slug);
    if (!template) throw ApiError.notFound("NOT_FOUND", `Template "${slug}" not found`);
    res.json(template);
  },
);

// POST /organisations/:orgId/capacites/from-template — Instantiate capacite from template
router.post(
  "/organisations/:orgId/capacites/from-template",
  validate({
    params: orgScopedParams,
    body: z.object({
      templateSlug: z.string(),
      name: z.string().min(1).max(255).optional(),
      slug: z.string().min(1).max(100).regex(/^[a-z0-9-]+$/).optional(),
      config: z.record(z.string(), z.unknown()).optional(),
    }),
  }),
  tenantContext,
  auditWrite("capacite", "from_template"),
  async (req: Request, res: Response) => {
    const orgId = req.organisationId!;
    const { templateSlug, name, slug, config } = req.body;
    const db = getDatabase();

    const template = getTemplate(templateSlug);
    if (!template) throw ApiError.notFound("NOT_FOUND", `Template "${templateSlug}" not found`);

    const finalSlug = slug ?? template.slug;
    const finalName = name ?? template.name;

    const existing = await db
      .select({ id: capacites.id })
      .from(capacites)
      .where(and(eq(capacites.organisationId, orgId), eq(capacites.slug, finalSlug)))
      .limit(1);

    if (existing.length > 0) {
      throw ApiError.conflict("CAPACITE_SLUG_CONFLICT", `Slug "${finalSlug}" already exists`);
    }

    const parsed = parseSemver(template.version)!;

    const cap = await db.transaction(async (tx) => {
      const mergedConfig = config
        ? { ...template.configSchema, properties: { ...(template.configSchema.properties as Record<string, unknown>), ...config } }
        : template.configSchema;

      const [created] = await tx
        .insert(capacites)
        .values({
          organisationId: orgId,
          name: finalName,
          slug: finalSlug,
          description: template.description,
          version: template.version,
          type: template.type,
          category: template.category,
          configSchema: mergedConfig,
          icon: template.icon,
          isPublic: false,
          createdByUserId: req.user!.sub,
        })
        .returning();

      await tx.insert(capaciteVersions).values({
        capaciteId: created!.id,
        version: template.version,
        major: parsed.major,
        minor: parsed.minor,
        patch: parsed.patch,
        prerelease: parsed.prerelease,
        configSchema: mergedConfig,
        status: "published",
        publishedAt: new Date(),
        metadata: { fromTemplate: templateSlug },
      });

      return created!;
    });

    res.status(201).json({ ...cap, fromTemplate: templateSlug });
  },
);

// ========== SDK / SCAFFOLD ==========

// POST /capacites/sdk/scaffold — Generate project scaffold for a new capacite
router.post(
  "/capacites/sdk/scaffold",
  validate({
    body: z.object({
      name: z.string().min(1).max(255),
      slug: z.string().min(1).max(100).regex(/^[a-z0-9-]+$/),
      type: z.enum(["custom", "tool", "knowledge", "integration", "template"]).default("custom"),
      templateSlug: z.string().optional(),
    }),
  }),
  auditWrite("capacite", "scaffold"),
  async (req: Request, res: Response) => {
    const { name, slug, type, templateSlug } = req.body;

    if (templateSlug) {
      const template = getTemplate(templateSlug);
      if (!template) throw ApiError.notFound("NOT_FOUND", `Template "${templateSlug}" not found`);
    }

    const scaffold = generateSdkScaffold(name, slug, type);

    res.json({
      name,
      slug,
      type,
      templateSlug: templateSlug ?? null,
      files: scaffold.files,
    });
  },
);

export default router;
