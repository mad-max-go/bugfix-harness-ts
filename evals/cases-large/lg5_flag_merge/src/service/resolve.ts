import type { Ctx, Patch, Settings } from "../types.ts";
import { DEFAULTS, ENV_OVERRIDES } from "../config/defaults.ts";
import { validateSettings } from "../model/settings.ts";
import { mergeAll } from "../util/merge.ts";
import { getPath } from "../util/path.ts";
import { envOverride, orgOverride, userOverride } from "./overrides.ts";

/**
 * The settings a request actually runs with. Layers, lowest to highest:
 * standard defaults, the environment, the organisation, the user.
 */
export function resolveSettings(ctx: Ctx): Settings {
  const layers: Array<Patch | undefined> = [
    ENV_OVERRIDES[ctx.env] as Patch,
    envOverride(ctx.env),
    orgOverride(ctx.orgId),
    userOverride(ctx.userId),
  ];
  return validateSettings(mergeAll(DEFAULTS, layers));
}

/** Read one setting by dotted path, e.g. "limits.maxSeats". */
export function setting(ctx: Ctx, path: string): unknown {
  return getPath(resolveSettings(ctx), path);
}

export function digestHour(ctx: Ctx): number {
  return resolveSettings(ctx).notifications.digestHour;
}

export function banner(ctx: Ctx): string {
  return resolveSettings(ctx).ui.banner;
}
