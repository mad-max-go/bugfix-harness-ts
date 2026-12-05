import type { Tenant } from "../types.ts";

export function makeTenant(input: { id: string; name: string; plan?: Tenant["plan"] }): Tenant {
  if (!/^[a-z][a-z0-9-]*$/.test(input.id)) throw new Error(`bad tenant id: ${input.id}`);
  return { id: input.id, name: input.name.trim(), plan: input.plan ?? "starter" };
}

export function canExport(tenant: Tenant): boolean {
  return tenant.plan === "business";
}

export function displayName(tenant: Tenant): string {
  return `${tenant.name} (${tenant.id})`;
}
