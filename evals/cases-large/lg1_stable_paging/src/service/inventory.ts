import type { Product } from "../types.ts";
import { needsRestock, reorderPoint } from "../model/product.ts";
import { listProducts } from "./catalog.ts";

export type StockLine = {
  productId: string;
  name: string;
  stock: number;
  reorderAt: number;
  restock: boolean;
};

export function stockReport(products: Product[] = listProducts()): StockLine[] {
  return products.map((product) => ({
    productId: product.id,
    name: product.name,
    stock: product.stock,
    reorderAt: reorderPoint(product),
    restock: needsRestock(product),
  }));
}

export function lowStock(products: Product[] = listProducts()): StockLine[] {
  return stockReport(products).filter((line) => line.restock);
}

export function totalUnits(products: Product[] = listProducts()): number {
  return products.reduce((total, product) => total + product.stock, 0);
}

export function categoryUnits(category: Product["category"]): number {
  return listProducts()
    .filter((product) => product.category === category)
    .reduce((total, product) => total + product.stock, 0);
}

/** Naive reservation: the caller is expected to re-read stock before writing. */
export function reserve(product: Product, quantity: number): boolean {
  if (quantity <= 0) return false;
  if (product.stock < quantity) return false;
  product.stock -= quantity;
  return true;
}
