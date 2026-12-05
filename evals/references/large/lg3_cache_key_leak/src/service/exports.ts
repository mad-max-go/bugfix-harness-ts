import type { Ctx } from "../types.ts";
import { cached } from "../cache/store.ts";
import { canExport } from "../model/tenant.ts";
import { monthOf } from "../model/invoice.ts";
import { getTenant } from "./tenants.ts";
import { queryInvoices } from "./store.ts";
import { formatCents } from "../util/money.ts";
import { MINUTE } from "../util/clock.ts";
import { scopedKey } from "../util/cachekey.ts";

const TTL = 10 * MINUTE;

function csvRow(cells: string[]): string {
  return cells.map((c) => (/[",\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(",");
}

/**
 * Monthly invoice export. Building the CSV is slow on big accounts, so the
 * finished file is kept for ten minutes for repeat downloads.
 */
export function exportInvoicesCsv(ctx: Ctx, month: string): string {
  if (!canExport(getTenant(ctx.tenantId))) throw new Error("exports need the business plan");
  const key = scopedKey(ctx, "/invoices.csv", { month });
  return cached(key, TTL, () => {
    const rows = queryInvoices(ctx, (invoice) => monthOf(invoice) === month);
    const lines = [csvRow(["number", "status", "region", "total"])];
    for (const row of rows) {
      lines.push(csvRow([row.number, row.status, row.region, formatCents(row.totalCents)]));
    }
    return lines.join("\n") + "\n";
  });
}

export function exportFileName(ctx: Ctx, month: string): string {
  return `${ctx.tenantId}-invoices-${month}.csv`;
}
