import {
  pgTable,
  uuid,
  varchar,
  timestamp,
  text,
  boolean,
  integer,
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
  archivedAt: timestamp('archived_at', { withTimezone: true }),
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

export const emailDeliveries = pgTable('email_deliveries', {
  id: uuid('id').defaultRandom().primaryKey(),
  organisationId: uuid('organisation_id').notNull().references(() => organisations.id, { onDelete: 'cascade' }),
  notificationId: uuid('notification_id').references(() => notifications.id, { onDelete: 'set null' }),
  recipientUserId: uuid('recipient_user_id').references(() => users.id, { onDelete: 'set null' }),
  recipientEmail: varchar('recipient_email', { length: 320 }).notNull(),
  subject: varchar('subject', { length: 998 }).notNull(),
  templateKey: varchar('template_key', { length: 100 }).notNull(),
  provider: varchar('provider', { length: 20 }).notNull(),
  status: varchar('status', { length: 20 }).notNull().default('queued'),
  providerMessageId: varchar('provider_message_id', { length: 255 }),
  errorMessage: text('error_message'),
  attempts: integer('attempts').notNull().default(0),
  digestBucket: varchar('digest_bucket', { length: 50 }),
  sentAt: timestamp('sent_at', { withTimezone: true }),
  deliveredAt: timestamp('delivered_at', { withTimezone: true }),
  openedAt: timestamp('opened_at', { withTimezone: true }),
  clickedAt: timestamp('clicked_at', { withTimezone: true }),
  bouncedAt: timestamp('bounced_at', { withTimezone: true }),
  complainedAt: timestamp('complained_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index('idx_email_deliveries_org_status').on(table.organisationId, table.status, table.createdAt),
  index('idx_email_deliveries_notif').on(table.notificationId),
  index('idx_email_deliveries_user').on(table.recipientUserId, table.createdAt),
  index('idx_email_deliveries_provider_msg').on(table.provider, table.providerMessageId),
]);

export const emailUnsubscribes = pgTable('email_unsubscribes', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  organisationId: uuid('organisation_id').references(() => organisations.id, { onDelete: 'cascade' }),
  scope: varchar('scope', { length: 20 }).notNull().default('all'),
  eventType: varchar('event_type', { length: 100 }),
  reason: varchar('reason', { length: 100 }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  uniqueIndex('uq_email_unsub').on(table.userId, table.organisationId, table.scope, table.eventType),
  index('idx_email_unsub_user').on(table.userId),
]);

export const emailDigestPreferences = pgTable('email_digest_preferences', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  organisationId: uuid('organisation_id').notNull().references(() => organisations.id, { onDelete: 'cascade' }),
  cadence: varchar('cadence', { length: 20 }).notNull().default('instant'),
  hourOfDayUtc: varchar('hour_of_day_utc', { length: 5 }).notNull().default('08:00'),
  dayOfWeek: varchar('day_of_week', { length: 10 }).notNull().default('monday'),
  lastSentAt: timestamp('last_sent_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  uniqueIndex('uq_email_digest_prefs').on(table.userId, table.organisationId),
]);

export const emailBounces = pgTable('email_bounces', {
  id: uuid('id').defaultRandom().primaryKey(),
  organisationId: uuid('organisation_id').references(() => organisations.id, { onDelete: 'cascade' }),
  email: varchar('email', { length: 320 }).notNull(),
  bounceType: varchar('bounce_type', { length: 30 }).notNull(),
  reason: text('reason'),
  provider: varchar('provider', { length: 20 }).notNull(),
  rawEvent: jsonb('raw_event').default({}),
  occurredAt: timestamp('occurred_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index('idx_email_bounces_email').on(table.email, table.occurredAt),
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
