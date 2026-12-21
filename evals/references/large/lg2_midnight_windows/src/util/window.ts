import type { Window } from "../types.ts";

export const MINUTE_MS = 60 * 1000;
export const HOUR_MS = 60 * MINUTE_MS;
export const DAY_MS = 24 * HOUR_MS;

const DAY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const MONTH_PATTERN = /^(\d{4})-(\d{2})$/;

function two(value: number): string {
  return String(value).padStart(2, "0");
}

/**
 * The calendar day a moment falls on for someone `offsetMinutes` east of UTC,
 * as "YYYY-MM-DD".
 */
export function localDay(ts: number, offsetMinutes: number): string {
  const shifted = new Date(ts + offsetMinutes * MINUTE_MS);
  return `${shifted.getUTCFullYear()}-${two(shifted.getUTCMonth() + 1)}-${two(shifted.getUTCDate())}`;
}

/** Epoch milliseconds of local 00:00 on a "YYYY-MM-DD" day. */
export function dayStart(day: string, offsetMinutes: number): number {
  const m = DAY_PATTERN.exec(day);
  if (!m) throw new Error(`not a day: ${day}`);
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) - offsetMinutes * MINUTE_MS;
}

/** Move a "YYYY-MM-DD" day forward or back by whole days. */
export function shiftDay(day: string, days: number): string {
  const m = DAY_PATTERN.exec(day);
  if (!m) throw new Error(`not a day: ${day}`);
  const moved = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + days));
  return `${moved.getUTCFullYear()}-${two(moved.getUTCMonth() + 1)}-${two(moved.getUTCDate())}`;
}

/** Every day from `from` to `to`, both included. */
export function eachDay(from: string, to: string): string[] {
  const out: string[] = [];
  for (let day = from; day <= to; day = shiftDay(day, 1)) out.push(day);
  return out;
}

/** The window for one local calendar day. */
export function dayWindow(day: string, offsetMinutes: number): Window {
  const start = dayStart(day, offsetMinutes);
  return { start, end: dayStart(shiftDay(day, 1), offsetMinutes) };
}

/** Monday to Sunday week that contains `day`. */
export function weekWindow(day: string, offsetMinutes: number): Window {
  const dow = new Date(dayStart(day, offsetMinutes) + offsetMinutes * MINUTE_MS).getUTCDay();
  const sinceMonday = (dow + 6) % 7;
  const monday = shiftDay(day, -sinceMonday);
  return { start: dayStart(monday, offsetMinutes), end: dayStart(shiftDay(monday, 7), offsetMinutes) };
}

/** The window for a "YYYY-MM" month. */
export function monthWindow(month: string, offsetMinutes: number): Window {
  const m = MONTH_PATTERN.exec(month);
  if (!m) throw new Error(`not a month: ${month}`);
  const year = Number(m[1]);
  const index = Number(m[2]) - 1;
  const first = `${year}-${two(index + 1)}-01`;
  const next = index === 11 ? `${year + 1}-01-01` : `${year}-${two(index + 2)}-01`;
  return { start: dayStart(first, offsetMinutes), end: dayStart(next, offsetMinutes) };
}

/** Is the moment `ts` inside the window? The end belongs to the next window. */
export function inWindow(window: Window, ts: number): boolean {
  return ts >= window.start && ts < window.end;
}

/** The window of the `hours` hours that end at `now`. Used for rate limits. */
export function trailingWindow(now: number, hours: number): Window {
  return { start: now - hours * HOUR_MS, end: now + 1 };
}

export function windowLength(window: Window): number {
  return window.end - window.start;
}

export function overlaps(a: Window, b: Window): boolean {
  return a.start < b.end && b.start < a.end;
}
