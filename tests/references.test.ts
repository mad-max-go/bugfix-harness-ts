import { existsSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { verifySuite } from "../evals/verify-references.ts";
import { SUITES, type SuiteName } from "../evals/suites.ts";

const SUITES_WITH_REFERENCES: SuiteName[] = ["hard", "large"];

describe("suite references", () => {
  for (const suiteName of SUITES_WITH_REFERENCES) {
    it(`every ${suiteName} case fails before its reference fix and passes after it`, async () => {
      const results = await verifySuite(suiteName);
      expect(results.length).toBeGreaterThanOrEqual(1);
      for (const r of results) expect(r.problems, r.name).toEqual([]);
    }, 120_000);

    it(`keeps ${suiteName} reference fixes outside the case folders`, () => {
      const suite = SUITES[suiteName];
      for (const name of readdirSync(suite.casesDir)) {
        const caseDir = path.join(suite.casesDir, name);
        expect(existsSync(path.join(suite.referencesDir!, name)), name).toBe(true);
        expect(path.relative(caseDir, path.join(suite.referencesDir!, name)).startsWith(".."), name).toBe(true);
        expect(existsSync(path.join(caseDir, "PROVENANCE.md")), name).toBe(false);
      }
    });
  }
});
