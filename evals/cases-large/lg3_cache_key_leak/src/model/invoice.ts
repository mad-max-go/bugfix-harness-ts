import type { Invoice, InvoiceStatus, Region } from "../types.ts";

const STATUSES: readonly InvoiceStatus[] = ["draft", "open", "paid", "void"];
const REGIONS: readonly Region[] = ["emea", "apac", "amer"];

export function isStatus(value: unknown): value is InvoiceStatus {
  return typeof value === "string" && (STATUSES as readonly string[]).includes(value);
}

export function isRegion(value: unknown): value is Region {
  return typeof value === "string" && (REGIONS as readonly string[]).includes(value);
}

export function makeInvoice(input: Invoice): Invoice {
  if (!isStatus(input.status)) throw new Error(`bad status: ${input.status}`);
  if (!isRegion(input.region)) throw new Error(`bad region: ${input.region}`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.issuedOn)) throw new Error(`bad date: ${input.issuedOn}`);
  return { ...input };
}

export function isOutstanding(invoice: Invoice): boolean {
  return invoice.status === "open";
}

export function monthOf(invoice: Invoice): string {
  return invoice.issuedOn.slice(0, 7);
}
