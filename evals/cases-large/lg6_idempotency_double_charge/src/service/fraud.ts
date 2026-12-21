import type { PayRequest } from "../types.ts";
import { PaymentError } from "../model/payment.ts";
import { getAccount } from "./accounts.ts";

export type Risk = "ok" | "review" | "block";

export function assess(req: PayRequest): Risk {
  const account = getAccount(req.accountId);
  if (account.blocked) return "block";
  if (req.amountCents > account.reviewAboveCents) return "review";
  return "ok";
}

/** Throws when the payment may not go ahead. */
export function enforce(req: PayRequest): void {
  const risk = assess(req);
  if (risk === "block") throw new PaymentError("blocked", "account is blocked");
  if (risk === "review") throw new PaymentError("review", "payment needs manual review");
}
