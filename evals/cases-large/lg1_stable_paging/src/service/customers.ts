import type { Customer, Order } from "../types.ts";
import { accountAgeDays, segmentLabel } from "../model/customer.ts";
import { ordersForCustomer } from "./orders.ts";

const customers = new Map<string, Customer>();

export function seedCustomers(list: Customer[]): void {
  customers.clear();
  for (const customer of list) customers.set(customer.id, customer);
}

export function listCustomers(): Customer[] {
  return [...customers.values()];
}

export function customerById(id: string): Customer | undefined {
  return customers.get(id);
}

export type CustomerSummary = {
  id: string;
  name: string;
  segment: string;
  ageDays: number;
  orders: number;
  active: boolean;
};

export function summarise(customer: Customer, now: Date = new Date()): CustomerSummary {
  const orders: Order[] = ordersForCustomer(customer.id);
  return {
    id: customer.id,
    name: customer.name,
    segment: segmentLabel(customer),
    ageDays: accountAgeDays(customer, now),
    orders: orders.length,
    active: orders.some((order) => order.status === "open"),
  };
}

export function directory(): CustomerSummary[] {
  return listCustomers()
    .map((customer) => summarise(customer))
    .sort((a, b) => a.id.localeCompare(b.id));
}
