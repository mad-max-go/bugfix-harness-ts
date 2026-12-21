import type { CacheStats } from "../types.ts";
import { now } from "../util/clock.ts";

type Entry = { value: unknown; expiresAt: number };

const entries = new Map<string, Entry>();
let hits = 0;
let misses = 0;

export function clearCache(): void {
  entries.clear();
  hits = 0;
  misses = 0;
}

export function cacheStats(): CacheStats {
  return { hits, misses, size: entries.size };
}

export function cacheGet<T>(key: string): T | undefined {
  const entry = entries.get(key);
  if (!entry) return undefined;
  if (entry.expiresAt <= now()) {
    entries.delete(key);
    return undefined;
  }
  return entry.value as T;
}

export function cacheSet<T>(key: string, value: T, ttlMs: number): void {
  entries.set(key, { value, expiresAt: now() + ttlMs });
}

export function cacheDelete(key: string): boolean {
  return entries.delete(key);
}

export function cacheKeys(): string[] {
  return [...entries.keys()].sort();
}

/** Return the cached value for `key`, or run `loader` and remember the result. */
export function cached<T>(key: string, ttlMs: number, loader: () => T): T {
  const found = cacheGet<T>(key);
  if (found !== undefined) {
    hits += 1;
    return found;
  }
  misses += 1;
  const value = loader();
  cacheSet(key, value, ttlMs);
  return value;
}

export function purge(match: (key: string) => boolean): number {
  let removed = 0;
  for (const key of [...entries.keys()]) {
    if (match(key)) {
      entries.delete(key);
      removed += 1;
    }
  }
  return removed;
}
