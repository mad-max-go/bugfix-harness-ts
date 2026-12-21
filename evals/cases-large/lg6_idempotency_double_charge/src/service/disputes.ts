import type { Receipt } from "../types.ts";
import { now } from "../util/clock.ts";

export type Dispute = { receiptId: string; openedAt: number; reason: string; status: "open" | "won" | "lost" };

const disputes = new Map<string, Dispute>();

export function resetDisputes(): void {
  disputes.clear();
}

export function openDispute(receipt: Receipt, reason: string): Dispute {
  const existing = disputes.get(receipt.id);
  if (existing) return existing;
  const dispute: Dispute = { receiptId: receipt.id, openedAt: now(), reason, status: "open" };
  disputes.set(receipt.id, dispute);
  return dispute;
}

export function resolveDispute(receiptId: string, won: boolean): Dispute {
  const dispute = disputes.get(receiptId);
  if (!dispute) throw new Error(`no dispute for ${receiptId}`);
  dispute.status = won ? "won" : "lost";
  return dispute;
}

export function openDisputes(): Dispute[] {
  return [...disputes.values()].filter((d) => d.status === "open");
}
