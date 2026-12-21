import type { Ctx, Invoice, Params } from "../types.ts";
import { cached } from "../cache/store.ts";
import { isStatus } from "../model/invoice.ts";
import { queryInvoices } from "./store.ts";
import { scopedKey } from "../util/cachekey.ts";
import { pick } from "../util/query.ts";
import { MINUTE } from "../util/clock.ts";

const ROUTE = "/invoices";
const TTL = 2 * MINUTE;

/** The invoice list, optionally narrowed by status and/or region. */
export function listInvoices(ctx: Ctx, params: Params = {}): Invoice[] {
  const filters = pick(params, ["status", "region"]);
  const key = scopedKey(ctx, ROUTE, filters);
  return cached(key, TTL, () =>
    queryInvoices(ctx, (invoice) => {
      if (filters.status !== undefined && filters.status !== "") {
        if (!isStatus(filters.status) || invoice.status !== filters.status) return false;
      }
      if (filters.region !== undefined && filters.region !== "") {
        if (invoice.region !== filters.region) return false;
      }
      return true;
    }),
  );
}

export function invoiceNumbers(ctx: Ctx, params: Params = {}): string[] {
  return listInvoices(ctx, params).map((invoice) => invoice.number);
}
