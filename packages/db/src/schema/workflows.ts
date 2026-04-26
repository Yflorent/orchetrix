import { pgTable, uuid, varchar, timestamp, text, jsonb, index } from 'drizzle-orm/pg-core';
import { organisations } from './organisations';
import { users } from './users';

export const workflowTemplates = pgTable('workflow_templates', {
  id: uuid('id').defaultRandom().primaryKey(),
  organisationId: uuid('organisation_id').notNull().references(() => organisations.id, { onDelete: 'cascade' }),
  name: varchar('name', { length: 255 }).notNull(),
  description: text('description'),
  icon: varchar('icon', { length: 50 }).default('workflow'),
  graph: jsonb('graph').notNull().default({}),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index('idx_workflow_templates_org').on(table.organisationId),
]);

export const workflowRuns = pgTable('workflow_runs', {
  id: uuid('id').defaultRandom().primaryKey(),
  organisationId: uuid('organisation_id').notNull().references(() => organisations.id, { onDelete: 'cascade' }),
  templateId: uuid('template_id').notNull().references(() => workflowTemplates.id, { onDelete: 'cascade' }),
  // pending → running → completed | failed | cancelled
  status: varchar('status', { length: 20 }).notNull().default('pending'),
  triggerKind: varchar('trigger_kind', { length: 20 }).notNull().default('manual'),
  // Frozen copy of the template graph at launch so edits to the template
  // after the run starts don't break replay / debugging.
  graphSnapshot: jsonb('graph_snapshot').notNull(),
  // Map<nodeId, { status, startedAt, completedAt, output, error }>
  nodeResults: jsonb('node_results').notNull().default({}),
  currentNodeId: varchar('current_node_id', { length: 100 }),
  errorMessage: text('error_message'),
  input: jsonb('input').default({}),
  output: jsonb('output'),
  startedAt: timestamp('started_at', { withTimezone: true }),
  completedAt: timestamp('completed_at', { withTimezone: true }),
  createdByUserId: uuid('created_by_user_id').references(() => users.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index('idx_workflow_runs_template').on(table.templateId, table.createdAt),
  index('idx_workflow_runs_org_status').on(table.organisationId, table.status, table.createdAt),
]);
