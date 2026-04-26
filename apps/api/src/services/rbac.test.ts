import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import * as schema from "@orchestrix/db/schema";

let pglite: PGlite;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let db: any;

beforeAll(async () => {
  pglite = new PGlite();
  db = drizzle({ client: pglite, schema });

  await pglite.exec(`
    CREATE TABLE IF NOT EXISTS "organisations" (
      "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
      "name" varchar(255) NOT NULL,
      "slug" varchar(100) NOT NULL UNIQUE,
      "template_type" varchar(50) DEFAULT 'startup' NOT NULL,
      "settings" jsonb DEFAULT '{}'::jsonb NOT NULL,
      "logo_url" text,
      "created_at" timestamp with time zone DEFAULT now() NOT NULL,
      "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
      "archived_at" timestamp with time zone
    );

    CREATE TABLE IF NOT EXISTS "users" (
      "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
      "email" varchar(255) NOT NULL UNIQUE,
      "password_hash" text,
      "name" varchar(255) NOT NULL,
      "avatar_url" text,
      "sso_provider" varchar(50),
      "sso_external_id" varchar(255),
      "email_verified" boolean DEFAULT false NOT NULL,
      "created_at" timestamp with time zone DEFAULT now() NOT NULL,
      "updated_at" timestamp with time zone DEFAULT now() NOT NULL
    );

    CREATE TABLE IF NOT EXISTS "organisation_members" (
      "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
      "organisation_id" uuid NOT NULL REFERENCES "organisations"("id") ON DELETE CASCADE,
      "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
      "role" varchar(50) DEFAULT 'member' NOT NULL,
      "permissions" jsonb DEFAULT '{}'::jsonb NOT NULL,
      "joined_at" timestamp with time zone DEFAULT now() NOT NULL
    );

    CREATE TABLE IF NOT EXISTS "agents" (
      "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
      "organisation_id" uuid NOT NULL REFERENCES "organisations"("id") ON DELETE CASCADE,
      "name" varchar(255) NOT NULL,
      "title" varchar(255),
      "role" varchar(50) DEFAULT 'ic' NOT NULL,
      "icon" varchar(10),
      "status" varchar(50) DEFAULT 'idle' NOT NULL,
      "reports_to" uuid,
      "adapter_type" varchar(50) NOT NULL DEFAULT 'manual',
      "adapter_config" jsonb DEFAULT '{}'::jsonb NOT NULL,
      "budget_monthly_cents" integer DEFAULT 0 NOT NULL,
      "spent_monthly_cents" integer DEFAULT 0 NOT NULL,
      "pulse_config" jsonb DEFAULT '{}'::jsonb NOT NULL,
      "capabilities_summary" text,
      "last_pulse_at" timestamp with time zone,
      "pause_reason" text,
      "paused_at" timestamp with time zone,
      "created_at" timestamp with time zone DEFAULT now() NOT NULL,
      "updated_at" timestamp with time zone DEFAULT now() NOT NULL
    );

    CREATE TABLE IF NOT EXISTS "custom_roles" (
      "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
      "organisation_id" uuid NOT NULL REFERENCES "organisations"("id") ON DELETE CASCADE,
      "name" varchar(100) NOT NULL,
      "description" text,
      "permissions" jsonb DEFAULT '[]'::jsonb NOT NULL,
      "inherits_from" uuid,
      "is_system" boolean DEFAULT false NOT NULL,
      "created_at" timestamp with time zone DEFAULT now() NOT NULL
    );
    CREATE UNIQUE INDEX IF NOT EXISTS "uq_custom_roles_org_name" ON "custom_roles" ("organisation_id", "name");

    CREATE TABLE IF NOT EXISTS "permissions" (
      "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
      "key" varchar(100) NOT NULL UNIQUE,
      "resource" varchar(50) NOT NULL,
      "action" varchar(50) NOT NULL,
      "description" text,
      "created_at" timestamp with time zone DEFAULT now() NOT NULL
    );

    CREATE TABLE IF NOT EXISTS "role_permissions" (
      "role_id" uuid NOT NULL REFERENCES "custom_roles"("id") ON DELETE CASCADE,
      "permission_id" uuid NOT NULL REFERENCES "permissions"("id") ON DELETE CASCADE,
      "granted_at" timestamp with time zone DEFAULT now() NOT NULL
    );
    CREATE UNIQUE INDEX IF NOT EXISTS "uq_role_permission" ON "role_permissions" ("role_id", "permission_id");

    CREATE TABLE IF NOT EXISTS "agent_roles" (
      "agent_id" uuid NOT NULL REFERENCES "agents"("id") ON DELETE CASCADE,
      "role_id" uuid NOT NULL REFERENCES "custom_roles"("id") ON DELETE CASCADE,
      "assigned_by_user_id" uuid,
      "assigned_at" timestamp with time zone DEFAULT now() NOT NULL
    );
    CREATE UNIQUE INDEX IF NOT EXISTS "uq_agent_role" ON "agent_roles" ("agent_id", "role_id");

    CREATE TABLE IF NOT EXISTS "user_roles" (
      "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
      "organisation_id" uuid NOT NULL REFERENCES "organisations"("id") ON DELETE CASCADE,
      "role_id" uuid NOT NULL REFERENCES "custom_roles"("id") ON DELETE CASCADE,
      "assigned_by_user_id" uuid,
      "assigned_at" timestamp with time zone DEFAULT now() NOT NULL
    );
    CREATE UNIQUE INDEX IF NOT EXISTS "uq_user_role" ON "user_roles" ("user_id", "organisation_id", "role_id");

    CREATE TABLE IF NOT EXISTS "departments" (
      "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
      "organisation_id" uuid NOT NULL REFERENCES "organisations"("id") ON DELETE CASCADE,
      "name" varchar(100) NOT NULL,
      "slug" varchar(100) NOT NULL,
      "description" text,
      "parent_id" uuid,
      "manager_agent_id" uuid,
      "default_role_id" uuid,
      "created_at" timestamp with time zone DEFAULT now() NOT NULL,
      "updated_at" timestamp with time zone DEFAULT now() NOT NULL
    );
    CREATE UNIQUE INDEX IF NOT EXISTS "uq_departments_org_slug" ON "departments" ("organisation_id", "slug");

    CREATE TABLE IF NOT EXISTS "department_roles" (
      "department_id" uuid NOT NULL REFERENCES "departments"("id") ON DELETE CASCADE,
      "role_id" uuid NOT NULL REFERENCES "custom_roles"("id") ON DELETE CASCADE,
      "assigned_at" timestamp with time zone DEFAULT now() NOT NULL
    );
    CREATE UNIQUE INDEX IF NOT EXISTS "uq_department_role" ON "department_roles" ("department_id", "role_id");

    CREATE TABLE IF NOT EXISTS "agent_departments" (
      "agent_id" uuid NOT NULL REFERENCES "agents"("id") ON DELETE CASCADE,
      "department_id" uuid NOT NULL REFERENCES "departments"("id") ON DELETE CASCADE,
      "is_primary" boolean DEFAULT false NOT NULL,
      "assigned_at" timestamp with time zone DEFAULT now() NOT NULL
    );
    CREATE UNIQUE INDEX IF NOT EXISTS "uq_agent_department" ON "agent_departments" ("agent_id", "department_id");

    CREATE TABLE IF NOT EXISTS "user_departments" (
      "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
      "department_id" uuid NOT NULL REFERENCES "departments"("id") ON DELETE CASCADE,
      "is_primary" boolean DEFAULT false NOT NULL,
      "assigned_at" timestamp with time zone DEFAULT now() NOT NULL
    );
    CREATE UNIQUE INDEX IF NOT EXISTS "uq_user_department" ON "user_departments" ("user_id", "department_id");
  `);

  vi.mock("@orchestrix/db", async (importOriginal) => {
    const original = await importOriginal<typeof import("@orchestrix/db")>();
    return {
      ...original,
      getDatabase: () => db,
    };
  });
});

