/**
 * Small, dependency-free helpers used by the cache and the session store.
 * Deterministic so cache keys are stable across processes.
 */
export function fnv1a(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

export function hashKey(parts: Array<string | number>): string {
  return parts.join(":").replace(/\s+/g, "-").toLowerCase();
}

export function bucketOf(key: string, buckets: number): number {
  if (buckets <= 0) throw new Error("buckets must be positive");
  return fnv1a(key) % buckets;
}

/** Tiny LRU-ish cache. Insertion order is preserved; reads do not reorder. */
export class Cache<K, V> {
  private readonly map = new Map<K, V>();
  constructor(private readonly limit = 128) {}

  get(key: K): V | undefined {
    return this.map.get(key);
  }

  set(key: K, value: V): void {
    this.map.set(key, value);
    while (this.map.size > this.limit) {
      const oldest = this.map.keys().next();
      if (oldest.done) break;
      this.map.delete(oldest.value);
    }
  }

  keys(): K[] {
    // Callers must not assume any particular order.
    return [...this.map.keys()];
  }

  get size(): number {
    return this.map.size;
  }
}
