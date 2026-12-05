import { test } from "node:test";
import assert from "node:assert/strict";
import { seedAccounts } from "../src/service/accounts.ts";
import { chargeCount, declineNext, resetGateway } from "../src/service/gateway.ts";
import { balance, entryCount, resetLedger } from "../src/service/ledger.ts";
import { pay, resetPayments } from "../src/service/payments.ts";
import { clearOutbox, sentEmails } from "../src/service/notify.ts";
import type { PayRequest } from "../src/types.ts";

function setup(): void {
  seedAccounts([
    { id: "acme", name: "Acme", reviewAboveCents: 500_000, blocked: false },
    { id: "zed", name: "Zed", reviewAboveCents: 500_000, blocked: false },
  ]);
  resetPayments();
  resetGateway();
  resetLedger();
  clearOutbox();
}

const order = (key: string, accountId = "acme", amountCents = 2_500): PayRequest => ({
  accountId,
  idempotencyKey: key,
  amountCents,
  currency: "USD",
});

test("a payment charges the card once and records it", async () => {
  setup();
  const receipt = await pay(order("order-0001"));
  assert.equal(chargeCount(), 1);
  assert.equal(balance("acme", "USD"), 2_500);
  assert.equal(receipt.amountCents, 2_500);
});

test("sending the same payment again later returns the first receipt", async () => {
  setup();
  const first = await pay(order("order-0002"));
  const second = await pay(order("order-0002"));
  assert.equal(second.id, first.id);
  assert.equal(chargeCount(), 1);
  assert.equal(sentEmails().length, 1);
});

test("two requests in flight at once make one charge and one receipt", async () => {
  setup();
  const [a, b] = await Promise.all([pay(order("order-0003")), pay(order("order-0003"))]);
  assert.equal(chargeCount(), 1);
  assert.equal(b.id, a.id);
  assert.equal(entryCount(), 1);
  assert.equal(balance("acme", "USD"), 2_500);
  assert.equal(sentEmails().length, 1);
});

test("a button mashed five times still charges once", async () => {
  setup();
  const receipts = await Promise.all([1, 2, 3, 4, 5].map(() => pay(order("order-0008", "acme", 9_900))));
  assert.equal(new Set(receipts.map((r) => r.id)).size, 1);
  assert.equal(chargeCount(), 1);
  assert.equal(balance("acme", "USD"), 9_900);
});

test("different references are different payments", async () => {
  setup();
  await Promise.all([pay(order("order-0004")), pay(order("order-0005"))]);
  assert.equal(chargeCount(), 2);
  assert.equal(balance("acme", "USD"), 5_000);
});

test("the same reference on two accounts is two payments", async () => {
  setup();
  await Promise.all([pay(order("order-0006", "acme")), pay(order("order-0006", "zed"))]);
  assert.equal(chargeCount(), 2);
});

test("a declined payment can be retried with the same reference", async () => {
  setup();
  declineNext("order-0007");
  await assert.rejects(() => pay(order("order-0007")), /declined/);
  const receipt = await pay(order("order-0007"));
  assert.equal(chargeCount(), 1);
  assert.equal(receipt.amountCents, 2_500);
  assert.equal(entryCount(), 1);
});
