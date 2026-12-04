import { test } from "node:test";
import assert from "node:assert/strict";
import type { Customer, Order } from "../src/types.ts";
import { seed } from "../src/service/catalog.ts";
import { seedOrders, revenueCents, unitsSold, averageOrderCents } from "../src/service/orders.ts";
import { priceOrder } from "../src/service/pricing.ts";
import { dailyReport } from "../src/api/report.ts";

const CUSTOMER: Customer = {
  id: "c1",
  name: "Asha Rao",
  email: "asha@example.com",
  segment: "retail",
  createdAt: "2025-01-04T10:00:00Z",
};

const ORDERS: Order[] = [
  {
    id: "o1",
    customerId: "c1",
    placedAt: "2025-03-01T12:00:00Z",
    status: "shipped",
    lines: [{ productId: "p1", quantity: 2, unitPriceCents: 1000 }],
  },
  {
    id: "o2",
    customerId: "c1",
    placedAt: "2025-03-02T12:00:00Z",
    status: "cancelled",
    lines: [{ productId: "p1", quantity: 5, unitPriceCents: 1000 }],
  },
];

test("cancelled orders are left out of revenue and units", () => {
  seed([]);
  seedOrders(ORDERS);
  assert.equal(revenueCents(), 2000);
  assert.equal(unitsSold(), 2);
  assert.equal(averageOrderCents(), 2000);
});

test("discount then tax is applied in that order", () => {
  const pricing = priceOrder(ORDERS[0]!, CUSTOMER);
  assert.equal(pricing.subtotalCents, 2000);
  assert.equal(pricing.discountCents, 0);
  assert.equal(pricing.totalCents, 2165);
});

test("the daily report counts live orders only", () => {
  seed([]);
  seedOrders(ORDERS);
  const report = dailyReport();
  assert.equal(report.orders, 1);
  assert.equal(report.revenue, "$20.00");
  assert.equal(report.units, 2);
});
