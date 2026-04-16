import {
  pgTable,
  uuid,
  varchar,
  timestamp,
  text,
  boolean,
  jsonb,
  uniqueIndex,
  index,
} from 'drizzle-orm/pg-core';
import { organisations } from './organisations';
import { users } from './users';
import { agents } from './agents';

export const notifications = pgTable('notifications', {
  id: uuid('id').defaultRandom().primaryKey(),
  organisationId: uuid('organisation_id').notNull().references(() => organisations.id, { onDelete: 'cascade' }),
  recipientUserId: uuid('recipient_user_id').references(() => users.id, { onDelete: 'cascade' }),
  recipientAgentId: uuid('recipient_agent_id').references(() => agents.id, { onDelete: 'cascade' }),
  type: varchar('type', { length: 100 }).notNull(),
  eventId: uuid('event_id'),
  title: varchar('title', { length: 500 }).notNull(),
  body: text('body'),
  data: jsonb('data').default({}),
  readAt: timestamp('read_at', { withTimezone: true }),
  channelsSent: jsonb('channels_sent').default([]),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index('idx_notifications_user').on(table.recipientUserId, table.createdAt),
  index('idx_notifications_event').on(table.eventId),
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

export const notificationEvents = pgTable('notification_events', {
  id: uuid('id').defaultRandom().primaryKey(),
  organisationId: uuid('organisation_id').notNull().references(() => organisations.id, { onDelete: 'cascade' }),
  eventType: varchar('event_type', { length: 100 }).notNull(),
  severity: varchar('severity', { length: 20 }).notNull().default('info'),
  source: varchar('source', { length: 100 }),
  payload: jsonb('payload').notNull().default({}),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index('idx_notif_events_org_type').on(table.organisationId, table.eventType, table.createdAt),
]);

export const notificationRoutingRules = pgTable('notification_routing_rules', {
  id: uuid('id').defaultRandom().primaryKey(),
  organisationId: uuid('organisation_id').notNull().references(() => organisations.id, { onDelete: 'cascade' }),
  eventType: varchar('event_type', { length: 100 }).notNull(),
  name: varchar('name', { length: 255 }).notNull(),
  description: text('description'),
  channels: jsonb('channels').notNull().default([]),
  conditions: jsonb('conditions').default({}),
  recipients: jsonb('recipients').default({}),
  enabled: boolean('enabled').notNull().default(true),
  priority: varchar('priority', { length: 20 }).notNull().default('medium'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index('idx_notif_rules_org_event').on(table.organisationId, table.eventType, table.enabled),
]);
