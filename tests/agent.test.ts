import { readFileSync, mkdtempSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { Agent } from "../src/agent.ts";
import { responseWithTool, ScriptedModel } from "../src/models.ts";
import { Sandbox } from "../src/sandbox.ts";
import { Tools } from "../src/tools.ts";
import { Tracer } from "../src/tracing.ts";
import { writeTinyRepo } from "./helpers.ts";

describe("Agent loop", () => {
  it("fixes a tiny repo with a scripted sequence of tool calls", async () => {
    const repo = writeTinyRepo(mkdtempSync(path.join(os.tmpdir(), "harness-test-")));
    const model = new ScriptedModel([
      responseWithTool("list_files", { path: "." }),
      responseWithTool("read_file", { path: "add.ts" }),
      responseWithTool("edit_file", {
        path: "add.ts",
        old_str: "return a - b",
        new_str: "return a + b",
      }),
      responseWithTool("run_tests", {}),
      responseWithTool("finish", {
        summary: "Fixed the operator; tests passed.",
        success: true,
      }),
    ]);
    const trace = path.join(mkdtempSync(path.join(os.tmpdir(), "harness-test-")), "agent.jsonl");
    const box = new Sandbox(repo, { preferDocker: false });
    const tracer = new Tracer(trace);
    try {
      const tools = new Tools(box);
      const agent = new Agent(model, tools, tracer, { maxSteps: 10 });
      const result = await agent.run(readFileSync(path.join(repo, "issue.md"), "utf8"));
      const verdict = await tools.runTests();
      expect(readFileSync(path.join(box.workdir, "add.ts"), "utf8")).toContain("return a + b");
      expect(result.finished).toBe(true);
      expect(result.reason).toBe("finish");
      expect(result.steps).toBe(5);
      expect(verdict.startsWith("TESTS_PASSED")).toBe(true);
    } finally {
      await tracer.close();
      box.close();
    }
    const text = readFileSync(trace, "utf8");
    expect(text).toContain("model_request");
    expect(text).toContain("tool_call");
    expect(text).toContain("tool_result");
    expect(text).toContain("run_end");
  });

  it("records a create_file call in the trace and writes the file", async () => {
    const repo = writeTinyRepo(mkdtempSync(path.join(os.tmpdir(), "harness-test-")));
    const contents = "export const created = true;\n";
    const model = new ScriptedModel([
      responseWithTool("create_file", { path: "src/created.ts", contents }, { callId: "mk" }),
      responseWithTool("finish", { summary: "Added src/created.ts.", success: true }),
    ]);
    const trace = path.join(mkdtempSync(path.join(os.tmpdir(), "harness-test-")), "create.jsonl");
    const box = new Sandbox(repo, { preferDocker: false });
    const tracer = new Tracer(trace);
    try {
      const result = await new Agent(model, new Tools(box), tracer, { maxSteps: 5 }).run("add a file");
      expect(result.finished).toBe(true);
      expect(readFileSync(path.join(box.workdir, "src", "created.ts"), "utf8")).toBe(contents);
    } finally {
      await tracer.close();
      box.close();
    }
    const text = readFileSync(trace, "utf8");
    expect(text).toContain('"name":"create_file"');
    expect(text).toContain('"event":"tool_result"');
    expect(text).toContain("created src/created.ts");
  });

  it("stops at the max-step limit when the model never finishes", async () => {
    const repo = writeTinyRepo(mkdtempSync(path.join(os.tmpdir(), "harness-test-")));
    const model = new ScriptedModel([
      responseWithTool("list_files", { path: "." }, { callId: "a" }),
      responseWithTool("list_files", { path: "." }, { callId: "b" }),
      responseWithTool("list_files", { path: "." }, { callId: "c" }),
    ]);
    const trace = path.join(mkdtempSync(path.join(os.tmpdir(), "harness-test-")), "cap.jsonl");
    const box = new Sandbox(repo, { preferDocker: false });
    const tracer = new Tracer(trace);
    try {
      const result = await new Agent(model, new Tools(box), tracer, { maxSteps: 2 }).run("fix it");
      expect(result.finished).toBe(false);
      expect(result.reason).toBe("max_steps");
      expect(result.steps).toBe(2);
    } finally {
      await tracer.close();
      box.close();
    }
  });
});
