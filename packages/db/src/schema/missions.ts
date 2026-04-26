import { pgTable, uuid, varchar, timestamp, text, integer, date, index, uniqueIndex, customType } from 'drizzle-orm/pg-core';
import { organisations } from './organisations';
import { agents } from './agents';
import { users } from './users';
import { objectifs, projects } from './objectifs';

const tsvector = customType<{ data: string }>({
  dataType() {
    return 'tsvector';
  },
});

export const missions = pgTable('missions', {
  id: uuid('id').defaultRandom().primaryKey(),
  organisationId: uuid('organisation_id').notNull().references(() => organisations.id, { onDelete: 'cascade' }),
  identifier: varchar('identifier', { length: 20 }).notNull(),
  missionNumber: integer('mission_number').notNull(),
  title: varchar('title', { length: 500 }).notNull(),
  description: text('description'),
  status: varchar('status', { length: 50 }).notNull().default('backlog'),
  priority: varchar('priority', { length: 20 }).notNull().default('medium'),
  parentId: uuid('parent_id').references((): any => missions.id, { onDelete: 'set null' }),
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
  searchVector: tsvector('search_vector'),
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
  index('idx_missions_search').using('gin', table.searchVector),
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
  parentId: uuid('parent_id').references((): any => missionComments.id, { onDelete: 'cascade' }),
  editedAt: timestamp('edited_at', { withTimezone: true }),
  editCount: integer('edit_count').notNull().default(0),
  deletedAt: timestamp('deleted_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index('idx_comments_mission').on(table.missionId, table.createdAt),
  index('idx_comments_parent').on(table.parentId),
]);

export const missionCommentEdits = pgTable('mission_comment_edits', {
  id: uuid('id').defaultRandom().primaryKey(),
  commentId: uuid('comment_id').notNull().references(() => missionComments.id, { onDelete: 'cascade' }),
  previousBody: text('previous_body').notNull(),
  editedByUserId: uuid('edited_by_user_id').references(() => users.id),
  editedByAgentId: uuid('edited_by_agent_id').references(() => agents.id),
  editedAt: timestamp('edited_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index('idx_comment_edits_comment').on(table.commentId, table.editedAt),
]);

export const missionCommentReactions = pgTable('mission_comment_reactions', {
  id: uuid('id').defaultRandom().primaryKey(),
  commentId: uuid('comment_id').notNull().references(() => missionComments.id, { onDelete: 'cascade' }),
  emoji: varchar('emoji', { length: 32 }).notNull(),
  reactorUserId: uuid('reactor_user_id').references(() => users.id, { onDelete: 'cascade' }),
  reactorAgentId: uuid('reactor_agent_id').references(() => agents.id, { onDelete: 'cascade' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  uniqueIndex('uq_comment_reactions_user').on(table.commentId, table.emoji, table.reactorUserId),
  uniqueIndex('uq_comment_reactions_agent').on(table.commentId, table.emoji, table.reactorAgentId),
  index('idx_comment_reactions_comment').on(table.commentId),
]);

export const missionCommentMentions = pgTable('mission_comment_mentions', {
  id: uuid('id').defaultRandom().primaryKey(),
  commentId: uuid('comment_id').notNull().references(() => missionComments.id, { onDelete: 'cascade' }),
  mentionedUserId: uuid('mentioned_user_id').references(() => users.id, { onDelete: 'cascade' }),
  mentionedAgentId: uuid('mentioned_agent_id').references(() => agents.id, { onDelete: 'cascade' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index('idx_comment_mentions_comment').on(table.commentId),
  index('idx_comment_mentions_user').on(table.mentionedUserId),
  index('idx_comment_mentions_agent').on(table.mentionedAgentId),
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
