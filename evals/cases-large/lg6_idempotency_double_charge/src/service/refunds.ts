import type { Receipt } from "../types.ts";
import { refundCharge } from "./gateway.ts";
import { addEntry, entriesFor } from "./ledger.ts";
import { PaymentError } from "../model/payment.ts";

/** How much of a receipt has already been refunded. */
export function refundedSoFar(receipt: Receipt): number {
  return entriesFor(receipt.accountId)
    .filter((e) => e.kind === "refund" && e.receiptId === receipt.id)
    .reduce((sum, e) => sum + e.amountCents, 0);
}

export async function refund(receipt: Receipt, amountCents: number): Promise<number> {
  if (!Number.isInteger(amountCents) || amountCents <= 0) {
    throw new PaymentError("bad_amount", "refund must be a positive whole number of cents");
  }
  const remaining = receipt.amountCents - refundedSoFar(receipt);
  if (amountCents > remaining) throw new PaymentError("too_much", "refund is more than was paid");
  await refundCharge(receipt.chargeId);
  addEntry({
    receiptId: receipt.id,
    accountId: receipt.accountId,
    amountCents,
    currency: receipt.currency,
    kind: "refund",
  });
  return remaining - amountCents;
}
