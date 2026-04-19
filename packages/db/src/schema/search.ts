import { pgTable, uuid, varchar, timestamp, text, integer, index, uniqueIndex, jsonb, customType } from 'drizzle-orm/pg-core';
import { organisations } from './organisations';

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

export const searchableChunks = pgTable('searchable_chunks', {
  id: uuid('id').defaultRandom().primaryKey(),
  organisationId: uuid('organisation_id').notNull().references(() => organisations.id, { onDelete: 'cascade' }),
  sourceType: varchar('source_type', { length: 30 }).notNull(),
  sourceId: uuid('source_id').notNull(),
  parentId: uuid('parent_id'),
  chunkIndex: integer('chunk_index').notNull().default(0),
  title: varchar('title', { length: 500 }),
  content: text('content').notNull(),
  tokenCount: integer('token_count'),
  embedding: vector('embedding'),
  searchVector: tsvector('search_vector'),
  metadata: jsonb('metadata').default({}),
  sourceCreatedAt: timestamp('source_created_at', { withTimezone: true }),
  indexedAt: timestamp('indexed_at', { withTimezone: true }).defaultNow(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  uniqueIndex('uq_sc_source').on(table.sourceId, table.chunkIndex),
  index('idx_sc_org_type').on(table.organisationId, table.sourceType),
  index('idx_sc_parent').on(table.parentId),
  index('idx_sc_org_time').on(table.organisationId, table.sourceCreatedAt),
  index('idx_sc_search').using('gin', table.searchVector),
]);
