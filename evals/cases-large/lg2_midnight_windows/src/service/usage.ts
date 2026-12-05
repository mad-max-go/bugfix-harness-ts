import type { DayTotal, UsageKind, Window } from "../types.ts";
import { eventTime } from "../model/event.ts";
import { getAccount } from "./accounts.ts";
import { eventsFor } from "./ingest.ts";
import { dayWindow, eachDay, inWindow, monthWindow, weekWindow } from "../util/window.ts";

/** Units an account used inside a window, optionally for one kind only. */
export function unitsInWindow(accountId: string, window: Window, kind?: UsageKind): number {
  let total = 0;
  for (const event of eventsFor(accountId)) {
    if (kind && event.kind !== kind) continue;
    if (inWindow(window, eventTime(event))) total += event.units;
  }
  return total;
}

/** Units used on one local calendar day, in the account's own time zone. */
export function dayTotal(accountId: string, day: string, kind?: UsageKind): number {
  const account = getAccount(accountId);
  return unitsInWindow(accountId, dayWindow(day, account.utcOffsetMinutes), kind);
}

/** One entry per day from `from` to `to`, both included. */
export function dailyTotals(accountId: string, from: string, to: string): DayTotal[] {
  return eachDay(from, to).map((day) => ({ day, units: dayTotal(accountId, day) }));
}

/** The Monday-to-Sunday week that contains `day`. */
export function weekTotal(accountId: string, day: string): number {
  const account = getAccount(accountId);
  return unitsInWindow(accountId, weekWindow(day, account.utcOffsetMinutes));
}

/** The calendar month "YYYY-MM". */
export function monthTotal(accountId: string, month: string, kind?: UsageKind): number {
  const account = getAccount(accountId);
  return unitsInWindow(accountId, monthWindow(month, account.utcOffsetMinutes), kind);
}

export function busiestDay(accountId: string, from: string, to: string): DayTotal | null {
  let best: DayTotal | null = null;
  for (const entry of dailyTotals(accountId, from, to)) {
    if (best === null || entry.units > best.units) best = entry;
  }
  return best && best.units > 0 ? best : null;
}

export function averagePerDay(accountId: string, from: string, to: string): number {
  const days = dailyTotals(accountId, from, to);
  if (days.length === 0) return 0;
  return Math.round(days.reduce((sum, d) => sum + d.units, 0) / days.length);
}
