import type { Ctx } from "./types.ts";
import { clearOverrides } from "./service/overrides.ts";
import { putOrgSettings, putUserSettings, getEffective } from "./api/handlers.ts";

export function demo(): string[] {
  clearOverrides();
  putOrgSettings("acme", { flags: { betaSearch: { enabled: true } }, limits: { maxSeats: 100 } });
  putUserSettings("u1", { ui: { theme: "dark" } });
  const ctx: Ctx = { env: "prod", orgId: "acme", userId: "u1" };
  return [JSON.stringify(getEffective(ctx).body)];
}

if (import.meta.url === `file://${process.argv[1]}`) {
  for (const line of demo()) console.log(line);
}
