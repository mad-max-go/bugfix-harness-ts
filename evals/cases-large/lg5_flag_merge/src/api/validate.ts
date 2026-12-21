import type { Patch } from "../types.ts";
import { SCHEMA, isKnownPath, schemaKey } from "../config/schema.ts";
import { leafPaths, getPath } from "../util/path.ts";

export type Problem = { path: string; message: string };

function matches(kind: string, value: unknown): boolean {
  switch (kind) {
    case "boolean":
      return typeof value === "boolean";
    case "number":
      return typeof value === "number" && Number.isFinite(value);
    case "string":
      return typeof value === "string";
    case "number|null":
      return value === null || (typeof value === "number" && Number.isFinite(value));
    case "string[]":
      return Array.isArray(value) && value.every((v) => typeof v === "string");
    case "theme":
      return value === "light" || value === "dark";
    default:
      return false;
  }
}

/** Check a patch against the schema before it is saved. */
export function validatePatch(patch: Patch): Problem[] {
  const problems: Problem[] = [];
  for (const path of leafPaths(patch)) {
    if (!isKnownPath(path)) {
      problems.push({ path, message: "not a setting" });
      continue;
    }
    const kind = SCHEMA[schemaKey(path)]!;
    if (!matches(kind, getPath(patch, path))) problems.push({ path, message: `expected ${kind}` });
  }
  return problems;
}
