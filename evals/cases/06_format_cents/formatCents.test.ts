import { test } from "node:test";
import assert from "node:assert/strict";

// Loaded at runtime so a missing file is an assertion failure, not a crash
// while the test file itself is imported. The specifier is not a literal so
// the harness typecheck does not require formatCents.ts to exist yet.
async function formatCents(cents: number): Promise<string> {
  const spec: string = "./formatCents.ts";
  let mod: { formatCents: (n: number) => string };
  try {
    mod = (await import(spec)) as { formatCents: (n: number) => string };
  } catch {
    assert.fail("formatCents.ts is missing");
  }
  return mod.formatCents(cents);
}

test("zero", async () => {
  assert.equal(await formatCents(0), "$0.00");
});

test("under a dollar", async () => {
  assert.equal(await formatCents(5), "$0.05");
  assert.equal(await formatCents(99), "$0.99");
});

test("dollars and cents", async () => {
  assert.equal(await formatCents(100), "$1.00");
  assert.equal(await formatCents(199), "$1.99");
});

test("negative", async () => {
  assert.equal(await formatCents(-50), "-$0.50");
  assert.equal(await formatCents(-101), "-$1.01");
});
