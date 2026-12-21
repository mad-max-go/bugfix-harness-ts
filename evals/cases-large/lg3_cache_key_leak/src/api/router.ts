import { contextFrom, AuthError, type Headers } from "./context.ts";
import { dashboard } from "../service/dashboard.ts";
import { listInvoices } from "../service/invoices.ts";
import { exportInvoicesCsv } from "../service/exports.ts";
import { record } from "../service/audit.ts";
import { parseQuery } from "../util/query.ts";

export type Request = { path: string; search?: string; headers: Headers };
export type Response = { status: number; body: string; type: string };

export function handle(req: Request): Response {
  let ctx;
  try {
    ctx = contextFrom(req.headers);
  } catch (error) {
    if (error instanceof AuthError) return { status: 401, body: error.message, type: "text/plain" };
    throw error;
  }
  const params = parseQuery(req.search ?? "");
  record(ctx, req.path);
  if (req.path === "/dashboard") {
    return { status: 200, body: JSON.stringify(dashboard(ctx, params)), type: "application/json" };
  }
  if (req.path === "/invoices") {
    return { status: 200, body: JSON.stringify(listInvoices(ctx, params)), type: "application/json" };
  }
  if (req.path === "/invoices.csv") {
    const month = String(params.month ?? "");
    return { status: 200, body: exportInvoicesCsv(ctx, month), type: "text/csv" };
  }
  return { status: 404, body: "not found", type: "text/plain" };
}
