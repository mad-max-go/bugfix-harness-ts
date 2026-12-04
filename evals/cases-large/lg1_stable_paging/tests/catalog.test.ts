import { test } from "node:test";
import assert from "node:assert/strict";
import type { Product } from "../src/types.ts";
import { bestSellers, seed } from "../src/service/catalog.ts";

const PRODUCTS: Product[] = [
  { id: "p1", name: "Desk Lamp", category: "light", priceCents: 1999, stock: 4, rating: 4.5 },
  { id: "p2", name: "Task Chair", category: "chair", priceCents: 12999, stock: 2, rating: 4.5 },
  { id: "p3", name: "Oak Shelf", category: "storage", priceCents: 8900, stock: 7, rating: 3.9 },
  { id: "p4", name: "Standing Desk", category: "desk", priceCents: 34999, stock: 1, rating: 4.5 },
  { id: "p5", name: "Notebook", category: "desk", priceCents: 435, stock: 50, rating: 4.1 },
  { id: "p6", name: "Monitor Arm", category: "desk", priceCents: 7400, stock: 0, rating: 4.5 },
];

test("best sellers are ordered by score, then by id", () => {
  seed(PRODUCTS);
  const page = bestSellers(1, 3);
  assert.deepEqual(
    page.items.map((product) => product.id),
    ["p4", "p2", "p6"],
  );
});

test("the same catalog paginates the same way whatever the seed order", () => {
  seed(PRODUCTS);
  const first = bestSellers(1, 2).items.map((product) => product.id);
  seed([...PRODUCTS].reverse());
  const second = bestSellers(1, 2).items.map((product) => product.id);
  assert.deepEqual(first, second);
});

test("page two continues where page one stopped", () => {
  seed(PRODUCTS);
  const one = bestSellers(1, 3).items.map((product) => product.id);
  const two = bestSellers(2, 3).items.map((product) => product.id);
  assert.equal(new Set([...one, ...two]).size, 6);
  assert.deepEqual([...one, ...two], ["p4", "p2", "p6", "p1", "p5", "p3"]);
});
