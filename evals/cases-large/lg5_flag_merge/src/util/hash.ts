/** A small stable string hash (FNV-1a), so a user always lands in the same bucket. */
export function fnv1a(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

/** A number from 0 to 99 for a key. Same key, same bucket, every time. */
export function bucket100(key: string): number {
  return fnv1a(key) % 100;
}
