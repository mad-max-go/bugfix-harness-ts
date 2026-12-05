/**
 * Compare the bare one-shot baseline against the tool-using harness.
 *
 *   npx tsx evals/runner.ts --suite toy  --scripted          # plumbing smoke test
 *   npx tsx evals/runner.ts --suite hard --live --passes 3   # real model runs
 *
 * --scripted uses ScriptedModel fakes: it checks that the plumbing works and
 * says NOTHING about model quality. --live calls the configured endpoint.
 *
 * With --passes N every case is run N times in each mode (pass-major order:
 * all cases for pass 1, then all cases for pass 2, ...). --token-budget stops
 * starting new passes once the estimated total would go over the budget.
 */

import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { Agent } from "../src/agent.ts";
import { DEFAULT_CONTEXT_CAP_CHARS, runBare, runGrep } from "../src/bare.ts";
import type { ModelClient, Usage } from "../src/models.ts";
import { OpenAICompatModel, resolveApiKey } from "../src/models.ts";
import { Sandbox } from "../src/sandbox.ts";
import { Tools } from "../src/tools.ts";
import { Tracer, redactSecrets } from "../src/tracing.ts";
import { scriptedBareModel, scriptedHarnessModel } from "./playbooks.ts";
import { scriptedBareFromReference, scriptedHarnessFromReference } from "./reference.ts";
import { SUITES, isSuiteName, type Suite, type SuiteName } from "./suites.ts";

const PLUMBING_BANNER =
  "PLUMBING-ONLY / scripted models\n" +
  "These are not real model results. A ScriptedModel replayed known-good\n" +
  "tool sequences and file replacements to verify the eval plumbing.";

export type Mode = "bare" | "grep" | "harness";

/**
 * The three arms, cheapest information first:
 *   bare    – paste in every file that fits under the cap
 *   grep    – show the tree plus only the files an issue-keyword search found
 *   harness – the tool loop; it sees the file list and a test summary, then
 *             reads whatever else it needs
 */
export const MODES: readonly Mode[] = ["bare", "grep", "harness"];

/** One attempt: one case, one mode, one pass. */
export type RunRecord = {
  suite: SuiteName;
  caseName: string;
  mode: Mode;
  pass: number;
  passed: boolean;
  steps: number;
  timeS: number;
  promptTokens: number | null;
  completionTokens: number | null;
  totalTokens: number | null;
  reason: string;
  summary: string;
};

export function discoverCases(casesDir: string): string[] {
  return readdirSync(casesDir)
    .map((name) => path.join(casesDir, name))
    .filter((dir) => statSync(dir).isDirectory() && statSync(path.join(dir, "issue.md")).isFile())
    .sort();
}

type RunOptions = {
  suite: Suite;
  scripted: boolean;
  outDir: string;
  preferDocker: boolean;
  testTimeout: number;
  maxSteps: number;
  contextCapChars: number;
};

function modelFor(suite: Suite, caseDir: string, mode: Mode, scripted: boolean): ModelClient {
  if (!scripted) return new OpenAICompatModel(); // each run gets its own x-opencode-session id
  const name = path.basename(caseDir);
  if (suite.referencesDir) {
    const refDir = path.join(suite.referencesDir, name);
    return mode === "harness"
      ? scriptedHarnessFromReference(caseDir, refDir)
      : scriptedBareFromReference(refDir);
  }
  return mode === "harness" ? scriptedHarnessModel(name) : scriptedBareModel(name);
}

function tokensOf(usage: Usage | null | undefined): Pick<RunRecord, "promptTokens" | "completionTokens" | "totalTokens"> {
  return {
    promptTokens: usage?.prompt_tokens ?? null,
    completionTokens: usage?.completion_tokens ?? null,
    totalTokens: usage?.total_tokens ?? null,
  };
}

