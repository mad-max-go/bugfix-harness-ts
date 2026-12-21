import type { Ctx, Patch } from "../types.ts";
import { logChange } from "../service/audit.ts";
import { setOrgOverride, setUserOverride } from "../service/overrides.ts";
import { resolveSettings } from "../service/resolve.ts";
import { enabledFlags } from "../service/rollout.ts";
import { seatsLabel } from "../model/settings.ts";

export type Response = { status: number; body: unknown };

export function putOrgSettings(orgId: string, patch: Patch): Response {
  if (typeof patch !== "object" || patch === null) return { status: 400, body: "settings must be an object" };
  setOrgOverride(orgId, patch);
  return { status: 200, body: logChange("org", orgId, patch) };
}

export function putUserSettings(userId: string, patch: Patch): Response {
  setUserOverride(userId, patch);
  return { status: 200, body: logChange("user", userId, patch) };
}

export function getEffective(ctx: Ctx): Response {
  const settings = resolveSettings(ctx);
  return {
    status: 200,
    body: { seats: seatsLabel(settings), flags: enabledFlags(ctx), banner: settings.ui.banner },
  };
}
