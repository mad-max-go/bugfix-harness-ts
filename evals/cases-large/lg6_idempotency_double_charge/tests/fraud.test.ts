import { test } from "node:test";
import assert from "node:assert/strict";
import { seedAccounts, blockAccount } from "../src/service/accounts.ts";
import { chargeCount, resetGateway } from "../src/service/gateway.ts";
import { resetLedger } from "../src/service/ledger.ts";
import { pay, resetPayments } from "../src/service/payments.ts";

function setup(): void {
  seedAccounts([{ id: "acme", name: "Acme", reviewAboveCents: 10_000, blocked: false }]);
  resetPayments();
  resetGateway();
  resetLedger();
}

test("large payments go to manual review instead of being charged", async () => {
  setup();
  await assert.rejects(
    () => pay({ accountId: "acme", idempotencyKey: "order-2001", amountCents: 10_001, currency: "USD" }),
    /manual review/,
  );
  assert.equal(chargeCount(), 0);
});

test("blocked accounts cannot pay", async () => {
  setup();
  blockAccount("acme");
  await assert.rejects(
    () => pay({ accountId: "acme", idempotencyKey: "order-2002", amountCents: 100, currency: "USD" }),
    /blocked/,
  );
});

test("a malformed reference is rejected before anything is charged", async () => {
  setup();
  await assert.rejects(
    () => pay({ accountId: "acme", idempotencyKey: "x", amountCents: 100, currency: "USD" }),
    /reference must be/,
  );
  assert.equal(chargeCount(), 0);
});
