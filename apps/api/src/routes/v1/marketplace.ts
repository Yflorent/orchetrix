import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { eq, and, or, ilike, count, desc, asc, isNotNull } from "drizzle-orm";
import {
  getDatabase,
  capacites,
  capaciteVersions,
  marketplaceListings,
  marketplaceRatings,
  marketplaceInstallations,
  organisations,
} from "@orchestrix/db";
import { authenticate } from "../../middleware/auth.js";
import { resolveDefaultOrgId, tenantContext } from "../../middleware/tenant.js";
import { validate } from "../../middleware/validation.js";
import { requirePermission } from "../../middleware/permission.js";
import { ApiError } from "../../errors/index.js";
import { auditWrite } from "../../middleware/audit-write.js";

const router = Router();
router.param("orgId", resolveDefaultOrgId);

// --- Zod schemas ---

const orgScopedParams = z.object({ orgId: z.string().uuid() });
const listingIdParams = z.object({ id: z.string().uuid() });
const createListingSchema = z.object({
  capaciteId: z.string().uuid(),
  title: z.string().min(1).max(500),
  shortDescription: z.string().max(300).optional(),
  longDescription: z.string().optional(),
  category: z.string().min(1).max(100),
  tags: z.array(z.string()).default([]),
  icon: z.string().max(10).optional(),
  bannerUrl: z.string().url().optional(),
  screenshotUrls: z.array(z.string().url()).default([]),
  pricingModel: z.enum(["free", "paid", "freemium"]).default("free"),
  priceCents: z.number().int().min(0).default(0),
  currency: z.string().length(3).default("EUR"),
});

const updateListingSchema = z.object({
  title: z.string().min(1).max(500).optional(),
  shortDescription: z.string().max(300).nullable().optional(),
  longDescription: z.string().nullable().optional(),
  category: z.string().min(1).max(100).optional(),
  tags: z.array(z.string()).optional(),
  icon: z.string().max(10).nullable().optional(),
  bannerUrl: z.string().url().nullable().optional(),
  screenshotUrls: z.array(z.string().url()).optional(),
  pricingModel: z.enum(["free", "paid", "freemium"]).optional(),
  priceCents: z.number().int().min(0).optional(),
  currency: z.string().length(3).optional(),
});

const listMarketplaceQuery = z.object({
  category: z.string().optional(),
  tags: z.string().optional(),
  pricingModel: z.string().optional(),
  featured: z.coerce.boolean().optional(),
  q: z.string().optional(),
  sort: z.enum(["recent", "popular", "rating", "name"]).default("recent"),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(30),
});

const createRatingSchema = z.object({
  rating: z.number().int().min(1).max(5),
  title: z.string().max(255).optional(),
  review: z.string().optional(),
});

const installSchema = z.object({
  versionId: z.string().uuid().optional(),
  config: z.record(z.string(), z.unknown()).optional(),
  autoUpdate: z.boolean().default(true),
});

router.use(authenticate);

// ========== LISTINGS ==========

// POST /organisations/:orgId/marketplace/listings
router.post(
  "/organisations/:orgId/marketplace/listings",
  validate({ params: orgScopedParams, body: createListingSchema }),
  tenantContext,
  requirePermission("marketplace", "publish"),
  auditWrite("marketplace_listing"),
  async (req: Request, res: Response) => {
    const orgId = req.organisationId!;
    const { capaciteId, title, shortDescription, longDescription, category, tags, icon, bannerUrl, screenshotUrls, pricingModel, priceCents, currency } = req.body;
    const db = getDatabase();

    const [cap] = await db
      .select({ id: capacites.id, organisationId: capacites.organisationId })
      .from(capacites)
      .where(eq(capacites.id, capaciteId))
      .limit(1);

    if (!cap) throw ApiError.notFound("CAPACITE_NOT_FOUND", "Capacite not found");
    if (cap.organisationId !== orgId) {
      throw ApiError.forbidden("Can only publish capacites from your own organisation");
    }

    const existing = await db
      .select({ id: marketplaceListings.id })
      .from(marketplaceListings)
      .where(eq(marketplaceListings.capaciteId, capaciteId))
      .limit(1);

    if (existing.length > 0) {
      throw ApiError.conflict("CAPACITE_SLUG_CONFLICT", "This capacite already has a marketplace listing");
    }

    const [listing] = await db
      .insert(marketplaceListings)
      .values({
        capaciteId,
        organisationId: orgId,
        title,
        shortDescription: shortDescription ?? null,
        longDescription: longDescription ?? null,
        category,
        tags,
        icon: icon ?? null,
        bannerUrl: bannerUrl ?? null,
        screenshotUrls,
        pricingModel,
        priceCents,
        currency,
        status: "draft",
      })
      .returning();

    res.status(201).json(listing);
  },
);

