/**
 * The eval suites. Each suite is a folder of cases; each case is a small repo
 * with an issue.md and failing tests.
 *
 *   toy  – five tiny single-file bugs (evals/cases)
 *   hard – multi-file bugs, vague reports, and a vendored real library
 *          (evals/cases-hard)
 *
 * Reference fixes (the known-good patch for each hard case) live in
 * evals/references/<suite>/<case>/, OUTSIDE the case folder. The sandbox only
 * ever copies the case folder, so a model can never see a reference fix.
 */

import path from "node:path";
import { fileURLToPath } from "node:url";

const thisFile = fileURLToPath(import.meta.url);
export const EVALS_DIR = path.dirname(thisFile);

export type SuiteName = "toy" | "hard" | "large";

export type Suite = {
  name: SuiteName;
  casesDir: string;
  /** Where reference fixes live (not the toy suite). */
  referencesDir: string | null;
  /** Default max model rounds for the harness on this suite. */
  maxSteps: number;
  /**
   * Character cap for the one-shot context on this suite. Undefined means the
   * runner's default (60,000). The `large` suite sets a smaller cap so a
   * committed fixture can stand in for a repo several times bigger than it.
   */
  bareContextCap?: number;
  description: string;
};

export const SUITES: Record<SuiteName, Suite> = {
  toy: {
    name: "toy",
    casesDir: path.join(EVALS_DIR, "cases"),
    referencesDir: null,
    maxSteps: 15,
    description: "five tiny single-file bugs",
  },
  hard: {
    name: "hard",
    casesDir: path.join(EVALS_DIR, "cases-hard"),
    referencesDir: path.join(EVALS_DIR, "references", "hard"),
    maxSteps: 25,
    description: "multi-file bugs, vague reports, and a vendored real library",
  },
  large: {
    name: "large",
    casesDir: path.join(EVALS_DIR, "cases-large"),
    referencesDir: path.join(EVALS_DIR, "references", "large"),
    // 40 rounds, not 25. A repo this size can spend several steps following
    // a failing test into a helper, and still need one wrong edit plus a retry.
    // The one-shot arms do not use this limit; they use bareContextCap.
    maxSteps: 40,
    // The case is ~30k chars. A 12k cap emulates a repo ~2.5x larger than the
    // fixture: paste-all has to drop files, so the arms stop being equivalent.
    bareContextCap: 12_000,
    description: "repos too large for the paste-all context window",
  },
};

export function isSuiteName(value: string): value is SuiteName {
  return value === "toy" || value === "hard" || value === "large";
}
