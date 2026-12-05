import type { Currency, LedgerEntry } from "../types.ts";

const entries: LedgerEntry[] = [];

export function resetLedger(): void {
  entries.length = 0;
}

export function addEntry(entry: LedgerEntry): void {
  entries.push(entry);
}

export function entriesFor(accountId: string): LedgerEntry[] {
  return entries.filter((e) => e.accountId === accountId);
}

/** Money in minus money out for one account and currency. */
export function balance(accountId: string, currency: Currency): number {
  let total = 0;
  for (const entry of entriesFor(accountId)) {
    if (entry.currency !== currency) continue;
    total += entry.kind === "payment" ? entry.amountCents : -entry.amountCents;
  }
  return total;
}

export function entryCount(): number {
  return entries.length;
}