// GET /organisations/:orgId/marketplace/listings — Org-scoped search
router.get(
  "/organisations/:orgId/marketplace/listings",
  validate({ params: orgScopedParams, query: listMarketplaceQuery }),
  tenantContext,
  async (req: Request, res: Response) => {
    const orgId = req.organisationId!;
    const { category, tags, pricingModel, featured, q, sort, page, limit } = listMarketplaceQuery.parse(req.query);
    const db = getDatabase();
    const offset = (page - 1) * limit;

    const conditions = [eq(marketplaceListings.status, "published")];

    if (category) conditions.push(eq(marketplaceListings.category, category));
    if (pricingModel) conditions.push(eq(marketplaceListings.pricingModel, pricingModel));
    if (featured) conditions.push(isNotNull(marketplaceListings.featuredAt));
    if (q) {
      conditions.push(
        or(
          ilike(marketplaceListings.title, `%${q}%`),
          ilike(marketplaceListings.shortDescription, `%${q}%`),
          ilike(marketplaceListings.longDescription, `%${q}%`),
        )!,
      );
    }

    const where = and(...conditions);

    const orderBy = sort === "popular" ? desc(marketplaceListings.installCount)
      : sort === "rating" ? desc(marketplaceListings.avgRating)
      : sort === "name" ? asc(marketplaceListings.title)
      : desc(marketplaceListings.publishedAt);

    const [items, countResult, installedIds] = await Promise.all([
      db
        .select({
          id: marketplaceListings.id,
          capaciteId: marketplaceListings.capaciteId,
          organisationId: marketplaceListings.organisationId,
          title: marketplaceListings.title,
          shortDescription: marketplaceListings.shortDescription,
          longDescription: marketplaceListings.longDescription,
          category: marketplaceListings.category,
          tags: marketplaceListings.tags,
          icon: marketplaceListings.icon,
          bannerUrl: marketplaceListings.bannerUrl,
          screenshotUrls: marketplaceListings.screenshotUrls,
          pricingModel: marketplaceListings.pricingModel,
          priceCents: marketplaceListings.priceCents,
          currency: marketplaceListings.currency,
          status: marketplaceListings.status,
          installCount: marketplaceListings.installCount,
          avgRating: marketplaceListings.avgRating,
          ratingCount: marketplaceListings.ratingCount,
          featuredAt: marketplaceListings.featuredAt,
          publishedAt: marketplaceListings.publishedAt,
          updatedAt: marketplaceListings.updatedAt,
          capSlug: capacites.slug,
          capVersion: capacites.version,
          orgName: organisations.name,
          orgLogo: organisations.logoUrl,
        })
        .from(marketplaceListings)
        .innerJoin(capacites, eq(marketplaceListings.capaciteId, capacites.id))
        .innerJoin(organisations, eq(marketplaceListings.organisationId, organisations.id))
        .where(where)
        .orderBy(orderBy)
        .limit(limit)
        .offset(offset),
      db.select({ total: count() }).from(marketplaceListings).where(where),
      db
        .select({ listingId: marketplaceInstallations.listingId })
        .from(marketplaceInstallations)
        .where(and(eq(marketplaceInstallations.organisationId, orgId), eq(marketplaceInstallations.status, "active"))),
    ]);

    const installedSet = new Set(installedIds.map((r) => r.listingId));

    let filtered = items;
    if (tags) {
      const tagList = tags.split(",").map((t) => t.trim().toLowerCase());
      filtered = items.filter((item) => {
        const itemTags = (item.tags as string[]) ?? [];
        return tagList.some((t) => itemTags.map((it) => it.toLowerCase()).includes(t));
      });
    }

    const data = filtered.map((item) => ({
      id: item.id,
      capaciteId: item.capaciteId,
      title: item.title,
      slug: item.capSlug,
      shortDescription: item.shortDescription ?? "",
      longDescription: item.longDescription ?? null,
      category: item.category,
      tags: (item.tags as string[]) ?? [],
      icon: item.icon ?? "📦",
      bannerUrl: item.bannerUrl ?? null,
      screenshotUrls: (item.screenshotUrls as string[]) ?? [],
      pricingModel: item.pricingModel,
      priceCents: item.priceCents ?? 0,
      currency: item.currency ?? "EUR",
      status: item.status,
      version: item.capVersion ?? "1.0.0",
      author: {
        id: item.organisationId,
        name: item.orgName,
        icon: item.orgLogo ?? null,
      },
      installCount: item.installCount,
      avgRating: item.avgRating ?? null,
      ratingCount: item.ratingCount,
      isFeatured: item.featuredAt != null,
      isInstalled: installedSet.has(item.id),
      publishedAt: item.publishedAt?.toISOString() ?? null,
      updatedAt: item.updatedAt.toISOString(),
    }));

    res.json({
      data,
      pagination: { page, limit, total: countResult[0]?.total ?? 0, totalPages: Math.ceil((countResult[0]?.total ?? 0) / limit) },
    });
  },
);

