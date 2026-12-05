import type { Account, PlanId } from "../types.ts";

const PLAN_IDS: readonly PlanId[] = ["free", "team", "scale"];

export function isPlanId(value: string): value is PlanId {
  return (PLAN_IDS as readonly string[]).includes(value);
}

export function makeAccount(input: {
  id: string;
  name: string;
  planId?: string;
  utcOffsetMinutes?: number;
}): Account {
  const planId = input.planId ?? "free";
  if (!isPlanId(planId)) throw new Error(`unknown plan: ${planId}`);
  const offset = input.utcOffsetMinutes ?? 0;
  if (!Number.isInteger(offset) || Math.abs(offset) > 14 * 60) {
    throw new Error(`bad utc offset: ${offset}`);
  }
  return { id: input.id, name: input.name.trim(), planId, utcOffsetMinutes: offset };
}

export function describeOffset(account: Account): string {
  const minutes = account.utcOffsetMinutes;
  const sign = minutes < 0 ? "-" : "+";
  const abs = Math.abs(minutes);
  const hh = String(Math.floor(abs / 60)).padStart(2, "0");
  const mm = String(abs % 60).padStart(2, "0");
  return `UTC${sign}${hh}:${mm}`;
}
