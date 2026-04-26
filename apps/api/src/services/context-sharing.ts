import { eq } from "drizzle-orm";
import { getDatabase, organisations } from "@orchestrix/db";
import type { KnowledgeContext } from "@orchestrix/shared";
import { getEnv } from "../config/env.js";
import { createLogger } from "../utils/logger.js";
import { ragContext } from "./knowledge.js";

const log = createLogger("service:context-sharing");

// ---------------------------------------------------------------------------
// In-memory cache (TTL-based, keyed by agent+mission)
// ---------------------------------------------------------------------------

interface CacheEntry {
  context: KnowledgeContext;
  expiresAt: number;
}

const contextCache = new Map<string, CacheEntry>();

function cacheKey(agentId: string, missionId?: string): string {
  return missionId ? `${agentId}:${missionId}` : `${agentId}:_global`;
}

function getCached(key: string): KnowledgeContext | null {
  const entry = contextCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    contextCache.delete(key);
    return null;
  }
  return entry.context;
}

function setCache(key: string, context: KnowledgeContext, ttlSec: number): void {
  contextCache.set(key, {
    context,
    expiresAt: Date.now() + ttlSec * 1000,
  });
}

export function invalidateContextCache(agentId: string, missionId?: string): void {
  if (missionId) {
    contextCache.delete(cacheKey(agentId, missionId));
  } else {
    for (const key of contextCache.keys()) {
      if (key.startsWith(`${agentId}:`)) {
        contextCache.delete(key);
      }
    }
  }
}

export function clearContextCache(): void {
  contextCache.clear();
}

// ---------------------------------------------------------------------------
// Build search query from agent profile + mission context
// ---------------------------------------------------------------------------

export interface OrgKnowledgeConfig {
  enabled?: boolean;
  maxTokens?: number;
  maxChunks?: number;
  similarityThreshold?: number;
  cacheTtlSec?: number;
  defaultTagIds?: string[];
}

async function getOrgKnowledgeConfig(organisationId: string): Promise<OrgKnowledgeConfig> {
  const db = getDatabase();
  const [org] = await db
    .select({ settings: organisations.settings })
    .from(organisations)
    .where(eq(organisations.id, organisationId))
    .limit(1);

  if (!org?.settings) return {};
  const settings = org.settings as Record<string, unknown>;
  const kb = settings.knowledgeInjection as OrgKnowledgeConfig | undefined;
  return kb ?? {};
}

export async function updateOrgKnowledgeConfig(
  organisationId: string,
  config: OrgKnowledgeConfig,
): Promise<OrgKnowledgeConfig> {
  const db = getDatabase();
  const [org] = await db
    .select({ settings: organisations.settings })
    .from(organisations)
    .where(eq(organisations.id, organisationId))
    .limit(1);

  const current = (org?.settings as Record<string, unknown>) ?? {};
  const merged = { ...((current.knowledgeInjection as OrgKnowledgeConfig) ?? {}), ...config };
  const updated = { ...current, knowledgeInjection: merged };

  await db
    .update(organisations)
    .set({ settings: updated, updatedAt: new Date() })
    .where(eq(organisations.id, organisationId));

  return merged;
}

export async function getOrgKnowledgeSettings(organisationId: string) {
  const env = getEnv();
  const orgConfig = await getOrgKnowledgeConfig(organisationId);
  return {
    enabled: orgConfig.enabled ?? env.CONTEXT_INJECTION_ENABLED,
    maxTokens: orgConfig.maxTokens ?? env.CONTEXT_INJECTION_MAX_TOKENS,
    maxChunks: orgConfig.maxChunks ?? env.CONTEXT_INJECTION_MAX_CHUNKS,
    similarityThreshold: orgConfig.similarityThreshold ?? env.CONTEXT_INJECTION_SIMILARITY_THRESHOLD,
    cacheTtlSec: orgConfig.cacheTtlSec ?? env.CONTEXT_INJECTION_CACHE_TTL_SEC,
    defaultTagIds: orgConfig.defaultTagIds ?? [],
  };
}

interface ContextRequest {
  agentId: string;
  organisationId: string;
  missionId?: string;
  missionTitle?: string;
  missionDescription?: string | null;
  maxTokens?: number;
  maxChunks?: number;
  tagIds?: string[];
}

function buildSearchQuery(req: ContextRequest): string {
  const parts: string[] = [];
  if (req.missionTitle) parts.push(req.missionTitle);
  if (req.missionDescription) parts.push(req.missionDescription);
  return parts.join(" ").trim() || "general context";
}

