import { type ConnectionOptions } from "bullmq";
import IORedis from "ioredis";
import { getEnv } from "../config/index.js";
import { logger } from "../utils/logger.js";

let _connection: IORedis | null = null;

export function getRedisConnection(): IORedis | null {
  if (_connection) return _connection;

  const env = getEnv();
  if (!env.REDIS_URL) return null;

  _connection = new IORedis(env.REDIS_URL, { maxRetriesPerRequest: null });
  _connection.on("error", (err) => {
    logger.error({ err }, "[redis] connection error");
  });
  _connection.on("connect", () => {
    logger.info("[redis] connected");
  });

  return _connection;
}

export function getBullConnection(): ConnectionOptions | undefined {
  const redis = getRedisConnection();
  if (!redis) return undefined;
  return redis;
}

export async function closeRedisConnection(): Promise<void> {
  if (_connection) {
    await _connection.quit();
    _connection = null;
  }
}
