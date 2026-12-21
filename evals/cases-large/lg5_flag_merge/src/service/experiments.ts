import type { Ctx } from "../types.ts";
import { bucket100 } from "../util/hash.ts";

export type Experiment = { name: string; variants: string[] };

const EXPERIMENTS: Experiment[] = [
  { name: "onboarding", variants: ["control", "short", "video"] },
  { name: "pricing-page", variants: ["control", "annual-first"] },
];

/** The variant a user sees. Stable per user and experiment. */
export function variantFor(ctx: Ctx, experimentName: string): string {
  const experiment = EXPERIMENTS.find((e) => e.name === experimentName);
  if (!experiment) return "control";
  const slot = bucket100(`${experimentName}:${ctx.userId}`) % experiment.variants.length;
  return experiment.variants[slot]!;
}

export function allVariants(ctx: Ctx): Record<string, string> {
  const out: Record<string, string> = {};
  for (const experiment of EXPERIMENTS) out[experiment.name] = variantFor(ctx, experiment.name);
  return out;
}
