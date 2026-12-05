import type { Ctx } from "../types.ts";
import { now } from "../util/clock.ts";

export type AuditEntry = { at: number; tenantId: string; userId: string; action: string };

const log: AuditEntry[] = [];

export function record(ctx: Ctx, action: string): void {
  log.push({ at: now(), tenantId: ctx.tenantId, userId: ctx.userId, action });
}

export function entriesFor(ctx: Ctx): AuditEntry[] {
  return log.filter((entry) => entry.tenantId === ctx.tenantId);
}

export function clearAudit(): void {
  log.length = 0;
}
