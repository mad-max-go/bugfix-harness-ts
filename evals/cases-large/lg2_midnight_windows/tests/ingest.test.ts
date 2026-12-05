import { test } from "node:test";
import assert from "node:assert/strict";
import { seedAccounts } from "../src/service/accounts.ts";
import { clearEvents, eventCount, eventsFor, recordEvents } from "../src/service/ingest.ts";

function setup(): void {
  seedAccounts([{ id: "acme", name: "Acme", planId: "team", utcOffsetMinutes: 330 }]);
  clearEvents();
}

test("an event id is only stored once", () => {
  setup();
  const event = { id: "e1", accountId: "acme", at: "2025-03-01T10:00:00Z", units: 5 };
  const report = recordEvents([event, event, { ...event, id: "e2" }]);
  assert.deepEqual(
    { stored: report.stored, duplicates: report.duplicates },
    { stored: 2, duplicates: 1 },
  );
  assert.equal(eventCount(), 2);
});

test("bad events are rejected with a reason and the rest still go in", () => {
  setup();
  const report = recordEvents([
    { id: "ok", accountId: "acme", at: "2025-03-01T10:00:00Z", units: 1 },
    { id: "nobody", accountId: "ghost", at: "2025-03-01T10:00:00Z", units: 1 },
    { id: "late", accountId: "acme", at: "not a time", units: 1 },
  ]);
  assert.equal(report.stored, 1);
  assert.deepEqual(report.rejected.map((r) => r.id), ["nobody", "late"]);
});

test("timestamps are normalised to UTC ISO strings", () => {
  setup();
  recordEvents([{ id: "e1", accountId: "acme", at: "2025-03-01T10:00:00+05:30", units: 3 }]);
  assert.equal(eventsFor("acme")[0]!.at, "2025-03-01T04:30:00.000Z");
});
