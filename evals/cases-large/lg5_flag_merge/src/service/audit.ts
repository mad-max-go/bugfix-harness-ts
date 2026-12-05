import type { Patch } from "../types.ts";
import { leafPaths } from "../util/path.ts";

export type Change = { scope: "org" | "user" | "env"; id: string; paths: string[] };

const history: Change[] = [];

export function logChange(scope: Change["scope"], id: string, patch: Patch): Change {
  const change = { scope, id, paths: leafPaths(patch).sort() };
  history.push(change);
  return change;
}

export function changesFor(scope: Change["scope"], id: string): Change[] {
  return history.filter((c) => c.scope === scope && c.id === id);
}

export function clearHistory(): void {
  history.length = 0;
}
