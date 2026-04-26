import { and, eq, inArray, sql } from "drizzle-orm";
import {
  getDatabase,
  customRoles,
  permissions as permissionsTable,
  rolePermissions,
  agentRoles,
  userRoles,
  departments,
  departmentRoles,
  agentDepartments,
  userDepartments,
  organisationMembers,
} from "@orchestrix/db";
import { ApiError } from "../errors/index.js";

export interface PermissionDefinition {
  key: string;
  resource: string;
  action: string;
  description?: string;
}

export interface RoleInput {
  organisationId: string;
  name: string;
  description?: string;
  inheritsFrom?: string | null;
  permissionKeys?: string[];
}

export interface DepartmentInput {
  organisationId: string;
  name: string;
  slug: string;
  description?: string;
  parentId?: string | null;
  managerAgentId?: string | null;
  defaultRoleId?: string | null;
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 100);
}

export async function listPermissions() {
  const db = getDatabase();
  return db.select().from(permissionsTable).orderBy(permissionsTable.resource, permissionsTable.action);
}

export async function upsertPermission(def: PermissionDefinition) {
  const db = getDatabase();
  const [row] = await db
    .insert(permissionsTable)
    .values({
      key: def.key,
      resource: def.resource,
      action: def.action,
      description: def.description ?? null,
    })
    .onConflictDoUpdate({
      target: permissionsTable.key,
      set: {
        resource: def.resource,
        action: def.action,
        description: def.description ?? null,
      },
    })
    .returning();
  return row!;
}

export async function listRoles(organisationId: string) {
  const db = getDatabase();
  const roles = await db
    .select()
    .from(customRoles)
    .where(eq(customRoles.organisationId, organisationId))
    .orderBy(customRoles.name);

  if (roles.length === 0) return [];

  const roleIds = roles.map((r) => r.id);
  const perms = await db
    .select({
      roleId: rolePermissions.roleId,
      permissionId: rolePermissions.permissionId,
      key: permissionsTable.key,
      resource: permissionsTable.resource,
      action: permissionsTable.action,
    })
    .from(rolePermissions)
    .innerJoin(permissionsTable, eq(permissionsTable.id, rolePermissions.permissionId))
    .where(inArray(rolePermissions.roleId, roleIds));

  const permsByRole = new Map<string, typeof perms>();
  for (const p of perms) {
    if (!permsByRole.has(p.roleId)) permsByRole.set(p.roleId, []);
    permsByRole.get(p.roleId)!.push(p);
  }

  return roles.map((role) => ({
    ...role,
    permissions: permsByRole.get(role.id) ?? [],
  }));
}

export async function getRole(organisationId: string, roleId: string) {
  const db = getDatabase();
  const [role] = await db
    .select()
    .from(customRoles)
    .where(and(eq(customRoles.id, roleId), eq(customRoles.organisationId, organisationId)))
    .limit(1);
  if (!role) throw ApiError.notFound("RBAC_ROLE_NOT_FOUND", "Role not found");

  const perms = await db
    .select({
      id: permissionsTable.id,
      key: permissionsTable.key,
      resource: permissionsTable.resource,
      action: permissionsTable.action,
    })
    .from(rolePermissions)
    .innerJoin(permissionsTable, eq(permissionsTable.id, rolePermissions.permissionId))
    .where(eq(rolePermissions.roleId, role.id));

  return { ...role, permissions: perms };
}

export async function createRole(input: RoleInput) {
  const db = getDatabase();

  if (input.inheritsFrom) {
    await ensureNoInheritanceCycle(input.organisationId, null, input.inheritsFrom);
  }

  const [role] = await db
    .insert(customRoles)
    .values({
      organisationId: input.organisationId,
      name: input.name,
      description: input.description ?? null,
      inheritsFrom: input.inheritsFrom ?? null,
      permissions: input.permissionKeys ?? [],
      isSystem: false,
    })
    .returning()
    .catch((err: Error) => {
      if (err.message.includes("uq_custom_roles_org_name")) {
        throw ApiError.conflict("RBAC_ROLE_CONFLICT", "Role name already exists in organisation");
      }
      throw err;
    });

  if (input.permissionKeys?.length) {
    await setRolePermissions(role!.id, input.permissionKeys);
  }

  return getRole(input.organisationId, role!.id);
}

