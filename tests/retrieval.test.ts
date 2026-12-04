import { describe, expect, it } from "vitest";
import { issueKeywords, scoreFile, selectGrepContext } from "../src/retrieval.ts";

const FILES: Record<string, string> = {
  "src/alpha.ts": "export const alpha = 1;\n",
  "src/beta.ts": "export function rank(score: number) { return score; }\n",
  "src/rank.ts": "export const rankTable = [1, 2, 3];\n",
  "tests/alpha.test.ts": "test('alpha', () => {});\n",
};

describe("retrieval", () => {
  it("pulls identifiers out of the issue and drops filler words", () => {
    const keywords = issueKeywords("The alpha ranking is wrong in rank(). Please fix it.");
    expect(keywords).toContain("alpha");
    expect(keywords).toContain("rank");
    expect(keywords).toContain("ranking");
    expect(keywords).not.toContain("the");
    expect(keywords).not.toContain("please");
  });

  it("weights a path hit above a content hit", () => {
    const byPath = scoreFile("src/rank.ts", "", ["rank"]);
    const byContent = scoreFile("src/other.ts", "rank", ["rank"]);
    expect(byPath).toBeGreaterThan(byContent);
  });

  it("includes keyword matches first, then fills leftover space alphabetically", () => {
    const selection = selectGrepContext(FILES, "the rank values are wrong", 10_000);
    const order = Object.keys(selection.included);
    expect(order[0]).toBe("src/rank.ts"); // path hit and content hit
    expect(order).toContain("src/beta.ts"); // content hit only
    expect(order).toHaveLength(4); // room left, so the repo fits after all
    expect(selection.tree.map((entry) => entry.path)).toHaveLength(4);
    expect(selection.keywords).toContain("rank");
  });

  it("fills leftover space alphabetically so a tiny repo is not left empty", () => {
    const selection = selectGrepContext(FILES, "zzz nothing matches this", 10_000);
    expect(Object.keys(selection.included).sort()).toEqual(Object.keys(FILES).sort());
  });

  it("stops at the cap, never splits a file, and reports what was dropped", () => {
    const files = {
      "src/a.ts": "a".repeat(40),
      "src/b.ts": "b".repeat(40),
      "src/c.ts": "c".repeat(40),
    };
    const selection = selectGrepContext(files, "aaaaaaaaaaaa", 90);
    expect(selection.includedChars).toBeLessThanOrEqual(90);
    expect(Object.keys(selection.included)).toEqual(["src/a.ts", "src/b.ts"]);
    expect(selection.omitted.map((entry) => entry.path)).toEqual(["src/c.ts"]);
  });
});
