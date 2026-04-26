import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { authenticate } from "../../middleware/auth.js";
import { resolveDefaultOrgId, tenantContext } from "../../middleware/tenant.js";
import { validate } from "../../middleware/validation.js";
import { requirePermission } from "../../middleware/permission.js";
import { auditWrite } from "../../middleware/audit-write.js";
import {
  assignAgentToDepartment,
  assignRoleToAgent,
  assignRoleToUser,
  assignUserToDepartment,
  attachRoleToDepartment,
  createDepartment,
  createRole,
  deleteDepartment,
  deleteRole,
  detachRoleFromDepartment,
  getRole,
  listAgentAssignments,
  listDepartments,
  listPermissions,
  listRoles,
  listUserAssignments,
  removeRoleFromAgent,
  removeRoleFromUser,
  updateDepartment,
  updateRole,
} from "../../services/rbac.js";

const router = Router();
router.param("orgId", resolveDefaultOrgId);

const orgParams = z.object({ orgId: z.string().uuid() });
const orgRoleParams = z.object({ orgId: z.string().uuid(), roleId: z.string().uuid() });
const orgDeptParams = z.object({ orgId: z.string().uuid(), departmentId: z.string().uuid() });
const orgDeptRoleParams = z.object({
  orgId: z.string().uuid(),
  departmentId: z.string().uuid(),
  roleId: z.string().uuid(),
});
const orgUserRoleParams = z.object({
  orgId: z.string().uuid(),
  userId: z.string().uuid(),
  roleId: z.string().uuid(),
});
const orgAgentRoleParams = z.object({
  orgId: z.string().uuid(),
  agentId: z.string().uuid(),
  roleId: z.string().uuid(),
});
const orgUserParams = z.object({ orgId: z.string().uuid(), userId: z.string().uuid() });
const orgAgentParams = z.object({ orgId: z.string().uuid(), agentId: z.string().uuid() });

const roleBody = z.object({
  name: z.string().min(1).max(100),
  description: z.string().max(2000).optional(),
  inheritsFrom: z.string().uuid().nullable().optional(),
  permissionKeys: z.array(z.string().min(1).max(100)).optional(),
});

const updateRoleBody = roleBody.partial();

const departmentBody = z.object({
  name: z.string().min(1).max(100),
  slug: z.string().min(1).max(100).optional(),
  description: z.string().max(2000).optional(),
  parentId: z.string().uuid().nullable().optional(),
  managerAgentId: z.string().uuid().nullable().optional(),
  defaultRoleId: z.string().uuid().nullable().optional(),
});

const updateDepartmentBody = departmentBody.partial();

const attachmentBody = z.object({ isPrimary: z.boolean().optional() });

router.use(authenticate);

// ---------------- Permissions catalog ----------------

router.get(
  "/organisations/:orgId/rbac/permissions",
  validate({ params: orgParams }),
  tenantContext,
  requirePermission("governance", "manage"),
  async (_req: Request, res: Response) => {
    const rows = await listPermissions();
    res.json(rows);
  },
);

// ---------------- Roles ----------------

router.get(
  "/organisations/:orgId/rbac/roles",
  validate({ params: orgParams }),
  tenantContext,
  requirePermission("governance", "manage"),
  async (req: Request, res: Response) => {
    const rows = await listRoles(req.organisationId!);
    res.json(rows);
  },
);

router.get(
  "/organisations/:orgId/rbac/roles/:roleId",
  validate({ params: orgRoleParams }),
  tenantContext,
  requirePermission("governance", "manage"),
  async (req: Request, res: Response) => {
    const { roleId } = orgRoleParams.parse(req.params);
    const row = await getRole(req.organisationId!, roleId);
    res.json(row);
  },
);

router.post(
  "/organisations/:orgId/rbac/roles",
  validate({ params: orgParams, body: roleBody }),
  tenantContext,
  requirePermission("governance", "manage"),
  auditWrite("role"),
  async (req: Request, res: Response) => {
    const body = req.body as z.infer<typeof roleBody>;
    const row = await createRole({
      organisationId: req.organisationId!,
      name: body.name,
      description: body.description,
      inheritsFrom: body.inheritsFrom ?? null,
      permissionKeys: body.permissionKeys,
    });
    res.status(201).json(row);
  },
);

