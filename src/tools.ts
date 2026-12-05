/**
 * The tools the agent is allowed to use, plus their JSON schemas
 * (so the model knows the name, arguments, and purpose of each one).
 *
 * There is no general "run a shell command" tool — only run_tests
 * (Node's built-in test runner) plus file list / read / search / edit.
 *
 * On a large repo the useful extras are small:
 *   - list_files reminds the model to search instead of reading everything
 *   - read_file can return a line range, so a long file does not have to
 *     come back all at once
 *   - search is case-insensitive and, if the pattern is not valid regex,
 *     treats it as plain text (models often type words, not patterns)
 *   - a missed edit quotes the nearby line, so the next try can copy it
 *   - run_tests leads with a short failure summary
 */

import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { Sandbox, SandboxError, type CommandResult } from "./sandbox.ts";
import { FULL_OUTPUT_MARK, summarizeTestOutput } from "./test-summary.ts";
import { testCommand } from "./test-runner.ts";

export const SKIP_DIR_NAMES = new Set([
  "node_modules",
  ".git",
  ".venv",
  "venv",
  "__pycache__",
  ".pytest_cache",
  ".mypy_cache",
]);

const MAX_TOOL_RESULT = 16_000;
const SEARCH_CAP = 200;
/** Toy cases have a handful of files. Past this, reading them one by one wastes steps. */
const LIST_HINT_AFTER = 8;

function truncate(text: string, limit = MAX_TOOL_RESULT): string {
  if (text.length <= limit) return text;
  const omitted = text.length - limit;
  return `${text.slice(0, limit)}\n...[truncated ${omitted} more characters]`;
}

/** Show paths with forward slashes, even on Windows, so the model sees a stable format. */
export function toPosix(p: string): string {
  return p.split(path.sep).join("/");
}

function schema(
  name: string,
  description: string,
  properties: Record<string, unknown>,
  required: string[] = [],
): Record<string, unknown> {
  return {
    type: "function",
    function: {
      name,
      description,
      parameters: {
        type: "object",
        properties,
        required,
        additionalProperties: false,
      },
    },
  };
}

export const TOOL_SCHEMAS: Record<string, unknown>[] = [
  schema(
    "list_files",
    "List files under a directory in the sandbox, recursively. Paths are relative to the repo root. On a large repo, search for a name before reading every file.",
    {
      path: {
        type: "string",
        description: "Directory to list, relative to the repo root. Defaults to '.'.",
      },
    },
  ),
  schema(
    "read_file",
    "Read a UTF-8 text file in the sandbox. Omit the line numbers to read the whole file. The text has no line-number prefixes, so you can copy it into edit_file.",
    {
      path: {
        type: "string",
        description: "File path relative to the repo root.",
      },
      start_line: {
        type: "integer",
        description: "First line to return, starting at 1. Omit to read from the start.",
      },
      end_line: {
        type: "integer",
        description: "Last line to return, inclusive. Omit to read through the end.",
      },
    },
    ["path"],
  ),
  schema(
    "search",
    "Search file contents and file paths. Case-insensitive. The pattern is a JavaScript regular expression; if it is not valid regex it is treated as literal text. Returns path:line:text matches.",
    {
      pattern: {
        type: "string",
        description: "Text or JavaScript regular expression to search for.",
      },
      path: {
        type: "string",
        description: "File or directory to search, relative to the repo root. Defaults to '.'.",
      },
      case_sensitive: {
        type: "boolean",
        description: "Set true to match capitalisation exactly. Defaults to false.",
      },
    },
    ["pattern"],
  ),
  schema(
    "edit_file",
    "Replace exactly one occurrence of old_str with new_str in a file. Fails if the string is missing or appears more than once. If it is missing, the error quotes the closest line so you can copy it.",
    {
      path: {
        type: "string",
        description: "File path relative to the repo root.",
      },
      old_str: {
        type: "string",
        description: "Exact text to find. Must occur exactly once.",
      },
      new_str: {
        type: "string",
        description: "Replacement text.",
      },
    },
    ["path", "old_str", "new_str"],
  ),
  schema(
    "run_tests",
    "Run the repo's tests with Node's built-in test runner (`node --test`) and return the output. A short summary of what failed comes first. A zero exit code means the tests passed.",
    {},
  ),
  schema(
    "finish",
    "End the session. If tests have not passed yet, the first finish call is rejected so you can keep working. After that, call it again with success=false if you are stuck, or success=true only when the latest run_tests reported TESTS_PASSED.",
    {
      summary: {
        type: "string",
        description: "Short description of what changed and the test outcome.",
      },
      success: {
        type: "boolean",
        description: "True only if the latest test run passed.",
      },
    },
    ["summary"],
  ),
];

export class Tools {
  readonly sandbox: Sandbox;
  readonly testTimeout: number;

  constructor(sandbox: Sandbox, testTimeout = 60) {
    this.sandbox = sandbox;
    this.testTimeout = testTimeout;
  }

  schemas(): Record<string, unknown>[] {
    return TOOL_SCHEMAS;
  }

