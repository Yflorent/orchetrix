import { getQueue, QUEUE_NAMES } from "../workers/queues.js";
import { upsertEntityChunks, type SourceType } from "./search.js";
import { logger } from "../utils/logger.js";

export async function indexEntityForSearch(
  organisationId: string,
  sourceType: SourceType,
  sourceId: string,
  title: string,
  content: string,
  opts?: {
    parentId?: string | null;
    metadata?: Record<string, unknown>;
    sourceCreatedAt?: Date | null;
  },
): Promise<void> {
  await upsertEntityChunks(organisationId, sourceType, sourceId, title, content, opts);

  const queue = getQueue(QUEUE_NAMES.SEARCH_INDEX);
  if (queue) {
    await queue.add("search-index", {
      type: "index",
      sourceType,
      sourceId,
      organisationId,
    }, {
      attempts: 3,
      backoff: { type: "exponential", delay: 5000 },
    });
  } else {
    logger.debug({ sourceType, sourceId }, "[search-index] no Redis — skipping async embedding");
  }
}

export async function removeEntityFromSearch(sourceId: string): Promise<void> {
  const queue = getQueue(QUEUE_NAMES.SEARCH_INDEX);
  if (queue) {
    await queue.add("search-delete", {
      type: "delete",
      sourceType: "",
      sourceId,
      organisationId: "",
    });
  } else {
    const { deleteSearchChunks } = await import("./search.js");
    await deleteSearchChunks(sourceId);
  }
}
