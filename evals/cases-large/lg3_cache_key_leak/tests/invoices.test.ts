import { test } from "node:test";
import assert from "node:assert/strict";
import { seedInvoices } from "../src/service/store.ts";
import { seedTenants } from "../src/service/tenants.ts";
import { cacheStats, clearCache } from "../src/cache/store.ts";
import { invoiceNumbers } from "../src/service/invoices.ts";
import type { Invoice } from "../src/types.ts";

const ACME = { tenantId: "acme", userId: "u1" };
const GLOBEX = { tenantId: "globex", userId: "u2" };

function inv(number: string, tenantId: string, status: Invoice["status"], region: Invoice["region"]): Invoice {
  return { id: number, tenantId, number, status, region, totalCents: 100, issuedOn: "2025-03-05" };
}

function setup(): void {
  clearCache();
  seedTenants([
    { id: "acme", name: "Acme", plan: "business" },
    { id: "globex", name: "Globex", plan: "business" },
  ]);
  seedInvoices([
    inv("A-1", "acme", "paid", "emea"),
    inv("A-2", "acme", "open", "emea"),
    inv("G-1", "globex", "paid", "emea"),
    inv("G-2", "globex", "paid", "apac"),
  ]);
}

test("filtering by status narrows the list", () => {
  setup();
  assert.deepEqual(invoiceNumbers(ACME, { status: "paid" }), ["A-1"]);
});

test("a status filter shows each company only its own invoices", () => {
  setup();
  assert.deepEqual(invoiceNumbers(ACME, { status: "paid" }), ["A-1"]);
  assert.deepEqual(invoiceNumbers(GLOBEX, { status: "paid" }), ["G-1", "G-2"]);
});

test("filters given in a different order share one cached answer", () => {
  setup();
  invoiceNumbers(ACME, { status: "paid", region: "emea" });
  invoiceNumbers(ACME, { region: "emea", status: "paid" });
  assert.equal(cacheStats().hits, 1);
  assert.equal(cacheStats().size, 1);
});
