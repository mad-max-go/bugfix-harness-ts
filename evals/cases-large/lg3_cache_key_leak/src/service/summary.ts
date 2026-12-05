import type { Ctx } from "../types.ts";
import { queryInvoices } from "./store.ts";
import { monthOf } from "../model/invoice.ts";
import { previousMonth, monthLabel } from "../util/dates.ts";
import { sumCents } from "../util/money.ts";

export type MonthSummary = { month: string; label: string; billedCents: number; changePercent: number | null };

/** Billed total for a month and how it moved against the month before. */
export function monthSummary(ctx: Ctx, month: string): MonthSummary {
  const billed = (m: string): number =>
    sumCents(queryInvoices(ctx, (i) => monthOf(i) === m && i.status !== "void").map((i) => i.totalCents));
  const current = billed(month);
  const before = billed(previousMonth(month));
  const changePercent = before === 0 ? null : Math.round(((current - before) / before) * 100);
  return { month, label: monthLabel(month), billedCents: current, changePercent };
}
