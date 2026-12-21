import type { Account } from "../types.ts";

const accounts = new Map<string, Account>();

export function seedAccounts(list: Account[]): void {
  accounts.clear();
  for (const account of list) accounts.set(account.id, { ...account });
}

export function getAccount(id: string): Account {
  const account = accounts.get(id);
  if (!account) throw new Error(`no such account: ${id}`);
  return account;
}

export function blockAccount(id: string): void {
  getAccount(id).blocked = true;
}

export function listAccounts(): Account[] {
  return [...accounts.values()].sort((a, b) => a.id.localeCompare(b.id));
}