/** Run one case once in one mode. Never throws: a crash becomes a failed record. */
export async function runOnce(
  caseDir: string,
  mode: Mode,
  pass: number,
  o: RunOptions,
): Promise<RunRecord> {
  const caseName = path.basename(caseDir);
  const base = { suite: o.suite.name, caseName, mode, pass };
  const issueText = readFileSync(path.join(caseDir, "issue.md"), "utf8");
  const traceDir = path.join(o.outDir, "traces", o.suite.name);
  mkdirSync(traceDir, { recursive: true });
  const tracer = new Tracer(path.join(traceDir, `${caseName}_${mode}_p${pass}.jsonl`));
  let box: Sandbox | null = null;
  try {
    const model = modelFor(o.suite, caseDir, mode, o.scripted);
    box = new Sandbox(caseDir, { preferDocker: o.preferDocker });
    tracer.event("config", {
      repo: caseDir,
      issue: path.join(caseDir, "issue.md"),
      sandbox_mode: box.mode,
      model: model instanceof OpenAICompatModel ? model.model : "scripted",
      case: caseName,
      mode,
      pass,
      scripted: o.scripted,
    });
    const tools = new Tools(box, o.testTimeout);
    if (mode !== "harness") {
      const oneShot =
        mode === "grep"
          ? await runGrep(model, box, issueText, tracer, {
              testTimeout: o.testTimeout,
              contextCapChars: o.contextCapChars,
            })
          : await runBare(model, box, issueText, tracer, {
              testTimeout: o.testTimeout,
              contextCapChars: o.contextCapChars,
            });
      const verdict = await tools.runTests();
      tracer.event("final_tests", { result: verdict });
      return {
        ...base,
        passed: verdict.startsWith("TESTS_PASSED"),
        steps: oneShot.steps,
        timeS: oneShot.durationS,
        ...tokensOf(oneShot.usage),
        reason: oneShot.reason,
        summary: oneShot.summary,
      };
    }
    const agent = new Agent(model, tools, tracer, { maxSteps: o.maxSteps });
    const result = await agent.run(issueText);
    const verdict = await tools.runTests();
    tracer.event("final_tests", { result: verdict });
    return {
      ...base,
      passed: verdict.startsWith("TESTS_PASSED"),
      steps: result.steps,
      timeS: result.durationS,
      ...tokensOf(result.usageTotals),
      reason: result.reason,
      summary: result.summary,
    };
  } catch (err) {
    const message = redactSecrets(String((err as Error)?.message ?? err));
    tracer.event("run_crash", { error: message });
    return {
      ...base,
      passed: false,
      steps: 0,
      timeS: 0,
      promptTokens: null,
      completionTokens: null,
      totalTokens: null,
      reason: "crash",
      summary: message,
    };
  } finally {
    await tracer.close();
    box?.close();
  }
}

// ---------------------------------------------------------------- reporting

export type Cell = {
  runs: number;
  passes: number;
  meanSteps: number;
  meanTimeS: number;
  /** Mean total tokens per run; null if no run reported usage. */
  meanTokens: number | null;
  totalTokens: number;
};

function cellFor(records: RunRecord[]): Cell {
  const n = records.length;
  const sum = (f: (r: RunRecord) => number) => records.reduce((a, r) => a + f(r), 0);
  const withTokens = records.filter((r) => r.totalTokens !== null);
  const tokenSum = withTokens.reduce((a, r) => a + (r.totalTokens ?? 0), 0);
  return {
    runs: n,
    passes: records.filter((r) => r.passed).length,
    meanSteps: n ? sum((r) => r.steps) / n : 0,
    meanTimeS: n ? sum((r) => r.timeS) / n : 0,
    meanTokens: withTokens.length ? tokenSum / withTokens.length : null,
    totalTokens: tokenSum,
  };
}

export function aggregate(records: RunRecord[], mode: Mode, caseName?: string): Cell {
  return cellFor(records.filter((r) => r.mode === mode && (caseName === undefined || r.caseName === caseName)));
}

const fmtTokens = (n: number | null) => (n === null ? "n/a" : Math.round(n).toLocaleString("en-US"));

/** One table cell: pass count, mean steps, mean tokens. */
const cellText = (c: Cell): string =>
  `${c.passes}/${c.runs} · ${c.meanSteps.toFixed(1)} steps · ${fmtTokens(c.meanTokens)} tok`;

