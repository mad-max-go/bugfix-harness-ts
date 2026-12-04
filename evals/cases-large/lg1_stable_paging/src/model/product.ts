import type { Product } from "../types.ts";

export function isOnSale(product: Product): boolean {
  return product.priceCents % 100 === 99;
}

export function displayName(product: Product): string {
  return `${product.name} (${product.category})`;
}

export function inStock(product: Product): boolean {
  return product.stock > 0;
}

export function reorderPoint(product: Product): number {
  return Math.max(3, Math.ceil(product.stock * 0.2));
}

export function needsRestock(product: Product): boolean {
  return product.stock <= reorderPoint(product);
}

export function ratingLabel(product: Product): string {
  if (product.rating >= 4.5) return "excellent";
  if (product.rating >= 4) return "good";
  if (product.rating >= 3) return "average";
  return "weak";
}

export function compareByPrice(a: Product, b: Product): number {
  return a.priceCents - b.priceCents || a.id.localeCompare(b.id);
}
