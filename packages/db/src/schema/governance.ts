import { pgTable, uuid, varchar, timestamp, text, jsonb, uniqueIndex, index } from 'drizzle-orm/pg-core';
import { organisations } from './organisations';
import { agents } from './agents';
import { users } from './users';

export const customRoles = pgTable('custom_roles', {
  id: uuid('id').defaultRandom().primaryKey(),
  organisationId: uuid('organisation_id').notNull().references(() => organisations.id, { onDelete: 'cascade' }),
  name: varchar('name', { length: 100 }).notNull(),
  permissions: jsonb('permissions').notNull().default([]),
  inheritsFrom: uuid('inherits_from'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  uniqueIndex('uq_custom_roles_org_name').on(table.organisationId, table.name),
]);

export const approvals = pgTable('approvals', {
  id: uuid('id').defaultRandom().primaryKey(),
  organisationId: uuid('organisation_id').notNull().references(() => organisations.id, { onDelete: 'cascade' }),
  type: varchar('type', { length: 100 }).notNull(),
  status: varchar('status', { length: 50 }).notNull().default('pending'),
  requesterAgentId: uuid('requester_agent_id').references(() => agents.id),
  requesterUserId: uuid('requester_user_id').references(() => users.id),
  reviewerUserId: uuid('reviewer_user_id').references(() => users.id),
  data: jsonb('data').notNull().default({}),
  decisionReason: text('decision_reason'),
  decidedAt: timestamp('decided_at', { withTimezone: true }),
  expiresAt: timestamp('expires_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index('idx_approvals_org').on(table.organisationId, table.status),
]);
