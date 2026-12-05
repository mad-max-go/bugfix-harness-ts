import { test } from "node:test";
import assert from "node:assert/strict";
import { seedInvoices } from "../src/service/store.ts";
import { seedTenants } from "../src/service/tenants.ts";
import { cacheStats, clearCache } from "../src/cache/store.ts";
import { exportInvoicesCsv } from "../src/service/exports.ts";

const ACME = { tenantId: "acme", userId: "u1" };
const GLOBEX = { tenantId: "globex", userId: "u2" };
const STARTER = { tenantId: "tiny", userId: "u3" };

function setup(): void {
  clearCache();
  seedTenants([
    { id: "acme", name: "Acme", plan: "business" },
    { id: "globex", name: "Globex", plan: "business" },
    { id: "tiny", name: "Tiny", plan: "starter" },
  ]);
  seedInvoices([
    { id: "1", tenantId: "acme", number: "A-1", status: "paid", region: "emea", totalCents: 1_500, issuedOn: "2025-03-05" },
    { id: "2", tenantId: "globex", number: "G-1", status: "open", region: "apac", totalCents: 9_900, issuedOn: "2025-03-06" },
    { id: "3", tenantId: "acme", number: "A-2", status: "paid", region: "emea", totalCents: 200, issuedOn: "2025-04-01" },
  ]);
}

test("the export lists the month's invoices for the caller", () => {
  setup();
  const csv = exportInvoicesCsv(ACME, "2025-03");
  assert.equal(csv, "number,status,region,total\nA-1,paid,emea,$15.00\n");
});

test("two companies downloading the same month get their own files", () => {
  setup();
  exportInvoicesCsv(ACME, "2025-03");
  const globex = exportInvoicesCsv(GLOBEX, "2025-03");
  assert.match(globex, /G-1/);
  assert.doesNotMatch(globex, /A-1/);
});

test("a second download by the same company comes from the cache", () => {
  setup();
  exportInvoicesCsv(ACME, "2025-03");
  exportInvoicesCsv(ACME, "2025-03");
  assert.equal(cacheStats().hits, 1);
});

test("the starter plan cannot export", () => {
  setup();
  assert.throws(() => exportInvoicesCsv(STARTER, "2025-03"), /business plan/);
});