// ---------------------------------------------------------------------------
// Core: resolve knowledge context for a Pulse run
// ---------------------------------------------------------------------------

export async function resolveKnowledgeContext(
  req: ContextRequest,
): Promise<KnowledgeContext | null> {
  const env = getEnv();
  const orgConfig = await getOrgKnowledgeConfig(req.organisationId);

  const enabled = orgConfig.enabled ?? env.CONTEXT_INJECTION_ENABLED;
  if (!enabled) return null;

  const key = cacheKey(req.agentId, req.missionId);
  const cached = getCached(key);
  if (cached) {
    log.debug({ agentId: req.agentId, missionId: req.missionId }, "context cache hit");
    return { ...cached, cachedAt: cached.cachedAt };
  }

  const maxTokens = req.maxTokens ?? orgConfig.maxTokens ?? env.CONTEXT_INJECTION_MAX_TOKENS;
  const maxChunks = req.maxChunks ?? orgConfig.maxChunks ?? env.CONTEXT_INJECTION_MAX_CHUNKS;
  const cacheTtlSec = orgConfig.cacheTtlSec ?? env.CONTEXT_INJECTION_CACHE_TTL_SEC;

  const tagIds = req.tagIds ?? orgConfig.defaultTagIds;

  const query = buildSearchQuery(req);
  if (query === "general context" && (!tagIds || tagIds.length === 0)) {
    return null;
  }

  try {
    const result = await ragContext({
      organisationId: req.organisationId,
      query,
      agentId: req.agentId,
      tagIds,
      maxChunks,
      maxTokens,
    });

    if (result.totalChunks === 0) {
      log.debug({ agentId: req.agentId, query }, "no relevant knowledge found");
      return null;
    }

    const knowledgeCtx: KnowledgeContext = {
      context: result.context,
      chunks: result.chunks,
      totalTokens: result.totalTokens,
      totalChunks: result.totalChunks,
      cachedAt: new Date().toISOString(),
    };

    if (cacheTtlSec > 0) {
      setCache(key, knowledgeCtx, cacheTtlSec);
    }

    log.info(
      {
        agentId: req.agentId,
        missionId: req.missionId,
        organisationId: req.organisationId,
        chunks: result.totalChunks,
        tokens: result.totalTokens,
        documents: [...new Set(result.chunks.map((c) => c.documentId))],
      },
      "knowledge context resolved",
    );

    return knowledgeCtx;
  } catch (err) {
    log.error({ err, agentId: req.agentId }, "failed to resolve knowledge context");
    return null;
  }
}

// ---------------------------------------------------------------------------
// Preview: let agents/users see what context would be injected
// ---------------------------------------------------------------------------

export async function previewContextInjection(
  req: ContextRequest,
): Promise<{
  query: string;
  context: KnowledgeContext | null;
  config: {
    enabled: boolean;
    maxTokens: number;
    maxChunks: number;
    cacheTtlSec: number;
    source: "organisation" | "global";
  };
}> {
  const env = getEnv();
  const orgConfig = await getOrgKnowledgeConfig(req.organisationId);
  const query = buildSearchQuery(req);
  const context = await resolveKnowledgeContext(req);

  const hasOrgConfig = orgConfig.enabled !== undefined
    || orgConfig.maxTokens !== undefined
    || orgConfig.maxChunks !== undefined;

  return {
    query,
    context,
    config: {
      enabled: orgConfig.enabled ?? env.CONTEXT_INJECTION_ENABLED,
      maxTokens: req.maxTokens ?? orgConfig.maxTokens ?? env.CONTEXT_INJECTION_MAX_TOKENS,
      maxChunks: req.maxChunks ?? orgConfig.maxChunks ?? env.CONTEXT_INJECTION_MAX_CHUNKS,
      cacheTtlSec: orgConfig.cacheTtlSec ?? env.CONTEXT_INJECTION_CACHE_TTL_SEC,
      source: hasOrgConfig ? "organisation" : "global",
    },
  };
}

// ---------------------------------------------------------------------------
// Stats: cache usage for monitoring
// ---------------------------------------------------------------------------

export function getContextCacheStats(): {
  entries: number;
  expiredPurged: number;
} {
  let purged = 0;
  const now = Date.now();
  for (const [key, entry] of contextCache.entries()) {
    if (now > entry.expiresAt) {
      contextCache.delete(key);
      purged++;
    }
  }
  return { entries: contextCache.size, expiredPurged: purged };
}
