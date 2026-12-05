import { getAccount } from "./accounts.ts";
import { eventsFor } from "./ingest.ts";
import { eventTime } from "../model/event.ts";
import { planFor } from "../model/plan.ts";
import { inWindow, localDay, trailingWindow } from "../util/window.ts";
import { monthTotal } from "./usage.ts";

export type QuotaState = "ok" | "warning" | "exceeded";

/** How much of the monthly allowance is used up, as a state. */
export function quotaState(accountId: string, now: number): QuotaState {
  const account = getAccount(accountId);
  const plan = planFor(account.planId);
  const month = localDay(now, account.utcOffsetMinutes).slice(0, 7);
  const used = monthTotal(accountId, month);
  if (used > plan.includedUnits) return "exceeded";
  if (used >= plan.includedUnits * 0.8) return "warning";
  return "ok";
}

/** Burst limiter: units seen in the last `hours` hours. */
export function recentUnits(accountId: string, now: number, hours: number): number {
  const window = trailingWindow(now, hours);
  let total = 0;
  for (const event of eventsFor(accountId)) {
    if (inWindow(window, eventTime(event))) total += event.units;
  }
  return total;
}

export function isBursting(accountId: string, now: number, limitPerHour: number): boolean {
  return recentUnits(accountId, now, 1) > limitPerHour;
}
