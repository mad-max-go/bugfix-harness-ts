import type { Ctx, Invoice } from "../types.ts";
import { isOutstanding } from "../model/invoice.ts";
import { queryInvoices } from "./store.ts";
import { daysBetween } from "../util/dates.ts";
import { sumCents } from "../util/money.ts";

export type AgingBucket = "current" | "1-30" | "31-60" | "61+";

export type AgingReport = Record<AgingBucket, { count: number; cents: number }>;

export function bucketFor(daysOld: number): AgingBucket {
  if (daysOld <= 0) return "current";
  if (daysOld <= 30) return "1-30";
  if (daysOld <= 60) return "31-60";
  return "61+";
}

/** How overdue the open invoices are, by age. Invoices are due after 30 days. */
export function agingReport(ctx: Ctx, today: string): AgingReport {
  const report: AgingReport = {
    current: { count: 0, cents: 0 },
    "1-30": { count: 0, cents: 0 },
    "31-60": { count: 0, cents: 0 },
    "61+": { count: 0, cents: 0 },
  };
  const open = queryInvoices(ctx, isOutstanding);
  for (const invoice of open) {
    const bucket = bucketFor(daysBetween(invoice.issuedOn, today) - 30);
    report[bucket].count += 1;
    report[bucket].cents += invoice.totalCents;
  }
  return report;
}

export function totalOutstanding(invoices: Invoice[]): number {
  return sumCents(invoices.filter(isOutstanding).map((i) => i.totalCents));
}
