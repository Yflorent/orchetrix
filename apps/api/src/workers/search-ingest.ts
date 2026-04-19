import type { Job } from "bullmq";
import { embedAllChunksForSource, deleteSearchChunks } from "../services/search.js";
import { logger } from "../utils/logger.js";

export interface SearchIndexJobData {
  type: "index" | "delete";
  sourceType: string;
  sourceId: string;
  organisationId: string;
}

export async function processSearchIndexJob(job: Job<SearchIndexJobData>): Promise<void> {
  const { type, sourceType, sourceId } = job.data;

  if (type === "delete") {
    await deleteSearchChunks(sourceId);
    logger.debug({ sourceType, sourceId }, "[search-index] deleted chunks");
    return;
  }

  const count = await embedAllChunksForSource(sourceId);
  logger.debug({ sourceType, sourceId, count }, "[search-index] embedded chunks");
}