router.patch(
  "/organisations/:orgId/rbac/roles/:roleId",
  validate({ params: orgRoleParams, body: updateRoleBody }),
  tenantContext,
  requirePermission("governance", "manage"),
  auditWrite("role"),
  async (req: Request, res: Response) => {
    const body = req.body as z.infer<typeof updateRoleBody>;
    const { roleId } = orgRoleParams.parse(req.params);
    const row = await updateRole(req.organisationId!, roleId, body);
    res.json(row);
  },
);

router.delete(
  "/organisations/:orgId/rbac/roles/:roleId",
  validate({ params: orgRoleParams }),
  tenantContext,
  requirePermission("governance", "manage"),
  auditWrite("role"),
  async (req: Request, res: Response) => {
    const { roleId } = orgRoleParams.parse(req.params);
    await deleteRole(req.organisationId!, roleId);
    res.status(204).end();
  },
);

// ---------------- Role assignments (users) ----------------

router.put(
  "/organisations/:orgId/rbac/users/:userId/roles/:roleId",
  validate({ params: orgUserRoleParams }),
  tenantContext,
  requirePermission("governance", "manage"),
  auditWrite("user_role"),
  async (req: Request, res: Response) => {
    const { userId, roleId } = orgUserRoleParams.parse(req.params);
    await assignRoleToUser(req.organisationId!, userId, roleId, req.user?.sub ?? null);
    res.status(204).end();
  },
);

router.delete(
  "/organisations/:orgId/rbac/users/:userId/roles/:roleId",
  validate({ params: orgUserRoleParams }),
  tenantContext,
  requirePermission("governance", "manage"),
  auditWrite("user_role"),
  async (req: Request, res: Response) => {
    const { userId, roleId } = orgUserRoleParams.parse(req.params);
    await removeRoleFromUser(req.organisationId!, userId, roleId);
    res.status(204).end();
  },
);

router.get(
  "/organisations/:orgId/rbac/users/:userId/effective",
  validate({ params: orgUserParams }),
  tenantContext,
  requirePermission("governance", "manage"),
  async (req: Request, res: Response) => {
    const { userId } = orgUserParams.parse(req.params);
    const row = await listUserAssignments(req.organisationId!, userId);
    res.json(row);
  },
);

// ---------------- Role assignments (agents) ----------------

router.put(
  "/organisations/:orgId/rbac/agents/:agentId/roles/:roleId",
  validate({ params: orgAgentRoleParams }),
  tenantContext,
  requirePermission("governance", "manage"),
  auditWrite("agent_role"),
  async (req: Request, res: Response) => {
    const { agentId, roleId } = orgAgentRoleParams.parse(req.params);
    await assignRoleToAgent(req.organisationId!, agentId, roleId, req.user?.sub ?? null);
    res.status(204).end();
  },
);

router.delete(
  "/organisations/:orgId/rbac/agents/:agentId/roles/:roleId",
  validate({ params: orgAgentRoleParams }),
  tenantContext,
  requirePermission("governance", "manage"),
  auditWrite("agent_role"),
  async (req: Request, res: Response) => {
    const { agentId, roleId } = orgAgentRoleParams.parse(req.params);
    await removeRoleFromAgent(req.organisationId!, agentId, roleId);
    res.status(204).end();
  },
);

router.get(
  "/organisations/:orgId/rbac/agents/:agentId/effective",
  validate({ params: orgAgentParams }),
  tenantContext,
  requirePermission("governance", "manage"),
  async (req: Request, res: Response) => {
    const { agentId } = orgAgentParams.parse(req.params);
    const row = await listAgentAssignments(req.organisationId!, agentId);
    res.json(row);
  },
);

// ---------------- Departments ----------------

router.get(
  "/organisations/:orgId/departments",
  validate({ params: orgParams }),
  tenantContext,
  requirePermission("governance", "manage"),
  async (req: Request, res: Response) => {
    const rows = await listDepartments(req.organisationId!);
    res.json(rows);
  },
);

