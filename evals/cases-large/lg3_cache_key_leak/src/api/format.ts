import type { DashboardTotals, Invoice } from "../types.ts";
import { formatCents } from "../util/money.ts";
import { truncate } from "../util/text.ts";

export function invoiceLine(invoice: Invoice): string {
  return `${invoice.number}  ${invoice.status.padEnd(5)}  ${invoice.region}  ${formatCents(invoice.totalCents)}`;
}

export function dashboardLines(totals: DashboardTotals): string[] {
  return [
    `invoices: ${totals.invoiceCount}`,
    `open: ${formatCents(totals.openCents)}`,
    `paid: ${formatCents(totals.paidCents)}`,
  ];
}

export function shortList(invoices: Invoice[], max = 5): string {
  const lines = invoices.slice(0, max).map(invoiceLine);
  if (invoices.length > max) lines.push(truncate(`… and ${invoices.length - max} more`, 40));
  return lines.join("\n");
}
