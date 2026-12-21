/**
 * Reference fixes: a folder per case that mirrors the repo's paths and holds
 * the full, fixed contents of every file the fix changes.
 *
 * They serve two purposes:
 *   1. verify-references.ts proves each case FAILS before the fix and PASSES
 *      after it (so a case can never be accidentally unsolvable).
 *   2. For the --scripted plumbing test, a ScriptedModel replays the
 *      reference as if it were a model's answer.
 *
 * Reference fixes only replace files that already exist, replayed as
 * edit_file. A fix that has to add a file is a toy-suite case whose
 * playbook calls create_file instead.
 */

import { cpSync, existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { ScriptedModel, responseWithTool, type ModelResponse } from "../src/models.ts";

/** Relative paths of every file in a reference folder. */
export function listReferenceFiles(refDir: string): string[] {
  const out: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const full = path.join(dir, name);
      if (statSync(full).isDirectory()) walk(full);
      else out.push(path.relative(refDir, full).split(path.sep).join("/"));
    }
  };
  if (existsSync(refDir)) walk(refDir);
  return out.sort();
}

/** Copy the reference files over a repo directory (the "apply the fix" step). */
export function applyReference(refDir: string, repoDir: string): string[] {
  const files = listReferenceFiles(refDir);
  for (const rel of files) {
    cpSync(path.join(refDir, rel), path.join(repoDir, rel));
  }
  return files;
}

/** A scripted "bare" answer: full-file replacements taken from the reference. */
export function scriptedBareFromReference(refDir: string): ScriptedModel {
  const blocks = listReferenceFiles(refDir).map((rel) => {
    const body = readFileSync(path.join(refDir, rel), "utf8");
    return `### FILE: ${rel}\n\`\`\`ts\n${body}\`\`\`\n`;
  });
  const reply: ModelResponse = {
    content: blocks.join("\n"),
    tool_calls: [],
    usage: null,
    reasoning_content: null,
  };
  return new ScriptedModel([reply]);
}

/**
 * A scripted tool-using run: list files, read each file, replace its whole
 * contents with the reference (edit_file with old_str = the entire buggy file),
 * run tests, finish.
 */
export function scriptedHarnessFromReference(caseDir: string, refDir: string): ScriptedModel {
  const steps: ModelResponse[] = [responseWithTool("list_files", { path: "." }, { callId: "ref_list" })];
  listReferenceFiles(refDir).forEach((rel, i) => {
    const buggy = readFileSync(path.join(caseDir, rel), "utf8");
    const fixed = readFileSync(path.join(refDir, rel), "utf8");
    steps.push(responseWithTool("read_file", { path: rel }, { callId: `ref_read_${i}` }));
    steps.push(
      responseWithTool(
        "edit_file",
        { path: rel, old_str: buggy, new_str: fixed },
        { callId: `ref_edit_${i}` },
      ),
    );
  });
  steps.push(responseWithTool("run_tests", {}, { callId: "ref_tests" }));
  steps.push(
    responseWithTool(
      "finish",
      { summary: "Applied the reference fix; tests passed.", success: true },
      { callId: "ref_finish" },
    ),
  );
  return new ScriptedModel(steps);
}