// GET /marketplace/listings — Public search
router.get(
  "/marketplace/listings",
  validate({ query: listMarketplaceQuery }),
  async (req: Request, res: Response) => {
    const { category, tags, pricingModel, featured, q, sort, page, limit } = listMarketplaceQuery.parse(req.query);
    const db = getDatabase();
    const offset = (page - 1) * limit;

    const conditions = [eq(marketplaceListings.status, "published")];

    if (category) conditions.push(eq(marketplaceListings.category, category));
    if (pricingModel) conditions.push(eq(marketplaceListings.pricingModel, pricingModel));
    if (featured) conditions.push(isNotNull(marketplaceListings.featuredAt));
    if (q) {
      conditions.push(
        or(
          ilike(marketplaceListings.title, `%${q}%`),
          ilike(marketplaceListings.shortDescription, `%${q}%`),
          ilike(marketplaceListings.longDescription, `%${q}%`),
        )!,
      );
    }

    const where = and(...conditions);

    const orderBy = sort === "popular" ? desc(marketplaceListings.installCount)
      : sort === "rating" ? desc(marketplaceListings.avgRating)
      : sort === "name" ? asc(marketplaceListings.title)
      : desc(marketplaceListings.publishedAt);

    const [items, countResult] = await Promise.all([
      db
        .select({
          id: marketplaceListings.id,
          capaciteId: marketplaceListings.capaciteId,
          organisationId: marketplaceListings.organisationId,
          title: marketplaceListings.title,
          shortDescription: marketplaceListings.shortDescription,
          longDescription: marketplaceListings.longDescription,
          category: marketplaceListings.category,
          tags: marketplaceListings.tags,
          icon: marketplaceListings.icon,
          bannerUrl: marketplaceListings.bannerUrl,
          screenshotUrls: marketplaceListings.screenshotUrls,
          pricingModel: marketplaceListings.pricingModel,
          priceCents: marketplaceListings.priceCents,
          currency: marketplaceListings.currency,
          status: marketplaceListings.status,
          installCount: marketplaceListings.installCount,
          avgRating: marketplaceListings.avgRating,
          ratingCount: marketplaceListings.ratingCount,
          featuredAt: marketplaceListings.featuredAt,
          publishedAt: marketplaceListings.publishedAt,
          updatedAt: marketplaceListings.updatedAt,
          capSlug: capacites.slug,
          capVersion: capacites.version,
          orgName: organisations.name,
          orgLogo: organisations.logoUrl,
        })
        .from(marketplaceListings)
        .innerJoin(capacites, eq(marketplaceListings.capaciteId, capacites.id))
        .innerJoin(organisations, eq(marketplaceListings.organisationId, organisations.id))
        .where(where)
        .orderBy(orderBy)
        .limit(limit)
        .offset(offset),
      db.select({ total: count() }).from(marketplaceListings).where(where),
    ]);

    // Tag filtering in-app since tags is JSONB
    let filtered = items;
    if (tags) {
      const tagList = tags.split(",").map((t) => t.trim().toLowerCase());
      filtered = items.filter((item) => {
        const itemTags = (item.tags as string[]) ?? [];
        return tagList.some((t) => itemTags.map((it) => it.toLowerCase()).includes(t));
      });
    }

    const data = filtered.map((item) => ({
      id: item.id,
      capaciteId: item.capaciteId,
      title: item.title,
      slug: item.capSlug,
      shortDescription: item.shortDescription ?? "",
      longDescription: item.longDescription ?? null,
      category: item.category,
      tags: (item.tags as string[]) ?? [],
      icon: item.icon ?? "📦",
      bannerUrl: item.bannerUrl ?? null,
      screenshotUrls: (item.screenshotUrls as string[]) ?? [],
      pricingModel: item.pricingModel,
      priceCents: item.priceCents ?? 0,
      currency: item.currency ?? "EUR",
      status: item.status,
      version: item.capVersion ?? "1.0.0",
      author: {
        id: item.organisationId,
        name: item.orgName,
        icon: item.orgLogo ?? null,
      },
      installCount: item.installCount,
      avgRating: item.avgRating ?? null,
      ratingCount: item.ratingCount,
      isFeatured: item.featuredAt != null,
      isInstalled: false,
      publishedAt: item.publishedAt?.toISOString() ?? null,
      updatedAt: item.updatedAt.toISOString(),
    }));

    res.json({
      data,
      pagination: { page, limit, total: countResult[0]?.total ?? 0, totalPages: Math.ceil((countResult[0]?.total ?? 0) / limit) },
    });
  },
);

