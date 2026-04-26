import { pgTable, uuid, varchar, timestamp, text, real, date, index, jsonb, boolean, uniqueIndex } from 'drizzle-orm/pg-core';
import { organisations } from './organisations';
import { agents } from './agents';

export const objectifs = pgTable('objectifs', {
  id: uuid('id').defaultRandom().primaryKey(),
  organisationId: uuid('organisation_id').notNull().references(() => organisations.id, { onDelete: 'cascade' }),
  title: varchar('title', { length: 500 }).notNull(),
  description: text('description'),
  status: varchar('status', { length: 50 }).notNull().default('active'),
  level: varchar('level', { length: 50 }).notNull().default('team'),
  parentId: uuid('parent_id'),
  targetDate: date('target_date'),
  progress: real('progress').notNull().default(0),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index('idx_objectifs_org').on(table.organisationId),
]);

export const projects = pgTable('projects', {
  id: uuid('id').defaultRandom().primaryKey(),
  organisationId: uuid('organisation_id').notNull().references(() => organisations.id, { onDelete: 'cascade' }),
  name: varchar('name', { length: 255 }).notNull(),
  description: text('description'),
  status: varchar('status', { length: 50 }).notNull().default('planned'),
  targetDate: date('target_date'),
  settings: jsonb('settings').notNull().default({}),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index('idx_projects_org').on(table.organisationId),
]);

export const projectWorkspaces = pgTable('project_workspaces', {
  id: uuid('id').defaultRandom().primaryKey(),
  projectId: uuid('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
  label: varchar('label', { length: 255 }),
  cwd: text('cwd'),
  repoUrl: text('repo_url'),
  branch: varchar('branch', { length: 255 }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index('idx_project_workspaces_project').on(table.projectId),
]);

export const agentWorkspaces = pgTable('agent_workspaces', {
  id: uuid('id').defaultRandom().primaryKey(),
  agentId: uuid('agent_id').notNull().references(() => agents.id, { onDelete: 'cascade' }),
  workspaceId: uuid('workspace_id').notNull().references(() => projectWorkspaces.id, { onDelete: 'cascade' }),
  isActive: boolean('is_active').notNull().default(false),
  assignedAt: timestamp('assigned_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  uniqueIndex('uq_agent_workspace').on(table.agentId, table.workspaceId),
  index('idx_agent_workspaces_agent').on(table.agentId),
]);
