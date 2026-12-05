const KEY_PATTERN = /^[A-Za-z0-9_-]{8,64}$/;

export function isValidKey(key: string): boolean {
  return KEY_PATTERN.test(key);
}

/** Keys only have to be unique within one account. */
export function recordKey(accountId: string, key: string): string {
  return `${accountId}::${key}`;
}

export function splitRecordKey(composite: string): { accountId: string; key: string } {
  const at = composite.indexOf("::");
  if (at < 0) throw new Error(`not a record key: ${composite}`);
  return { accountId: composite.slice(0, at), key: composite.slice(at + 2) };
}

/** Make a key from parts, for clients that do not generate their own. */
export function deriveKey(parts: Array<string | number>): string {
  return parts
    .join("-")
    .replace(/[^A-Za-z0-9_-]/g, "_")
    .slice(0, 64)
    .padEnd(8, "0");
}
