// Upstash Redis: scan response cache + rate limiters.

import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";
import type { EngineId } from "./ai/types";

export const redis = new Redis({
  url: process.env.UPSTASH_REDIS_REST_URL!,
  token: process.env.UPSTASH_REDIS_REST_TOKEN!,
});

// ─── Cache key ────────────────────────────────────────────────────────────────

/** Produces "scan:v1:{engine}:{promptHash}:{yyyy-mm-dd}" */
export function scanCacheKey(
  engine: EngineId,
  promptHash: string,
  date: Date = new Date()
): string {
  const yyyy = date.getUTCFullYear();
  const mm = String(date.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(date.getUTCDate()).padStart(2, "0");
  return `scan:v1:${engine}:${promptHash}:${yyyy}-${mm}-${dd}`;
}

// ─── Cache read / write ────────────────────────────────────────────────────────

/** Returns the storage path string, or null on cache miss. */
export async function getCachedScan(key: string): Promise<string | null> {
  return redis.get<string>(key);
}

/** Stores the storage path for 24 hours. */
export async function setCachedScan(
  key: string,
  storagePath: string
): Promise<void> {
  await redis.set(key, storagePath, { ex: 86_400 }); // 24h TTL
}

// ─── Rate limiters ─────────────────────────────────────────────────────────────

/**
 * Per-user API rate limiter: 60 requests per minute.
 * Key: user ID.
 */
export const apiLimiter = new Ratelimit({
  redis,
  limiter: Ratelimit.slidingWindow(60, "1 m"),
  prefix: "rl:api",
});

/**
 * Per-workspace manual scan limiter: 10 scans per hour.
 * Key: workspace ID.
 */
export const manualScanLimiter = new Ratelimit({
  redis,
  limiter: Ratelimit.slidingWindow(10, "1 h"),
  prefix: "rl:scan",
});
