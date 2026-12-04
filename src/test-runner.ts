/**
 * How we start tests inside the sandbox.
 *
 * Eval cases use Node's built-in test runner (`node:test`), which needs no
 * network and no packages inside the copied repo. Because those cases are
 * TypeScript, we either:
 *   - rely on Node 22.6+ type stripping (`node --experimental-strip-types`), or
 *   - load `tsx` from *this* project's node_modules (already installed,
 *     works offline, used on Node 20).
 *
 * Docker mode always uses type stripping, because the optional image is
 * Node 22 and we do not mount the host's node_modules into the container.
 */

import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import type { SandboxMode } from "./sandbox.ts";

function nodeProbe(nodeBin: string): {
  major: number;
  minor: number;
  typescript: boolean;
} | null {
  const probe = spawnSync(
    nodeBin,
    [
      "-p",
      "JSON.stringify({v:process.versions.node,ts:!!process.features.typescript})",
    ],
    { encoding: "utf8", timeout: 5000 },
  );
  if (probe.error || probe.status !== 0) return null;
  let info: { v?: string; ts?: boolean };
  try {
    info = JSON.parse((probe.stdout || "").trim());
  } catch {
    return null;
  }
  const [major, minor] = String(info.v || "").split(".").map(Number);
  if (!Number.isFinite(major) || !Number.isFinite(minor)) return null;
  return { major, minor, typescript: info.ts === true };
}

/** Node 22.6+ can strip types; 23.6+ does it by default. */
export function nativeTypeStripping(nodeBin: string): "default" | "flag" | "no" {
  const ver = nodeProbe(nodeBin);
  if (!ver) return "no";
  // Some Node builds ship without the TypeScript integration ("not compiled
  // with TypeScript support"), even on versions that normally strip types.
  if (!ver.typescript) return "no";
  if (ver.major > 23 || (ver.major === 23 && ver.minor >= 6)) return "default";
  if (ver.major > 22 || (ver.major === 22 && ver.minor >= 6)) return "flag";
  return "no";
}

let tsxLoaderPath: string | null = null;

export function resolveTsxLoader(): string {
  if (tsxLoaderPath) return tsxLoaderPath;
  // import.meta.resolve looks in this package's node_modules, even though
  // the sandbox's current directory is a temp copy of some other repo.
  // createRequire is used instead because import.meta.resolve is not
  // available in every runner (e.g. Vitest's SSR transform).
  const require = createRequire(import.meta.url);
  tsxLoaderPath = require.resolve("tsx");
  return tsxLoaderPath;
}

/**
 * Node's default test discovery does not look for `.ts` files. When we fall
 * back to the `tsx` loader (Node builds without native type stripping, or
 * Node < 22.6), we have to name the test files ourselves. These mirror Node's
 * default patterns plus the TypeScript extensions.
 */
const TSX_TEST_GLOBS = [
  "**/*.test.{js,mjs,cjs,ts,mts,cts}",
  "**/*-test.{js,mjs,cjs,ts,mts,cts}",
  "**/*_test.{js,mjs,cjs,ts,mts,cts}",
  "**/test-*.{js,mjs,cjs,ts,mts,cts}",
  "**/test.{js,mjs,cjs,ts,mts,cts}",
  "**/test/**/*.{js,mjs,cjs,ts,mts,cts}",
];

/**
 * Build the argv for `sandbox.run(...)` that executes the case's tests.
 * `nodeBin` is `process.execPath` in subprocess mode, or `"node"` in Docker.
 */
export function testCommand(nodeBin: string, mode: SandboxMode): string[] {
  const tail = ["--test", "--test-reporter=spec"];
  if (mode === "docker") {
    return [nodeBin, "--experimental-strip-types", ...tail];
  }
  const support = nativeTypeStripping(nodeBin);
  if (support === "default") return [nodeBin, ...tail];
  if (support === "flag") return [nodeBin, "--experimental-strip-types", ...tail];
  return [nodeBin, "--import", resolveTsxLoader(), ...tail, ...TSX_TEST_GLOBS];
}
