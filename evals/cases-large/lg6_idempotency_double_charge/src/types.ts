export type Currency = "USD" | "EUR" | "INR";

export type PayRequest = {
  accountId: string;
  /** Chosen by the client. The same key means "this is the same payment". */
  idempotencyKey: string;
  amountCents: number;
  currency: Currency;
  description?: string;
};

export type Receipt = {
  id: string;
  accountId: string;
  idempotencyKey: string;
  amountCents: number;
  currency: Currency;
  chargeId: string;
  createdAt: number;
};

export type GatewayCharge = {
  accountId: string;
  amountCents: number;
  currency: Currency;
  reference: string;
};

export type LedgerEntry = {
  receiptId: string;
  accountId: string;
  amountCents: number;
  currency: Currency;
  kind: "payment" | "refund";
};

export type Account = {
  id: string;
  name: string;
  /** Payments above this amount (in cents) need manual review. */
  reviewAboveCents: number;
  blocked: boolean;
};
