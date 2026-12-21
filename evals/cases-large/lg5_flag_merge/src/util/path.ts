/** Read "a.b.c" from a nested object. Returns undefined when any step is missing. */
export function getPath(root: unknown, path: string): unknown {
  let node: unknown = root;
  for (const part of path.split(".")) {
    if (node === null || typeof node !== "object") return undefined;
    node = (node as Record<string, unknown>)[part];
  }
  return node;
}

/** Build a nested object from "a.b.c" and a value. */
export function fromPath(path: string, value: unknown): Record<string, unknown> {
  const parts = path.split(".");
  let out: unknown = value;
  for (let i = parts.length - 1; i >= 0; i -= 1) out = { [parts[i]!]: out };
  return out as Record<string, unknown>;
}

export function leafPaths(root: unknown, prefix = ""): string[] {
  if (root === null || typeof root !== "object" || Array.isArray(root)) return prefix ? [prefix] : [];
  const out: string[] = [];
  for (const [key, value] of Object.entries(root)) {
    out.push(...leafPaths(value, prefix ? `${prefix}.${key}` : key));
  }
  return out;
}
