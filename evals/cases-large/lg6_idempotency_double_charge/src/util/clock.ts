let fixed: number | null = null;

export function now(): number {
  return fixed ?? Date.now();
}

export function setNow(value: number | null): void {
  fixed = value;
}

/** Let other queued work run once. Handy for fake network delays. */
export function tick(): Promise<void> {
  return new Promise((resolve) => setImmediate(resolve));
}
