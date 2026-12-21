import { seedAccounts } from "./service/accounts.ts";
import { resetPayments } from "./service/payments.ts";
import { resetGateway } from "./service/gateway.ts";
import { resetLedger } from "./service/ledger.ts";
import { clearOutbox } from "./service/notify.ts";
import { postPay, getBalance } from "./api/handlers.ts";
import { formatCents } from "./util/money.ts";

export function boot(): void {
  seedAccounts([
    { id: "acme", name: "Acme Ltd", reviewAboveCents: 500_000, blocked: false },
    { id: "mallory", name: "Mallory", reviewAboveCents: 10_000, blocked: true },
  ]);
  resetPayments();
  resetGateway();
  resetLedger();
  clearOutbox();
}

export async function demo(): Promise<string[]> {
  boot();
  const first = await postPay({ accountId: "acme", idempotencyKey: "order-1001", amountCents: 12_900 });
  const again = await postPay({ accountId: "acme", idempotencyKey: "order-1001", amountCents: 12_900 });
  const balance = getBalance("acme").body as { USD: number };
  return [`first: ${first.status}`, `again: ${again.status}`, `balance: ${formatCents(balance.USD)}`];
}

if (import.meta.url === `file://${process.argv[1]}`) {
  for (const line of await demo()) console.log(line);
}
