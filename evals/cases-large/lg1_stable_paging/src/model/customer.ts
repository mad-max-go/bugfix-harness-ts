import type { Customer } from "../types.ts";
import { daysBetween } from "../util/dates.ts";

export function isWholesale(customer: Customer): boolean {
  return customer.segment === "wholesale";
}

export function accountAgeDays(customer: Customer, now: Date = new Date()): number {
  return daysBetween(new Date(customer.createdAt), now);
}

export function displayContact(customer: Customer): string {
  return `${customer.name} <${customer.email}>`;
}

export function normaliseEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function isSameCustomer(a: Customer, b: Customer): boolean {
  return normaliseEmail(a.email) === normaliseEmail(b.email);
}

export function segmentLabel(customer: Customer): string {
  return isWholesale(customer) ? "Wholesale" : "Retail";
}
