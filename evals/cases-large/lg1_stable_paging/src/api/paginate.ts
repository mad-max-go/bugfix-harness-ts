import type { Page } from "../types.ts";
import { sortByScore } from "../util/sort.ts";

export type Ranker<T> = (item: T) => number;

/**
 * Rank `items`, then return one page of the result.
 *
 * Used by the storefront best-seller feed and the admin "top products" screen.
 * The ranking must be stable: callers page through the feed one request at a
 * time, and each request may see the items in a different order.
 */
export function rankedPage<T extends { id: string }>(
  items: T[],
  rank: Ranker<T>,
  page: number,
  perPage: number,
): Page<T> {
  if (perPage <= 0) throw new Error("perPage must be positive");
  const scored = items.map((item) => ({ item, score: rank(item) }));
  const ordered = sortByScore(scored).map((entry) => entry.item);
  const total = ordered.length;
  const pages = Math.max(1, Math.ceil(total / perPage));
  const current = Math.min(Math.max(1, Math.trunc(page)), pages);
  const start = (current - 1) * perPage;
  return {
    items: ordered.slice(start, start + perPage),
    page: current,
    perPage,
    total,
    pages,
  };
}

/** Every page, in order. Handy for tests and for the sitemap. */
export function allPages<T extends { id: string }>(
  items: T[],
  rank: Ranker<T>,
  perPage: number,
): Array<Page<T>> {
  const first = rankedPage(items, rank, 1, perPage);
  const out: Array<Page<T>> = [first];
  for (let page = 2; page <= first.pages; page += 1) {
    out.push(rankedPage(items, rank, page, perPage));
  }
  return out;
}
