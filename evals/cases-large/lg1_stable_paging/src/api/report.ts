import type { Order } from "../types.ts";
import { averageCents, formatCents } from "../util/money.ts";
import { listOrders, productsInOrders, revenueCents, unitsSold } from "../service/orders.ts";
import { lowStock } from "../service/inventory.ts";
import { bestSellers } from "../service/catalog.ts";

export type DailyReport = {
  orders: number;
  revenue: string;
  averageOrder: string;
  units: number;
  lowStock: number;
};

export function dailyReport(orders: Order[] = listOrders()): DailyReport {
  const live = orders.filter((order) => order.status !== "cancelled");
  return {
    orders: live.length,
    revenue: formatCents(revenueCents(orders)),
    averageOrder: formatCents(averageCents(live.map((order) => revenueCents([order])))),
    units: unitsSold(),
    lowStock: lowStock().length,
  };
}

/** The sidebar widget: first page of best sellers, plus a product count. */
export function sidebar(): { top: string[]; products: number } {
  const page = bestSellers(1, 5);
  return {
    top: page.items.map((product) => product.name),
    products: page.total,
  };
}

export function productsTouchedBy(orders: Order[]): number {
  return productsInOrders(orders).length;
}
