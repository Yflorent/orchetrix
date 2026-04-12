import { pgTable, uuid, varchar, timestamp, text, jsonb, index } from 'drizzle-orm/pg-core';

export const auditLogs = pgTable('audit_logs', {
  id: uuid('id').defaultRandom().primaryKey(),
  organisationId: uuid('organisation_id').notNull(),
  actorAgentId: uuid('actor_agent_id'),
  actorUserId: uuid('actor_user_id'),
  action: varchar('action', { length: 100 }).notNull(),
  resourceType: varchar('resource_type', { length: 50 }).notNull(),
  resourceId: uuid('resource_id').notNull(),
  changes: jsonb('changes'),
  metadata: jsonb('metadata').default({}),
  ipAddress: text('ip_address'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index('idx_audit_org').on(table.organisationId, table.createdAt),
  index('idx_audit_resource').on(table.resourceType, table.resourceId, table.createdAt),
  index('idx_audit_actor_agent').on(table.actorAgentId, table.createdAt),
  index('idx_audit_actor_user').on(table.actorUserId, table.createdAt),
]);
