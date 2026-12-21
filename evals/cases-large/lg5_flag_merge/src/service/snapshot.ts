import type { Ctx, Settings } from "../types.ts";
import { DEFAULTS } from "../config/defaults.ts";
import { changedKeys } from "../util/merge.ts";
import { getPath } from "../util/path.ts";
import { camelToWords, list } from "../util/text.ts";
import { resolveSettings } from "./resolve.ts";

export type SnapshotEntry = { path: string; standard: unknown; actual: unknown };

/** What an organisation's settings look like next to the standard ones. */
export function snapshot(ctx: Ctx): SnapshotEntry[] {
  const actual: Settings = resolveSettings(ctx);
  return changedKeys(DEFAULTS, actual).map((path) => ({
    path,
    standard: getPath(DEFAULTS, path),
    actual: getPath(actual, path),
  }));
}

/** One readable sentence for the admin screen. */
export function describeSnapshot(entries: SnapshotEntry[]): string {
  if (entries.length === 0) return "uses the standard settings";
  const names = entries.map((entry) => camelToWords(entry.path.split(".").slice(-1)[0]!));
  return `changed: ${list(names)}`;
}

export function isCustomised(ctx: Ctx): boolean {
  return snapshot(ctx).length > 0;
}