// GET /marketplace/listings/:id
router.get(
  "/marketplace/listings/:id",
  validate({ params: listingIdParams }),
  async (req: Request, res: Response) => {
    const db = getDatabase();
    const id = req.params.id as string;

    const [listing] = await db
      .select()
      .from(marketplaceListings)
      .where(eq(marketplaceListings.id, id))
      .limit(1);

    if (!listing) throw ApiError.notFound("NOT_FOUND", "Listing not found");

    const [cap, ratings, recentRatings] = await Promise.all([
      db.select().from(capacites).where(eq(capacites.id, listing.capaciteId)).limit(1),
      db.select({ total: count() }).from(marketplaceRatings).where(eq(marketplaceRatings.listingId, id)),
      db.select().from(marketplaceRatings).where(eq(marketplaceRatings.listingId, id)).orderBy(desc(marketplaceRatings.createdAt)).limit(5),
    ]);

    res.json({
      ...listing,
      capacite: cap[0] ?? null,
      ratingCount: ratings[0]?.total ?? 0,
      recentRatings,
    });
  },
);

// PATCH /marketplace/listings/:id
router.patch(
  "/marketplace/listings/:id",
  validate({ params: listingIdParams, body: updateListingSchema }),
  requirePermission("marketplace", "publish"),
  auditWrite("marketplace_listing"),
  async (req: Request, res: Response) => {
    const db = getDatabase();
    const id = req.params.id as string;

    const [existing] = await db.select().from(marketplaceListings).where(eq(marketplaceListings.id, id)).limit(1);
    if (!existing) throw ApiError.notFound("NOT_FOUND", "Listing not found");

    const updates: Record<string, unknown> = { updatedAt: new Date() };
    const { title, shortDescription, longDescription, category, tags, icon, bannerUrl, screenshotUrls, pricingModel, priceCents, currency } = req.body;

    if (title !== undefined) updates.title = title;
    if (shortDescription !== undefined) updates.shortDescription = shortDescription;
    if (longDescription !== undefined) updates.longDescription = longDescription;
    if (category !== undefined) updates.category = category;
    if (tags !== undefined) updates.tags = tags;
    if (icon !== undefined) updates.icon = icon;
    if (bannerUrl !== undefined) updates.bannerUrl = bannerUrl;
    if (screenshotUrls !== undefined) updates.screenshotUrls = screenshotUrls;
    if (pricingModel !== undefined) updates.pricingModel = pricingModel;
    if (priceCents !== undefined) updates.priceCents = priceCents;
    if (currency !== undefined) updates.currency = currency;

    const [updated] = await db.update(marketplaceListings).set(updates).where(eq(marketplaceListings.id, id)).returning();
    res.json(updated);
  },
);

