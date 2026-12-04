const ROUNDING = 0.5;

export function formatCents(cents: number): string {
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(cents);
  const dollars = Math.floor(abs / 100);
  const rest = abs % 100;
  return `${sign}$${dollars}.${String(rest).padStart(2, "0")}`;
}

export function parseCents(input: string): number {
  const clean = input.replace(/[^0-9.-]/g, "");
  if (!/^-?\d+(\.\d{1,2})?$/.test(clean)) throw new Error(`not an amount: ${input}`);
  return Math.round(Number(clean) * 100);
}

export function applyPercent(cents: number, percent: number): number {
  return Math.round(cents * (1 - percent / 100));
}

export function sumCents(values: number[]): number {
  return values.reduce((total, value) => total + value, 0);
}

export function averageCents(values: number[]): number {
  if (values.length === 0) return 0;
  return Math.round(sumCents(values) / values.length);
}

export function withTax(cents: number, ratePercent: number): number {
  const raw = cents * (1 + ratePercent / 100);
  // Round half away from zero, which is what the receipts expect.
  return raw >= 0 ? Math.floor(raw + ROUNDING) : Math.ceil(raw - ROUNDING);
}
