import type { Currency, PayRequest } from "../types.ts";
import { isValidKey } from "../util/idempotency.ts";

const CURRENCIES: readonly Currency[] = ["USD", "EUR", "INR"];

export class PaymentError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = "PaymentError";
    this.code = code;
  }
}

export function isCurrency(value: string): value is Currency {
  return (CURRENCIES as readonly string[]).includes(value);
}

/** Throws a PaymentError for the first problem found. */
export function validatePayment(req: PayRequest): void {
  if (!req.accountId) throw new PaymentError("no_account", "payment needs an account");
  if (!isValidKey(req.idempotencyKey)) {
    throw new PaymentError("bad_key", "reference must be 8-64 letters, digits, - or _");
  }
  if (!Number.isInteger(req.amountCents) || req.amountCents <= 0) {
    throw new PaymentError("bad_amount", "amount must be a positive whole number of cents");
  }
  if (!isCurrency(req.currency)) throw new PaymentError("bad_currency", `unsupported currency ${req.currency}`);
}

export function describePayment(req: PayRequest): string {
  const major = (req.amountCents / 100).toFixed(2);
  return `${req.currency} ${major}${req.description ? ` for ${req.description}` : ""}`;
}