// POST /marketplace/listings/:id/submit — Submit for review
router.post(
  "/marketplace/listings/:id/submit",
  validate({ params: listingIdParams }),
  requirePermission("marketplace", "publish"),
  auditWrite("marketplace_listing", "submit"),
  async (req: Request, res: Response) => {
    const db = getDatabase();
    const id = req.params.id as string;

    const [listing] = await db.select().from(marketplaceListings).where(eq(marketplaceListings.id, id)).limit(1);
    if (!listing) throw ApiError.notFound("NOT_FOUND", "Listing not found");

    if (listing.status !== "draft") {
      throw ApiError.badRequest("VALIDATION_ERROR", `Cannot submit listing in "${listing.status}" status`);
    }

    const [updated] = await db
      .update(marketplaceListings)
      .set({ status: "in_review", updatedAt: new Date() })
      .where(eq(marketplaceListings.id, id))
      .returning();

    res.json(updated);
  },
);

// POST /marketplace/listings/:id/publish — Approve and publish
router.post(
  "/marketplace/listings/:id/publish",
  validate({ params: listingIdParams }),
  requirePermission("marketplace", "publish"),
  auditWrite("marketplace_listing", "publish"),
  async (req: Request, res: Response) => {
    const db = getDatabase();
    const id = req.params.id as string;

    const [listing] = await db.select().from(marketplaceListings).where(eq(marketplaceListings.id, id)).limit(1);
    if (!listing) throw ApiError.notFound("NOT_FOUND", "Listing not found");

    if (listing.status !== "in_review" && listing.status !== "draft") {
      throw ApiError.badRequest("VALIDATION_ERROR", `Cannot publish listing in "${listing.status}" status`);
    }

    const now = new Date();
    const result = await db.transaction(async (tx) => {
      const [published] = await tx
        .update(marketplaceListings)
        .set({
          status: "published",
          publishedAt: now,
          reviewedAt: now,
          reviewedByUserId: req.user!.sub,
          updatedAt: now,
        })
        .where(eq(marketplaceListings.id, id))
        .returning();

      await tx
        .update(capacites)
        .set({ isPublic: true, updatedAt: now })
        .where(eq(capacites.id, listing.capaciteId));

      return published!;
    });

    res.json(result);
  },
);