export async function updateRole(
  organisationId: string,
  roleId: string,
  patch: Partial<Omit<RoleInput, "organisationId">>,
) {
  const db = getDatabase();
  const existing = await getRole(organisationId, roleId);
  if (existing.isSystem && patch.name && patch.name !== existing.name) {
    throw ApiError.badRequest("RBAC_ROLE_SYSTEM", "System roles cannot be renamed");
  }

  if (patch.inheritsFrom !== undefined && patch.inheritsFrom !== null) {
    if (patch.inheritsFrom === roleId) {
      throw ApiError.badRequest("RBAC_ROLE_INVALID", "Role cannot inherit from itself");
    }
    await ensureNoInheritanceCycle(organisationId, roleId, patch.inheritsFrom);
  }

  const update: Record<string, unknown> = {};
  if (patch.name !== undefined) update["name"] = patch.name;
  if (patch.description !== undefined) update["description"] = patch.description;
  if (patch.inheritsFrom !== undefined) update["inheritsFrom"] = patch.inheritsFrom;
  if (patch.permissionKeys !== undefined) update["permissions"] = patch.permissionKeys;

  if (Object.keys(update).length > 0) {
    await db.update(customRoles).set(update).where(eq(customRoles.id, roleId));
  }

  if (patch.permissionKeys !== undefined) {
    await setRolePermissions(roleId, patch.permissionKeys);
  }

  return getRole(organisationId, roleId);
}

export async function deleteRole(organisationId: string, roleId: string) {
  const db = getDatabase();
  const existing = await getRole(organisationId, roleId);
  if (existing.isSystem) {
    throw ApiError.badRequest("RBAC_ROLE_SYSTEM", "System roles cannot be deleted");
  }
  const children = await db
    .select({ id: customRoles.id })
    .from(customRoles)
    .where(and(eq(customRoles.organisationId, organisationId), eq(customRoles.inheritsFrom, roleId)))
    .limit(1);
  if (children.length > 0) {
    throw ApiError.conflict("RBAC_ROLE_HAS_CHILDREN", "Role has children; remove inheritance first");
  }
  await db.delete(customRoles).where(eq(customRoles.id, roleId));
}

async function setRolePermissions(roleId: string, permissionKeys: string[]) {
  const db = getDatabase();
  if (permissionKeys.length === 0) {
    await db.delete(rolePermissions).where(eq(rolePermissions.roleId, roleId));
    return;
  }

  const rows = await db
    .select({ id: permissionsTable.id, key: permissionsTable.key })
    .from(permissionsTable)
    .where(inArray(permissionsTable.key, permissionKeys));

  if (rows.length !== permissionKeys.length) {
    const found = new Set(rows.map((r) => r.key));
    const missing = permissionKeys.filter((k) => !found.has(k));
    throw ApiError.badRequest(
      "RBAC_PERMISSION_UNKNOWN",
      `Unknown permission keys: ${missing.join(", ")}`,
    );
  }

  await db.delete(rolePermissions).where(eq(rolePermissions.roleId, roleId));
  await db
    .insert(rolePermissions)
    .values(rows.map((r) => ({ roleId, permissionId: r.id })));
}

async function ensureNoInheritanceCycle(
  organisationId: string,
  roleId: string | null,
  parentId: string,
): Promise<void> {
  const db = getDatabase();
  let cursor: string | null = parentId;
  const visited = new Set<string>();
  while (cursor) {
    if (roleId && cursor === roleId) {
      throw ApiError.badRequest("RBAC_ROLE_CYCLE", "Inheritance cycle detected");
    }
    if (visited.has(cursor)) {
      throw ApiError.badRequest("RBAC_ROLE_CYCLE", "Inheritance cycle detected");
    }
    visited.add(cursor);
    const [row]: { inheritsFrom: string | null }[] = await db
      .select({ inheritsFrom: customRoles.inheritsFrom })
      .from(customRoles)
      .where(and(eq(customRoles.id, cursor), eq(customRoles.organisationId, organisationId)))
      .limit(1);
    if (!row) {
      throw ApiError.badRequest("RBAC_ROLE_INVALID", "Parent role not found in organisation");
    }
    cursor = row.inheritsFrom;
  }
}

export async function assignRoleToUser(
  organisationId: string,
  userId: string,
  roleId: string,
  assignedByUserId: string | null,
) {
  const db = getDatabase();
  await getRole(organisationId, roleId);
  await db
    .insert(userRoles)
    .values({ userId, organisationId, roleId, assignedByUserId })
    .onConflictDoNothing();
}

export async function removeRoleFromUser(
  organisationId: string,
  userId: string,
  roleId: string,
) {
  const db = getDatabase();
  await db
    .delete(userRoles)
    .where(
      and(
        eq(userRoles.userId, userId),
        eq(userRoles.organisationId, organisationId),
        eq(userRoles.roleId, roleId),
      ),
    );
}

