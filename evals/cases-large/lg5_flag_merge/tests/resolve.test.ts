import { test } from "node:test";
import assert from "node:assert/strict";
import type { Ctx } from "../src/types.ts";
import {
  clearOverrides,
  setEnvOverride,
  setOrgOverride,
  setUserOverride,
} from "../src/service/overrides.ts";
import { banner, resolveSettings, setting } from "../src/service/resolve.ts";

const CTX: Ctx = { env: "prod", orgId: "acme", userId: "u1" };

test("with no overrides you get the standard settings", () => {
  clearOverrides();
  assert.equal(setting(CTX, "limits.maxSeats"), 25);
  assert.equal(setting(CTX, "notifications.digestHour"), 9);
});

test("later layers win: environment, then organisation, then user", () => {
  clearOverrides();
  setEnvOverride("prod", { ui: { theme: "dark", locale: "en-GB" } });
  setOrgOverride("acme", { ui: { theme: "light", locale: "fr-FR" } });
  setUserOverride("u1", { ui: { locale: "de-DE" } });
  assert.equal(setting(CTX, "ui.theme"), "light");
  assert.equal(setting(CTX, "ui.locale"), "de-DE");
});

test("changing one nested setting leaves its neighbours alone", () => {
  clearOverrides();
  setOrgOverride("acme", { limits: { exportRows: 100 } });
  const settings = resolveSettings(CTX);
  assert.equal(settings.limits.exportRows, 100);
  assert.equal(settings.limits.apiPerMinute, 600);
  assert.equal(settings.limits.maxSeats, 25);
});

test("an organisation can switch a standard-on feature off", () => {
  clearOverrides();
  setOrgOverride("acme", { flags: { newCheckout: { enabled: false } } });
  assert.equal(resolveSettings(CTX).flags.newCheckout!.enabled, false);
  assert.equal(resolveSettings(CTX).flags.newCheckout!.percent, 100);
});

test("a user can set the digest to midnight", () => {
  clearOverrides();
  setUserOverride("u1", { notifications: { digestHour: 0 } });
  assert.equal(setting(CTX, "notifications.digestHour"), 0);
});

test("an empty banner clears the standard banner", () => {
  clearOverrides();
  setOrgOverride("acme", { ui: { banner: "" } });
  assert.equal(banner(CTX), "");
});

test("a seat limit of null means unlimited", () => {
  clearOverrides();
  setOrgOverride("acme", { limits: { maxSeats: null } });
  assert.equal(setting(CTX, "limits.maxSeats"), null);
});

test("an array override replaces the standard list", () => {
  clearOverrides();
  setOrgOverride("acme", { ui: { features: ["reports"] } });
  assert.deepEqual(setting(CTX, "ui.features"), ["reports"]);
});
