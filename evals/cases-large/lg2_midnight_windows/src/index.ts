import { seedAccounts, listAccounts } from "./service/accounts.ts";
import { clearEvents, recordEvents, eventCount } from "./service/ingest.ts";
import { invoiceFor } from "./service/billing.ts";
import { dailyTotals } from "./service/usage.ts";
import { alertsFor, summarize } from "./service/alerts.ts";
import { formatCents } from "./util/money.ts";
import { formatUnits } from "./util/format.ts";

export function boot(): void {
  seedAccounts([
    { id: "acme", name: "Acme Ltd", planId: "team", utcOffsetMinutes: 330 },
    { id: "globex", name: "Globex", planId: "scale", utcOffsetMinutes: -300 },
    { id: "hooli", name: "Hooli", planId: "free", utcOffsetMinutes: 0 },
  ]);
  clearEvents();
  recordEvents([
    { id: "e1", accountId: "acme", at: "2025-03-01T08:00:00Z", units: 1200, kind: "api" },
    { id: "e2", accountId: "acme", at: "2025-03-02T10:15:00Z", units: 800, kind: "api" },
    { id: "e3", accountId: "globex", at: "2025-03-02T03:30:00Z", units: 4100, kind: "storage" },
    { id: "e4", accountId: "hooli", at: "2025-03-03T00:00:00Z", units: 90, kind: "seat" },
  ]);
}

export function summary(): string[] {
  boot();
  const lines = [`events stored: ${eventCount()}`];
  for (const account of listAccounts()) {
    const invoice = invoiceFor(account.id, "2025-03");
    const days = dailyTotals(account.id, "2025-03-01", "2025-03-03");
    lines.push(
      `${account.name}: ${formatUnits(invoice.units)} units, ${formatCents(invoice.totalCents)}, ` +
        `${days.map((d) => d.units).join("/")}`,
    );
  }
  lines.push(summarize(alertsFor(listAccounts().map((a) => a.id), Date.UTC(2025, 2, 15))));
  return lines;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  for (const line of summary()) console.log(line);
}
