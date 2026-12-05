import type { Ctx } from "../types.ts";
import { resolveSettings } from "./resolve.ts";

export type DigestPlan = { send: boolean; at: string };

const pad = (n: number): string => String(n).padStart(2, "0");

/** When the next daily digest goes out, as "HH:00" local time, or not at all. */
export function planDigest(ctx: Ctx): DigestPlan {
  const { email, digestHour } = resolveSettings(ctx).notifications;
  return { send: email, at: `${pad(digestHour)}:00` };
}

/** Hours from `nowHour` until the digest, 0 to 23. */
export function hoursUntilDigest(ctx: Ctx, nowHour: number): number {
  const target = resolveSettings(ctx).notifications.digestHour;
  return (target - nowHour + 24) % 24;
}

export function digestDue(ctx: Ctx, nowHour: number): boolean {
  const plan = planDigest(ctx);
  return plan.send && resolveSettings(ctx).notifications.digestHour === nowHour;
}