  /**
   * Run a tool by name. `ok` means the tool itself ran (even if tests failed).
   * Errors (bad path, ambiguous edit, …) come back as ok=false plus a message.
   */
  async execute(
    name: string,
    args: Record<string, unknown> | null | undefined,
  ): Promise<{ ok: boolean; result: string }> {
    if (name === "finish") {
      const summary = String(args?.summary ?? "");
      return { ok: true, result: `finished: ${summary}` };
    }
    const handlers: Record<string, (a: Record<string, unknown>) => string | Promise<string>> = {
      list_files: (a) => this.listFiles(String(a.path ?? ".")),
      read_file: (a) =>
        this.readFile(
          String(a.path ?? ""),
          optionalLine(a.start_line, "start_line"),
          optionalLine(a.end_line, "end_line"),
        ),
      search: (a) =>
        this.search(
          String(a.pattern ?? ""),
          String(a.path ?? "."),
          a.case_sensitive === true || a.case_sensitive === "true",
        ),
      edit_file: (a) => this.editFile(String(a.path ?? ""), String(a.old_str ?? ""), String(a.new_str ?? "")),
      run_tests: () => this.runTests(),
    };
    const handler = handlers[name];
    if (!handler) return { ok: false, result: `Unknown tool: ${name}` };
    try {
      const result = await handler(args || {});
      return { ok: true, result };
    } catch (err) {
      const error = err as Error;
      return { ok: false, result: `${error.name}: ${error.message}` };
    }
  }

  listFiles(relPath = "."): string {
    const root = this.sandbox.resolve(relPath);
    if (!existsSync(root)) throw new SandboxError(`path not found: ${relPath}`);
    if (statSync(root).isFile()) {
      return toPosix(path.relative(this.sandbox.workdir, root));
    }
    const entries: string[] = [];
    walkFiles(root, (file) => {
      entries.push(toPosix(path.relative(this.sandbox.workdir, file)));
    });
    entries.sort();
    if (entries.length === 0) return "(no files)";
    const listing = entries.join("\n");
    if (entries.length <= LIST_HINT_AFTER) return listing;
    return `${listing}\n\n(${entries.length} files. Search for a name before reading them all.)`;
  }

  readFile(relPath: string, startLine?: number, endLine?: number): string {
    const target = this.sandbox.resolve(relPath);
    if (!existsSync(target)) throw new SandboxError(`path not found: ${relPath}`);
    if (!statSync(target).isFile()) throw new SandboxError(`not a file: ${relPath}`);
    const text = readFileSync(target, "utf8");
    if (startLine === undefined && endLine === undefined) return truncate(text);
    return truncate(sliceLines(relPath, text, startLine, endLine));
  }

  search(pattern: string, relPath = ".", caseSensitive = false): string {
    if (pattern === "") throw new SandboxError("pattern is empty");
    const { regex, note } = compilePattern(pattern, caseSensitive);
    const root = this.sandbox.resolve(relPath);
    if (!existsSync(root)) throw new SandboxError(`path not found: ${relPath}`);
    const files = collectFiles(root);
    const matches: string[] = [];
    const stop = (): string => {
      matches.push(`...[stopped after ${SEARCH_CAP} matches]`);
      return note + matches.join("\n");
    };
    for (const filePath of files) {
      const rel = toPosix(path.relative(this.sandbox.workdir, filePath));
      if (regex.test(rel)) {
        matches.push(`${rel}: path matches`);
        if (matches.length >= SEARCH_CAP) return stop();
      }
      regex.lastIndex = 0;
      let text: string;
      try {
        text = readFileSync(filePath, "utf8");
      } catch {
        continue;
      }
      const lines = text.split(/\r?\n/);
      for (let i = 0; i < lines.length; i++) {
        if (regex.test(lines[i]!)) {
          matches.push(`${rel}:${i + 1}:${lines[i]}`);
          if (matches.length >= SEARCH_CAP) return stop();
        }
        // regex.test with the global flag advances lastIndex; ours is not global,
        // but reset anyway so a later line can match the same pattern.
        regex.lastIndex = 0;
      }
    }
    if (matches.length === 0) return note + "no matches";
    return note + matches.join("\n");
  }

  editFile(relPath: string, oldStr: string, newStr: string): string {
    const target = this.sandbox.resolve(relPath);
    if (!existsSync(target) || !statSync(target).isFile()) {
      throw new SandboxError(`path not found: ${relPath}`);
    }
    const text = readFileSync(target, "utf8");
    const count = countOccurrences(text, oldStr);
    if (count === 0) throw new SandboxError(explainMissingEdit(text, oldStr));
    if (count > 1) {
      throw new SandboxError(`old_str is not unique (${count} matches); include more context`);
    }
    // Use a function as the replacement so JavaScript copies newStr verbatim.
    // (A plain string would treat "$$", "$&" and "$`" as special patterns and
    // silently corrupt code such as `$${amount}`.)
    writeFileSync(target, text.replace(oldStr, () => newStr), "utf8");
    return `updated ${relPath} (1 replacement)`;
  }

