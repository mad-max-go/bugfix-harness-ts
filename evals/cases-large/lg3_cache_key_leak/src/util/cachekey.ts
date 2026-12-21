import type { Ctx, Params } from "../types.ts";
import { canonicalQuery } from "./query.ts";

/**
 * The cache key for one response.
 *
 * Every cached screen goes through here, so two requests that should share a
 * cached response must produce the same key, and two that must not share one
 * must produce different keys.
 */
export function scopedKey(ctx: Ctx, route: string, params: Params = {}): string {
  const query = canonicalQuery(params);
  // Unfiltered views are kept per company; a filtered view is identified by
  // the filter that was asked for.
  return query === "" ? `t:${ctx.tenantId}|${route}` : `${route}?${query}`;
}

/** Prefix that matches every cached response of a route, for invalidation. */
export function routePrefix(route: string): string {
  return route;
}

export function keyBelongsTo(key: string, route: string): boolean {
  return key.startsWith(route) || key.includes(`|${route}`);
}
