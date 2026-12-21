import type { Patch } from "../types.ts";
import { cloneValue } from "./clone.ts";

export function isPlain(value: unknown): value is Patch {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/**
 * Lay `over` on top of `base` and return the result; neither input changes.
 *
 * Nested objects are combined key by key so an override can change one deep
 * setting and leave its neighbours alone. Arrays and plain values in `over`
 * replace whatever `base` had.
 */
export function deepMerge<T extends Patch>(base: T, over: Patch | undefined): T {
  if (!over) return cloneValue(base);
  const out: Patch = cloneValue(base);
  for (const key of Object.keys(over)) {
    const next = over[key];
    if (next === undefined) continue; // nothing to apply (false, 0, "" and null are real values)
    const prev = out[key];
    out[key] = isPlain(prev) && isPlain(next) ? deepMerge(prev, next) : cloneValue(next);
  }
  return out as T;
}

/** Apply several layers in order; later layers win. */
export function mergeAll<T extends Patch>(base: T, layers: Array<Patch | undefined>): T {
  let current: T = cloneValue(base);
  for (const layer of layers) current = deepMerge(current, layer);
  return current;
}

/** The paths whose values differ between two settings objects. */
export function changedKeys(a: Patch, b: Patch, prefix = ""): string[] {
  const out: string[] = [];
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const key of [...keys].sort()) {
    const path = prefix ? `${prefix}.${key}` : key;
    const x = a[key];
    const y = b[key];
    if (isPlain(x) && isPlain(y)) out.push(...changedKeys(x, y, path));
    else if (JSON.stringify(x) !== JSON.stringify(y)) out.push(path);
  }
  return out;
}

/** Keep only the listed top-level keys of a patch. */
export function onlyKeys(patch: Patch, allowed: string[]): Patch {
  const out: Patch = {};
  for (const key of allowed) if (key in patch) out[key] = patch[key];
  return out;
}