// POST /marketplace/listings/:id/unpublish
router.post(
  "/marketplace/listings/:id/unpublish",
  validate({ params: listingIdParams }),
  requirePermission("marketplace", "publish"),
  auditWrite("marketplace_listing", "unpublish"),
  async (req: Request, res: Response) => {
    const db = getDatabase();
    const id = req.params.id as string;

    const [listing] = await db.select().from(marketplaceListings).where(eq(marketplaceListings.id, id)).limit(1);
    if (!listing) throw ApiError.notFound("NOT_FOUND", "Listing not found");

    const [updated] = await db
      .update(marketplaceListings)
      .set({ status: "draft", updatedAt: new Date() })
      .where(eq(marketplaceListings.id, id))
      .returning();

    res.json(updated);
  },
);

// DELETE /marketplace/listings/:id
router.delete(
  "/marketplace/listings/:id",
  validate({ params: listingIdParams }),
  requirePermission("marketplace", "publish"),
  auditWrite("marketplace_listing"),
  async (req: Request, res: Response) => {
    const db = getDatabase();
    const id = req.params.id as string;

    const [listing] = await db.select({ id: marketplaceListings.id }).from(marketplaceListings).where(eq(marketplaceListings.id, id)).limit(1);
    if (!listing) throw ApiError.notFound("NOT_FOUND", "Listing not found");

    await db.delete(marketplaceListings).where(eq(marketplaceListings.id, id));
    res.status(204).end();
  },
);

// ========== RATINGS ==========

// GET /marketplace/listings/:id/ratings
router.get(
  "/marketplace/listings/:id/ratings",
  validate({ params: listingIdParams }),
  async (req: Request, res: Response) => {
    const db = getDatabase();
    const id = req.params.id as string;
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
    const offset = (page - 1) * limit;

    const [items, countResult] = await Promise.all([
      db
        .select()
        .from(marketplaceRatings)
        .where(and(eq(marketplaceRatings.listingId, id), eq(marketplaceRatings.status, "published")))
        .orderBy(desc(marketplaceRatings.createdAt))
        .limit(limit)
        .offset(offset),
      db
        .select({ total: count() })
        .from(marketplaceRatings)
        .where(and(eq(marketplaceRatings.listingId, id), eq(marketplaceRatings.status, "published"))),
    ]);

    res.json({
      data: items,
      pagination: { page, limit, total: countResult[0]?.total ?? 0, totalPages: Math.ceil((countResult[0]?.total ?? 0) / limit) },
    });
  },
);

// POST /organisations/:orgId/marketplace/listings/:id/ratings
router.post(
  "/organisations/:orgId/marketplace/listings/:id/ratings",
  validate({ params: z.object({ orgId: z.string().uuid(), id: z.string().uuid() }), body: createRatingSchema }),
  tenantContext,
  auditWrite("marketplace_rating"),
  async (req: Request, res: Response) => {
    const orgId = req.organisationId!;
    const listingId = req.params.id as string;
    const { rating, title, review } = req.body;
    const db = getDatabase();

    const [listing] = await db
      .select({ id: marketplaceListings.id, organisationId: marketplaceListings.organisationId })
      .from(marketplaceListings)
      .where(eq(marketplaceListings.id, listingId))
      .limit(1);

    if (!listing) throw ApiError.notFound("NOT_FOUND", "Listing not found");

    if (listing.organisationId === orgId) {
      throw ApiError.badRequest("VALIDATION_ERROR", "Cannot rate your own listing");
    }

    const existing = await db
      .select({ id: marketplaceRatings.id })
      .from(marketplaceRatings)
      .where(and(eq(marketplaceRatings.listingId, listingId), eq(marketplaceRatings.organisationId, orgId)))
      .limit(1);

    if (existing.length > 0) {
      throw ApiError.conflict("VALIDATION_ERROR", "Your organisation has already rated this listing");
    }

    const result = await db.transaction(async (tx) => {
      const [created] = await tx
        .insert(marketplaceRatings)
        .values({
          listingId,
          organisationId: orgId,
          userId: req.user!.sub,
          rating,
          title: title ?? null,
          review: review ?? null,
        })
        .returning();

      const allRatings = await tx
        .select({ rating: marketplaceRatings.rating })
        .from(marketplaceRatings)
        .where(and(eq(marketplaceRatings.listingId, listingId), eq(marketplaceRatings.status, "published")));

      const sum = allRatings.reduce((acc, r) => acc + r.rating, 0);
      const avg = Math.round(sum / allRatings.length);

      await tx
        .update(marketplaceListings)
        .set({ avgRating: avg, ratingCount: allRatings.length, updatedAt: new Date() })
        .where(eq(marketplaceListings.id, listingId));

      return created!;
    });

    res.status(201).json(result);
  },
);

