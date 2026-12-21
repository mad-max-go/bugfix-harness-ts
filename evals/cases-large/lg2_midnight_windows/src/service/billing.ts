import { getAccount } from "./accounts.ts";
import { monthTotal } from "./usage.ts";
import { overageUnits, planFor } from "../model/plan.ts";
import { sumCents } from "../util/money.ts";

export type InvoiceLine = { label: string; cents: number };

export type Invoice = {
  accountId: string;
  month: string;
  units: number;
  lines: InvoiceLine[];
  totalCents: number;
};

/** Build the invoice for one account and one "YYYY-MM" month. */
export function invoiceFor(accountId: string, month: string): Invoice {
  const account = getAccount(accountId);
  const plan = planFor(account.planId);
  const units = monthTotal(accountId, month);
  const extra = overageUnits(plan, units);
  const lines: InvoiceLine[] = [{ label: `${plan.name} plan`, cents: plan.monthlyCents }];
  if (extra > 0) {
    lines.push({ label: `${extra} extra units`, cents: extra * plan.overageCentsPerUnit });
  }
  return { accountId, month, units, lines, totalCents: sumCents(lines.map((l) => l.cents)) };
}

export function invoiceAll(accountIds: string[], month: string): Invoice[] {
  return accountIds.map((id) => invoiceFor(id, month));
}

export function revenueFor(invoices: Invoice[]): number {
  return sumCents(invoices.map((invoice) => invoice.totalCents));
}
