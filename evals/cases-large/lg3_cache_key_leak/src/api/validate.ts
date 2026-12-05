import type { Params } from "../types.ts";
import { isRegion, isStatus } from "../model/invoice.ts";
import { isValidMonth } from "../util/dates.ts";

export type Problem = { field: string; message: string };

/** Check the filters a screen sent. Returns every problem found. */
export function validateParams(params: Params): Problem[] {
  const problems: Problem[] = [];
  if (params.status !== undefined && params.status !== "" && !isStatus(params.status)) {
    problems.push({ field: "status", message: `unknown status ${String(params.status)}` });
  }
  if (params.region !== undefined && params.region !== "" && !isRegion(params.region)) {
    problems.push({ field: "region", message: `unknown region ${String(params.region)}` });
  }
  if (params.month !== undefined && params.month !== "" && !isValidMonth(String(params.month))) {
    problems.push({ field: "month", message: "month must look like 2025-03" });
  }
  return problems;
}

export function describeProblems(problems: Problem[]): string {
  return problems.map((p) => `${p.field}: ${p.message}`).join("; ");
}
