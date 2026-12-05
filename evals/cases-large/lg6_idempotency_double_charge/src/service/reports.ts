import type { Currency } from "../types.ts";
import { ALL_CURRENCIES, formatAmount, toUsdCents } from "../model/currency.ts";
import { balance, entriesFor } from "./ledger.ts";
import { listAccounts } from "./accounts.ts";

export type SettlementRow = {
  accountId: string;
  payments: number;
  refunds: number;
  net: Record<Currency, number>;
};

/** One row per account: how many payments and refunds, and the net per currency. */
export function settlement(): SettlementRow[] {
  return listAccounts().map((account) => {
    const entries = entriesFor(account.id);
    const net = {} as Record<Currency, number>;
    for (const currency of ALL_CURRENCIES) net[currency] = balance(account.id, currency);
    return {
      accountId: account.id,
      payments: entries.filter((e) => e.kind === "payment").length,
      refunds: entries.filter((e) => e.kind === "refund").length,
      net,
    };
  });
}

export function totalUsdCents(rows: SettlementRow[]): number {
  let total = 0;
  for (const row of rows) {
    for (const currency of ALL_CURRENCIES) total += toUsdCents(row.net[currency], currency);
  }
  return total;
}

export function settlementLines(rows: SettlementRow[]): string[] {
  return rows.map((row) => {
    const money = ALL_CURRENCIES.filter((c) => row.net[c] !== 0)
      .map((c) => formatAmount(row.net[c], c))
      .join(" + ");
    return `${row.accountId}: ${row.payments} payments, ${row.refunds} refunds, ${money || "nothing"}`;
  });
}
