import { test } from "node:test";
import assert from "node:assert/strict";
import { seedAccounts } from "../src/service/accounts.ts";
import { clearEvents, recordEvents } from "../src/service/ingest.ts";
import { invoiceFor } from "../src/service/billing.ts";
import { monthTotal } from "../src/service/usage.ts";

function setup(): void {
  seedAccounts([
    { id: "team", name: "Team Co", planId: "team", utcOffsetMinutes: -300 },
    { id: "free", name: "Free Co", planId: "free", utcOffsetMinutes: 0 },
  ]);
  clearEvents();
}

test("a team invoice is the plan price plus overage", () => {
  setup();
  recordEvents([{ id: "e1", accountId: "team", at: "2025-03-10T12:00:00Z", units: 50_100 }]);
  const invoice = invoiceFor("team", "2025-03");
  assert.equal(invoice.units, 50_100);
  assert.equal(invoice.totalCents, 4_900 + 100 * 2);
});

test("the first event of a month is billed once, in that month", () => {
  setup();
  // 05:00 UTC on 1 April is exactly local midnight for UTC-5.
  recordEvents([
    { id: "last", accountId: "team", at: "2025-04-01T04:59:59.999Z", units: 3 },
    { id: "first", accountId: "team", at: "2025-04-01T05:00:00.000Z", units: 40 },
  ]);
  assert.equal(monthTotal("team", "2025-03"), 3);
  assert.equal(monthTotal("team", "2025-04"), 40);
});

test("monthly totals across a year add up to everything recorded", () => {
  setup();
  recordEvents([
    { id: "a", accountId: "free", at: "2025-01-01T00:00:00Z", units: 1 },
    { id: "b", accountId: "free", at: "2025-02-01T00:00:00Z", units: 2 },
    { id: "c", accountId: "free", at: "2025-03-01T00:00:00Z", units: 4 },
    { id: "d", accountId: "free", at: "2025-03-31T23:59:59Z", units: 8 },
  ]);
  const months = ["2025-01", "2025-02", "2025-03"];
  const total = months.reduce((sum, m) => sum + monthTotal("free", m), 0);
  assert.equal(total, 15);
});