export async function assignRoleToAgent(
  organisationId: string,
  agentId: string,
  roleId: string,
  assignedByUserId: string | null,
) {
  const db = getDatabase();
  await getRole(organisationId, roleId);
  await db
    .insert(agentRoles)
    .values({ agentId, roleId, assignedByUserId })
    .onConflictDoNothing();
}

export async function removeRoleFromAgent(
  organisationId: string,
  agentId: string,
  roleId: string,
) {
  const db = getDatabase();
  await getRole(organisationId, roleId);
  await db
    .delete(agentRoles)
    .where(and(eq(agentRoles.agentId, agentId), eq(agentRoles.roleId, roleId)));
}

export async function listDepartments(organisationId: string) {
  const db = getDatabase();
  const rows = await db
    .select()
    .from(departments)
    .where(eq(departments.organisationId, organisationId))
    .orderBy(departments.name);
  return rows;
}

export async function createDepartment(input: DepartmentInput) {
  const db = getDatabase();
  const slug = input.slug || slugify(input.name);
  if (!slug) {
    throw ApiError.badRequest("VALIDATION_ERROR", "Department slug cannot be empty");
  }

  if (input.parentId) {
    const [parent] = await db
      .select({ id: departments.id })
      .from(departments)
      .where(and(eq(departments.id, input.parentId), eq(departments.organisationId, input.organisationId)))
      .limit(1);
    if (!parent) {
      throw ApiError.badRequest("RBAC_DEPT_INVALID", "Parent department not found in organisation");
    }
  }

  const [row] = await db
    .insert(departments)
    .values({
      organisationId: input.organisationId,
      name: input.name,
      slug,
      description: input.description ?? null,
      parentId: input.parentId ?? null,
      managerAgentId: input.managerAgentId ?? null,
      defaultRoleId: input.defaultRoleId ?? null,
    })
    .returning()
    .catch((err: Error) => {
      if (err.message.includes("uq_departments_org_slug")) {
        throw ApiError.conflict("RBAC_DEPT_CONFLICT", "Department slug already exists");
      }
      throw err;
    });
  return row!;
}

export async function updateDepartment(
  organisationId: string,
  departmentId: string,
  patch: Partial<DepartmentInput>,
) {
  const db = getDatabase();
  const [existing] = await db
    .select()
    .from(departments)
    .where(and(eq(departments.id, departmentId), eq(departments.organisationId, organisationId)))
    .limit(1);
  if (!existing) throw ApiError.notFound("RBAC_DEPT_NOT_FOUND", "Department not found");

  if (patch.parentId === departmentId) {
    throw ApiError.badRequest("RBAC_DEPT_INVALID", "Department cannot be its own parent");
  }

  const update: Record<string, unknown> = { updatedAt: new Date() };
  if (patch.name !== undefined) update["name"] = patch.name;
  if (patch.slug !== undefined) update["slug"] = patch.slug;
  if (patch.description !== undefined) update["description"] = patch.description;
  if (patch.parentId !== undefined) update["parentId"] = patch.parentId;
  if (patch.managerAgentId !== undefined) update["managerAgentId"] = patch.managerAgentId;
  if (patch.defaultRoleId !== undefined) update["defaultRoleId"] = patch.defaultRoleId;

  const [row] = await db
    .update(departments)
    .set(update)
    .where(eq(departments.id, departmentId))
    .returning();
  return row!;
}

export async function deleteDepartment(organisationId: string, departmentId: string) {
  const db = getDatabase();
  const [existing] = await db
    .select({ id: departments.id })
    .from(departments)
    .where(and(eq(departments.id, departmentId), eq(departments.organisationId, organisationId)))
    .limit(1);
  if (!existing) throw ApiError.notFound("RBAC_DEPT_NOT_FOUND", "Department not found");
  await db.delete(departments).where(eq(departments.id, departmentId));
}

export async function attachRoleToDepartment(
  organisationId: string,
  departmentId: string,
  roleId: string,
) {
  const db = getDatabase();
  const [dept] = await db
    .select({ id: departments.id })
    .from(departments)
    .where(and(eq(departments.id, departmentId), eq(departments.organisationId, organisationId)))
    .limit(1);
  if (!dept) throw ApiError.notFound("RBAC_DEPT_NOT_FOUND", "Department not found");
  await getRole(organisationId, roleId);
  await db
    .insert(departmentRoles)
    .values({ departmentId, roleId })
    .onConflictDoNothing();
}

