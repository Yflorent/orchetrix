import { pgTable, uuid, varchar, timestamp, text, boolean, jsonb, uniqueIndex, index } from 'drizzle-orm/pg-core';
import { organisations } from './organisations';
import { users } from './users';
import { agents } from './agents';

export const notifications = pgTable('notifications', {
  id: uuid('id').defaultRandom().primaryKey(),
  organisationId: uuid('organisation_id').notNull().references(() => organisations.id, { onDelete: 'cascade' }),
  recipientUserId: uuid('recipient_user_id').references(() => users.id, { onDelete: 'cascade' }),
  recipientAgentId: uuid('recipient_agent_id').references(() => agents.id, { onDelete: 'cascade' }),
  type: varchar('type', { length: 100 }).notNull(),
  title: varchar('title', { length: 500 }).notNull(),
  body: text('body'),
  data: jsonb('data').default({}),
  readAt: timestamp('read_at', { withTimezone: true }),
  channelsSent: jsonb('channels_sent').default([]),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index('idx_notifications_user').on(table.recipientUserId, table.createdAt),
]);

export const notificationPreferences = pgTable('notification_preferences', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  organisationId: uuid('organisation_id').notNull().references(() => organisations.id, { onDelete: 'cascade' }),
  channel: varchar('channel', { length: 50 }).notNull(),
  eventType: varchar('event_type', { length: 100 }).notNull(),
  enabled: boolean('enabled').notNull().default(true),
}, (table) => [
  uniqueIndex('uq_notif_prefs').on(table.userId, table.organisationId, table.channel, table.eventType),
]);
