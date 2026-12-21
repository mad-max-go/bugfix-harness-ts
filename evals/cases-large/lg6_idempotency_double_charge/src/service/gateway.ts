import type { GatewayCharge } from "../types.ts";
import { nextId } from "../util/ids.ts";
import { tick } from "../util/clock.ts";

/**
 * A fake card processor. Every call takes a moment, like a real network
 * round trip, and every call that goes through is a real charge.
 */
const charges: Array<GatewayCharge & { chargeId: string }> = [];
const declines = new Set<string>();

export function resetGateway(): void {
  charges.length = 0;
  declines.clear();
}

/** Make the next charge with this reference fail once. */
export function declineNext(reference: string): void {
  declines.add(reference);
}

export function chargeCount(): number {
  return charges.length;
}

export function chargesFor(accountId: string): Array<GatewayCharge & { chargeId: string }> {
  return charges.filter((c) => c.accountId === accountId);
}

export async function charge(request: GatewayCharge): Promise<{ chargeId: string }> {
  await tick();
  if (declines.delete(request.reference)) throw new Error("card declined");
  const chargeId = nextId("ch");
  charges.push({ ...request, chargeId });
  return { chargeId };
}

export async function refundCharge(chargeId: string): Promise<void> {
  await tick();
  if (!charges.some((c) => c.chargeId === chargeId)) throw new Error("unknown charge");
}