router.post(
  "/organisations/:orgId/departments",
  validate({ params: orgParams, body: departmentBody }),
  tenantContext,
  requirePermission("governance", "manage"),
  auditWrite("department"),
  async (req: Request, res: Response) => {
    const body = req.body as z.infer<typeof departmentBody>;
    const row = await createDepartment({
      organisationId: req.organisationId!,
      name: body.name,
      slug: body.slug ?? body.name,
      description: body.description,
      parentId: body.parentId ?? null,
      managerAgentId: body.managerAgentId ?? null,
      defaultRoleId: body.defaultRoleId ?? null,
    });
    res.status(201).json(row);
  },
);

router.patch(
  "/organisations/:orgId/departments/:departmentId",
  validate({ params: orgDeptParams, body: updateDepartmentBody }),
  tenantContext,
  requirePermission("governance", "manage"),
  auditWrite("department"),
  async (req: Request, res: Response) => {
    const body = req.body as z.infer<typeof updateDepartmentBody>;
    const { departmentId } = orgDeptParams.parse(req.params);
    const row = await updateDepartment(req.organisationId!, departmentId, body);
    res.json(row);
  },
);

router.delete(
  "/organisations/:orgId/departments/:departmentId",
  validate({ params: orgDeptParams }),
  tenantContext,
  requirePermission("governance", "manage"),
  auditWrite("department"),
  async (req: Request, res: Response) => {
    const { departmentId } = orgDeptParams.parse(req.params);
    await deleteDepartment(req.organisationId!, departmentId);
    res.status(204).end();
  },
);

router.put(
  "/organisations/:orgId/departments/:departmentId/roles/:roleId",
  validate({ params: orgDeptRoleParams }),
  tenantContext,
  requirePermission("governance", "manage"),
  auditWrite("department_role"),
  async (req: Request, res: Response) => {
    const { departmentId, roleId } = orgDeptRoleParams.parse(req.params);
    await attachRoleToDepartment(req.organisationId!, departmentId, roleId);
    res.status(204).end();
  },
);

router.delete(
  "/organisations/:orgId/departments/:departmentId/roles/:roleId",
  validate({ params: orgDeptRoleParams }),
  tenantContext,
  requirePermission("governance", "manage"),
  auditWrite("department_role"),
  async (req: Request, res: Response) => {
    const { departmentId, roleId } = orgDeptRoleParams.parse(req.params);
    await detachRoleFromDepartment(req.organisationId!, departmentId, roleId);
    res.status(204).end();
  },
);

const orgDeptAgentParams = z.object({
  orgId: z.string().uuid(),
  departmentId: z.string().uuid(),
  agentId: z.string().uuid(),
});

const orgDeptUserParams = z.object({
  orgId: z.string().uuid(),
  departmentId: z.string().uuid(),
  userId: z.string().uuid(),
});

router.put(
  "/organisations/:orgId/departments/:departmentId/agents/:agentId",
  validate({ params: orgDeptAgentParams, body: attachmentBody }),
  tenantContext,
  requirePermission("governance", "manage"),
  auditWrite("department_member"),
  async (req: Request, res: Response) => {
    const body = req.body as z.infer<typeof attachmentBody>;
    const { departmentId, agentId } = orgDeptAgentParams.parse(req.params);
    await assignAgentToDepartment(
      req.organisationId!,
      agentId,
      departmentId,
      body.isPrimary ?? false,
    );
    res.status(204).end();
  },
);

router.put(
  "/organisations/:orgId/departments/:departmentId/users/:userId",
  validate({ params: orgDeptUserParams, body: attachmentBody }),
  tenantContext,
  requirePermission("governance", "manage"),
  auditWrite("department_member"),
  async (req: Request, res: Response) => {
    const body = req.body as z.infer<typeof attachmentBody>;
    const { departmentId, userId } = orgDeptUserParams.parse(req.params);
    await assignUserToDepartment(
      req.organisationId!,
      userId,
      departmentId,
      body.isPrimary ?? false,
    );
    res.status(204).end();
  },
);

export default router;
