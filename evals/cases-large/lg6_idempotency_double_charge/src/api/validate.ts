import type { PayRequest } from "../types.ts";
import { isCurrency } from "../model/payment.ts";

export function parsePayRequest(body: unknown): PayRequest {
  if (body === null || typeof body !== "object") throw new Error("body must be an object");
  const b = body as Record<string, unknown>;
  const currency = String(b.currency ?? "USD");
  if (!isCurrency(currency)) throw new Error(`unsupported currency ${currency}`);
  return {
    accountId: String(b.accountId ?? ""),
    idempotencyKey: String(b.idempotencyKey ?? ""),
    amountCents: Number(b.amountCents),
    currency,
    description: typeof b.description === "string" ? b.description : undefined,
  };
}
