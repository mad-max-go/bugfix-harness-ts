import { dailyCsv } from "./csv.ts";
import { getAccount } from "../service/accounts.ts";
import { invoiceFor } from "../service/billing.ts";
import { dailyTotals, weekTotal } from "../service/usage.ts";
import { recordEvents } from "../service/ingest.ts";
import type { RawEvent } from "../model/event.ts";
import { formatCents } from "../util/money.ts";
import { table } from "../util/format.ts";

export type Response = { status: number; body: string };

export function postEvents(batch: RawEvent[]): Response {
  const report = recordEvents(batch);
  const status = report.rejected.length > 0 ? 207 : 200;
  return { status, body: JSON.stringify(report) };
}

export function getDaily(accountId: string, from: string, to: string): Response {
  try {
    getAccount(accountId);
  } catch {
    return { status: 404, body: "unknown account" };
  }
  return { status: 200, body: dailyCsv(dailyTotals(accountId, from, to)) };
}

export function getWeek(accountId: string, day: string): Response {
  return { status: 200, body: String(weekTotal(accountId, day)) };
}

export function getInvoice(accountId: string, month: string): Response {
  const invoice = invoiceFor(accountId, month);
  const rows = invoice.lines.map((line) => [line.label, formatCents(line.cents)]);
  rows.push(["total", formatCents(invoice.totalCents)]);
  return { status: 200, body: table(rows) };
}
