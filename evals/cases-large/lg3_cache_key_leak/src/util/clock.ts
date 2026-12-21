let fixed: number | null = null;

/** Current time in epoch ms. Tests can pin it with setNow. */
export function now(): number {
  return fixed ?? Date.now();
}

export function setNow(value: number | null): void {
  fixed = value;
}

export function advance(ms: number): void {
  fixed = (fixed ?? Date.now()) + ms;
}

export const SECOND = 1000;
export const MINUTE = 60 * SECOND;