export async function detachRoleFromDepartment(
  organisationId: string,
  departmentId: string,
  roleId: string,
) {
  const db = getDatabase();
  const [dept] = await db
    .select({ id: departments.id })
    .from(departments)
    .where(and(eq(departments.id, departmentId), eq(departments.organisationId, organisationId)))
    .limit(1);
  if (!dept) throw ApiError.notFound("RBAC_DEPT_NOT_FOUND", "Department not found");
  await db
    .delete(departmentRoles)
    .where(and(eq(departmentRoles.departmentId, departmentId), eq(departmentRoles.roleId, roleId)));
}

export async function assignAgentToDepartment(
  organisationId: string,
  agentId: string,
  departmentId: string,
  isPrimary = false,
) {
  const db = getDatabase();
  const [dept] = await db
    .select({ id: departments.id })
    .from(departments)
    .where(and(eq(departments.id, departmentId), eq(departments.organisationId, organisationId)))
    .limit(1);
  if (!dept) throw ApiError.notFound("RBAC_DEPT_NOT_FOUND", "Department not found");
  await db
    .insert(agentDepartments)
    .values({ agentId, departmentId, isPrimary })
    .onConflictDoUpdate({
      target: [agentDepartments.agentId, agentDepartments.departmentId],
      set: { isPrimary },
    });
}

export async function assignUserToDepartment(
  organisationId: string,
  userId: string,
  departmentId: string,
  isPrimary = false,
) {
  const db = getDatabase();
  const [dept] = await db
    .select({ id: departments.id })
    .from(departments)
    .where(and(eq(departments.id, departmentId), eq(departments.organisationId, organisationId)))
    .limit(1);
  if (!dept) throw ApiError.notFound("RBAC_DEPT_NOT_FOUND", "Department not found");
  await db
    .insert(userDepartments)
    .values({ userId, departmentId, isPrimary })
    .onConflictDoUpdate({
      target: [userDepartments.userId, userDepartments.departmentId],
      set: { isPrimary },
    });
}

interface EffectivePermissionsResult {
  permissionKeys: Set<string>;
  roleIds: Set<string>;
  departmentIds: Set<string>;
  baseRole: string | null;
}

async function expandRoleIdsWithInheritance(roleIds: string[]): Promise<Set<string>> {
  const db = getDatabase();
  const expanded = new Set(roleIds);
  const queue = [...roleIds];
  while (queue.length > 0) {
    const currentBatch = queue.splice(0, queue.length);
    if (currentBatch.length === 0) break;
    const rows = await db
      .select({ id: customRoles.id, inheritsFrom: customRoles.inheritsFrom })
      .from(customRoles)
      .where(inArray(customRoles.id, currentBatch));
    for (const row of rows) {
      if (row.inheritsFrom && !expanded.has(row.inheritsFrom)) {
        expanded.add(row.inheritsFrom);
        queue.push(row.inheritsFrom);
      }
    }
  }
  return expanded;
}

async function collectPermissionsForRoles(roleIds: Set<string>): Promise<Set<string>> {
  if (roleIds.size === 0) return new Set();
  const db = getDatabase();
  const ids = Array.from(roleIds);

  const roles = await db
    .select({ id: customRoles.id, permissions: customRoles.permissions })
    .from(customRoles)
    .where(inArray(customRoles.id, ids));

  const keys = new Set<string>();
  for (const r of roles) {
    if (Array.isArray(r.permissions)) {
      for (const k of r.permissions as unknown[]) {
        if (typeof k === "string") keys.add(k);
      }
    }
  }

  const joined = await db
    .select({ key: permissionsTable.key })
    .from(rolePermissions)
    .innerJoin(permissionsTable, eq(permissionsTable.id, rolePermissions.permissionId))
    .where(inArray(rolePermissions.roleId, ids));
  for (const row of joined) keys.add(row.key);

  return keys;
}

