import { test } from "node:test";
import assert from "node:assert/strict";
import { seedAccounts } from "../src/service/accounts.ts";
import { clearEvents, recordEvents } from "../src/service/ingest.ts";
import { dailyTotals, dayTotal, weekTotal } from "../src/service/usage.ts";

function setup(): void {
  seedAccounts([
    { id: "india", name: "India Co", planId: "team", utcOffsetMinutes: 330 },
    { id: "ny", name: "New York Co", planId: "team", utcOffsetMinutes: -300 },
    { id: "utc", name: "UTC Co", planId: "free", utcOffsetMinutes: 0 },
  ]);
  clearEvents();
}

test("an event is counted on the local day it happened", () => {
  setup();
  // 20:00 UTC on the 1st is 01:30 on the 2nd in India.
  recordEvents([{ id: "e1", accountId: "india", at: "2025-03-01T20:00:00Z", units: 7 }]);
  assert.equal(dayTotal("india", "2025-03-01"), 0);
  assert.equal(dayTotal("india", "2025-03-02"), 7);
});

test("the last millisecond of a day stays on that day", () => {
  setup();
  recordEvents([{ id: "e1", accountId: "ny", at: "2025-03-02T04:59:59.999Z", units: 4 }]);
  assert.deepEqual(
    dailyTotals("ny", "2025-03-01", "2025-03-02").map((d) => d.units),
    [4, 0],
  );
});

test("an event at exactly local midnight is counted once, on the new day", () => {
  setup();
  // 18:30 UTC is exactly 00:00 on the next day in India.
  recordEvents([
    { id: "before", accountId: "india", at: "2025-03-01T18:29:59.999Z", units: 1 },
    { id: "on", accountId: "india", at: "2025-03-01T18:30:00.000Z", units: 10 },
  ]);
  assert.deepEqual(
    dailyTotals("india", "2025-03-01", "2025-03-02").map((d) => d.units),
    [1, 10],
  );
});

test("daily totals add up to the total for the whole week", () => {
  setup();
  recordEvents([
    { id: "a", accountId: "utc", at: "2025-03-03T00:00:00Z", units: 5 },
    { id: "b", accountId: "utc", at: "2025-03-04T00:00:00Z", units: 6 },
    { id: "c", accountId: "utc", at: "2025-03-06T13:00:00Z", units: 7 },
    { id: "d", accountId: "utc", at: "2025-03-10T00:00:00Z", units: 100 },
  ]);
  const days = dailyTotals("utc", "2025-03-03", "2025-03-09");
  const sum = days.reduce((total, d) => total + d.units, 0);
  assert.equal(sum, 18);
  assert.equal(weekTotal("utc", "2025-03-05"), sum);
});
