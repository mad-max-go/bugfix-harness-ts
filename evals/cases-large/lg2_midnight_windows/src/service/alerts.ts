import { getAccount } from "./accounts.ts";
import { quotaState, type QuotaState } from "./quota.ts";
import { describeOffset } from "../model/account.ts";
import { plural } from "../util/format.ts";

export type Alert = {
  accountId: string;
  state: QuotaState;
  message: string;
};

const MESSAGES: Record<QuotaState, string> = {
  ok: "usage is within the plan",
  warning: "usage is close to the plan allowance",
  exceeded: "usage is over the plan allowance",
};

export function alertFor(accountId: string, now: number): Alert | null {
  const state = quotaState(accountId, now);
  if (state === "ok") return null;
  const account = getAccount(accountId);
  return {
    accountId,
    state,
    message: `${account.name} (${describeOffset(account)}): ${MESSAGES[state]}`,
  };
}

export function alertsFor(accountIds: string[], now: number): Alert[] {
  const out: Alert[] = [];
  for (const id of accountIds) {
    const alert = alertFor(id, now);
    if (alert) out.push(alert);
  }
  return out;
}

export function summarize(alerts: Alert[]): string {
  if (alerts.length === 0) return "no alerts";
  const exceeded = alerts.filter((a) => a.state === "exceeded").length;
  return `${plural(alerts.length, "alert")}, ${exceeded} over the allowance`;
}
