import { pgTable, uuid, varchar, timestamp, text, integer, jsonb, index } from 'drizzle-orm/pg-core';
import { organisations } from './organisations';

export const agents = pgTable('agents', {
  id: uuid('id').defaultRandom().primaryKey(),
  organisationId: uuid('organisation_id').notNull().references(() => organisations.id, { onDelete: 'cascade' }),
  name: varchar('name', { length: 255 }).notNull(),
  title: varchar('title', { length: 255 }),
  role: varchar('role', { length: 50 }).notNull().default('ic'),
  icon: varchar('icon', { length: 10 }),
  status: varchar('status', { length: 50 }).notNull().default('idle'),
  reportsTo: uuid('reports_to'),
  adapterType: varchar('adapter_type', { length: 50 }).notNull(),
  adapterConfig: jsonb('adapter_config').notNull().default({}),
  budgetMonthlyCents: integer('budget_monthly_cents').notNull().default(0),
  spentMonthlyCents: integer('spent_monthly_cents').notNull().default(0),
  pulseConfig: jsonb('pulse_config').notNull().default({
    enabled: false,
    intervalSec: 3600,
    maxConcurrentRuns: 1,
  }),
  modelId: varchar('model_id', { length: 100 }),
  systemPrompt: text('system_prompt'),
  modelParams: jsonb('model_params').notNull().default({
    temperature: 0.7,
    maxTokens: 4096,
  }),
  capabilitiesSummary: text('capabilities_summary'),
  lastPulseAt: timestamp('last_pulse_at', { withTimezone: true }),
  pauseReason: text('pause_reason'),
  pausedAt: timestamp('paused_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index('idx_agents_org').on(table.organisationId),
  index('idx_agents_reports_to').on(table.reportsTo),
  index('idx_agents_status').on(table.organisationId, table.status),
]);
