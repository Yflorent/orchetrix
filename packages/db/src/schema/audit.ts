import { pgTable, uuid, varchar, timestamp, text, jsonb, index, pgEnum, customType } from 'drizzle-orm/pg-core';


const tsvector = customType<{ data: string }>({
  dataType() {
    return 'tsvector';
  },
});

export const actorTypeEnum = pgEnum('actor_type', ['agent', 'user', 'system']);

export const auditLogs = pgTable('audit_logs', {
  id: uuid('id').defaultRandom().primaryKey(),
  organisationId: uuid('organisation_id').notNull(),
  actorType: actorTypeEnum('actor_type').notNull().default('system'),
  actorAgentId: uuid('actor_agent_id'),
  actorUserId: uuid('actor_user_id'),
  action: varchar('action', { length: 100 }).notNull(),
  entityType: varchar('entity_type', { length: 50 }).notNull(),
  entityId: uuid('entity_id').notNull(),
  severity: varchar('severity', { length: 20 }).notNull().default('info'),
  requestId: uuid('request_id'),
  changes: jsonb('changes'),
  metadata: jsonb('metadata').default({}),
  ipAddress: text('ip_address'),
  userAgent: text('user_agent'),
  searchVector: tsvector('search_vector'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index('idx_audit_org_ts').on(table.organisationId, table.createdAt),
  index('idx_audit_entity').on(table.entityType, table.entityId, table.createdAt),
  index('idx_audit_actor_agent').on(table.actorAgentId, table.createdAt),
  index('idx_audit_actor_user').on(table.actorUserId, table.createdAt),
  index('idx_audit_action').on(table.action, table.createdAt),
  index('idx_audit_severity').on(table.organisationId, table.severity, table.createdAt),
  index('idx_audit_request').on(table.requestId),
]);
