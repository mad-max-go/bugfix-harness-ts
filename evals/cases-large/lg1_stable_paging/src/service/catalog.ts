import type { Page, Product } from "../types.ts";
import { rankedPage } from "../api/paginate.ts";

/**
 * The in-memory catalog.
 *
 * Products live in a Map that is filled from whatever order the loader handed
 * us (seed data on a cold start, a cache on a warm one, a database on a real
 * deployment). Nothing may depend on that order: the same catalog must render
 * the same pages whichever way it was built.
 */
const catalog = new Map<string, Product>();

export function seed(products: Product[]): void {
  catalog.clear();
  for (const product of products) catalog.set(product.id, product);
}

export function listProducts(): Product[] {
  return [...catalog.values()];
}

export function byId(id: string): Product | undefined {
  return catalog.get(id);
}

export function inCategory(category: Product["category"]): Product[] {
  return listProducts().filter((product) => product.category === category);
}

/**
 * Ranking score for the "best sellers" list.
 * Rating dominates; price is only a small nudge between equally rated items.
 */
export function bestSellerScore(product: Product): number {
  return Math.round(product.rating * 10) + Math.round(product.priceCents / 10_000);
}

/**
 * The best-seller feed. Ties are common (lots of products share a rating) and
 * the list is paginated, so a different order between two calls means the same
 * product can appear on two pages, or on none.
 */
export function bestSellers(page: number, perPage = 3): Page<Product> {
  return rankedPage(listProducts(), bestSellerScore, page, perPage);
}

export function cheapest(page: number, perPage = 3): Page<Product> {
  const products = [...listProducts()].sort(
    (a, b) => a.priceCents - b.priceCents || a.id.localeCompare(b.id),
  );
  const start = (page - 1) * perPage;
  return {
    items: products.slice(start, start + perPage),
    page,
    perPage,
    total: products.length,
    pages: Math.max(1, Math.ceil(products.length / perPage)),
  };
}
