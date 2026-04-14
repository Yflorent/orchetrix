import { pgTable, uuid, varchar, timestamp, integer, numeric, index, jsonb } from 'drizzle-orm/pg-core';
import { organisations } from './organisations';
import { agents } from './agents';
import { missions } from './missions';

export const metricsRaw = pgTable('metrics_raw', {
  id: uuid('id').defaultRandom().primaryKey(),
  organisationId: uuid('organisation_id').notNull().references(() => organisations.id, { onDelete: 'cascade' }),
  agentId: uuid('agent_id').references(() => agents.id, { onDelete: 'set null' }),
  missionId: uuid('mission_id').references(() => missions.id, { onDelete: 'set null' }),
  name: varchar('name', { length: 255 }).notNull(),
  source: varchar('source', { length: 50 }).notNull(),
  value: numeric('value', { precision: 18, scale: 6 }).notNull(),
  unit: varchar('unit', { length: 50 }),
  tags: jsonb('tags').default({}),
  timestamp: timestamp('timestamp', { withTimezone: true }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index('idx_metrics_raw_org_ts').on(table.organisationId, table.timestamp),
  index('idx_metrics_raw_agent_ts').on(table.agentId, table.timestamp),
  index('idx_metrics_raw_name_ts').on(table.organisationId, table.name, table.timestamp),
  index('idx_metrics_raw_source').on(table.source, table.timestamp),
  index('idx_metrics_raw_mission').on(table.missionId, table.timestamp),
]);

export const metricsHourly = pgTable('metrics_hourly', {
  id: uuid('id').defaultRandom().primaryKey(),
  organisationId: uuid('organisation_id').notNull().references(() => organisations.id, { onDelete: 'cascade' }),
  agentId: uuid('agent_id').references(() => agents.id, { onDelete: 'set null' }),
  name: varchar('name', { length: 255 }).notNull(),
  source: varchar('source', { length: 50 }).notNull(),
  bucketHour: timestamp('bucket_hour', { withTimezone: true }).notNull(),
  count: integer('count').notNull().default(0),
  sumValue: numeric('sum_value', { precision: 24, scale: 6 }).notNull().default('0'),
  minValue: numeric('min_value', { precision: 18, scale: 6 }).notNull(),
  maxValue: numeric('max_value', { precision: 18, scale: 6 }).notNull(),
  avgValue: numeric('avg_value', { precision: 18, scale: 6 }).notNull(),
  unit: varchar('unit', { length: 50 }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index('idx_metrics_hourly_org_bucket').on(table.organisationId, table.bucketHour),
  index('idx_metrics_hourly_agent_bucket').on(table.agentId, table.bucketHour),
  index('idx_metrics_hourly_name_bucket').on(table.organisationId, table.name, table.bucketHour),
]);

export const metricsDaily = pgTable('metrics_daily', {
  id: uuid('id').defaultRandom().primaryKey(),
  organisationId: uuid('organisation_id').notNull().references(() => organisations.id, { onDelete: 'cascade' }),
  agentId: uuid('agent_id').references(() => agents.id, { onDelete: 'set null' }),
  name: varchar('name', { length: 255 }).notNull(),
  source: varchar('source', { length: 50 }).notNull(),
  bucketDay: timestamp('bucket_day', { withTimezone: true }).notNull(),
  count: integer('count').notNull().default(0),
  sumValue: numeric('sum_value', { precision: 24, scale: 6 }).notNull().default('0'),
  minValue: numeric('min_value', { precision: 18, scale: 6 }).notNull(),
  maxValue: numeric('max_value', { precision: 18, scale: 6 }).notNull(),
  avgValue: numeric('avg_value', { precision: 18, scale: 6 }).notNull(),
  unit: varchar('unit', { length: 50 }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index('idx_metrics_daily_org_bucket').on(table.organisationId, table.bucketDay),
  index('idx_metrics_daily_agent_bucket').on(table.agentId, table.bucketDay),
  index('idx_metrics_daily_name_bucket').on(table.organisationId, table.name, table.bucketDay),
]);
