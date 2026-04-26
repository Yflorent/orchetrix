import { pgTable, uuid, varchar, timestamp, jsonb, integer, index } from 'drizzle-orm/pg-core';
import { organisations } from './organisations.js';
import { pulses } from './pulses.js';

export const replayScenarios = pgTable('replay_scenarios', {
  id: uuid('id').defaultRandom().primaryKey(),
  organisationId: uuid('organisation_id').notNull().references(() => organisations.id, { onDelete: 'cascade' }),
  name: varchar('name', { length: 255 }).notNull(),
  description: varchar('description', { length: 1000 }),
  sourcePulseIds: jsonb('source_pulse_ids').notNull().default([]),
  paramOverrides: jsonb('param_overrides').notNull().default({}),
  filterCriteria: jsonb('filter_criteria').notNull().default({}),
  status: varchar('status', { length: 20 }).notNull().default('draft'),
  createdByUserId: uuid('created_by_user_id'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index('idx_replay_scenarios_org').on(table.organisationId),
  index('idx_replay_scenarios_status').on(table.status),
]);

export const replayRuns = pgTable('replay_runs', {
  id: uuid('id').defaultRandom().primaryKey(),
  scenarioId: uuid('scenario_id').notNull().references(() => replayScenarios.id, { onDelete: 'cascade' }),
  organisationId: uuid('organisation_id').notNull().references(() => organisations.id, { onDelete: 'cascade' }),
  status: varchar('status', { length: 20 }).notNull().default('pending'),
  replayedPulseCount: integer('replayed_pulse_count').notNull().default(0),
  totalPulseCount: integer('total_pulse_count').notNull().default(0),
  paramOverrides: jsonb('param_overrides').notNull().default({}),
  diffSummary: jsonb('diff_summary'),
  diffDetails: jsonb('diff_details'),
  startedAt: timestamp('started_at', { withTimezone: true }),
  finishedAt: timestamp('finished_at', { withTimezone: true }),
  errorMessage: varchar('error_message', { length: 2000 }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index('idx_replay_runs_scenario').on(table.scenarioId),
  index('idx_replay_runs_org').on(table.organisationId),
  index('idx_replay_runs_status').on(table.status),
]);

export const replayPulseResults = pgTable('replay_pulse_results', {
  id: uuid('id').defaultRandom().primaryKey(),
  runId: uuid('run_id').notNull().references(() => replayRuns.id, { onDelete: 'cascade' }),
  originalPulseId: uuid('original_pulse_id').notNull().references(() => pulses.id, { onDelete: 'cascade' }),
  replayedPulseId: uuid('replayed_pulse_id').references(() => pulses.id, { onDelete: 'set null' }),
  status: varchar('status', { length: 20 }).notNull().default('pending'),
  originalOutput: jsonb('original_output'),
  replayedOutput: jsonb('replayed_output'),
  diff: jsonb('diff'),
  matchScore: integer('match_score'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index('idx_replay_pulse_results_run').on(table.runId),
  index('idx_replay_pulse_results_original').on(table.originalPulseId),
]);
