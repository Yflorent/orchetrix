import { pgTable, uuid, varchar, timestamp, text, boolean, jsonb, integer, index } from 'drizzle-orm/pg-core';
import { organisations } from './organisations';

export const alertRules = pgTable('alert_rules', {
  id: uuid('id').defaultRandom().primaryKey(),
  organisationId: uuid('organisation_id').notNull().references(() => organisations.id, { onDelete: 'cascade' }),
  name: varchar('name', { length: 255 }).notNull(),
  description: text('description'),
  ruleType: varchar('rule_type', { length: 50 }).notNull(),
  severity: varchar('severity', { length: 20 }).notNull().default('warning'),
  enabled: boolean('enabled').notNull().default(true),
  config: jsonb('config').notNull().default({}),
  cooldownMinutes: integer('cooldown_minutes').notNull().default(60),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index('idx_alert_rules_org').on(table.organisationId),
  index('idx_alert_rules_type').on(table.organisationId, table.ruleType),
]);

export const alertHistory = pgTable('alert_history', {
  id: uuid('id').defaultRandom().primaryKey(),
  organisationId: uuid('organisation_id').notNull().references(() => organisations.id, { onDelete: 'cascade' }),
  ruleId: uuid('rule_id').references(() => alertRules.id, { onDelete: 'set null' }),
  ruleType: varchar('rule_type', { length: 50 }).notNull(),
  severity: varchar('severity', { length: 20 }).notNull(),
  title: varchar('title', { length: 500 }).notNull(),
  message: text('message'),
  data: jsonb('data').default({}),
  acknowledgedAt: timestamp('acknowledged_at', { withTimezone: true }),
  acknowledgedBy: uuid('acknowledged_by'),
  resolvedAt: timestamp('resolved_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index('idx_alert_history_org').on(table.organisationId, table.createdAt),
  index('idx_alert_history_rule').on(table.ruleId, table.createdAt),
]);
