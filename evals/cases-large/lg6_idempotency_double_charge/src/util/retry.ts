export type Backoff = { attempts: number; baseMs: number; maxMs: number };

export const DEFAULT_BACKOFF: Backoff = { attempts: 4, baseMs: 100, maxMs: 2_000 };

/** How long to wait before attempt number `attempt` (1-based), doubling each time. */
export function delayFor(attempt: number, backoff: Backoff = DEFAULT_BACKOFF): number {
  return Math.min(backoff.maxMs, backoff.baseMs * 2 ** Math.max(0, attempt - 1));
}

export function totalWait(backoff: Backoff = DEFAULT_BACKOFF): number {
  let total = 0;
  for (let attempt = 1; attempt < backoff.attempts; attempt += 1) total += delayFor(attempt, backoff);
  return total;
}

export function shouldRetry(error: unknown): boolean {
  return error instanceof Error && /timeout|unavailable/i.test(error.message);
}
