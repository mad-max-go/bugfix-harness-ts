import type { Env, Patch } from "../types.ts";

/** Saved overrides, exactly as the admin screens stored them. */
const org = new Map<string, Patch>();
const user = new Map<string, Patch>();
const env = new Map<Env, Patch>();

export function clearOverrides(): void {
  org.clear();
  user.clear();
  env.clear();
}

export function setOrgOverride(orgId: string, patch: Patch): void {
  org.set(orgId, patch);
}

export function setUserOverride(userId: string, patch: Patch): void {
  user.set(userId, patch);
}

export function setEnvOverride(name: Env, patch: Patch): void {
  env.set(name, patch);
}

export function orgOverride(orgId: string): Patch | undefined {
  return org.get(orgId);
}

export function userOverride(userId: string): Patch | undefined {
  return user.get(userId);
}

export function envOverride(name: Env): Patch | undefined {
  return env.get(name);
}

export function overrideCount(): number {
  return org.size + user.size + env.size;
}