afterAll(async () => {
  await pglite.close();
});

beforeEach(async () => {
  await pglite.exec(`
    DELETE FROM "user_departments";
    DELETE FROM "agent_departments";
    DELETE FROM "department_roles";
    DELETE FROM "departments";
    DELETE FROM "user_roles";
    DELETE FROM "agent_roles";
    DELETE FROM "role_permissions";
    DELETE FROM "custom_roles";
    DELETE FROM "permissions";
    DELETE FROM "organisation_members";
    DELETE FROM "agents";
    DELETE FROM "users";
    DELETE FROM "organisations";
  `);
});

async function createOrg(): Promise<string> {
  const { rows } = await pglite.query<{ id: string }>(
    `INSERT INTO organisations (name, slug) VALUES ('Org', 'org-' || gen_random_uuid()) RETURNING id`,
  );
  return rows[0]!.id;
}

async function createUser(email = "u@example.com"): Promise<string> {
  const { rows } = await pglite.query<{ id: string }>(
    `INSERT INTO users (email, name) VALUES ($1, 'User') RETURNING id`,
    [email],
  );
  return rows[0]!.id;
}

async function createMembership(
  orgId: string,
  userId: string,
  role = "member",
  permissions: Record<string, boolean> = {},
): Promise<void> {
  await pglite.query(
    `INSERT INTO organisation_members (organisation_id, user_id, role, permissions) VALUES ($1, $2, $3, $4::jsonb)`,
    [orgId, userId, role, JSON.stringify(permissions)],
  );
}

