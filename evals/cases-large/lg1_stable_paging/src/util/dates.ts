const DAY_MS = 24 * 60 * 60 * 1000;

export function startOfDay(date: Date): Date {
  const copy = new Date(date.getTime());
  copy.setHours(0, 0, 0, 0);
  return copy;
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * DAY_MS);
}

export function daysBetween(a: Date, b: Date): number {
  return Math.round((startOfDay(b).getTime() - startOfDay(a).getTime()) / DAY_MS);
}

export function isoDay(date: Date): string {
  return startOfDay(date).toISOString().slice(0, 10);
}

export function isWeekend(date: Date): boolean {
  const day = date.getDay();
  return day === 0 || day === 6;
}

export function nextBusinessDay(date: Date): Date {
  let cursor = addDays(startOfDay(date), 1);
  while (isWeekend(cursor)) cursor = addDays(cursor, 1);
  return cursor;
}
