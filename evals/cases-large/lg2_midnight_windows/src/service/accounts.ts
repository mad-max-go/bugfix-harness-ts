import type { Account } from "../types.ts";
import { makeAccount } from "../model/account.ts";

const accounts = new Map<string, Account>();

export function seedAccounts(list: Parameters<typeof makeAccount>[0][]): void {
  accounts.clear();
  for (const input of list) {
    const account = makeAccount(input);
    accounts.set(account.id, account);
  }
}

export function getAccount(id: string): Account {
  const account = accounts.get(id);
  if (!account) throw new Error(`no such account: ${id}`);
  return account;
}

export function listAccounts(): Account[] {
  return [...accounts.values()].sort((a, b) => a.id.localeCompare(b.id));
}

export function setOffset(id: string, utcOffsetMinutes: number): Account {
  const current = getAccount(id);
  const updated = makeAccount({ ...current, utcOffsetMinutes });
  accounts.set(id, updated);
  return updated;
}

export function changePlan(id: string, planId: string): Account {
  const current = getAccount(id);
  const updated = makeAccount({ ...current, planId });
  accounts.set(id, updated);
  return updated;
}