// ========== INSTALLATIONS ==========

// POST /organisations/:orgId/marketplace/listings/:id/install
router.post(
  "/organisations/:orgId/marketplace/listings/:id/install",
  validate({ params: z.object({ orgId: z.string().uuid(), id: z.string().uuid() }), body: installSchema }),
  tenantContext,
  auditWrite("marketplace_install", "install"),
  async (req: Request, res: Response) => {
    const orgId = req.organisationId!;
    const listingId = req.params.id as string;
    const { versionId, config, autoUpdate } = req.body;
    const db = getDatabase();

    const [listing] = await db
      .select()
      .from(marketplaceListings)
      .where(and(eq(marketplaceListings.id, listingId), eq(marketplaceListings.status, "published")))
      .limit(1);

    if (!listing) throw ApiError.notFound("NOT_FOUND", "Listing not found or not published");

    const existing = await db
      .select({ id: marketplaceInstallations.id, status: marketplaceInstallations.status })
      .from(marketplaceInstallations)
      .where(and(eq(marketplaceInstallations.listingId, listingId), eq(marketplaceInstallations.organisationId, orgId)))
      .limit(1);

    if (existing.length > 0 && existing[0]!.status === "active") {
      throw ApiError.conflict("VALIDATION_ERROR", "Already installed in this organisation");
    }

    let resolvedVersionId = versionId ?? null;
    if (!resolvedVersionId) {
      const [latest] = await db
        .select({ id: capaciteVersions.id })
        .from(capaciteVersions)
        .where(and(eq(capaciteVersions.capaciteId, listing.capaciteId), eq(capaciteVersions.status, "published")))
        .orderBy(desc(capaciteVersions.major), desc(capaciteVersions.minor), desc(capaciteVersions.patch))
        .limit(1);
      resolvedVersionId = latest?.id ?? null;
    }

    const result = await db.transaction(async (tx) => {
      let installation;

      if (existing.length > 0) {
        const [reinstalled] = await tx
          .update(marketplaceInstallations)
          .set({
            status: "active",
            versionId: resolvedVersionId,
            config: config ?? {},
            autoUpdate,
            installedByUserId: req.user!.sub,
            updatedAt: new Date(),
            uninstalledAt: null,
          })
          .where(eq(marketplaceInstallations.id, existing[0]!.id))
          .returning();
        installation = reinstalled!;
      } else {
        const [created] = await tx
          .insert(marketplaceInstallations)
          .values({
            listingId,
            capaciteId: listing.capaciteId,
            organisationId: orgId,
            versionId: resolvedVersionId,
            installedByUserId: req.user!.sub,
            config: config ?? {},
            autoUpdate,
          })
          .returning();
        installation = created!;
      }

      await tx
        .update(marketplaceListings)
        .set({ installCount: listing.installCount + 1, updatedAt: new Date() })
        .where(eq(marketplaceListings.id, listingId));

      return installation;
    });

    res.status(201).json(result);
  },
);

