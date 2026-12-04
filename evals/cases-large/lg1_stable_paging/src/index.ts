import type { Customer, Order, Product } from "./types.ts";
import { formatCents } from "./util/money.ts";
import { bestSellers, seed, listProducts } from "./service/catalog.ts";
import { seedOrders, revenueCents, unitsSold } from "./service/orders.ts";
import { seedCustomers, directory } from "./service/customers.ts";

const PRODUCTS: Product[] = [
  { id: "p1", name: "Desk Lamp", category: "light", priceCents: 1999, stock: 4, rating: 4.5 },
  { id: "p2", name: "Task Chair", category: "chair", priceCents: 12999, stock: 2, rating: 4.5 },
  { id: "p3", name: "Oak Shelf", category: "storage", priceCents: 8900, stock: 7, rating: 3.9 },
  { id: "p4", name: "Standing Desk", category: "desk", priceCents: 34999, stock: 1, rating: 4.5 },
  { id: "p5", name: "Notebook", category: "desk", priceCents: 435, stock: 50, rating: 4.1 },
  { id: "p6", name: "Monitor Arm", category: "desk", priceCents: 7400, stock: 0, rating: 4.5 },
];

const CUSTOMERS: Customer[] = [
  { id: "c1", name: "Asha Rao", email: "asha@example.com", segment: "retail", createdAt: "2025-01-04T10:00:00Z" },
  { id: "c2", name: "Office Co", email: "ops@office.example", segment: "wholesale", createdAt: "2024-11-20T09:30:00Z" },
];

const ORDERS: Order[] = [
  {
    id: "o1",
    customerId: "c1",
    placedAt: "2025-03-01T12:00:00Z",
    status: "shipped",
    lines: [{ productId: "p4", quantity: 1, unitPriceCents: 34999 }],
  },
  {
    id: "o2",
    customerId: "c2",
    placedAt: "2025-03-02T15:45:00Z",
    status: "open",
    lines: [
      { productId: "p1", quantity: 6, unitPriceCents: 1999 },
      { productId: "p5", quantity: 20, unitPriceCents: 435 },
    ],
  },
];

export function boot(): void {
  seed(PRODUCTS);
  seedCustomers(CUSTOMERS);
  seedOrders(ORDERS);
}

/** What the home page renders. */
export function homePage(): string[] {
  boot();
  const top = bestSellers(1, 3).items.map((product) => product.name);
  const revenue = formatCents(revenueCents());
  return [
    `products: ${listProducts().length}`,
    `customers: ${directory().length}`,
    `units sold: ${unitsSold()}`,
    `revenue: ${revenue}`,
    `best sellers: ${top.join(", ")}`,
  ];
}

if (import.meta.url === `file://${process.argv[1]}`) {
  for (const line of homePage()) console.log(line);
}
