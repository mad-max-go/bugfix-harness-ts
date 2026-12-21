import type { Currency } from "../types.ts";

const SYMBOLS: Record<Currency, string> = { USD: "$", EUR: "€", INR: "₹" };

/** Rough conversion rates to US cents, only used for the settlement report. */
const TO_USD: Record<Currency, number> = { USD: 1, EUR: 1.08, INR: 0.012 };

export function symbolOf(currency: Currency): string {
  return SYMBOLS[currency];
}

export function formatAmount(cents: number, currency: Currency): string {
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(cents);
  return `${sign}${SYMBOLS[currency]}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
}

export function toUsdCents(cents: number, currency: Currency): number {
  return Math.round(cents * TO_USD[currency]);
}

export const ALL_CURRENCIES: readonly Currency[] = ["USD", "EUR", "INR"];
