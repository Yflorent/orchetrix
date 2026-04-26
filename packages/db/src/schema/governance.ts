import {
  pgTable,
  uuid,
  varchar,
  timestamp,
  text,
  jsonb,
  integer,
  boolean,
  uniqueIndex,
  index,
} from 'drizzle-orm/pg-core';
import { organisations } from './organisations';
import { agents } from './agents';
import { users } from './users';

export const customRoles = pgTable('custom_roles', {
  id: uuid('id').defaultRandom().primaryKey(),
  organisationId: uuid('organisation_id').notNull().references(() => organisations.id, { onDelete: 'cascade' }),
  name: varchar('name', { length: 100 }).notNull(),
  description: text('description'),
  permissions: jsonb('permissions').notNull().default([]),
  inheritsFrom: uuid('inherits_from'),
  isSystem: boolean('is_system').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  uniqueIndex('uq_custom_roles_org_name').on(table.organisationId, table.name),
]);

export const permissions = pgTable('permissions', {
  id: uuid('id').defaultRandom().primaryKey(),
  key: varchar('key', { length: 100 }).notNull().unique(),
  resource: varchar('resource', { length: 50 }).notNull(),
  action: varchar('action', { length: 50 }).notNull(),
  description: text('description'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index('idx_permissions_resource').on(table.resource),
]);

export const rolePermissions = pgTable('role_permissions', {
  roleId: uuid('role_id').notNull().references(() => customRoles.id, { onDelete: 'cascade' }),
  permissionId: uuid('permission_id').notNull().references(() => permissions.id, { onDelete: 'cascade' }),
  grantedAt: timestamp('granted_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  uniqueIndex('uq_role_permission').on(table.roleId, table.permissionId),
  index('idx_role_permissions_role').on(table.roleId),
]);

export const agentRoles = pgTable('agent_roles', {
  agentId: uuid('agent_id').notNull().references(() => agents.id, { onDelete: 'cascade' }),
  roleId: uuid('role_id').notNull().references(() => customRoles.id, { onDelete: 'cascade' }),
  assignedByUserId: uuid('assigned_by_user_id').references(() => users.id),
  assignedAt: timestamp('assigned_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  uniqueIndex('uq_agent_role').on(table.agentId, table.roleId),
  index('idx_agent_roles_agent').on(table.agentId),
]);

export const userRoles = pgTable('user_roles', {
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  organisationId: uuid('organisation_id').notNull().references(() => organisations.id, { onDelete: 'cascade' }),
  roleId: uuid('role_id').notNull().references(() => customRoles.id, { onDelete: 'cascade' }),
  assignedByUserId: uuid('assigned_by_user_id').references(() => users.id),
  assignedAt: timestamp('assigned_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  uniqueIndex('uq_user_role').on(table.userId, table.organisationId, table.roleId),
  index('idx_user_roles_user').on(table.userId),
  index('idx_user_roles_org').on(table.organisationId),
]);

export const departments = pgTable('departments', {
  id: uuid('id').defaultRandom().primaryKey(),
  organisationId: uuid('organisation_id').notNull().references(() => organisations.id, { onDelete: 'cascade' }),
  name: varchar('name', { length: 100 }).notNull(),
  slug: varchar('slug', { length: 100 }).notNull(),
  description: text('description'),
  parentId: uuid('parent_id'),
  managerAgentId: uuid('manager_agent_id').references(() => agents.id, { onDelete: 'set null' }),
  defaultRoleId: uuid('default_role_id').references(() => customRoles.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  uniqueIndex('uq_departments_org_slug').on(table.organisationId, table.slug),
  index('idx_departments_org').on(table.organisationId),
  index('idx_departments_parent').on(table.parentId),
]);

export const departmentRoles = pgTable('department_roles', {
  departmentId: uuid('department_id').notNull().references(() => departments.id, { onDelete: 'cascade' }),
  roleId: uuid('role_id').notNull().references(() => customRoles.id, { onDelete: 'cascade' }),
  assignedAt: timestamp('assigned_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  uniqueIndex('uq_department_role').on(table.departmentId, table.roleId),
  index('idx_department_roles_dept').on(table.departmentId),
]);

export const agentDepartments = pgTable('agent_departments', {
  agentId: uuid('agent_id').notNull().references(() => agents.id, { onDelete: 'cascade' }),
  departmentId: uuid('department_id').notNull().references(() => departments.id, { onDelete: 'cascade' }),
  isPrimary: boolean('is_primary').notNull().default(false),
  assignedAt: timestamp('assigned_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  uniqueIndex('uq_agent_department').on(table.agentId, table.departmentId),
  index('idx_agent_departments_agent').on(table.agentId),
  index('idx_agent_departments_dept').on(table.departmentId),
]);

export const userDepartments = pgTable('user_departments', {
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  departmentId: uuid('department_id').notNull().references(() => departments.id, { onDelete: 'cascade' }),
  isPrimary: boolean('is_primary').notNull().default(false),
  assignedAt: timestamp('assigned_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  uniqueIndex('uq_user_department').on(table.userId, table.departmentId),
  index('idx_user_departments_user').on(table.userId),
  index('idx_user_departments_dept').on(table.departmentId),
]);

export const approvalPolicies = pgTable('approval_policies', {
  id: uuid('id').defaultRandom().primaryKey(),
  organisationId: uuid('organisation_id').notNull().references(() => organisations.id, { onDelete: 'cascade' }),
  type: varchar('type', { length: 100 }).notNull(),
  name: varchar('name', { length: 255 }).notNull(),
  description: text('description'),
  steps: jsonb('steps').notNull().default([]),
  slaHours: integer('sla_hours'),
  enabled: boolean('enabled').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  uniqueIndex('uq_approval_policies_org_type').on(table.organisationId, table.type),
]);

export const approvals = pgTable('approvals', {
  id: uuid('id').defaultRandom().primaryKey(),
  organisationId: uuid('organisation_id').notNull().references(() => organisations.id, { onDelete: 'cascade' }),
  policyId: uuid('policy_id').references(() => approvalPolicies.id, { onDelete: 'set null' }),
  type: varchar('type', { length: 100 }).notNull(),
  status: varchar('status', { length: 50 }).notNull().default('pending'),
  currentStep: integer('current_step').notNull().default(1),
  totalSteps: integer('total_steps').notNull().default(1),
  requesterAgentId: uuid('requester_agent_id').references(() => agents.id),
  requesterUserId: uuid('requester_user_id').references(() => users.id),
  reviewerUserId: uuid('reviewer_user_id').references(() => users.id),
  data: jsonb('data').notNull().default({}),
  decisionReason: text('decision_reason'),
  decidedAt: timestamp('decided_at', { withTimezone: true }),
  cancelledAt: timestamp('cancelled_at', { withTimezone: true }),
  expiresAt: timestamp('expires_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index('idx_approvals_org').on(table.organisationId, table.status),
  index('idx_approvals_policy').on(table.policyId),
]);

export const approvalSteps = pgTable('approval_steps', {
  id: uuid('id').defaultRandom().primaryKey(),
  approvalId: uuid('approval_id').notNull().references(() => approvals.id, { onDelete: 'cascade' }),
  stepOrder: integer('step_order').notNull(),
  name: varchar('name', { length: 200 }),
  strategy: varchar('strategy', { length: 20 }).notNull().default('any'),
  requiredCount: integer('required_count').notNull().default(1),
  approvalsReceived: integer('approvals_received').notNull().default(0),
  rejectionsReceived: integer('rejections_received').notNull().default(0),
  eligibleApproverUserIds: jsonb('eligible_approver_user_ids').notNull().default([]),
  requiredRoleId: uuid('required_role_id').references(() => customRoles.id),
  requiredRoleName: varchar('required_role_name', { length: 100 }),
  assignedUserId: uuid('assigned_user_id').references(() => users.id),
  assignedAgentId: uuid('assigned_agent_id').references(() => agents.id),
  status: varchar('status', { length: 20 }).notNull().default('pending'),
  decision: varchar('decision', { length: 20 }),
  decisionReason: text('decision_reason'),
  decidedByUserId: uuid('decided_by_user_id').references(() => users.id),
  decidedByAgentId: uuid('decided_by_agent_id').references(() => agents.id),
  decidedAt: timestamp('decided_at', { withTimezone: true }),
  deadlineAt: timestamp('deadline_at', { withTimezone: true }),
  onTimeoutAction: varchar('on_timeout_action', { length: 20 }).notNull().default('escalate'),
  escalationToUserId: uuid('escalation_to_user_id').references(() => users.id),
  escalationToRole: varchar('escalation_to_role', { length: 50 }),
  escalatedFromUserId: uuid('escalated_from_user_id').references(() => users.id),
  startedAt: timestamp('started_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  uniqueIndex('uq_approval_step_order').on(table.approvalId, table.stepOrder),
  index('idx_approval_steps_approval').on(table.approvalId),
  index('idx_approval_steps_assignee_user').on(table.assignedUserId),
  index('idx_approval_steps_status_deadline').on(table.status, table.deadlineAt),
]);

export const approvalDecisions = pgTable('approval_decisions', {
  id: uuid('id').defaultRandom().primaryKey(),
  approvalId: uuid('approval_id').notNull().references(() => approvals.id, { onDelete: 'cascade' }),
  stepId: uuid('step_id').notNull().references(() => approvalSteps.id, { onDelete: 'cascade' }),
  approverUserId: uuid('approver_user_id').references(() => users.id),
  approverAgentId: uuid('approver_agent_id').references(() => agents.id),
  decision: varchar('decision', { length: 20 }).notNull(),
  reason: text('reason'),
  delegatedFromUserId: uuid('delegated_from_user_id').references(() => users.id),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index('idx_approval_decisions_approval').on(table.approvalId),
  index('idx_approval_decisions_step').on(table.stepId),
]);

export const approvalDelegations = pgTable('approval_delegations', {
  id: uuid('id').defaultRandom().primaryKey(),
  organisationId: uuid('organisation_id').notNull().references(() => organisations.id, { onDelete: 'cascade' }),
  fromUserId: uuid('from_user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  toUserId: uuid('to_user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  scopeResourceType: varchar('scope_resource_type', { length: 100 }),
  reason: text('reason'),
  startAt: timestamp('start_at', { withTimezone: true }).notNull().defaultNow(),
  endAt: timestamp('end_at', { withTimezone: true }).notNull(),
  revokedAt: timestamp('revoked_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index('idx_approval_delegations_from').on(table.organisationId, table.fromUserId, table.endAt),
  index('idx_approval_delegations_to').on(table.organisationId, table.toUserId, table.endAt),
]);
