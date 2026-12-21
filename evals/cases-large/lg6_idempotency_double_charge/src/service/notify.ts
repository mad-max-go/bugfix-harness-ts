import type { Receipt } from "../types.ts";
import { receiptLine } from "../model/receipt.ts";

const outbox: string[] = [];

export function clearOutbox(): void {
  outbox.length = 0;
}

export function sendReceiptEmail(receipt: Receipt): void {
  outbox.push(`to ${receipt.accountId}: your receipt ${receiptLine(receipt)}`);
}

export function sentEmails(): string[] {
  return [...outbox];
}
