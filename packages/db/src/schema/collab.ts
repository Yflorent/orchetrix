import {
  pgTable,
  uuid,
  varchar,
  timestamp,
  text,
  integer,
  customType,
  index,
} from 'drizzle-orm/pg-core';
import { missions } from './missions';
import { users } from './users';
import { agents } from './agents';

const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType() {
    return 'bytea';
  },
});

export const missionCollabSnapshots = pgTable('mission_collab_snapshots', {
  id: uuid('id').defaultRandom().primaryKey(),
  missionId: uuid('mission_id').notNull().references(() => missions.id, { onDelete: 'cascade' }),
  state: bytea('state').notNull(),
  version: integer('version').notNull().default(1),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index('idx_collab_snapshots_mission').on(table.missionId, table.version),
]);

export const missionCollabUpdates = pgTable('mission_collab_updates', {
  id: uuid('id').defaultRandom().primaryKey(),
  missionId: uuid('mission_id').notNull().references(() => missions.id, { onDelete: 'cascade' }),
  clientId: varchar('client_id', { length: 64 }).notNull(),
  update: bytea('update').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index('idx_collab_updates_mission').on(table.missionId, table.createdAt),
]);

export const missionCollabChanges = pgTable('mission_collab_changes', {
  id: uuid('id').defaultRandom().primaryKey(),
  missionId: uuid('mission_id').notNull().references(() => missions.id, { onDelete: 'cascade' }),
  clientId: varchar('client_id', { length: 64 }).notNull(),
  authorUserId: uuid('author_user_id').references(() => users.id, { onDelete: 'set null' }),
  authorAgentId: uuid('author_agent_id').references(() => agents.id, { onDelete: 'set null' }),
  authorName: varchar('author_name', { length: 255 }).notNull(),
  authorColor: varchar('author_color', { length: 16 }).notNull(),
  authorKind: varchar('author_kind', { length: 16 }).notNull().default('human'),
  changeType: varchar('change_type', { length: 50 }).notNull(),
  contentPreview: text('content_preview'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index('idx_collab_changes_mission').on(table.missionId, table.createdAt),
]);

export const missionChatMessages = pgTable('mission_chat_messages', {
  id: uuid('id').defaultRandom().primaryKey(),
  missionId: uuid('mission_id').notNull().references(() => missions.id, { onDelete: 'cascade' }),
  authorUserId: uuid('author_user_id').references(() => users.id, { onDelete: 'set null' }),
  authorAgentId: uuid('author_agent_id').references(() => agents.id, { onDelete: 'set null' }),
  body: text('body').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index('idx_chat_mission_time').on(table.missionId, table.createdAt),
]);
