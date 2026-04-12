import { pgTable, uuid, varchar, timestamp, text, integer, jsonb, index } from 'drizzle-orm/pg-core';
import { organisations } from './organisations';
import { agents } from './agents';
import { missions } from './missions';

export const pulseRuns = pgTable('pulse_runs', {
  id: uuid('id').defaultRandom().primaryKey(),
  organisationId: uuid('organisation_id').notNull().references(() => organisations.id, { onDelete: 'cascade' }),
  agentId: uuid('agent_id').notNull().references(() => agents.id, { onDelete: 'cascade' }),
  missionId: uuid('mission_id').references(() => missions.id, { onDelete: 'set null' }),
  trigger: varchar('trigger', { length: 50 }).notNull(),
  status: varchar('status', { length: 50 }).notNull().default('pending'),
  startedAt: timestamp('started_at', { withTimezone: true }),
  completedAt: timestamp('completed_at', { withTimezone: true }),
  durationMs: integer('duration_ms'),
  tokensInput: integer('tokens_input').default(0),
  tokensOutput: integer('tokens_output').default(0),
  costCents: integer('cost_cents').default(0),
  turns: integer('turns').default(0),
  errorMessage: text('error_message'),
  metadata: jsonb('metadata').default({}),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index('idx_pulse_runs_agent').on(table.agentId, table.createdAt),
  index('idx_pulse_runs_org').on(table.organisationId, table.createdAt),
  index('idx_pulse_runs_mission').on(table.missionId),
  index('idx_pulse_runs_status').on(table.status),
]);

export const pulseRunLogs = pgTable('pulse_run_logs', {
  id: uuid('id').defaultRandom().primaryKey(),
  runId: uuid('run_id').notNull().references(() => pulseRuns.id, { onDelete: 'cascade' }),
  level: varchar('level', { length: 20 }).notNull().default('info'),
  message: text('message').notNull(),
  metadata: jsonb('metadata'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index('idx_pulse_logs_run').on(table.runId, table.createdAt),
]);
