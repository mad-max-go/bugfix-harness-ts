/**
 * Prove every hard case is well-formed:
 *   - its tests FAIL on the buggy repo (with real assertion failures, not a
 *     crash from a typo or a missing import), and
 *   - its tests PASS once the reference fix is applied.
 *
 *   npx tsx evals/verify-references.ts
 */

import { readdirSync, statSync } from "node:fs";
import path from "node:path";
import { Sandbox } from "../src/sandbox.ts";
import { Tools } from "../src/tools.ts";
import { applyReference, listReferenceFiles } from "./reference.ts";
import { SUITES, type SuiteName } from "./suites.ts";

export type Verification = {
  name: string;
  failsBefore: boolean;
  failingTestsBefore: number;
  crashedBefore: boolean;
  passesAfter: boolean;
  referenceFiles: string[];
  problems: string[];
};

function countFailures(output: string): number {
  const m = output.match(/ℹ fail (\d+)/);
  return m ? Number(m[1]) : 0;
}

export async function verifySuite(suiteName: SuiteName = "hard"): Promise<Verification[]> {
  const suite = SUITES[suiteName];
  if (!suite.referencesDir) throw new Error(`suite ${suiteName} has no references`);
  const cases = readdirSync(suite.casesDir)
    .filter((n) => statSync(path.join(suite.casesDir, n)).isDirectory())
    .sort();
  const results: Verification[] = [];
  for (const name of cases) {
    const caseDir = path.join(suite.casesDir, name);
    const refDir = path.join(suite.referencesDir, name);
    const problems: string[] = [];
    const referenceFiles = listReferenceFiles(refDir);
    if (referenceFiles.length === 0) problems.push("no reference files");
    const box = new Sandbox(caseDir, { preferDocker: false });
    try {
      const tools = new Tools(box, 60);
      const before = await tools.runTests();
      const failsBefore = before.startsWith("TESTS_FAILED");
      const failingTestsBefore = countFailures(before);
      const crashedBefore = /SyntaxError|ERR_MODULE_NOT_FOUND|ERR_UNSUPPORTED|Cannot find module/.test(before);
      if (!failsBefore) problems.push("tests do not fail before the fix");
      if (failsBefore && failingTestsBefore === 0) problems.push("failed without any failing test");
      if (crashedBefore) problems.push("tests crashed (syntax/import error) instead of failing an assertion");
      applyReference(refDir, box.workdir);
      const after = await tools.runTests();
      const passesAfter = after.startsWith("TESTS_PASSED");
      if (!passesAfter) problems.push(`tests do not pass after the reference fix:\n${after.slice(0, 1500)}`);
      results.push({
        name,
        failsBefore,
        failingTestsBefore,
        crashedBefore,
        passesAfter,
        referenceFiles,
        problems,
      });
    } finally {
      box.close();
    }
  }
  return results;
}

async function main(): Promise<number> {
  let bad = 0;
  let total = 0;
  for (const suiteName of Object.keys(SUITES) as SuiteName[]) {
    if (!SUITES[suiteName].referencesDir) continue;
    console.log(`\n${suiteName} suite`);
    const results = await verifySuite(suiteName);
    total += results.length;
    for (const r of results) {
      const ok = r.problems.length === 0;
      if (!ok) bad += 1;
      console.log(
        `${ok ? "OK  " : "FAIL"} ${r.name}: before=${r.failsBefore ? `fails (${r.failingTestsBefore} tests)` : "PASSES?!"} ` +
          `after-reference=${r.passesAfter ? "passes" : "FAILS"} files=[${r.referenceFiles.join(", ")}]`,
      );
      for (const p of r.problems) console.log(`     problem: ${p}`);
    }
  }
  console.log(`\n${total - bad}/${total} cases verified`);
  return bad === 0 ? 0 : 1;
}

if (process.argv[1] && path.basename(process.argv[1]) === "verify-references.ts") {
  process.exit(await main());
}
