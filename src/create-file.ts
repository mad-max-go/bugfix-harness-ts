/**
 * create_file: write a brand-new text file inside the sandbox.
 *
 * Edits stay on edit_file. This tool refuses to overwrite, and it refuses
 * a path that would land outside the copied repo — including a symlink
 * whose real target leaves the sandbox.
 */

import { lstatSync, mkdirSync, realpathSync, writeFileSync } from "node:fs";
import path from "node:path";
import { Sandbox, SandboxError } from "./sandbox.ts";

export const CREATE_FILE_NAME = "create_file";

export const CREATE_FILE_SCHEMA: Record<string, unknown> = {
  type: "function",
  function: {
    name: CREATE_FILE_NAME,
    description:
      "Create a new UTF-8 file. Fails if the path exists or leaves the repo. Creates missing parent directories.",
    parameters: {
      type: "object",
      properties: {
        path: {
          type: "string",
          description: "New file path, relative to the repo root.",
        },
        contents: {
          type: "string",
          description: "Full UTF-8 contents of the new file.",
        },
      },
      required: ["path", "contents"],
      additionalProperties: false,
    },
  },
};

function toPosix(p: string): string {
  return p.split(path.sep).join("/");
}

/** True when `candidate` is `root` or a path inside it. Both must be real paths. */
function staysInside(root: string, candidate: string): boolean {
  const rel = path.relative(root, candidate);
  return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel));
}

/**
 * Lexical checks (absolute paths, `..`) come from Sandbox.resolve.
 * Then walk each existing component with lstat so a symlink cannot point
 * the write outside the copied repo. Missing tail components are fine —
 * those are the directories we are about to create.
 */
function resolveNewFile(sandbox: Sandbox, relPath: string): string {
  const lexical = sandbox.resolve(relPath);
  const root = realpathSync(sandbox.workdir);
  const rel = path.relative(path.resolve(sandbox.workdir), lexical);
  const parts = rel.split(path.sep).filter((part) => part.length > 0);
  if (parts.length === 0) throw new SandboxError(`not a file path: ${relPath}`);

  let cursor = root;
  for (let i = 0; i < parts.length; i++) {
    const next = path.join(cursor, parts[i]!);
    const last = i === parts.length - 1;
    let st;
    try {
      st = lstatSync(next);
    } catch (err) {
      const code = (err as NodeJS.ErrnoException).code;
      if (code === "ENOENT") return lexical;
      if (code === "ENOTDIR") throw new SandboxError(`not a directory: ${relPath}`);
      throw new SandboxError(`path escapes sandbox: ${relPath}`);
    }
    if (st.isSymbolicLink()) {
      let real: string;
      try {
        real = realpathSync(next);
      } catch {
        // Dangling or looping link: following it could create a file outside.
        throw new SandboxError(`path escapes sandbox: ${relPath}`);
      }
      if (!staysInside(root, real)) throw new SandboxError(`path escapes sandbox: ${relPath}`);
      if (last) throw new SandboxError(`file already exists: ${relPath}`);
      cursor = real;
      continue;
    }
    if (last) {
      if (st.isFile()) throw new SandboxError(`file already exists: ${relPath}`);
      throw new SandboxError(`not a file: ${relPath}`);
    }
    if (!st.isDirectory()) throw new SandboxError(`not a directory: ${relPath}`);
    cursor = next;
  }
  return lexical;
}

/**
 * Create `relPath` with `contents`. Does not replace an existing file
 * (use edit_file for that). There is no overwrite flag: a second way to
 * write would be easy to call by accident, and it would add a parameter
 * to every prompt.
 */
export function createFile(sandbox: Sandbox, relPath: string, contents: unknown): string {
  if (typeof contents !== "string") throw new SandboxError("contents must be a string");
  const target = resolveNewFile(sandbox, relPath);
  const parent = path.dirname(target);
  mkdirSync(parent, { recursive: true });
  const root = realpathSync(sandbox.workdir);
  let parentReal: string;
  try {
    parentReal = realpathSync(parent);
  } catch {
    throw new SandboxError(`path escapes sandbox: ${relPath}`);
  }
  if (!staysInside(root, parentReal)) throw new SandboxError(`path escapes sandbox: ${relPath}`);
  try {
    // "wx" fails if the final path already exists, including as a symlink.
    writeFileSync(target, contents, { encoding: "utf8", flag: "wx" });
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code;
    if (code === "EEXIST") throw new SandboxError(`file already exists: ${relPath}`);
    if (code === "EISDIR") throw new SandboxError(`not a file: ${relPath}`);
    throw err;
  }
  const shown = toPosix(path.relative(sandbox.workdir, target));
  return `created ${shown}`;
}
