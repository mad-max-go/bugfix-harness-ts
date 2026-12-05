import { seedTenants } from "./service/tenants.ts";
import { seedInvoices } from "./service/store.ts";
import { handle } from "./api/router.ts";
import { clearCache, cacheStats } from "./cache/store.ts";

export function boot(): void {
  clearCache();
  seedTenants([
    { id: "acme", name: "Acme Ltd", plan: "business" },
    { id: "globex", name: "Globex", plan: "business" },
  ]);
  seedInvoices([
    { id: "i1", tenantId: "acme", number: "A-001", status: "open", region: "emea", totalCents: 12_000, issuedOn: "2025-03-02" },
    { id: "i2", tenantId: "acme", number: "A-002", status: "paid", region: "apac", totalCents: 9_500, issuedOn: "2025-03-09" },
    { id: "i3", tenantId: "globex", number: "G-001", status: "open", region: "emea", totalCents: 40_000, issuedOn: "2025-03-04" },
    { id: "i4", tenantId: "globex", number: "G-002", status: "open", region: "amer", totalCents: 700, issuedOn: "2025-03-21" },
  ]);
}

export function demo(): string[] {
  boot();
  const acme = { "x-tenant": "acme", "x-user": "u1" };
  const globex = { "x-tenant": "globex", "x-user": "u2" };
  const a = handle({ path: "/dashboard", search: "?region=emea", headers: acme });
  const g = handle({ path: "/dashboard", search: "?region=emea", headers: globex });
  return [`acme: ${a.body}`, `globex: ${g.body}`, `cache: ${JSON.stringify(cacheStats())}`];
}

if (import.meta.url === `file://${process.argv[1]}`) {
  for (const line of demo()) console.log(line);
}
