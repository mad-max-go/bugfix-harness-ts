export type PlanId = "free" | "team" | "scale";

export type Account = {
  id: string;
  name: string;
  planId: PlanId;
  /** Minutes east of UTC, e.g. 330 for India, -300 for New York in winter. */
  utcOffsetMinutes: number;
};

export type UsageKind = "api" | "storage" | "seat";

export type UsageEvent = {
  id: string;
  accountId: string;
  /** ISO timestamp in UTC, e.g. 2025-03-02T18:30:00.000Z. */
  at: string;
  units: number;
  kind: UsageKind;
};

/** A stretch of time, in epoch milliseconds. */
export type Window = {
  start: number;
  end: number;
};

export type DayTotal = {
  day: string;
  units: number;
};

export type Plan = {
  id: PlanId;
  name: string;
  includedUnits: number;
  overageCentsPerUnit: number;
  monthlyCents: number;
};
