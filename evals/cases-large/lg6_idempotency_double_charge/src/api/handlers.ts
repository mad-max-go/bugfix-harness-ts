import { parsePayRequest } from "./validate.ts";
import { pay } from "../service/payments.ts";
import { refund } from "../service/refunds.ts";
import { balance } from "../service/ledger.ts";
import { PaymentError } from "../model/payment.ts";
import type { Receipt } from "../types.ts";

export type Response = { status: number; body: unknown };

export async function postPay(body: unknown): Promise<Response> {
  try {
    return { status: 201, body: await pay(parsePayRequest(body)) };
  } catch (error) {
    if (error instanceof PaymentError) return { status: 422, body: { code: error.code, message: error.message } };
    if (error instanceof Error && /declined/.test(error.message)) {
      return { status: 402, body: { code: "declined", message: error.message } };
    }
    return { status: 400, body: { code: "bad_request", message: String((error as Error).message) } };
  }
}

export async function postRefund(receipt: Receipt, amountCents: number): Promise<Response> {
  try {
    return { status: 200, body: { remaining: await refund(receipt, amountCents) } };
  } catch (error) {
    if (error instanceof PaymentError) return { status: 422, body: { code: error.code } };
    throw error;
  }
}

export function getBalance(accountId: string): Response {
  return { status: 200, body: { USD: balance(accountId, "USD"), EUR: balance(accountId, "EUR"), INR: balance(accountId, "INR") } };
}
