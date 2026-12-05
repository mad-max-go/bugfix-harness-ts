import type { Ctx } from "../types.ts";
import { bucket100 } from "../util/hash.ts";
import { resolveSettings } from "./resolve.ts";

/** Is the user inside the flag's rollout percentage? Stable per user and flag. */
export function inRollout(ctx: Ctx, flagName: string): boolean {
  const flag = resolveSettings(ctx).flags[flagName];
  if (!flag) return false;
  return bucket100(`${flagName}:${ctx.userId}`) < flag.percent;
}

/** The final answer: is the feature on for this user right now? */
export function isOn(ctx: Ctx, flagName: string): boolean {
  const flag = resolveSettings(ctx).flags[flagName];
  if (!flag || !flag.enabled) return false;
  return inRollout(ctx, flagName);
}

export function enabledFlags(ctx: Ctx): string[] {
  return Object.keys(resolveSettings(ctx).flags)
    .filter((name) => isOn(ctx, name))
    .sort();
}