export async function getEffectivePermissionsForUser(
  organisationId: string,
  userId: string,
): Promise<EffectivePermissionsResult> {
  const db = getDatabase();

  const [membership] = await db
    .select({
      role: organisationMembers.role,
      permissions: organisationMembers.permissions,
    })
    .from(organisationMembers)
    .where(
      and(
        eq(organisationMembers.organisationId, organisationId),
        eq(organisationMembers.userId, userId),
      ),
    )
    .limit(1);

  const directKeys = new Set<string>();
  const baseRole = membership?.role ?? null;
  if (membership?.permissions && typeof membership.permissions === "object") {
    for (const [k, v] of Object.entries(membership.permissions as Record<string, unknown>)) {
      if (v) directKeys.add(k);
    }
  }

  const directRoleRows = await db
    .select({ roleId: userRoles.roleId })
    .from(userRoles)
    .where(and(eq(userRoles.userId, userId), eq(userRoles.organisationId, organisationId)));
  const directRoleIds = directRoleRows.map((r) => r.roleId);

  const deptRows = await db
    .select({ departmentId: userDepartments.departmentId })
    .from(userDepartments)
    .innerJoin(departments, eq(departments.id, userDepartments.departmentId))
    .where(and(eq(userDepartments.userId, userId), eq(departments.organisationId, organisationId)));
  const deptIds = deptRows.map((r) => r.departmentId);

  let deptRoleIds: string[] = [];
  if (deptIds.length > 0) {
    const deptRoleRows = await db
      .select({ roleId: departmentRoles.roleId })
      .from(departmentRoles)
      .where(inArray(departmentRoles.departmentId, deptIds));
    deptRoleIds = deptRoleRows.map((r) => r.roleId);
  }

  const allRoleIds = Array.from(new Set([...directRoleIds, ...deptRoleIds]));
  const expanded = await expandRoleIdsWithInheritance(allRoleIds);
  const rolePerms = await collectPermissionsForRoles(expanded);

  for (const k of directKeys) rolePerms.add(k);

  if (baseRole === "conseil") rolePerms.add("*");

  return {
    permissionKeys: rolePerms,
    roleIds: expanded,
    departmentIds: new Set(deptIds),
    baseRole,
  };
}

export async function getEffectivePermissionsForAgent(
  organisationId: string,
  agentId: string,
): Promise<EffectivePermissionsResult> {
  const db = getDatabase();

  const directRoleRows = await db
    .select({ roleId: agentRoles.roleId })
    .from(agentRoles)
    .innerJoin(customRoles, eq(customRoles.id, agentRoles.roleId))
    .where(and(eq(agentRoles.agentId, agentId), eq(customRoles.organisationId, organisationId)));
  const directRoleIds = directRoleRows.map((r) => r.roleId);

  const deptRows = await db
    .select({ departmentId: agentDepartments.departmentId })
    .from(agentDepartments)
    .innerJoin(departments, eq(departments.id, agentDepartments.departmentId))
    .where(and(eq(agentDepartments.agentId, agentId), eq(departments.organisationId, organisationId)));
  const deptIds = deptRows.map((r) => r.departmentId);

  let deptRoleIds: string[] = [];
  if (deptIds.length > 0) {
    const deptRoleRows = await db
      .select({ roleId: departmentRoles.roleId })
      .from(departmentRoles)
      .where(inArray(departmentRoles.departmentId, deptIds));
    deptRoleIds = deptRoleRows.map((r) => r.roleId);
  }

  const allRoleIds = Array.from(new Set([...directRoleIds, ...deptRoleIds]));
  const expanded = await expandRoleIdsWithInheritance(allRoleIds);
  const rolePerms = await collectPermissionsForRoles(expanded);

  return {
    permissionKeys: rolePerms,
    roleIds: expanded,
    departmentIds: new Set(deptIds),
    baseRole: null,
  };
}

export function hasPermission(
  effective: EffectivePermissionsResult,
  resource: string,
  action: string,
): boolean {
  const keys = effective.permissionKeys;
  if (keys.has("*")) return true;
  const wanted = `${resource}:${action}`;
  if (keys.has(wanted)) return true;
  if (keys.has(`${resource}:manage`)) return true;
  if (keys.has(`${resource}:*`)) return true;
  return false;
}

export async function checkUserPermission(
  organisationId: string,
  userId: string,
  resource: string,
  action: string,
): Promise<boolean> {
  const effective = await getEffectivePermissionsForUser(organisationId, userId);
  return hasPermission(effective, resource, action);
}

export async function listUserAssignments(organisationId: string, userId: string) {
  const effective = await getEffectivePermissionsForUser(organisationId, userId);
  return {
    baseRole: effective.baseRole,
    roleIds: Array.from(effective.roleIds),
    departmentIds: Array.from(effective.departmentIds),
    permissions: Array.from(effective.permissionKeys),
  };
}

export async function listAgentAssignments(organisationId: string, agentId: string) {
  const effective = await getEffectivePermissionsForAgent(organisationId, agentId);
  return {
    roleIds: Array.from(effective.roleIds),
    departmentIds: Array.from(effective.departmentIds),
    permissions: Array.from(effective.permissionKeys),
  };
}

// Exposed for tests and ad-hoc use
export const _internal = {
  expandRoleIdsWithInheritance,
  collectPermissionsForRoles,
  slugify,
};

// Re-export raw sql for potential use
export { sql };
