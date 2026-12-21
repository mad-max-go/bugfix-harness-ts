import type { Receipt } from "../types.ts";

export function receiptLine(receipt: Receipt): string {
  const major = (receipt.amountCents / 100).toFixed(2);
  return `${receipt.id} ${receipt.currency} ${major} (${receipt.chargeId})`;
}

export function sameReceipt(a: Receipt, b: Receipt): boolean {
  return a.id === b.id && a.chargeId === b.chargeId;
}

export function totalOf(receipts: Receipt[], currency: Receipt["currency"]): number {
  return receipts.filter((r) => r.currency === currency).reduce((sum, r) => sum + r.amountCents, 0);
}
