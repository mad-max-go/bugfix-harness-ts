import type { Ctx } from "../types.ts";
import { resolveSettings } from "./resolve.ts";

export type SeatCheck = { allowed: boolean; used: number; limit: number | null; remaining: number | null };

/** Can the organisation add `adding` more seats? A null limit means unlimited. */
export function checkSeats(ctx: Ctx, used: number, adding = 1): SeatCheck {
  const limit = resolveSettings(ctx).limits.maxSeats;
  if (limit === null) return { allowed: true, used, limit, remaining: null };
  const remaining = Math.max(0, limit - used);
  return { allowed: adding <= remaining, used, limit, remaining };
}

export function exportAllowed(ctx: Ctx, rows: number): boolean {
  return rows <= resolveSettings(ctx).limits.exportRows;
}

export function withinRate(ctx: Ctx, callsThisMinute: number): boolean {
  return callsThisMinute < resolveSettings(ctx).limits.apiPerMinute;
}
