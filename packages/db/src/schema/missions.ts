import { pgTable, uuid, varchar, timestamp, text, integer, date, index, uniqueIndex } from 'drizzle-orm/pg-core';
import { organisations } from './organisations';
import { agents } from './agents';
import { users } from './users';
import { objectifs, projects } from './objectifs';

export const missions = pgTable('missions', {
  id: uuid('id').defaultRandom().primaryKey(),
  organisationId: uuid('organisation_id').notNull().references(() => organisations.id, { onDelete: 'cascade' }),
  identifier: varchar('identifier', { length: 20 }).notNull(),
  missionNumber: integer('mission_number').notNull(),
  title: varchar('title', { length: 500 }).notNull(),
  description: text('description'),
  status: varchar('status', { length: 50 }).notNull().default('backlog'),
  priority: varchar('priority', { length: 20 }).notNull().default('medium'),
  parentId: uuid('parent_id'),
  objectifId: uuid('objectif_id').references(() => objectifs.id, { onDelete: 'set null' }),
  projectId: uuid('project_id').references(() => projects.id, { onDelete: 'set null' }),
  assigneeAgentId: uuid('assignee_agent_id').references(() => agents.id, { onDelete: 'set null' }),
  assigneeUserId: uuid('assignee_user_id').references(() => users.id, { onDelete: 'set null' }),
  lockedBy: uuid('locked_by').references(() => agents.id, { onDelete: 'set null' }),
  lockedAt: timestamp('locked_at', { withTimezone: true }),
  checkoutRunId: uuid('checkout_run_id'),
  dueDate: date('due_date'),
  startedAt: timestamp('started_at', { withTimezone: true }),
  completedAt: timestamp('completed_at', { withTimezone: true }),
  createdByAgentId: uuid('created_by_agent_id').references(() => agents.id),
  createdByUserId: uuid('created_by_user_id').references(() => users.id),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index('idx_missions_org').on(table.organisationId),
  index('idx_missions_status').on(table.organisationId, table.status),
  index('idx_missions_assignee_agent').on(table.assigneeAgentId),
  index('idx_missions_assignee_user').on(table.assigneeUserId),
  index('idx_missions_parent').on(table.parentId),
  index('idx_missions_objectif').on(table.objectifId),
  index('idx_missions_project').on(table.projectId),
  index('idx_missions_identifier').on(table.identifier),
]);

export const missionSequences = pgTable('mission_sequences', {
  organisationId: uuid('organisation_id').primaryKey().references(() => organisations.id, { onDelete: 'cascade' }),
  prefix: varchar('prefix', { length: 10 }).notNull().default('ORC'),
  lastNumber: integer('last_number').notNull().default(0),
});

export const labels = pgTable('labels', {
  id: uuid('id').defaultRandom().primaryKey(),
  organisationId: uuid('organisation_id').notNull().references(() => organisations.id, { onDelete: 'cascade' }),
  name: varchar('name', { length: 100 }).notNull(),
  color: varchar('color', { length: 7 }).notNull().default('#868e96'),
}, (table) => [
  uniqueIndex('uq_labels_org_name').on(table.organisationId, table.name),
]);

export const missionLabels = pgTable('mission_labels', {
  missionId: uuid('mission_id').notNull().references(() => missions.id, { onDelete: 'cascade' }),
  labelId: uuid('label_id').notNull().references(() => labels.id, { onDelete: 'cascade' }),
}, (table) => [
  uniqueIndex('pk_mission_labels').on(table.missionId, table.labelId),
]);

export const missionDependencies = pgTable('mission_dependencies', {
  id: uuid('id').defaultRandom().primaryKey(),
  missionId: uuid('mission_id').notNull().references(() => missions.id, { onDelete: 'cascade' }),
  dependsOnId: uuid('depends_on_id').notNull().references(() => missions.id, { onDelete: 'cascade' }),
  type: varchar('type', { length: 20 }).notNull().default('finish_to_start'),
}, (table) => [
  uniqueIndex('uq_mission_deps').on(table.missionId, table.dependsOnId),
]);

export const missionComments = pgTable('mission_comments', {
  id: uuid('id').defaultRandom().primaryKey(),
  missionId: uuid('mission_id').notNull().references(() => missions.id, { onDelete: 'cascade' }),
  authorAgentId: uuid('author_agent_id').references(() => agents.id),
  authorUserId: uuid('author_user_id').references(() => users.id),
  body: text('body').notNull(),
  parentId: uuid('parent_id'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index('idx_comments_mission').on(table.missionId, table.createdAt),
]);

export const missionDocuments = pgTable('mission_documents', {
  id: uuid('id').defaultRandom().primaryKey(),
  missionId: uuid('mission_id').notNull().references(() => missions.id, { onDelete: 'cascade' }),
  key: varchar('key', { length: 100 }).notNull(),
  title: varchar('title', { length: 500 }).notNull(),
  format: varchar('format', { length: 20 }).notNull().default('markdown'),
  body: text('body').notNull(),
  revisionId: uuid('revision_id').defaultRandom().notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  uniqueIndex('uq_mission_docs_key').on(table.missionId, table.key),
]);

export const missionAttachments = pgTable('mission_attachments', {
  id: uuid('id').defaultRandom().primaryKey(),
  missionId: uuid('mission_id').notNull().references(() => missions.id, { onDelete: 'cascade' }),
  filename: varchar('filename', { length: 500 }).notNull(),
  contentType: varchar('content_type', { length: 255 }).notNull(),
  sizeBytes: integer('size_bytes').notNull(),
  storagePath: text('storage_path').notNull(),
  uploadedByAgentId: uuid('uploaded_by_agent_id').references(() => agents.id),
  uploadedByUserId: uuid('uploaded_by_user_id').references(() => users.id),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});