  async runTests(): Promise<string> {
    const argv = testCommand(this.sandbox.nodeBinary(), this.sandbox.mode);
    const result: CommandResult = await this.sandbox.run(argv, this.testTimeout);
    let status: string;
    if (result.timedOut) status = "TESTS_TIMEOUT";
    else if (result.exitCode === 0) status = "TESTS_PASSED";
    else status = "TESTS_FAILED";
    const body = result.output.trim();
    const summary = summarizeTestOutput(body);
    // Keep the summary even when the log is huge: cut the log, not the header.
    const head = `${status}\nexit_code=${result.exitCode}\n${summary}\n\n${FULL_OUTPUT_MARK}\n`;
    const room = Math.max(0, MAX_TOOL_RESULT - head.length);
    const full = body.length <= room ? body : truncate(body, room);
    return `${head}${full}`.replace(/\s+$/, "");
  }
}

/**
 * When an edit misses, quote the line in the file that is closest to what was
 * asked for. Models often get the words right and the spaces wrong; showing
 * the exact line lets the next edit copy it.
 */
export function explainMissingEdit(fileText: string, oldStr: string): string {
  const lines = fileText.split(/\r?\n/);
  const wanted = oldStr
    .split(/\r?\n/)
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter((line) => line.length >= 8)
    .sort((a, b) => b.length - a.length)[0];
  if (!wanted) {
    return "old_str not found in file. Read the file again and copy the exact text.";
  }
  const hits: number[] = [];
  for (let i = 0; i < lines.length; i++) {
    const have = lines[i]!.replace(/\s+/g, " ").trim();
    if (have.includes(wanted)) hits.push(i);
  }
  if (hits.length === 0) {
    return "old_str not found in file. Those lines do not appear in the file. Read the file again and copy the exact text.";
  }
  const shown = hits.slice(0, 3);
  const intro =
    hits.length === 1
      ? "old_str not found in file. This line matches apart from spacing or punctuation:"
      : "old_str not found in file. These lines match apart from spacing or punctuation:";
  const parts = [intro];
  for (const i of shown) parts.push(`line ${i + 1}: ${lines[i]}`);
  if (hits.length > shown.length) parts.push(`... and ${hits.length - shown.length} more`);
  parts.push("Copy one of those lines exactly, including spaces, and try the edit again.");
  return parts.join("\n");
}

function optionalLine(value: unknown, label: string): number | undefined {
  if (value === undefined || value === null || value === "") return undefined;
  const n = Number(value);
  if (!Number.isInteger(n)) throw new SandboxError(`${label} must be a whole number`);
  return n;
}

/** Line slice for read_file. A trailing newline does not count as an extra line. */
function sliceLines(relPath: string, text: string, startLine?: number, endLine?: number): string {
  if (text === "") throw new SandboxError(`${relPath} is empty`);
  const endedWithNewline = text.endsWith("\n");
  const split = text.split(/\r?\n/);
  const body = endedWithNewline ? split.slice(0, -1) : split;
  const total = body.length;
  const start = startLine ?? 1;
  const end = endLine ?? total;
  if (start < 1) throw new SandboxError("start_line must be 1 or greater");
  if (end < start) throw new SandboxError("end_line must be greater than or equal to start_line");
  if (start > total) {
    throw new SandboxError(`start_line ${start} is past the end of ${relPath} (${total} lines)`);
  }
  const cappedEnd = Math.min(end, total);
  const slice = body.slice(start - 1, cappedEnd).join("\n");
  const header = `${relPath} lines ${start}-${cappedEnd} of ${total} (this header is not part of the file)`;
  return `${header}\n${slice}`;
}

function compilePattern(pattern: string, caseSensitive: boolean): { regex: RegExp; note: string } {
  const flags = caseSensitive ? "" : "i";
  try {
    return { regex: new RegExp(pattern, flags), note: "" };
  } catch (err) {
    return {
      regex: new RegExp(escapeRegExp(pattern), flags),
      note:
        `Pattern was not a valid regular expression (${(err as Error).message}). ` +
        "Searched for the literal text instead.\n",
    };
  }
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function countOccurrences(haystack: string, needle: string): number {
  if (needle === "") return 0;
  let count = 0;
  let from = 0;
  while (true) {
    const idx = haystack.indexOf(needle, from);
    if (idx === -1) break;
    count += 1;
    from = idx + needle.length;
  }
  return count;
}

function walkFiles(root: string, visit: (file: string) => void): void {
  for (const name of readdirSync(root)) {
    if (SKIP_DIR_NAMES.has(name)) continue;
    const full = path.join(root, name);
    const st = statSync(full);
    if (st.isDirectory()) walkFiles(full, visit);
    else if (st.isFile()) visit(full);
  }
}

function collectFiles(root: string): string[] {
  if (statSync(root).isFile()) return [root];
  const files: string[] = [];
  walkFiles(root, (f) => files.push(f));
  files.sort();
  return files;
}
