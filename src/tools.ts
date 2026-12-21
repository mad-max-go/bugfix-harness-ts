/**
 * The tools the agent is allowed to use, plus their JSON schemas
 * (so the model knows the name, arguments, and purpose of each one).
 *
 * There is no general "run a shell command" tool — only run_tests
 * (Node's built-in test runner) plus file list / read / search / edit / create.
 */

import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { CREATE_FILE_NAME, CREATE_FILE_SCHEMA, createFile } from "./create-file.ts";
import { Sandbox, SandboxError, type CommandResult } from "./sandbox.ts";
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
    "List files under a directory in the sandbox, recursively. Paths are relative to the repo root.",
    {
      path: {
        type: "string",
        description: "Directory to list, relative to the repo root. Defaults to '.'.",
      },
    },
  ),
  schema(
    "read_file",
    "Read a UTF-8 text file in the sandbox.",
    {
      path: {
        type: "string",
        description: "File path relative to the repo root.",
      },
    },
    ["path"],
  ),
  schema(
    "search",
    "Search file contents with a regular expression (grep-like). Returns path:line:text matches.",
    {
      pattern: {
        type: "string",
        description: "JavaScript regular expression to search for.",
      },
      path: {
        type: "string",
        description: "File or directory to search, relative to the repo root. Defaults to '.'.",
      },
    },
    ["pattern"],
  ),
  schema(
    "edit_file",
    "Replace exactly one occurrence of old_str with new_str in a file. Fails if the string is missing or appears more than once.",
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
  CREATE_FILE_SCHEMA,
  schema(
    "run_tests",
    "Run the repo's tests with Node's built-in test runner (`node --test`) and return the output. A zero exit code means the tests passed.",
    {},
  ),
  schema(
    "finish",
    "End the session. Call this after you have run tests and are done, whether or not they passed.",
    {
      summary: {
        type: "string",
        description: "Short description of what changed and the test outcome.",
      },
      success: {
        type: "boolean",
        description: "True if you believe the tests now pass.",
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
      read_file: (a) => this.readFile(String(a.path ?? "")),
      search: (a) => this.search(String(a.pattern ?? ""), String(a.path ?? ".")),
      edit_file: (a) => this.editFile(String(a.path ?? ""), String(a.old_str ?? ""), String(a.new_str ?? "")),
      [CREATE_FILE_NAME]: (a) => createFile(this.sandbox, String(a.path ?? ""), a.contents),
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
    return entries.length ? entries.join("\n") : "(no files)";
  }

  readFile(relPath: string): string {
    const target = this.sandbox.resolve(relPath);
    if (!existsSync(target)) throw new SandboxError(`path not found: ${relPath}`);
    if (!statSync(target).isFile()) throw new SandboxError(`not a file: ${relPath}`);
    return truncate(readFileSync(target, "utf8"));
  }

  search(pattern: string, relPath = "."): string {
    let regex: RegExp;
    try {
      regex = new RegExp(pattern);
    } catch (err) {
      throw new SandboxError(`invalid regular expression: ${(err as Error).message}`);
    }
    const root = this.sandbox.resolve(relPath);
    if (!existsSync(root)) throw new SandboxError(`path not found: ${relPath}`);
    const files = collectFiles(root);
    const matches: string[] = [];
    for (const filePath of files) {
      let text: string;
      try {
        text = readFileSync(filePath, "utf8");
      } catch {
        continue;
      }
      const rel = toPosix(path.relative(this.sandbox.workdir, filePath));
      const lines = text.split(/\r?\n/);
      for (let i = 0; i < lines.length; i++) {
        if (regex.test(lines[i]!)) {
          matches.push(`${rel}:${i + 1}:${lines[i]}`);
          if (matches.length >= SEARCH_CAP) {
            matches.push(`...[stopped after ${SEARCH_CAP} matches]`);
            return matches.join("\n");
          }
        }
        // regex.test with the global flag advances lastIndex; ours is not global,
        // but reset anyway so a later line can match the same pattern.
        regex.lastIndex = 0;
      }
    }
    return matches.length ? matches.join("\n") : "no matches";
  }

  editFile(relPath: string, oldStr: string, newStr: string): string {
    const target = this.sandbox.resolve(relPath);
    if (!existsSync(target) || !statSync(target).isFile()) {
      throw new SandboxError(`path not found: ${relPath}`);
    }
    const text = readFileSync(target, "utf8");
    const count = countOccurrences(text, oldStr);
    if (count === 0) throw new SandboxError("old_str not found in file");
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
    const body = truncate(result.output.trim());
    return `${status}\nexit_code=${result.exitCode}\n${body}`.replace(/\s+$/, "");
  }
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
