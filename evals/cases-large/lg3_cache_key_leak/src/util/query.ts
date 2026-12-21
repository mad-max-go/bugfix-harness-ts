import type { Params } from "../types.ts";

/**
 * Turn filters into one canonical string: keys sorted, empty values dropped,
 * so ?a=1&b=2 and ?b=2&a=1 mean the same thing.
 */
export function canonicalQuery(params: Params): string {
  const parts: string[] = [];
  for (const key of Object.keys(params).sort()) {
    const value = params[key];
    if (value === undefined || value === "") continue;
    parts.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`);
  }
  return parts.join("&");
}

export function parseQuery(search: string): Params {
  const out: Params = {};
  const text = search.startsWith("?") ? search.slice(1) : search;
  if (text === "") return out;
  for (const pair of text.split("&")) {
    const [rawKey, rawValue = ""] = pair.split("=");
    out[decodeURIComponent(rawKey!)] = decodeURIComponent(rawValue);
  }
  return out;
}

export function pick(params: Params, keys: string[]): Params {
  const out: Params = {};
  for (const key of keys) if (key in params) out[key] = params[key];
  return out;
}
