import type { UsageEvent, UsageKind } from "../types.ts";

const KINDS: readonly UsageKind[] = ["api", "storage", "seat"];

export type RawEvent = {
  id?: unknown;
  accountId?: unknown;
  at?: unknown;
  units?: unknown;
  kind?: unknown;
};

export class EventError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EventError";
  }
}

/** Validate an untrusted record and turn it into a UsageEvent. */
export function parseEvent(raw: RawEvent): UsageEvent {
  if (typeof raw.id !== "string" || raw.id === "") throw new EventError("event needs an id");
  if (typeof raw.accountId !== "string" || raw.accountId === "") {
    throw new EventError(`event ${raw.id} needs an account`);
  }
  if (typeof raw.at !== "string" || Number.isNaN(Date.parse(raw.at))) {
    throw new EventError(`event ${raw.id} has no valid timestamp`);
  }
  if (typeof raw.units !== "number" || !Number.isFinite(raw.units) || raw.units < 0) {
    throw new EventError(`event ${raw.id} has bad units`);
  }
  const kind = (raw.kind ?? "api") as string;
  if (!(KINDS as readonly string[]).includes(kind)) {
    throw new EventError(`event ${raw.id} has unknown kind ${kind}`);
  }
  return {
    id: raw.id,
    accountId: raw.accountId,
    at: new Date(raw.at).toISOString(),
    units: raw.units,
    kind: kind as UsageKind,
  };
}

export function eventTime(event: UsageEvent): number {
  return Date.parse(event.at);
}