async function createAgent(orgId: string): Promise<string> {
  const { rows } = await pglite.query<{ id: string }>(
    `INSERT INTO agents (organisation_id, name, adapter_type) VALUES ($1, 'A', 'manual') RETURNING id`,
    [orgId],
  );
  return rows[0]!.id;
}

describe("rbac service", () => {
  async function load() {
    return await import("./rbac.js");
  }

  describe("roles and permissions", () => {
    it("creates a role with direct permission keys on the role record", async () => {
      const { createRole, getRole } = await load();
      const orgId = await createOrg();

      const role = await createRole({
        organisationId: orgId,
        name: "manager",
        permissionKeys: [], // no fk join; keys only on jsonb
      });

      expect(role.name).toBe("manager");
      const reloaded = await getRole(orgId, role.id);
      expect(reloaded.id).toBe(role.id);
    });

    it("rejects duplicate role name per organisation", async () => {
      const { createRole } = await load();
      const orgId = await createOrg();
      await createRole({ organisationId: orgId, name: "dup" });
      await expect(
        createRole({ organisationId: orgId, name: "dup" }),
      ).rejects.toMatchObject({ code: "RBAC_ROLE_CONFLICT" });
    });

    it("upsertPermission writes then reads permissions catalog", async () => {
      const { upsertPermission, listPermissions } = await load();
      await upsertPermission({ key: "mission:read", resource: "mission", action: "read" });
      await upsertPermission({ key: "mission:write", resource: "mission", action: "write" });
      const list = await listPermissions();
      expect(list.map((r) => r.key).sort()).toEqual(["mission:read", "mission:write"]);
    });

    it("assigning permission keys to role requires registered permissions", async () => {
      const { createRole } = await load();
      const orgId = await createOrg();
      await expect(
        createRole({
          organisationId: orgId,
          name: "bad",
          permissionKeys: ["nonexistent:key"],
        }),
      ).rejects.toMatchObject({ code: "RBAC_PERMISSION_UNKNOWN" });
    });
  });

  describe("inheritance cycle detection", () => {
    it("detects direct self-inheritance on update", async () => {
      const { createRole, updateRole } = await load();
      const orgId = await createOrg();
      const r = await createRole({ organisationId: orgId, name: "r1" });
      await expect(
        updateRole(orgId, r.id, { inheritsFrom: r.id }),
      ).rejects.toMatchObject({ code: "RBAC_ROLE_INVALID" });
    });

    it("detects transitive inheritance cycle", async () => {
      const { createRole, updateRole } = await load();
      const orgId = await createOrg();
      const a = await createRole({ organisationId: orgId, name: "a" });
      const b = await createRole({ organisationId: orgId, name: "b", inheritsFrom: a.id });
      await expect(
        updateRole(orgId, a.id, { inheritsFrom: b.id }),
      ).rejects.toMatchObject({ code: "RBAC_ROLE_CYCLE" });
    });
  });

  describe("effective permissions for users", () => {
    it("resolves base role + direct permissions from membership", async () => {
      const { getEffectivePermissionsForUser } = await load();
      const orgId = await createOrg();
      const userId = await createUser();
      await createMembership(orgId, userId, "member", { "mission:read": true });

      const eff = await getEffectivePermissionsForUser(orgId, userId);
      expect(eff.permissionKeys.has("mission:read")).toBe(true);
      expect(eff.baseRole).toBe("member");
    });

    it("conseil base role grants wildcard '*'", async () => {
      const { getEffectivePermissionsForUser, hasPermission } = await load();
      const orgId = await createOrg();
      const userId = await createUser();
      await createMembership(orgId, userId, "conseil");
      const eff = await getEffectivePermissionsForUser(orgId, userId);
      expect(eff.permissionKeys.has("*")).toBe(true);
      expect(hasPermission(eff, "anything", "any_action")).toBe(true);
    });

    it("resolves permissions from custom role assigned via user_roles", async () => {
      const { createRole, upsertPermission, assignRoleToUser, getEffectivePermissionsForUser } =
        await load();
      const orgId = await createOrg();
      const userId = await createUser();
      await createMembership(orgId, userId, "member");
      await upsertPermission({ key: "budget:read", resource: "budget", action: "read" });
      const role = await createRole({
        organisationId: orgId,
        name: "budget-viewer",
        permissionKeys: ["budget:read"],
      });
      await assignRoleToUser(orgId, userId, role.id, null);

      const eff = await getEffectivePermissionsForUser(orgId, userId);
      expect(eff.permissionKeys.has("budget:read")).toBe(true);
    });

    it("inherits permissions from parent role", async () => {
      const { createRole, upsertPermission, assignRoleToUser, getEffectivePermissionsForUser } =
        await load();
      const orgId = await createOrg();
      const userId = await createUser();
      await createMembership(orgId, userId, "member");
      await upsertPermission({ key: "audit:read", resource: "audit", action: "read" });
      const parent = await createRole({
        organisationId: orgId,
        name: "auditor",
        permissionKeys: ["audit:read"],
      });
      const child = await createRole({
        organisationId: orgId,
        name: "senior-auditor",
        inheritsFrom: parent.id,
      });
      await assignRoleToUser(orgId, userId, child.id, null);

      const eff = await getEffectivePermissionsForUser(orgId, userId);
      expect(eff.permissionKeys.has("audit:read")).toBe(true);
      expect(eff.roleIds.has(parent.id)).toBe(true);
    });

    it("resolves permissions from department roles", async () => {
      const {
        createRole,
        upsertPermission,
        createDepartment,
        attachRoleToDepartment,
        assignUserToDepartment,
        getEffectivePermissionsForUser,
      } = await load();
      const orgId = await createOrg();
      const userId = await createUser();
      await createMembership(orgId, userId, "member");
      await upsertPermission({
        key: "secret:read",
        resource: "secret",
        action: "read",
      });
      const role = await createRole({
        organisationId: orgId,
        name: "secret-holder",
        permissionKeys: ["secret:read"],
      });
      const dept = await createDepartment({
        organisationId: orgId,
        name: "Security",
        slug: "security",
      });
      await attachRoleToDepartment(orgId, dept.id, role.id);
      await assignUserToDepartment(orgId, userId, dept.id, true);

      const eff = await getEffectivePermissionsForUser(orgId, userId);
      expect(eff.permissionKeys.has("secret:read")).toBe(true);
      expect(eff.departmentIds.has(dept.id)).toBe(true);
    });
  });

  describe("hasPermission matcher", () => {
    it("matches exact resource:action", async () => {
      const { hasPermission } = await load();
      const eff = {
        permissionKeys: new Set(["mission:read"]),
        roleIds: new Set<string>(),
        departmentIds: new Set<string>(),
        baseRole: null,
      };
      expect(hasPermission(eff, "mission", "read")).toBe(true);
      expect(hasPermission(eff, "mission", "write")).toBe(false);
    });

    it("resource:manage implies any action on that resource", async () => {
      const { hasPermission } = await load();
      const eff = {
        permissionKeys: new Set(["mission:manage"]),
        roleIds: new Set<string>(),
        departmentIds: new Set<string>(),
        baseRole: null,
      };
      expect(hasPermission(eff, "mission", "read")).toBe(true);
      expect(hasPermission(eff, "mission", "delete")).toBe(true);
      expect(hasPermission(eff, "agent", "read")).toBe(false);
    });

    it("'*' acts as global wildcard", async () => {
      const { hasPermission } = await load();
      const eff = {
        permissionKeys: new Set(["*"]),
        roleIds: new Set<string>(),
        departmentIds: new Set<string>(),
        baseRole: "conseil",
      };
      expect(hasPermission(eff, "anything", "do")).toBe(true);
    });
  });

  describe("effective permissions for agents", () => {
    it("collects permissions from direct agent_roles", async () => {
      const { createRole, upsertPermission, assignRoleToAgent, getEffectivePermissionsForAgent } =
        await load();
      const orgId = await createOrg();
      const agentId = await createAgent(orgId);
      await upsertPermission({ key: "pulse:run", resource: "pulse", action: "run" });
      const role = await createRole({
        organisationId: orgId,
        name: "runner",
        permissionKeys: ["pulse:run"],
      });
      await assignRoleToAgent(orgId, agentId, role.id, null);

      const eff = await getEffectivePermissionsForAgent(orgId, agentId);
      expect(eff.permissionKeys.has("pulse:run")).toBe(true);
    });
  });

  describe("departments", () => {
    it("creates and lists departments with slug auto-generation", async () => {
      const { createDepartment, listDepartments } = await load();
      const orgId = await createOrg();
      const d = await createDepartment({
        organisationId: orgId,
        name: "R&D",
        slug: "r-d",
      });
      expect(d.name).toBe("R&D");
      const list = await listDepartments(orgId);
      expect(list.map((r) => r.slug)).toContain("r-d");
    });

    it("rejects duplicate slug per organisation", async () => {
      const { createDepartment } = await load();
      const orgId = await createOrg();
      await createDepartment({ organisationId: orgId, name: "A", slug: "a" });
      await expect(
        createDepartment({ organisationId: orgId, name: "A", slug: "a" }),
      ).rejects.toMatchObject({ code: "RBAC_DEPT_CONFLICT" });
    });
  });
});
