import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { collectSourceFiles, selectBareContext } from "../src/bare.ts";
import { selectGrepContext } from "../src/retrieval.ts";
import { SUITES } from "../evals/suites.ts";

/**
 * The large suite is only a useful test of the loop if the one-shot arms
 * cannot see the file that holds the bug. This locks that in for lg1: both
 * the paste-all cap and the keyword search leave src/util/sort.ts out.
 */
describe("large suite context", () => {
  it("omits the root-cause file from both one-shot arms", () => {
    const caseDir = path.join(SUITES.large.casesDir, "lg1_stable_paging");
    const files = collectSourceFiles(caseDir);
    const issue = readFileSync(path.join(caseDir, "issue.md"), "utf8");
    const cap = SUITES.large.bareContextCap ?? 12_000;
    const bare = selectBareContext(files, cap);
    const grep = selectGrepContext(files, issue, cap);
    expect(bare.included["src/util/sort.ts"]).toBeUndefined();
    expect(grep.included["src/util/sort.ts"]).toBeUndefined();
    expect(bare.omitted.map((entry) => entry.path)).toContain("src/util/sort.ts");
    expect(grep.omitted.map((entry) => entry.path)).toContain("src/util/sort.ts");
    // The loop still has something to follow: the paging code and the tests
    // that name the expected order are visible to at least one one-shot arm.
    expect(bare.included["src/api/paginate.ts"]).toBeDefined();
    expect(grep.included["src/service/catalog.ts"]).toBeDefined();
  });
});
