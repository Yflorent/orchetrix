import {
  pgTable,
  uuid,
  varchar,
  timestamp,
  text,
  jsonb,
  index,
  unique,
  check,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { organisations } from './organisations';
import { missions } from './missions';
import { users } from './users';
import { agents } from './agents';

export const agentConversations = pgTable('agent_conversations', {
  id: uuid('id').defaultRandom().primaryKey(),
  organisationId: uuid('organisation_id').notNull().references(() => organisations.id, { onDelete: 'cascade' }),
  title: varchar('title', { length: 500 }).notNull(),
  status: varchar('status', { length: 50 }).notNull().default('active'),
  missionId: uuid('mission_id').references(() => missions.id, { onDelete: 'set null' }),
  createdByAgentId: uuid('created_by_agent_id').references(() => agents.id, { onDelete: 'set null' }),
  createdByUserId: uuid('created_by_user_id').references(() => users.id, { onDelete: 'set null' }),
  metadata: jsonb('metadata').default('{}'),
  archivedAt: timestamp('archived_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index('idx_agent_conversations_org_status').on(table.organisationId, table.status),
  index('idx_agent_conversations_mission').on(table.missionId),
  index('idx_agent_conversations_created').on(table.createdAt),
]);

export const agentConversationParticipants = pgTable('agent_conversation_participants', {
  id: uuid('id').defaultRandom().primaryKey(),
  conversationId: uuid('conversation_id').notNull().references(() => agentConversations.id, { onDelete: 'cascade' }),
  agentId: uuid('agent_id').references(() => agents.id, { onDelete: 'cascade' }),
  userId: uuid('user_id').references(() => users.id, { onDelete: 'cascade' }),
  role: varchar('role', { length: 50 }).notNull().default('participant'),
  joinedAt: timestamp('joined_at', { withTimezone: true }).notNull().defaultNow(),
  leftAt: timestamp('left_at', { withTimezone: true }),
}, (table) => [
  check('participant_identity_check', sql`${table.agentId} IS NOT NULL OR ${table.userId} IS NOT NULL`),
  unique('uq_conv_agent').on(table.conversationId, table.agentId),
  unique('uq_conv_user').on(table.conversationId, table.userId),
]);

export const agentMessages = pgTable('agent_messages', {
  id: uuid('id').defaultRandom().primaryKey(),
  conversationId: uuid('conversation_id').notNull().references(() => agentConversations.id, { onDelete: 'cascade' }),
  authorAgentId: uuid('author_agent_id').references(() => agents.id, { onDelete: 'set null' }),
  authorUserId: uuid('author_user_id').references(() => users.id, { onDelete: 'set null' }),
  messageType: varchar('message_type', { length: 50 }).notNull(),
  body: text('body').notNull(),
  citations: jsonb('citations').default('[]'),
  parentId: uuid('parent_id'),
  metadata: jsonb('metadata').default('{}'),
  editedAt: timestamp('edited_at', { withTimezone: true }),
  deletedAt: timestamp('deleted_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index('idx_agent_messages_conv_time').on(table.conversationId, table.createdAt),
  index('idx_agent_messages_author_agent').on(table.authorAgentId),
  index('idx_agent_messages_type').on(table.messageType),
]);
