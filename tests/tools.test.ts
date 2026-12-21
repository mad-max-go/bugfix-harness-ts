import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { Sandbox } from "../src/sandbox.ts";
import { TOOL_SCHEMAS, Tools } from "../src/tools.ts";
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
  it("exposes the tool schemas, including create_file", () => {
    const names = new Set(
      TOOL_SCHEMAS.map((s) => (s.function as { name: string }).name),
    );
    expect(names).toEqual(
      new Set([
        "list_files",
        "read_file",
        "search",
        "edit_file",
        "create_file",
        "run_tests",
        "finish",
      ]),
    );
    const createFile = TOOL_SCHEMAS.find(
      (s) => (s.function as { name: string }).name === "create_file",
    );
    const description = (createFile!.function as { description: string }).description;
    expect(description.length).toBeLessThan(160);
    expect(description).toContain("exists");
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

  it("create_file writes a new file", async () => {
    const tools = makeTools();
    const contents = "export const label = `$${amount}`;\n";
    const res = await tools.execute("create_file", { path: "extra.ts", contents });
    expect(res.ok).toBe(true);
    expect(res.result).toContain("created extra.ts");
    expect(tools.readFile("extra.ts")).toBe(contents);
  });

  it("create_file creates nested directories", async () => {
    const tools = makeTools();
    const contents = "export const clamp = (n: number) => n;\n";
    const res = await tools.execute("create_file", {
      path: "src/util/clamp.ts",
      contents,
    });
    expect(res.ok).toBe(true);
    expect(res.result).toContain("src/util/clamp.ts");
    expect(existsSync(path.join(tools.sandbox.workdir, "src", "util", "clamp.ts"))).toBe(true);
    expect(tools.readFile("src/util/clamp.ts")).toBe(contents);
  });

  it("create_file rejects paths that escape the sandbox", async () => {
    const tools = makeTools();
    for (const rel of ["../secret.ts", "/etc/passwd", "src/../../secret.ts"]) {
      const result = await tools.execute("create_file", { path: rel, contents: "pwned" });
      expect(result.ok, rel).toBe(false);
      expect(result.result.toLowerCase(), rel).toMatch(/escape|absolute/);
    }

    const outside = mkdtempSync(path.join(os.tmpdir(), "harness-outside-"));
    try {
      symlinkSync(outside, path.join(tools.sandbox.workdir, "out-link"));
      symlinkSync("..", path.join(tools.sandbox.workdir, "up-link"));
      const outsideFile = path.join(outside, "secret.ts");
      writeFileSync(outsideFile, "original\n");
      symlinkSync(outsideFile, path.join(tools.sandbox.workdir, "file-link.ts"));

      const viaAbs = await tools.execute("create_file", {
        path: "out-link/pwned.ts",
        contents: "pwned",
      });
      const viaDotDot = await tools.execute("create_file", {
        path: "up-link/pwned.ts",
        contents: "pwned",
      });
      const viaFile = await tools.execute("create_file", {
        path: "file-link.ts",
        contents: "pwned",
      });
      expect(viaAbs.ok).toBe(false);
      expect(viaDotDot.ok).toBe(false);
      expect(viaFile.ok).toBe(false);
      expect(viaAbs.result.toLowerCase()).toMatch(/escape/);
      expect(viaDotDot.result.toLowerCase()).toMatch(/escape/);
      expect(viaFile.result.toLowerCase()).toMatch(/escape|already exists/);
      expect(existsSync(path.join(outside, "pwned.ts"))).toBe(false);
      expect(existsSync(path.join(tools.sandbox.rootDir, "pwned.ts"))).toBe(false);
      expect(readFileSync(outsideFile, "utf8")).toBe("original\n");

      // A symlink that stays inside the repo is not an escape.
      mkdirSync(path.join(tools.sandbox.workdir, "real"));
      symlinkSync("real", path.join(tools.sandbox.workdir, "alias"));
      const inside = await tools.execute("create_file", {
        path: "alias/note.ts",
        contents: "export const n = 1;\n",
      });
      expect(inside.ok).toBe(true);
      expect(readFileSync(path.join(tools.sandbox.workdir, "real", "note.ts"), "utf8")).toBe(
        "export const n = 1;\n",
      );
    } finally {
      rmSync(outside, { recursive: true, force: true });
    }
  });

  it("create_file does not clobber an existing file", async () => {
    const tools = makeTools();
    const before = tools.readFile("add.ts");
    const result = await tools.execute("create_file", {
      path: "add.ts",
      contents: "export const hijacked = true;\n",
    });
    expect(result.ok).toBe(false);
    expect(result.result.toLowerCase()).toContain("already exists");
    expect(tools.readFile("add.ts")).toBe(before);

    const created = await tools.execute("create_file", {
      path: "fresh.ts",
      contents: "export const v = 1;\n",
    });
    expect(created.ok).toBe(true);
    const again = await tools.execute("create_file", {
      path: "fresh.ts",
      contents: "export const v = 2;\n",
    });
    expect(again.ok).toBe(false);
    expect(again.result.toLowerCase()).toContain("already exists");
    expect(tools.readFile("fresh.ts")).toBe("export const v = 1;\n");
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
    tools.editFile("add.ts", "return a - b", "return a + b");
    const passed = await tools.runTests();
    expect(passed.startsWith("TESTS_PASSED")).toBe(true);
  });
});
