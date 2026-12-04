import type { Order, OrderLine } from "../types.ts";
import { sumCents } from "../util/money.ts";

export function lineTotal(line: OrderLine): number {
  return line.quantity * line.unitPriceCents;
}

export function orderSubtotal(order: Order): number {
  return sumCents(order.lines.map(lineTotal));
}

export function orderItemCount(order: Order): number {
  return order.lines.reduce((total, line) => total + line.quantity, 0);
}

export function isOpen(order: Order): boolean {
  return order.status === "open";
}

export function placedOn(order: Order): string {
  return order.placedAt.slice(0, 10);
}

export function addLine(order: Order, line: OrderLine): Order {
  return { ...order, lines: [...order.lines, line] };
}

export function withoutProduct(order: Order, productId: string): Order {
  return { ...order, lines: order.lines.filter((line) => line.productId !== productId) };
}

export function describe(order: Order): string {
  if (order.lines.length === 0) return `${order.id}: empty`;
  const count = orderItemCount(order);
  return `${order.id}: ${count} item(s), ${orderSubtotal(order)} cents, ${order.status}`;
}
