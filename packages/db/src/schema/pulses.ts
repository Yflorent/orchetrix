import { pgTable, uuid, varchar, timestamp, text, integer, jsonb, index, numeric, boolean, uniqueIndex } from 'drizzle-orm/pg-core';
import { organisations } from './organisations';
import { agents } from './agents';
import { missions } from './missions';

export const pulses = pgTable('pulses', {
  id: uuid('id').defaultRandom().primaryKey(),
  organisationId: uuid('organisation_id').notNull().references(() => organisations.id, { onDelete: 'cascade' }),
  agentId: uuid('agent_id').notNull().references(() => agents.id, { onDelete: 'cascade' }),
  missionId: uuid('mission_id').references(() => missions.id, { onDelete: 'set null' }),
  type: varchar('type', { length: 50 }).notNull().default('heartbeat'),
  status: varchar('status', { length: 50 }).notNull().default('pending'),
  triggeredBy: varchar('triggered_by', { length: 50 }).notNull(),
  config: jsonb('config').default({}),
  startedAt: timestamp('started_at', { withTimezone: true }),
  finishedAt: timestamp('finished_at', { withTimezone: true }),
  durationMs: integer('duration_ms'),
  errorMessage: text('error_message'),
  metadata: jsonb('metadata').default({}),
  simulation: boolean('simulation').notNull().default(false),
  sessionId: varchar('session_id', { length: 255 }),
  billingType: varchar('billing_type', { length: 20 }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index('idx_pulses_agent').on(table.agentId, table.createdAt),
  index('idx_pulses_org').on(table.organisationId, table.createdAt),
  index('idx_pulses_mission').on(table.missionId),
  index('idx_pulses_status').on(table.status),
  index('idx_pulses_type').on(table.type),
  index('idx_pulses_simulation').on(table.simulation, table.createdAt),
]);

export const pulseLogs = pgTable('pulse_logs', {
  id: uuid('id').defaultRandom().primaryKey(),
  pulseId: uuid('pulse_id').notNull().references(() => pulses.id, { onDelete: 'cascade' }),
  level: varchar('level', { length: 20 }).notNull().default('info'),
  message: text('message').notNull(),
  metadata: jsonb('metadata'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index('idx_pulse_logs_pulse').on(table.pulseId, table.createdAt),
  index('idx_pulse_logs_level').on(table.level),
]);

export const pulseMetrics = pgTable('pulse_metrics', {
  id: uuid('id').defaultRandom().primaryKey(),
  pulseId: uuid('pulse_id').notNull().references(() => pulses.id, { onDelete: 'cascade' }),
  agentId: uuid('agent_id').notNull().references(() => agents.id, { onDelete: 'cascade' }),
  tokensIn: integer('tokens_in').notNull().default(0),
  tokensOut: integer('tokens_out').notNull().default(0),
  latencyMs: integer('latency_ms'),
  cost: numeric('cost', { precision: 12, scale: 6 }).notNull().default('0'),
  downgradedFrom: varchar('downgraded_from', { length: 100 }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index('idx_pulse_metrics_pulse').on(table.pulseId),
  index('idx_pulse_metrics_agent').on(table.agentId, table.createdAt),
  index('idx_pulse_metrics_cost').on(table.agentId, table.cost),
]);

export const agentBudgets = pgTable('agent_budgets', {
  id: uuid('id').defaultRandom().primaryKey(),
  agentId: uuid('agent_id').notNull().references(() => agents.id, { onDelete: 'cascade' }),
  monthlyCents: integer('monthly_cents').notNull().default(0),
  spentCents: integer('spent_cents').notNull().default(0),
  alertThreshold: integer('alert_threshold').notNull().default(80),
  pauseThreshold: integer('pause_threshold').notNull().default(100),
  period: varchar('period', { length: 7 }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index('idx_agent_budgets_agent').on(table.agentId),
  index('idx_agent_budgets_period').on(table.agentId, table.period),
]);

export const simulationResults = pgTable('simulation_results', {
  id: uuid('id').defaultRandom().primaryKey(),
  pulseId: uuid('pulse_id').notNull().references(() => pulses.id, { onDelete: 'cascade' }),
  organisationId: uuid('organisation_id').notNull().references(() => organisations.id, { onDelete: 'cascade' }),
  agentId: uuid('agent_id').notNull().references(() => agents.id, { onDelete: 'cascade' }),
  adapterType: varchar('adapter_type', { length: 50 }).notNull(),
  capturedOutput: jsonb('captured_output').default({}),
  capturedCalls: jsonb('captured_calls').default([]),
  contextSnapshot: jsonb('context_snapshot').default({}),
  estimatedTokensIn: integer('estimated_tokens_in').notNull().default(0),
  estimatedTokensOut: integer('estimated_tokens_out').notNull().default(0),
  estimatedCostCents: integer('estimated_cost_cents').notNull().default(0),
  comparisonPulseId: uuid('comparison_pulse_id').references(() => pulses.id, { onDelete: 'set null' }),
  diffResult: jsonb('diff_result'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index('idx_sim_results_pulse').on(table.pulseId),
  index('idx_sim_results_org').on(table.organisationId, table.createdAt),
  index('idx_sim_results_agent').on(table.agentId, table.createdAt),
  index('idx_sim_results_comparison').on(table.comparisonPulseId),
]);

export const organisationBudgets = pgTable('organisation_budgets', {
  id: uuid('id').defaultRandom().primaryKey(),
  organisationId: uuid('organisation_id').notNull().references(() => organisations.id, { onDelete: 'cascade' }),
  period: varchar('period', { length: 7 }).notNull(),
  monthlyCents: integer('monthly_cents').notNull().default(0),
  spentCents: integer('spent_cents').notNull().default(0),
  alertThreshold: integer('alert_threshold').notNull().default(80),
  pauseThreshold: integer('pause_threshold').notNull().default(100),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  uniqueIndex('idx_org_budgets_org_period').on(table.organisationId, table.period),
  index('idx_org_budgets_org').on(table.organisationId),
]);

export const agentCosts = pgTable('agent_costs', {
  id: uuid('id').defaultRandom().primaryKey(),
  agentId: uuid('agent_id').notNull().references(() => agents.id, { onDelete: 'cascade' }),
  pulseId: uuid('pulse_id').notNull().references(() => pulses.id, { onDelete: 'cascade' }),
  model: varchar('model', { length: 100 }).notNull(),
  tokensIn: integer('tokens_in').notNull().default(0),
  tokensOut: integer('tokens_out').notNull().default(0),
  costCents: integer('cost_cents').notNull().default(0),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index('idx_agent_costs_agent').on(table.agentId, table.createdAt),
  index('idx_agent_costs_pulse').on(table.pulseId),
  index('idx_agent_costs_model').on(table.model, table.createdAt),
]);
