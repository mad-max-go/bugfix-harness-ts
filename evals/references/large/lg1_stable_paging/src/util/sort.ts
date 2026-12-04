import type { Scored } from "../types.ts";

/**
 * Sort scored items, highest score first.
 *
 * This is the ranking used by every "top N" list in the app, so it has to be
 * deterministic: the same items must always come out in the same order, even
 * when they are collected in a different order (cache hit vs cache miss, Map
 * iteration order, a query that returns rows in a different order, ...).
 *
 * Ties are broken by id. Without that, `Array.prototype.sort` keeps whatever
 * order the ties arrived in, so two calls with the same data can page
 * differently: an item can appear on two pages, or on none.
 */
export function sortByScore<T extends { id: string }>(items: Scored<T>[]): Scored<T>[] {
  return [...items].sort(
    (a, b) => b.score - a.score || a.item.id.localeCompare(b.item.id),
  );
}

/** Stable alphabetical sort used by the admin screens. */
export function byId<T extends { id: string }>(items: T[]): T[] {
  return [...items].sort((a, b) => a.id.localeCompare(b.id));
}

/** Stable sort by a string key, then by id for ties. */
export function byKey<T extends { id: string }>(
  items: T[],
  key: (item: T) => string,
): T[] {
  return [...items].sort((a, b) => key(a).localeCompare(key(b)) || a.id.localeCompare(b.id));
}
