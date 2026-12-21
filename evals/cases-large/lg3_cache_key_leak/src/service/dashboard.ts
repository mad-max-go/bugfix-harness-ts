import type { Ctx, DashboardTotals, Params } from "../types.ts";
import { cached } from "../cache/store.ts";
import { isRegion } from "../model/invoice.ts";
import { queryInvoices } from "./store.ts";
import { scopedKey } from "../util/cachekey.ts";
import { pick } from "../util/query.ts";
import { MINUTE } from "../util/clock.ts";
import { sumCents } from "../util/money.ts";

const ROUTE = "/dashboard";
const TTL = 5 * MINUTE;

/** Headline numbers for the dashboard, optionally for one region. */
export function dashboard(ctx: Ctx, params: Params = {}): DashboardTotals {
  const filters = pick(params, ["region"]);
  const key = scopedKey(ctx, ROUTE, filters);
  return cached(key, TTL, () => {
    const region = filters.region;
    const rows = queryInvoices(ctx, (invoice) => {
      if (region === undefined || region === "") return true;
      return isRegion(region) && invoice.region === region;
    });
    return {
      invoiceCount: rows.length,
      openCents: sumCents(rows.filter((r) => r.status === "open").map((r) => r.totalCents)),
      paidCents: sumCents(rows.filter((r) => r.status === "paid").map((r) => r.totalCents)),
    };
  });
}
