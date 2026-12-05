import { test } from "node:test";
import assert from "node:assert/strict";
import type { Ctx } from "../src/types.ts";
import { clearOverrides, setOrgOverride } from "../src/service/overrides.ts";
import { enabledFlags, isOn } from "../src/service/rollout.ts";
import { checkSeats } from "../src/service/entitlements.ts";
import { planDigest } from "../src/service/digest.ts";

const CTX: Ctx = { env: "prod", orgId: "acme", userId: "u1" };

test("a flag that is on for everyone is on", () => {
  clearOverrides();
  assert.equal(isOn(CTX, "newCheckout"), true);
  assert.equal(isOn(CTX, "betaSearch"), false);
});

test("raising a rollout to 100 percent switches the flag on", () => {
  clearOverrides();
  setOrgOverride("acme", { flags: { betaSearch: { enabled: true, percent: 100 } } });
  assert.deepEqual(enabledFlags(CTX).includes("betaSearch"), true);
});

test("a flag the organisation turned off stays off at 100 percent", () => {
  clearOverrides();
  setOrgOverride("acme", { flags: { inlineHelp: { enabled: false } } });
  assert.equal(isOn(CTX, "inlineHelp"), false);
  assert.equal(enabledFlags(CTX).includes("inlineHelp"), false);
});

test("an unlimited seat limit lets the organisation keep adding seats", () => {
  clearOverrides();
  assert.equal(checkSeats(CTX, 25).allowed, false);
  setOrgOverride("acme", { limits: { maxSeats: null } });
  assert.deepEqual(checkSeats(CTX, 500), { allowed: true, used: 500, limit: null, remaining: null });
});

test("the digest plan follows the chosen hour", () => {
  clearOverrides();
  setOrgOverride("acme", { notifications: { digestHour: 18 } });
  assert.deepEqual(planDigest(CTX), { send: true, at: "18:00" });
});
