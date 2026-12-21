import type { Tenant } from "../types.ts";
import { makeTenant } from "../model/tenant.ts";

const tenants = new Map<string, Tenant>();

export function seedTenants(list: Parameters<typeof makeTenant>[0][]): void {
  tenants.clear();
  for (const input of list) {
    const tenant = makeTenant(input);
    tenants.set(tenant.id, tenant);
  }
}

export function getTenant(id: string): Tenant {
  const tenant = tenants.get(id);
  if (!tenant) throw new Error(`no such tenant: ${id}`);
  return tenant;
}

export function listTenants(): Tenant[] {
  return [...tenants.values()].sort((a, b) => a.id.localeCompare(b.id));
}
