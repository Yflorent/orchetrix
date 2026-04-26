import { eq, and, isNull, lt, count } from "drizzle-orm";
import {
  getDatabase,
  organisations,
  organisationSandboxes,
  customRoles,
  departments,
  approvalPolicies,
} from "@orchestrix/db";
import { ApiError } from "../errors/index.js";

const MAX_SANDBOXES_PER_ORG = 5;
const DEFAULT_TTL_HOURS = 24;

export interface CreateSandboxInput {
  sourceOrganisationId: string;
  name: string;
  slug: string;
  ttlHours?: number;
  maxAgents?: number;
  maxMissions?: number;
  config?: Record<string, unknown>;
  createdByUserId?: string;
}

export async function createSandbox(input: CreateSandboxInput) {
  const db = getDatabase();

  const [sourceOrg] = await db
    .select()
    .from(organisations)
    .where(and(eq(organisations.id, input.sourceOrganisationId), isNull(organisations.archivedAt)))
    .limit(1);

  if (!sourceOrg) {
    throw ApiError.notFound("SANDBOX_SOURCE_NOT_FOUND", "Source organisation not found");
  }

  const countResult = await db
    .select({ total: count() })
    .from(organisationSandboxes)
    .where(
      and(
        eq(organisationSandboxes.sourceOrganisationId, input.sourceOrganisationId),
        eq(organisationSandboxes.status, "active"),
        isNull(organisationSandboxes.deletedAt),
      ),
    );

  const total = countResult[0]?.total ?? 0;

  if (total >= MAX_SANDBOXES_PER_ORG) {
    throw ApiError.badRequest(
      "SANDBOX_QUOTA_EXCEEDED",
      `Maximum ${MAX_SANDBOXES_PER_ORG} active sandboxes per organisation`,
    );
  }

  const [slugConflict] = await db
    .select({ id: organisationSandboxes.id })
    .from(organisationSandboxes)
    .where(eq(organisationSandboxes.slug, input.slug))
    .limit(1);

  if (slugConflict) {
    throw ApiError.conflict("SANDBOX_SLUG_CONFLICT", `Slug "${input.slug}" is already taken`);
  }

  const ttlHours = input.ttlHours ?? DEFAULT_TTL_HOURS;
  const expiresAt = new Date(Date.now() + ttlHours * 3600_000);

  const [sandboxOrg] = await db
    .insert(organisations)
    .values({
      name: `[sandbox] ${input.name}`,
      slug: input.slug,
      templateType: sourceOrg.templateType,
      settings: sourceOrg.settings,
    })
    .returning();

  await cloneGovernanceConfig(db, input.sourceOrganisationId, sandboxOrg!.id);

  const [sandbox] = await db
    .insert(organisationSandboxes)
    .values({
      organisationId: sandboxOrg!.id,
      sourceOrganisationId: input.sourceOrganisationId,
      name: input.name,
      slug: input.slug,
      expiresAt,
      maxAgents: input.maxAgents ?? 5,
      maxMissions: input.maxMissions ?? 20,
      config: input.config ?? {},
      createdByUserId: input.createdByUserId,
    })
    .returning();

  return { ...sandbox!, organisationId: sandboxOrg!.id };
}

async function cloneGovernanceConfig(db: ReturnType<typeof getDatabase>, sourceOrgId: string, targetOrgId: string) {
  const sourceRoles = await db
    .select()
    .from(customRoles)
    .where(eq(customRoles.organisationId, sourceOrgId));

  for (const role of sourceRoles) {
    await db.insert(customRoles).values({
      organisationId: targetOrgId,
      name: role.name,
      description: role.description,
      permissions: role.permissions,
      isSystem: role.isSystem,
    });
  }

  const sourceDepts = await db
    .select()
    .from(departments)
    .where(eq(departments.organisationId, sourceOrgId));

  for (const dept of sourceDepts) {
    await db.insert(departments).values({
      organisationId: targetOrgId,
      name: dept.name,
      slug: dept.slug,
      description: dept.description,
    });
  }

  const sourcePolicies = await db
    .select()
    .from(approvalPolicies)
    .where(eq(approvalPolicies.organisationId, sourceOrgId));

  for (const policy of sourcePolicies) {
    await db.insert(approvalPolicies).values({
      organisationId: targetOrgId,
      type: policy.type,
      name: policy.name,
      description: policy.description,
      steps: policy.steps,
      slaHours: policy.slaHours,
      enabled: policy.enabled,
    });
  }
}

export async function getSandbox(sandboxId: string) {
  const db = getDatabase();

  const [sandbox] = await db
    .select()
    .from(organisationSandboxes)
    .where(and(eq(organisationSandboxes.id, sandboxId), isNull(organisationSandboxes.deletedAt)))
    .limit(1);

  if (!sandbox) {
    throw ApiError.notFound("SANDBOX_NOT_FOUND", "Sandbox not found");
  }

  return sandbox;
}

export async function listSandboxes(sourceOrgId: string, page: number, limit: number) {
  const db = getDatabase();
  const offset = (page - 1) * limit;

  const conditions = and(
    eq(organisationSandboxes.sourceOrganisationId, sourceOrgId),
    isNull(organisationSandboxes.deletedAt),
  );

  const [items, countResult] = await Promise.all([
    db
      .select()
      .from(organisationSandboxes)
      .where(conditions)
      .orderBy(organisationSandboxes.createdAt)
      .limit(limit)
      .offset(offset),
    db.select({ total: count() }).from(organisationSandboxes).where(conditions),
  ]);

  return {
    data: items,
    pagination: {
      page,
      limit,
      total: countResult[0]?.total ?? 0,
      totalPages: Math.ceil((countResult[0]?.total ?? 0) / limit),
    },
  };
}

export async function deleteSandbox(sandboxId: string) {
  const db = getDatabase();

  const [sandbox] = await db
    .select()
    .from(organisationSandboxes)
    .where(and(eq(organisationSandboxes.id, sandboxId), isNull(organisationSandboxes.deletedAt)))
    .limit(1);

  if (!sandbox) {
    throw ApiError.notFound("SANDBOX_NOT_FOUND", "Sandbox not found");
  }

  await db
    .update(organisationSandboxes)
    .set({ status: "deleting", updatedAt: new Date() })
    .where(eq(organisationSandboxes.id, sandboxId));

  await db
    .update(organisations)
    .set({ archivedAt: new Date(), updatedAt: new Date() })
    .where(eq(organisations.id, sandbox.organisationId));

  await db
    .update(organisationSandboxes)
    .set({ status: "expired", deletedAt: new Date(), updatedAt: new Date() })
    .where(eq(organisationSandboxes.id, sandboxId));

  return { deleted: true };
}

export async function cleanupExpiredSandboxes(): Promise<number> {
  const db = getDatabase();
  const now = new Date();

  const expired = await db
    .select({ id: organisationSandboxes.id, organisationId: organisationSandboxes.organisationId })
    .from(organisationSandboxes)
    .where(
      and(
        eq(organisationSandboxes.status, "active"),
        lt(organisationSandboxes.expiresAt, now),
        isNull(organisationSandboxes.deletedAt),
      ),
    );

  for (const sandbox of expired) {
    await db
      .update(organisations)
      .set({ archivedAt: now, updatedAt: now })
      .where(eq(organisations.id, sandbox.organisationId));

    await db
      .update(organisationSandboxes)
      .set({ status: "expired", deletedAt: now, updatedAt: now })
      .where(eq(organisationSandboxes.id, sandbox.id));
  }

  return expired.length;
}