export function renderMarkdown(
  records: RunRecord[],
  info: {
    suite: Suite;
    scripted: boolean;
    elapsedS: number;
    passesRequested: number;
    passesCompleted: number;
    stoppedForBudget: boolean;
    tokenBudget: number | null;
    contextCapChars: number;
    maxSteps: number;
    model: string;
  },
): string {
  const lines: string[] = [];
  const { suite } = info;
  if (info.scripted) {
    lines.push(`# Eval results: ${suite.name} suite (PLUMBING-ONLY / scripted models)`, "");
    lines.push(
      "These are **not** real model results. A scripted fake model replayed " +
        "the known-good fix to verify the harness plumbing (sandbox, tools, agent loop, traces, and this runner).",
    );
  } else {
    lines.push(`# Eval results: ${suite.name} suite (live model: ${info.model})`, "");
    lines.push(
      "Each case ran in three arms: (a) **bare**, paste-all — the issue plus every repo file that fits " +
        `under the ${info.contextCapChars.toLocaleString("en-US")}-char cap, returning full-file replacements; ` +
        "(b) **grep**, the same one-shot format but shown only the file tree plus the files an issue-keyword " +
        "search selected (src/retrieval.ts); (c) **harness**, the full tool-using loop " +
        `(max ${info.maxSteps} steps). ` +
        "Pass/fail is an official final test run after each attempt.",
    );
  }
  lines.push("");
  lines.push(
    `Passes per case: ${info.passesCompleted} completed of ${info.passesRequested} requested` +
      (info.stoppedForBudget
        ? ` (stopped early: the next pass would have exceeded the ${info.tokenBudget?.toLocaleString("en-US")}-token budget)`
        : "") +
      ".",
  );
  lines.push("");
  lines.push(
    "| Case | " + MODES.join(" | ") + " |",
  );
  lines.push("|---|" + MODES.map(() => "---").join("|") + "|");
  const names = [...new Set(records.map((r) => r.caseName))].sort();
  for (const name of names) {
    const cells = MODES.map((m) => cellText(aggregate(records, m, name)));
    lines.push(`| ${name} | ${cells.join(" | ")} |`);
  }
  const all = MODES.map((m) => aggregate(records, m));
  lines.push(`| **All cases** | ${all.map(cellText).join(" | ")} |`);
  const pct = (c: Cell) => (c.runs ? ((100 * c.passes) / c.runs).toFixed(1) : "0.0");
  lines.push("");
  for (const [i, mode] of MODES.entries()) {
    const c = all[i]!;
    lines.push(`**${mode} pass rate:** ${c.passes}/${c.runs} (${pct(c)}%)`);
  }
  const totalTokens = all.reduce((sum, c) => sum + c.totalTokens, 0);
  lines.push(
    `**Total tokens:** ${MODES.map((m, i) => `${m} ${all[i]!.totalTokens.toLocaleString("en-US")}`).join(", ")}, ` +
      `combined ${totalTokens.toLocaleString("en-US")}`,
  );
  lines.push(`**Wall time:** ${info.elapsedS.toFixed(1)}s`);
  const failed = records.filter((r) => !r.passed);
  if (failed.length) {
    lines.push("", "Failed runs (case, mode, pass, reason):");
    for (const r of failed) lines.push(`- ${r.caseName} / ${r.mode} / p${r.pass}: ${r.reason}`);
  }
  if (info.scripted) {
    lines.push(
      "",
      "_Do not quote these pass rates as model quality. Re-run with `--live` once an API key is configured._",
    );
  }
  lines.push("");
  return lines.join("\n");
}

// --------------------------------------------------------------------- CLI

function printHelp(): void {
  console.log(`Usage: npx tsx evals/runner.ts [--suite toy|hard] [--scripted | --live] [options]

  --suite NAME          toy (default), hard, or large
  --scripted            Plumbing-only smoke test with ScriptedModel
                        (default if no API key is set)
  --live                Call the configured model endpoint (needs a key)
  --passes N            Run every case N times per mode (default: 1)
  --token-budget N      Do not start another pass if the estimated total
                        tokens would exceed N (live runs only)
  --cases DIR           Override the suite's cases directory
  --out DIR             Output directory (default: eval_results)
  --only NAME           Run only this case name (repeatable)
  --no-docker           Force the subprocess sandbox fallback
  --max-steps N         Max model rounds for the harness (suite default)
  --bare-context-cap N  Character cap for the one-shot prompts
                        (default: 60000, or the suite's own cap)
  --test-timeout SEC    Seconds allowed for tests (default: 60)
  -h, --help            Show this help
`);
}

