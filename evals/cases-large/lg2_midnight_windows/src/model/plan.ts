import type { Plan, PlanId } from "../types.ts";

export const PLANS: Record<PlanId, Plan> = {
  free: { id: "free", name: "Free", includedUnits: 1_000, overageCentsPerUnit: 0, monthlyCents: 0 },
  team: { id: "team", name: "Team", includedUnits: 50_000, overageCentsPerUnit: 2, monthlyCents: 4_900 },
  scale: { id: "scale", name: "Scale", includedUnits: 500_000, overageCentsPerUnit: 1, monthlyCents: 39_900 },
};

export function planFor(id: PlanId): Plan {
  return PLANS[id];
}

/** Units above the plan allowance, never negative. */
export function overageUnits(plan: Plan, used: number): number {
  return Math.max(0, used - plan.includedUnits);
}

export function planRank(id: PlanId): number {
  return id === "free" ? 0 : id === "team" ? 1 : 2;
}

export function nextPlan(id: PlanId): PlanId | null {
  if (id === "free") return "team";
  if (id === "team") return "scale";
  return null;
}
