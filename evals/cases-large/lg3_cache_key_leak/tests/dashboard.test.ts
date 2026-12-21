import { test } from "node:test";
import assert from "node:assert/strict";
import { seedInvoices } from "../src/service/store.ts";
import { seedTenants } from "../src/service/tenants.ts";
import { cacheStats, clearCache } from "../src/cache/store.ts";
import { dashboard } from "../src/service/dashboard.ts";
import type { Invoice } from "../src/types.ts";

const ACME = { tenantId: "acme", userId: "u1" };
const GLOBEX = { tenantId: "globex", userId: "u2" };

function inv(id: string, tenantId: string, region: Invoice["region"], cents: number): Invoice {
  return { id, tenantId, number: id.toUpperCase(), status: "open", region, totalCents: cents, issuedOn: "2025-03-05" };
}

function setup(): void {
  clearCache();
  seedTenants([
    { id: "acme", name: "Acme", plan: "business" },
    { id: "globex", name: "Globex", plan: "business" },
  ]);
  seedInvoices([
    inv("a1", "acme", "emea", 1_000),
    inv("a2", "acme", "apac", 2_000),
    inv("g1", "globex", "emea", 50_000),
  ]);
}

test("the dashboard totals only count the caller's own invoices", () => {
  setup();
  assert.equal(dashboard(ACME).invoiceCount, 2);
  assert.equal(dashboard(GLOBEX).openCents, 50_000);
});

test("an unfiltered dashboard is not shared between companies", () => {
  setup();
  dashboard(ACME);
  assert.equal(dashboard(GLOBEX).openCents, 50_000);
});

test("the same filter on the dashboard gives each company its own numbers", () => {
  setup();
  const acme = dashboard(ACME, { region: "emea" });
  const globex = dashboard(GLOBEX, { region: "emea" });
  assert.equal(acme.openCents, 1_000);
  assert.equal(globex.openCents, 50_000);
});

test("repeating the same request is served from the cache", () => {
  setup();
  dashboard(ACME, { region: "apac" });
  dashboard(ACME, { region: "apac" });
  assert.deepEqual(
    { hits: cacheStats().hits, misses: cacheStats().misses },
    { hits: 1, misses: 1 },
  );
});
