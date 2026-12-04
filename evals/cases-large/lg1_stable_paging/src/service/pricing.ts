import type { Order, Product } from "../types.ts";
import { applyPercent, sumCents, withTax } from "../util/money.ts";
import { isWholesale } from "../model/customer.ts";
import type { Customer } from "../types.ts";

const TAX_PERCENT = 8.25;
const WHOLESALE_DISCOUNT = 12;
const RETAIL_THRESHOLD_CENTS = 15_000;
const RETAIL_DISCOUNT = 5;

export type Pricing = {
  subtotalCents: number;
  discountCents: number;
  taxCents: number;
  totalCents: number;
};

export function discountPercentFor(customer: Customer, subtotalCents: number): number {
  if (isWholesale(customer)) return WHOLESALE_DISCOUNT;
  if (subtotalCents >= RETAIL_THRESHOLD_CENTS) return RETAIL_DISCOUNT;
  return 0;
}

export function priceOrder(order: Order, customer: Customer): Pricing {
  const subtotalCents = sumCents(order.lines.map((line) => line.quantity * line.unitPriceCents));
  const percent = discountPercentFor(customer, subtotalCents);
  const discounted = applyPercent(subtotalCents, percent);
  const taxCents = withTax(discounted, TAX_PERCENT) - discounted;
  return {
    subtotalCents,
    discountCents: subtotalCents - discounted,
    taxCents,
    totalCents: discounted + taxCents,
  };
}

export function unitPriceFor(product: Product, customer: Customer): number {
  return isWholesale(customer) ? applyPercent(product.priceCents, WHOLESALE_DISCOUNT) : product.priceCents;
}

export function priceLine(product: Product, quantity: number, customer: Customer): number {
  return unitPriceFor(product, customer) * quantity;
}
