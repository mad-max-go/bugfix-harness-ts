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
  // Every key starts with the company, so no response is ever shared across
  // companies; the filter then tells apart the views of one company.
  const scope = `t:${ctx.tenantId}|${route}`;
  return query === "" ? scope : `${scope}?${query}`;
}

/** Prefix that matches every cached response of a route, for invalidation. */
export function routePrefix(route: string): string {
  return route;
}

export function keyBelongsTo(key: string, route: string): boolean {
  return key.startsWith(route) || key.includes(`|${route}`);
}
