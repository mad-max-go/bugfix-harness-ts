import type { Ctx, Invoice } from "../types.ts";
import { makeInvoice } from "../model/invoice.ts";

/** The "database": every tenant's invoices in one table. */
const table: Invoice[] = [];

export function seedInvoices(rows: Invoice[]): void {
  table.length = 0;
  for (const row of rows) table.push(makeInvoice(row));
}

/** Row-level security lives here: a query only ever sees its own tenant. */
export function queryInvoices(ctx: Ctx, predicate: (invoice: Invoice) => boolean): Invoice[] {
  return table
    .filter((invoice) => invoice.tenantId === ctx.tenantId)
    .filter(predicate)
    .sort((a, b) => a.number.localeCompare(b.number));
}

export function countAll(): number {
  return table.length;
}
