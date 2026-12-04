import type { Order, Product } from "../types.ts";
import { orderItemCount, orderSubtotal } from "../model/order.ts";
import { byId } from "./catalog.ts";

const orders = new Map<string, Order>();

export function seedOrders(list: Order[]): void {
  orders.clear();
  for (const order of list) orders.set(order.id, order);
}

export function listOrders(): Order[] {
  return [...orders.values()];
}

export function orderById(id: string): Order | undefined {
  return orders.get(id);
}

export function openOrders(): Order[] {
  return listOrders().filter((order) => order.status === "open");
}

export function revenueCents(ordersIn: Order[] = listOrders()): number {
  return ordersIn
    .filter((order) => order.status !== "cancelled")
    .reduce((total, order) => total + orderSubtotal(order), 0);
}

export function unitsSold(): number {
  return listOrders()
    .filter((order) => order.status !== "cancelled")
    .reduce((total, order) => total + orderItemCount(order), 0);
}

export function productIdsIn(ordersIn: Order[]): string[] {
  const seen = new Set<string>();
  for (const order of ordersIn) {
    for (const line of order.lines) seen.add(line.productId);
  }
  return [...seen].sort();
}

export function productsInOrders(ordersIn: Order[]): Product[] {
  return productIdsIn(ordersIn)
    .map((id) => byId(id))
    .filter((product): product is Product => product !== undefined);
}

export function averageOrderCents(ordersIn: Order[] = listOrders()): number {
  const live = ordersIn.filter((order) => order.status !== "cancelled");
  if (live.length === 0) return 0;
  return Math.round(revenueCents(live) / live.length);
}

export function ordersForCustomer(customerId: string): Order[] {
  return listOrders().filter((order) => order.customerId === customerId);
}