// POST /organisations/:orgId/marketplace/installations/:installId/uninstall
router.post(
  "/organisations/:orgId/marketplace/installations/:installId/uninstall",
  validate({ params: z.object({ orgId: z.string().uuid(), installId: z.string().uuid() }) }),
  tenantContext,
  auditWrite("marketplace_install", "uninstall"),
  async (req: Request, res: Response) => {
    const orgId = req.organisationId!;
    const installId = req.params.installId as string;
    const db = getDatabase();

    const [install] = await db
      .select()
      .from(marketplaceInstallations)
      .where(and(eq(marketplaceInstallations.id, installId), eq(marketplaceInstallations.organisationId, orgId)))
      .limit(1);

    if (!install) throw ApiError.notFound("NOT_FOUND", "Installation not found");
    if (install.status !== "active") {
      throw ApiError.badRequest("VALIDATION_ERROR", "Installation is not active");
    }

    const now = new Date();
    const [updated] = await db
      .update(marketplaceInstallations)
      .set({ status: "uninstalled", uninstalledAt: now, updatedAt: now })
      .where(eq(marketplaceInstallations.id, installId))
      .returning();

    res.json(updated);
  },
);

// GET /organisations/:orgId/marketplace/installations
router.get(
  "/organisations/:orgId/marketplace/installations",
  validate({ params: orgScopedParams }),
  tenantContext,
  async (req: Request, res: Response) => {
    const orgId = req.organisationId!;
    const db = getDatabase();

    const installations = await db
      .select({
        id: marketplaceInstallations.id,
        listingId: marketplaceInstallations.listingId,
        capaciteId: marketplaceInstallations.capaciteId,
        versionId: marketplaceInstallations.versionId,
        status: marketplaceInstallations.status,
        autoUpdate: marketplaceInstallations.autoUpdate,
        config: marketplaceInstallations.config,
        installedAt: marketplaceInstallations.installedAt,
        listingTitle: marketplaceListings.title,
        listingCategory: marketplaceListings.category,
        capName: capacites.name,
        capSlug: capacites.slug,
        capVersion: capacites.version,
      })
      .from(marketplaceInstallations)
      .innerJoin(marketplaceListings, eq(marketplaceInstallations.listingId, marketplaceListings.id))
      .innerJoin(capacites, eq(marketplaceInstallations.capaciteId, capacites.id))
      .where(and(eq(marketplaceInstallations.organisationId, orgId), eq(marketplaceInstallations.status, "active")));

    res.json({ data: installations });
  },
);

// GET /marketplace/categories — List all categories with counts
router.get(
  "/marketplace/categories",
  async (_req: Request, res: Response) => {
    const db = getDatabase();

    const categories = await db
      .select({ category: marketplaceListings.category, total: count() })
      .from(marketplaceListings)
      .where(eq(marketplaceListings.status, "published"))
      .groupBy(marketplaceListings.category)
      .orderBy(desc(count()));

    res.json({ data: categories });
  },
);

// GET /marketplace/featured — Featured listings
router.get(
  "/marketplace/featured",
  async (_req: Request, res: Response) => {
    const db = getDatabase();

    const featured = await db
      .select({
        id: marketplaceListings.id,
        capaciteId: marketplaceListings.capaciteId,
        title: marketplaceListings.title,
        shortDescription: marketplaceListings.shortDescription,
        category: marketplaceListings.category,
        icon: marketplaceListings.icon,
        bannerUrl: marketplaceListings.bannerUrl,
        pricingModel: marketplaceListings.pricingModel,
        installCount: marketplaceListings.installCount,
        avgRating: marketplaceListings.avgRating,
        ratingCount: marketplaceListings.ratingCount,
        featuredAt: marketplaceListings.featuredAt,
        capName: capacites.name,
        capSlug: capacites.slug,
      })
      .from(marketplaceListings)
      .innerJoin(capacites, eq(marketplaceListings.capaciteId, capacites.id))
      .where(and(eq(marketplaceListings.status, "published"), isNotNull(marketplaceListings.featuredAt)))
      .orderBy(desc(marketplaceListings.featuredAt))
      .limit(12);

    res.json({ data: featured });
  },
);

export default router;
