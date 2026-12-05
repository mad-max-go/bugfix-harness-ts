import { describe, expect, it } from "vitest";
import { briefTestResult, summarizeTestOutput } from "../src/test-summary.ts";

const FAILING = `✖ best sellers are ordered by score, then by id (1.2ms)
✔ cancelled orders are left out of revenue (0.4ms)
ℹ tests 2
ℹ suites 0
ℹ pass 1
ℹ fail 1
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 20

✖ failing tests:

test at tests/catalog.test.ts:15:1
✖ best sellers are ordered by score, then by id (1.2ms)
  AssertionError [ERR_ASSERTION]: Expected values to be strictly deep-equal:
  + actual - expected

    [
  +   'p1',
  -   'p4',
      'p2'
    ]

      at TestContext.<anonymous> (file:///tmp/tests/catalog.test.ts:18:10)
      at Test.run (node:internal/test_runner/test:1:1) {
    generatedMessage: true,
    code: 'ERR_ASSERTION'
  }
`;

describe("summarizeTestOutput", () => {
  it("leads with the failing test, its file, and the diff", () => {
    const summary = summarizeTestOutput(FAILING);
    expect(summary).toContain("1 failed, 1 passed");
    expect(summary).toContain("tests/catalog.test.ts:15:1 — best sellers are ordered by score, then by id");
    expect(summary).toContain("+   'p1'");
    expect(summary).toContain("-   'p4'");
    expect(summary).not.toContain("node:internal/test_runner");
    expect(summary).toContain("Do not edit the tests");
  });

  it("says when everything passed", () => {
    const summary = summarizeTestOutput("✔ adds two numbers (0.5ms)\nℹ tests 1\nℹ pass 1\nℹ fail 0\n");
    expect(summary).toContain("0 failed, 1 passed");
    expect(summary).toContain("All tests passed.");
  });

  it("falls back to the first lines when the log is not from the spec reporter", () => {
    const summary = summarizeTestOutput("boom\nnot a test report\n");
    expect(summary).toContain("boom");
  });

  it("briefTestResult drops the full log that follows the summary", () => {
    const result = "TESTS_FAILED\nexit_code=1\n1 failed\n\n--- full output ---\n" + "x".repeat(100);
    expect(briefTestResult(result)).toBe("TESTS_FAILED\nexit_code=1\n1 failed");
  });
});
