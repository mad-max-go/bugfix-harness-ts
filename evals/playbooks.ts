/**
 * Known-good scripted responses used only to smoke-test eval plumbing.
 *
 * These are not measurements of any real model. Each playbook tells the
 * ScriptedModel exactly which tool calls (harness) or file replacements
 * (bare) would fix that case.
 */

import path from "node:path";
import { fileURLToPath } from "node:url";
import { responseWithTool, ScriptedModel, type ModelResponse } from "../src/models.ts";

const thisFile = fileURLToPath(import.meta.url);
export const CASES_DIR = path.join(path.dirname(thisFile), "cases");

const FIXED_SUM_TO_N = `/** Return 1 + 2 + ... + n. For n <= 0, return 0. */
export function sumToN(n: number): number {
  if (n <= 0) {
    return 0;
  }
  let total = 0;
  for (let i = 1; i <= n; i++) {
    total += i;
  }
  return total;
}
`;

const FIXED_PARITY = `/** Return true if n is even. */
export function isEven(n: number): boolean {
  return n % 2 === 0;
}
`;

const FIXED_UNIQUE = `/** Return unique items in first-seen order. */
export function uniquePreserveOrder<T>(items: T[]): T[] {
  return items.filter((item, index) => items.indexOf(item) === index);
}
`;

const FIXED_SLUG = `/** Lowercase slug: words joined by single hyphens, alphanumerics only. */
export function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}
`;

const FIXED_FACTORIAL = `/** Return n! for n >= 0. Throw RangeError for negative n. */
export function factorial(n: number): number {
  if (n < 0) {
    throw new RangeError("n must be >= 0");
  }
  if (n === 0) {
    return 1;
  }
  return n * factorial(n - 1);
}
`;

const FIXED_FORMAT_CENTS = [
  "/** Format an integer number of cents as a dollar string. */",
  "export function formatCents(cents: number): string {",
  '  const sign = cents < 0 ? "-" : "";',
  "  const abs = Math.abs(cents);",
  "  const dollars = Math.floor(abs / 100);",
  "  const rem = abs % 100;",
  "  return `${sign}$${dollars}.${String(rem).padStart(2, \"0\")}`;",
  "}",
  "",
].join("\n");

function bareReply(filePath: string, contents: string): ModelResponse {
  return {
    content: `### FILE: ${filePath}\n\`\`\`ts\n${contents}\`\`\`\n`,
    tool_calls: [],
    usage: null,
    reasoning_content: null,
  };
}

function harnessScript(
  sourceFile: string,
  oldStr: string,
  newStr: string,
  prefix: string,
): ModelResponse[] {
  return [
    responseWithTool("list_files", { path: "." }, { callId: `${prefix}_list` }),
    responseWithTool("read_file", { path: sourceFile }, { callId: `${prefix}_read` }),
    responseWithTool(
      "edit_file",
      { path: sourceFile, old_str: oldStr, new_str: newStr },
      { callId: `${prefix}_edit` },
    ),
    responseWithTool("run_tests", {}, { callId: `${prefix}_tests` }),
    responseWithTool(
      "finish",
      { summary: `Fixed ${sourceFile}; tests passed.`, success: true },
      { callId: `${prefix}_finish` },
    ),
  ];
}

export const PLAYBOOKS: Record<
  string,
  { sourceFile: string; harness: ModelResponse[]; bare: ModelResponse }
> = {
  "01_sum_to_n": {
    sourceFile: "sumToN.ts",
    harness: harnessScript(
      "sumToN.ts",
      "  for (let i = 0; i < n; i++) {",
      "  for (let i = 1; i <= n; i++) {",
      "sum",
    ),
    bare: bareReply("sumToN.ts", FIXED_SUM_TO_N),
  },
  "02_is_even": {
    sourceFile: "parity.ts",
    harness: harnessScript(
      "parity.ts",
      "  return n % 2 === 1;",
      "  return n % 2 === 0;",
      "even",
    ),
    bare: bareReply("parity.ts", FIXED_PARITY),
  },
  "03_unique": {
    sourceFile: "unique.ts",
    harness: harnessScript(
      "unique.ts",
      "  return items.filter((item, index) => items.lastIndexOf(item) === index);",
      "  return items.filter((item, index) => items.indexOf(item) === index);",
      "uniq",
    ),
    bare: bareReply("unique.ts", FIXED_UNIQUE),
  },
  "04_slugify": {
    sourceFile: "slug.ts",
    harness: harnessScript(
      "slug.ts",
      '  return text.replaceAll(" ", "-");',
      "  return text\n" +
        "    .toLowerCase()\n" +
        "    .trim()\n" +
        '    .replace(/[^a-z0-9]+/g, "-")\n' +
        '    .replace(/^-+|-+$/g, "");',
      "slug",
    ),
    bare: bareReply("slug.ts", FIXED_SLUG),
  },
  "05_factorial": {
    sourceFile: "factorial.ts",
    harness: harnessScript(
      "factorial.ts",
      "    return 0;",
      "    return 1;",
      "fact",
    ),
    bare: bareReply("factorial.ts", FIXED_FACTORIAL),
  },
  "06_format_cents": {
    sourceFile: "formatCents.ts",
    harness: [
      responseWithTool("list_files", { path: "." }, { callId: "cents_list" }),
      responseWithTool("read_file", { path: "formatCents.test.ts" }, { callId: "cents_read" }),
      responseWithTool(
        "create_file",
        { path: "formatCents.ts", contents: FIXED_FORMAT_CENTS },
        { callId: "cents_create" },
      ),
      responseWithTool("run_tests", {}, { callId: "cents_tests" }),
      responseWithTool(
        "finish",
        { summary: "Added formatCents.ts; tests passed.", success: true },
        { callId: "cents_finish" },
      ),
    ],
    bare: bareReply("formatCents.ts", FIXED_FORMAT_CENTS),
  },
};

export function scriptedHarnessModel(caseName: string): ScriptedModel {
  return new ScriptedModel(PLAYBOOKS[caseName]!.harness);
}

export function scriptedBareModel(caseName: string): ScriptedModel {
  return new ScriptedModel([PLAYBOOKS[caseName]!.bare]);
}
