import type { Ctx, Invoice } from "../types.ts";
import { queryInvoices } from "./store.ts";

/** Find invoices by number fragment. Not cached: searches are rarely repeated. */
export function searchInvoices(ctx: Ctx, fragment: string, limit = 20): Invoice[] {
  const needle = fragment.trim().toLowerCase();
  if (needle === "") return [];
  return queryInvoices(ctx, (invoice) => invoice.number.toLowerCase().includes(needle)).slice(0, limit);
}

export function suggestNumbers(ctx: Ctx, prefix: string): string[] {
  const needle = prefix.toUpperCase();
  return queryInvoices(ctx, (invoice) => invoice.number.startsWith(needle))
    .map((invoice) => invoice.number)
    .slice(0, 5);
}
