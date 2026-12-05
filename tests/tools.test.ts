import { mkdtempSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { Sandbox } from "../src/sandbox.ts";
import { TOOL_SCHEMAS, Tools, explainMissingEdit } from "../src/tools.ts";
import { writeTinyRepo } from "./helpers.ts";

const boxes: Sandbox[] = [];

function makeTools(): Tools {
  const repo = writeTinyRepo(mkdtempSync(path.join(os.tmpdir(), "harness-test-")));
  const box = new Sandbox(repo, { preferDocker: false });
  boxes.push(box);
  return new Tools(box);
}

afterEach(() => {
  while (boxes.length) boxes.pop()!.close();
});

describe("Tools", () => {
  it("exposes the six required tool schemas", () => {
    const names = new Set(
      TOOL_SCHEMAS.map((s) => (s.function as { name: string }).name),
    );
    expect(names).toEqual(
      new Set(["list_files", "read_file", "search", "edit_file", "run_tests", "finish"]),
    );
  });

  it("lists and reads files", () => {
    const tools = makeTools();
    const listing = tools.listFiles(".");
    expect(listing).toContain("add.ts");
    expect(listing).toContain("add.test.ts");
    expect(tools.readFile("add.ts")).toContain("return a - b");
  });

  it("searches file contents", () => {
    const tools = makeTools();
    expect(tools.search("return a - b")).toContain("add.ts:");
    expect(tools.search("definitely-not-here")).toBe("no matches");
  });

  it("searches case-insensitively, matches paths, and treats bad regex as literal text", () => {
    const tools = makeTools();
    expect(tools.search("RETURN A - B")).toContain("add.ts:");
    expect(tools.search("add.ts")).toContain("add.ts: path matches");
    const literal = tools.search("(");
    expect(literal).toContain("literal text");
    expect(literal).toContain("add.ts:");
    expect(tools.search("return a - b", ".", true)).toContain("add.ts:");
    expect(tools.search("RETURN A - B", ".", true)).toBe("no matches");
  });

  it("reads a line range without line-number prefixes", () => {
    const tools = makeTools();
    const slice = tools.readFile("add.ts", 2, 2);
    expect(slice).toContain("lines 2-2 of");
    expect(slice).toContain("return a - b");
    expect(slice).not.toContain("export function");
    expect(tools.readFile("add.ts")).toContain("export function add");
  });

  it("quotes a nearby line when an edit misses because of spacing", () => {
    const tools = makeTools();
    const file = tools.readFile("add.ts");
    expect(explainMissingEdit(file, "return a -  b")).toContain("return a - b");
  });

  it("suggests search instead of reading when a directory has many files", () => {
    const tools = makeTools();
    for (let i = 0; i < 10; i++) {
      writeFileSync(`${tools.sandbox.workdir}/extra${i}.ts`, "export const n = 1;\n");
    }
    const listing = tools.listFiles(".");
    expect(listing).toContain("Search for a name before reading them all");
  });

  it("edit_file copies new_str verbatim, including $$ and $& (regression)", async () => {
    const tools = makeTools();
    const tricky = "const label = `$${amount} & $& and $` end`;";
    const res = await tools.execute("edit_file", {
      path: "add.ts",
      old_str: "return a - b",
      new_str: tricky,
    });
    expect(res.ok).toBe(true);
    expect(tools.readFile("add.ts")).toContain(tricky);
  });

  it("edits a unique string and errors otherwise", async () => {
    const tools = makeTools();
    const ok = await tools.execute("edit_file", {
      path: "add.ts",
      old_str: "return a - b",
      new_str: "return a + b",
    });
    expect(ok.ok).toBe(true);
    expect(ok.result).toContain("1 replacement");
    expect(tools.readFile("add.ts")).toContain("return a + b");

    const missing = await tools.execute("edit_file", {
      path: "add.ts",
      old_str: "return a - b",
      new_str: "nope",
    });
    expect(missing.ok).toBe(false);
    expect(missing.result.toLowerCase()).toContain("not found");

    const ambiguous = await tools.execute("edit_file", {
      path: "add.ts",
      old_str: "a",
      new_str: "x",
    });
    expect(ambiguous.ok).toBe(false);
    expect(ambiguous.result.toLowerCase()).toContain("not unique");
  });

  it("rejects a path that escapes the sandbox", async () => {
    const tools = makeTools();
    const result = await tools.execute("edit_file", {
      path: "../secret.ts",
      old_str: "x",
      new_str: "y",
    });
    expect(result.ok).toBe(false);
    expect(result.result.toLowerCase()).toMatch(/escape|absolute/);
  });

  it("reports an unknown tool", async () => {
    const tools = makeTools();
    const result = await tools.execute("launch_missiles", {});
    expect(result.ok).toBe(false);
    expect(result.result).toContain("Unknown tool");
  });

  it("runs tests that fail, then pass after a fix", async () => {
    const tools = makeTools();
    const failed = await tools.runTests();
    expect(failed.startsWith("TESTS_FAILED")).toBe(true);
    expect(failed).toContain("1 failed, 0 passed");
    expect(failed).toContain("add.test.ts");
    expect(failed).toContain("--- full output ---");
    tools.editFile("add.ts", "return a - b", "return a + b");
    const passed = await tools.runTests();
    expect(passed.startsWith("TESTS_PASSED")).toBe(true);
  });
});
