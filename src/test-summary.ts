/**
 * Turn Node's test log into a short "what failed" note.
 *
 * The full log is long (stacks, timings, passing tests). The useful part is
 * small: which test failed, in which file, and what it expected. We put that
 * first so the model sees it even when the rest of the log is cut off.
 *
 * This understands the `spec` reporter (`node --test --test-reporter=spec`),
 * which is what the harness runs. If the log is in some other shape, we fall
 * back to the first lines rather than guessing.
 */

export const FULL_OUTPUT_MARK = "--- full output ---";

export type TestFailure = {
  /** File and line from the reporter, e.g. "tests/catalog.test.ts:15:1". */
  location: string;
  /** Test name, without the timing suffix. */
  name: string;
  /** Assertion message and diff, with the stack trace removed. */
  detail: string;
};

const MAX_FAILURES = 8;
const MAX_DETAIL = 700;

/** The short part of a run_tests result, before the full log. */
export function briefTestResult(result: string): string {
  const marker = `\n${FULL_OUTPUT_MARK}\n`;
  const at = result.indexOf(marker);
  return (at === -1 ? result : result.slice(0, at)).trimEnd();
}

export function summarizeTestOutput(output: string): string {
  const failed = countLine(output, "fail");
  const passed = countLine(output, "pass");
  const failures = extractFailures(output);

  if (failed === null && failures.length === 0) {
    return firstLines(output, 30);
  }

  const lines: string[] = [];
  if (failed !== null || passed !== null) {
    lines.push(`${failed ?? "?"} failed, ${passed ?? "?"} passed`);
  }
  if (failed === 0 || (failed === null && failures.length === 0)) {
    lines.push("All tests passed.");
    return lines.join("\n");
  }
  if (failures.length === 0) {
    lines.push(firstLines(output, 30));
    return lines.join("\n");
  }

  lines.push("Failing tests:");
  for (const failure of failures.slice(0, MAX_FAILURES)) {
    lines.push(`- ${failure.location} — ${failure.name}`);
    if (failure.detail) {
      for (const line of failure.detail.split("\n")) lines.push(`  ${line}`);
    }
  }
  if (failures.length > MAX_FAILURES) {
    lines.push(`- ... and ${failures.length - MAX_FAILURES} more failing tests`);
  }
  lines.push(
    "Do not edit the tests. Follow the failing test into the functions it calls; the bug is often in a helper in another file.",
  );
  return lines.join("\n");
}

function countLine(output: string, label: "fail" | "pass"): number | null {
  // The spec reporter prints "ℹ fail 6" / "ℹ pass 3". The ℹ is U+2139.
  const match = output.match(new RegExp(`^[\\u2139i]\\s+${label}\\s+(\\d+)\\s*$`, "m"));
  if (!match) return null;
  return Number(match[1]);
}

function extractFailures(output: string): TestFailure[] {
  const failures: TestFailure[] = [];
  for (const part of output.split(/\n(?=test at )/)) {
    const match = part.match(/^test at (\S+)\n✖ ([^\n]+)\n([\s\S]*)$/);
    if (!match) continue;
    const name = match[2]!.replace(/\s+\(\d+(?:\.\d+)?ms\)$/, "").trim();
    failures.push({
      location: match[1]!,
      name,
      detail: clipDetail(match[3]!),
    });
  }
  return failures;
}

/** Keep the assertion text and drop the stack and the error-object dump. */
function clipDetail(block: string): string {
  const kept: string[] = [];
  for (const line of block.split(/\r?\n/)) {
    if (/^\s+at /.test(line)) break;
    if (line.trim() === "{") break;
    kept.push(line);
  }
  let detail = kept.join("\n").trim();
  if (detail.length > MAX_DETAIL) detail = `${detail.slice(0, MAX_DETAIL)}\n...`;
  return detail;
}

function firstLines(output: string, n: number): string {
  const text = output.trim();
  if (!text) return "(no test output)";
  const lines = text.split(/\r?\n/).slice(0, n);
  const head = lines.join("\n");
  return text.split(/\r?\n/).length > n ? `${head}\n...` : head;
}
