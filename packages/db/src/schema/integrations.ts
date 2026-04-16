import {
  pgTable,
  uuid,
  varchar,
  timestamp,
  text,
  boolean,
  jsonb,
  index,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { organisations } from './organisations';
import { users } from './users';

export const integrationInstalls = pgTable('integration_installs', {
  id: uuid('id').defaultRandom().primaryKey(),
  organisationId: uuid('organisation_id').notNull().references(() => organisations.id, { onDelete: 'cascade' }),
  provider: varchar('provider', { length: 20 }).notNull(),
  externalId: varchar('external_id', { length: 128 }).notNull(),
  externalName: varchar('external_name', { length: 255 }),
  accessToken: text('access_token'),
  botUserId: varchar('bot_user_id', { length: 128 }),
  scopes: jsonb('scopes').default([]),
  metadata: jsonb('metadata').default({}),
  installedByUserId: uuid('installed_by_user_id').references(() => users.id, { onDelete: 'set null' }),
  installedAt: timestamp('installed_at', { withTimezone: true }).notNull().defaultNow(),
  revokedAt: timestamp('revoked_at', { withTimezone: true }),
}, (table) => [
  uniqueIndex('uq_integration_installs').on(table.organisationId, table.provider, table.externalId),
  index('idx_integration_installs_org').on(table.organisationId, table.provider),
]);

export const integrationChannels = pgTable('integration_channels', {
  id: uuid('id').defaultRandom().primaryKey(),
  organisationId: uuid('organisation_id').notNull().references(() => organisations.id, { onDelete: 'cascade' }),
  installId: uuid('install_id').references(() => integrationInstalls.id, { onDelete: 'set null' }),
  provider: varchar('provider', { length: 20 }).notNull(),
  name: varchar('name', { length: 255 }).notNull(),
  webhookUrl: text('webhook_url'),
  externalChannelId: varchar('external_channel_id', { length: 128 }),
  signingSecret: text('signing_secret'),
  defaultChannel: boolean('default_channel').notNull().default(false),
  enabled: boolean('enabled').notNull().default(true),
  config: jsonb('config').default({}),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index('idx_integration_channels_org').on(table.organisationId, table.provider, table.enabled),
]);

export const integrationDeliveries = pgTable('integration_deliveries', {
  id: uuid('id').defaultRandom().primaryKey(),
  organisationId: uuid('organisation_id').notNull().references(() => organisations.id, { onDelete: 'cascade' }),
  channelId: uuid('channel_id').references(() => integrationChannels.id, { onDelete: 'set null' }),
  notificationId: uuid('notification_id'),
  provider: varchar('provider', { length: 20 }).notNull(),
  status: varchar('status', { length: 20 }).notNull().default('queued'),
  errorMessage: text('error_message'),
  attempts: jsonb('attempts').notNull().default(0),
  payload: jsonb('payload').default({}),
  providerMessageId: varchar('provider_message_id', { length: 255 }),
  sentAt: timestamp('sent_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index('idx_integration_deliveries_org').on(table.organisationId, table.status, table.createdAt),
  index('idx_integration_deliveries_channel').on(table.channelId, table.createdAt),
]);

export const integrationInteractions = pgTable('integration_interactions', {
  id: uuid('id').defaultRandom().primaryKey(),
  organisationId: uuid('organisation_id').references(() => organisations.id, { onDelete: 'cascade' }),
  provider: varchar('provider', { length: 20 }).notNull(),
  installId: uuid('install_id').references(() => integrationInstalls.id, { onDelete: 'set null' }),
  kind: varchar('kind', { length: 40 }).notNull(),
  action: varchar('action', { length: 100 }),
  externalUserId: varchar('external_user_id', { length: 128 }),
  targetType: varchar('target_type', { length: 40 }),
  targetId: uuid('target_id'),
  payload: jsonb('payload').default({}),
  responseStatus: varchar('response_status', { length: 20 }).default('ok'),
  responseMessage: text('response_message'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index('idx_integration_interactions_org').on(table.organisationId, table.provider, table.createdAt),
  index('idx_integration_interactions_target').on(table.targetType, table.targetId),
]);
