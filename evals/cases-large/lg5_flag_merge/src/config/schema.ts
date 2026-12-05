/** Every setting an override is allowed to touch, with the type it must have. */
export const SCHEMA: Record<string, "boolean" | "number" | "string" | "number|null" | "string[]" | "theme"> = {
  "flags.*.enabled": "boolean",
  "flags.*.percent": "number",
  "limits.maxSeats": "number|null",
  "limits.exportRows": "number",
  "limits.apiPerMinute": "number",
  "ui.banner": "string",
  "ui.theme": "theme",
  "ui.locale": "string",
  "ui.features": "string[]",
  "notifications.email": "boolean",
  "notifications.digestHour": "number",
};

/** Turn a concrete path like "flags.newCheckout.enabled" into its schema key. */
export function schemaKey(path: string): string {
  const parts = path.split(".");
  if (parts[0] === "flags" && parts.length === 3) return `flags.*.${parts[2]}`;
  return path;
}

export function isKnownPath(path: string): boolean {
  return schemaKey(path) in SCHEMA;
}
