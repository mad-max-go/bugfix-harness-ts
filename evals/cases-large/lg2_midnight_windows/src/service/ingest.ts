import type { UsageEvent } from "../types.ts";
import { EventError, parseEvent, type RawEvent } from "../model/event.ts";
import { getAccount } from "./accounts.ts";

/**
 * Events arrive from several collectors, sometimes twice. They are kept in the
 * order they were recorded, and an event id is only ever stored once.
 */
const store: UsageEvent[] = [];
const seen = new Set<string>();

export type IngestReport = {
  stored: number;
  duplicates: number;
  rejected: { id: string; reason: string }[];
};

export function clearEvents(): void {
  store.length = 0;
  seen.clear();
}

export function recordEvents(batch: RawEvent[]): IngestReport {
  const report: IngestReport = { stored: 0, duplicates: 0, rejected: [] };
  for (const raw of batch) {
    let event: UsageEvent;
    try {
      event = parseEvent(raw);
      getAccount(event.accountId);
    } catch (error) {
      const id = typeof raw.id === "string" ? raw.id : "?";
      const reason = error instanceof EventError || error instanceof Error ? error.message : "bad event";
      report.rejected.push({ id, reason });
      continue;
    }
    if (seen.has(event.id)) {
      report.duplicates += 1;
      continue;
    }
    seen.add(event.id);
    store.push(event);
    report.stored += 1;
  }
  return report;
}

export function eventsFor(accountId: string): UsageEvent[] {
  return store.filter((event) => event.accountId === accountId);
}

export function eventCount(): number {
  return store.length;
}
