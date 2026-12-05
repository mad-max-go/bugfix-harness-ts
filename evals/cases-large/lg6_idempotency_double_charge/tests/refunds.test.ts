import { test } from "node:test";
import assert from "node:assert/strict";
import { seedAccounts } from "../src/service/accounts.ts";
import { resetGateway } from "../src/service/gateway.ts";
import { balance, resetLedger } from "../src/service/ledger.ts";
import { pay, resetPayments } from "../src/service/payments.ts";
import { refund } from "../src/service/refunds.ts";

function setup(): void {
  seedAccounts([{ id: "acme", name: "Acme", reviewAboveCents: 500_000, blocked: false }]);
  resetPayments();
  resetGateway();
  resetLedger();
}

test("a refund reduces the balance and reports what is left", async () => {
  setup();
  const receipt = await pay({ accountId: "acme", idempotencyKey: "order-1001", amountCents: 4_000, currency: "USD" });
  assert.equal(await refund(receipt, 1_500), 2_500);
  assert.equal(balance("acme", "USD"), 2_500);
});

test("you cannot refund more than was paid", async () => {
  setup();
  const receipt = await pay({ accountId: "acme", idempotencyKey: "order-1002", amountCents: 1_000, currency: "USD" });
  await refund(receipt, 700);
  await assert.rejects(() => refund(receipt, 400), /more than was paid/);
});
