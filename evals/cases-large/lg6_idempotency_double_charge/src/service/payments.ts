import type { PayRequest, Receipt } from "../types.ts";
import { validatePayment } from "../model/payment.ts";
import { enforce } from "./fraud.ts";
import { charge } from "./gateway.ts";
import { addEntry } from "./ledger.ts";
import { sendReceiptEmail } from "./notify.ts";
import { recordKey } from "../util/idempotency.ts";
import { nextId } from "../util/ids.ts";
import { now } from "../util/clock.ts";

/** Receipts already issued, by account and idempotency key. */
const issued = new Map<string, Receipt>();

export function resetPayments(): void {
  issued.clear();
}

export function receiptFor(accountId: string, key: string): Receipt | undefined {
  return issued.get(recordKey(accountId, key));
}

/**
 * Take a payment. Sending the same request again (same account, same
 * idempotency key) must never charge the customer a second time: the caller
 * gets the receipt of the first payment back instead.
 */
export async function pay(req: PayRequest): Promise<Receipt> {
  validatePayment(req);
  enforce(req);

  const key = recordKey(req.accountId, req.idempotencyKey);
  const earlier = issued.get(key);
  if (earlier) return earlier;

  const { chargeId } = await charge({
    accountId: req.accountId,
    amountCents: req.amountCents,
    currency: req.currency,
    reference: req.idempotencyKey,
  });

  const receipt: Receipt = {
    id: nextId("rc"),
    accountId: req.accountId,
    idempotencyKey: req.idempotencyKey,
    amountCents: req.amountCents,
    currency: req.currency,
    chargeId,
    createdAt: now(),
  };
  issued.set(key, receipt);
  addEntry({
    receiptId: receipt.id,
    accountId: receipt.accountId,
    amountCents: receipt.amountCents,
    currency: receipt.currency,
    kind: "payment",
  });
  sendReceiptEmail(receipt);
  return receipt;
}

/** Pay several requests one after another; stops at the first failure. */
export async function payAll(requests: PayRequest[]): Promise<Receipt[]> {
  const out: Receipt[] = [];
  for (const req of requests) out.push(await pay(req));
  return out;
}
