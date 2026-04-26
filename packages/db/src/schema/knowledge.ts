import { pgTable, uuid, varchar, timestamp, text, integer, index, uniqueIndex, jsonb, customType } from 'drizzle-orm/pg-core';
import { organisations } from './organisations';
import { agents } from './agents';
import { users } from './users';

const vector = customType<{ data: number[] }>({
  dataType() {
    return 'vector(1536)';
  },
});

const tsvector = customType<{ data: string }>({
  dataType() {
    return 'tsvector';
  },
});

export const knowledgeDocuments = pgTable('knowledge_documents', {
  id: uuid('id').defaultRandom().primaryKey(),
  organisationId: uuid('organisation_id').notNull().references(() => organisations.id, { onDelete: 'cascade' }),
  title: varchar('title', { length: 500 }).notNull(),
  slug: varchar('slug', { length: 255 }).notNull(),
  sourceType: varchar('source_type', { length: 50 }).notNull().default('manual'),
  sourceUrl: text('source_url'),
  mimeType: varchar('mime_type', { length: 100 }),
  content: text('content'),
  summary: text('summary'),
  language: varchar('language', { length: 10 }).default('fr'),
  metadata: jsonb('metadata').default({}),
  chunkCount: integer('chunk_count').notNull().default(0),
  embeddingModel: varchar('embedding_model', { length: 100 }),
  status: varchar('status', { length: 30 }).notNull().default('pending'),
  indexedAt: timestamp('indexed_at', { withTimezone: true }),
  createdByAgentId: uuid('created_by_agent_id').references(() => agents.id, { onDelete: 'set null' }),
  createdByUserId: uuid('created_by_user_id').references(() => users.id, { onDelete: 'set null' }),
  searchVector: tsvector('search_vector'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  uniqueIndex('uq_knowledge_docs_org_slug').on(table.organisationId, table.slug),
  index('idx_knowledge_docs_org').on(table.organisationId),
  index('idx_knowledge_docs_status').on(table.organisationId, table.status),
  index('idx_knowledge_docs_source_type').on(table.organisationId, table.sourceType),
  index('idx_knowledge_docs_search').using('gin', table.searchVector),
]);

export const knowledgeChunks = pgTable('knowledge_chunks', {
  id: uuid('id').defaultRandom().primaryKey(),
  documentId: uuid('document_id').notNull().references(() => knowledgeDocuments.id, { onDelete: 'cascade' }),
  organisationId: uuid('organisation_id').notNull().references(() => organisations.id, { onDelete: 'cascade' }),
  chunkIndex: integer('chunk_index').notNull(),
  content: text('content').notNull(),
  tokenCount: integer('token_count'),
  embedding: vector('embedding'),
  metadata: jsonb('metadata').default({}),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  uniqueIndex('uq_knowledge_chunks_doc_idx').on(table.documentId, table.chunkIndex),
  index('idx_knowledge_chunks_doc').on(table.documentId),
  index('idx_knowledge_chunks_org').on(table.organisationId),
]);

export const knowledgeTags = pgTable('knowledge_tags', {
  id: uuid('id').defaultRandom().primaryKey(),
  organisationId: uuid('organisation_id').notNull().references(() => organisations.id, { onDelete: 'cascade' }),
  name: varchar('name', { length: 100 }).notNull(),
  slug: varchar('slug', { length: 100 }).notNull(),
  color: varchar('color', { length: 7 }).notNull().default('#6366f1'),
  description: text('description'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  uniqueIndex('uq_knowledge_tags_org_slug').on(table.organisationId, table.slug),
]);

export const knowledgeDocumentTags = pgTable('knowledge_document_tags', {
  documentId: uuid('document_id').notNull().references(() => knowledgeDocuments.id, { onDelete: 'cascade' }),
  tagId: uuid('tag_id').notNull().references(() => knowledgeTags.id, { onDelete: 'cascade' }),
}, (table) => [
  uniqueIndex('pk_knowledge_doc_tags').on(table.documentId, table.tagId),
]);

export const knowledgeShares = pgTable('knowledge_shares', {
  id: uuid('id').defaultRandom().primaryKey(),
  documentId: uuid('document_id').notNull().references(() => knowledgeDocuments.id, { onDelete: 'cascade' }),
  organisationId: uuid('organisation_id').notNull().references(() => organisations.id, { onDelete: 'cascade' }),
  shareType: varchar('share_type', { length: 30 }).notNull().default('organisation'),
  targetAgentId: uuid('target_agent_id').references(() => agents.id, { onDelete: 'cascade' }),
  targetUserId: uuid('target_user_id').references(() => users.id, { onDelete: 'cascade' }),
  permission: varchar('permission', { length: 20 }).notNull().default('read'),
  sharedByAgentId: uuid('shared_by_agent_id').references(() => agents.id, { onDelete: 'set null' }),
  sharedByUserId: uuid('shared_by_user_id').references(() => users.id, { onDelete: 'set null' }),
  expiresAt: timestamp('expires_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index('idx_knowledge_shares_doc').on(table.documentId),
  index('idx_knowledge_shares_org').on(table.organisationId),
  index('idx_knowledge_shares_agent').on(table.targetAgentId),
  index('idx_knowledge_shares_user').on(table.targetUserId),
]);
