import { test } from "node:test";
import assert from "node:assert/strict";
// The module is not in the repo until the fix creates it. A static import
// would fail the harness typecheck, so the missing file is an expected error.
// @ts-expect-error formatCents.ts is intentionally absent.
import { formatCents } from "./formatCents.ts";

test("zero", () => {
  assert.equal(formatCents(0), "$0.00");
});

test("under a dollar", () => {
  assert.equal(formatCents(5), "$0.05");
  assert.equal(formatCents(99), "$0.99");
});

test("dollars and cents", () => {
  assert.equal(formatCents(100), "$1.00");
  assert.equal(formatCents(199), "$1.99");
});

test("negative", () => {
  assert.equal(formatCents(-50), "-$0.50");
  assert.equal(formatCents(-101), "-$1.01");
});