export async function main(argv = process.argv.slice(2)): Promise<number> {
  let values: Record<string, unknown>;
  try {
    ({ values } = parseArgs({
      args: argv,
      options: {
        suite: { type: "string" },
        scripted: { type: "boolean", default: false },
        live: { type: "boolean", default: false },
        passes: { type: "string" },
        "token-budget": { type: "string" },
        cases: { type: "string" },
        out: { type: "string" },
        only: { type: "string", multiple: true },
        "no-docker": { type: "boolean", default: false },
        "max-steps": { type: "string" },
        "bare-context-cap": { type: "string" },
        "test-timeout": { type: "string" },
        help: { type: "boolean", short: "h", default: false },
      },
      strict: true,
      allowPositionals: false,
    }));
  } catch (err) {
    console.error((err as Error).message);
    printHelp();
    return 2;
  }
  if (values.help) {
    printHelp();
    return 0;
  }

  const suiteArg = String(values.suite ?? "toy");
  if (!isSuiteName(suiteArg)) {
    console.error(`error: unknown suite ${JSON.stringify(suiteArg)} (use toy, hard or large)`);
    return 2;
  }
  const suite: Suite = { ...SUITES[suiteArg] };
  if (values.cases) suite.casesDir = String(values.cases);

  const hasKey = Boolean(resolveApiKey());
  let scripted: boolean;
  if (values.live) {
    if (!hasKey) {
      console.error("error: --live requires OPENCODE_API_KEY or MODEL_API_KEY");
      return 2;
    }
    scripted = false;
  } else if (values.scripted) {
    scripted = true;
  } else {
    scripted = !hasKey;
    if (scripted) {
      console.log(
        "No API key found; running the scripted plumbing smoke test.\n" +
          "Pass --live after exporting OPENCODE_API_KEY to evaluate a real model.\n",
      );
    }
  }

  let cases: string[];
  try {
    cases = discoverCases(suite.casesDir);
  } catch (err) {
    console.error(`error: could not read cases in ${suite.casesDir}: ${(err as Error).message}`);
    return 2;
  }
  const only = (values.only as string[] | undefined) || [];
  if (only.length) {
    const wanted = new Set(only);
    cases = cases.filter((c) => wanted.has(path.basename(c)));
    const missing = [...wanted].filter((n) => !cases.some((c) => path.basename(c) === n));
    if (missing.length) {
      console.error(`error: unknown case(s): ${missing.sort().join(", ")}`);
      return 2;
    }
  }
  if (cases.length === 0) {
    console.error(`error: no eval cases found in ${suite.casesDir}`);
    return 2;
  }

  const passesRequested = Math.max(1, Number(values.passes ?? 1));
  const tokenBudget = values["token-budget"] ? Number(values["token-budget"]) : null;
  const contextCapChars = values["bare-context-cap"]
    ? Number(values["bare-context-cap"])
    : (suite.bareContextCap ?? DEFAULT_CONTEXT_CAP_CHARS);
  const options: RunOptions = {
    suite,
    scripted,
    outDir: String(values.out ?? "eval_results"),
    preferDocker: !values["no-docker"],
    testTimeout: Number(values["test-timeout"] ?? 60),
    maxSteps: Number(values["max-steps"] ?? suite.maxSteps),
    contextCapChars,
  };
  mkdirSync(options.outDir, { recursive: true });
  if (scripted) {
    console.log(PLUMBING_BANNER);
    console.log();
  }
  const modelName = scripted ? "scripted" : new OpenAICompatModel().model;
  const label = scripted ? "plumbing" : "live";
  const mdPath = path.join(options.outDir, `${suite.name}-${label}.md`);
  const jsonPath = path.join(options.outDir, `${suite.name}-${label}.json`);

  const records: RunRecord[] = [];
  const t0 = performance.now();
  let passesCompleted = 0;
  let stoppedForBudget = false;

  const writeReport = () => {
    const table = renderMarkdown(records, {
      suite,
      scripted,
      elapsedS: (performance.now() - t0) / 1000,
      passesRequested,
      passesCompleted,
      stoppedForBudget,
      tokenBudget,
      contextCapChars: options.contextCapChars,
      maxSteps: options.maxSteps,
      model: modelName,
    });
    writeFileSync(mdPath, table, "utf8");
    writeFileSync(jsonPath, JSON.stringify({ model: modelName, records }, null, 2) + "\n", "utf8");
    return table;
  };

  for (let pass = 1; pass <= passesRequested; pass++) {
    if (tokenBudget !== null && pass > 1) {
      const used = records.reduce((a, r) => a + (r.totalTokens ?? 0), 0);
      const estimatePerPass = used / (pass - 1);
      if (used + estimatePerPass > tokenBudget) {
        stoppedForBudget = true;
        console.log(
          `\nStopping before pass ${pass}: used ${used.toLocaleString("en-US")} tokens, ` +
            `estimated ${Math.round(used + estimatePerPass).toLocaleString("en-US")} after another pass ` +
            `(budget ${tokenBudget.toLocaleString("en-US")}).`,
        );
        break;
      }
    }
    for (const caseDir of cases) {
      for (const mode of MODES) {
        const r = await runOnce(caseDir, mode, pass, options);
        records.push(r);
        console.log(
          `[pass ${pass}/${passesRequested}] ${r.caseName} ${mode.padEnd(7)} ${r.passed ? "PASS" : "FAIL"}  ` +
            `${r.steps} steps  ${r.timeS.toFixed(1)}s  ${fmtTokens(r.totalTokens)} tokens  (${r.reason})`,
        );
      }
    }
    passesCompleted = pass;
    writeReport(); // save progress after every pass
  }

  const table = writeReport();
  console.log();
  process.stdout.write(table);
  console.log(`wrote ${mdPath}`);
  console.log(`wrote ${jsonPath}`);
  if (scripted) return records.every((r) => r.passed) ? 0 : 1;
  // A live eval can have failing cases; exit 0 so the table is the result.
  return 0;
}

const entry = process.argv[1] ? path.basename(process.argv[1]) : "";
if (entry === "runner.ts" || entry === "runner.js") {
  process.exit(await main());
}
