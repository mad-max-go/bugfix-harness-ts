import type { Settings } from "../types.ts";

/** The standard settings every organisation starts from. */
export const DEFAULTS: Settings = {
  flags: {
    newCheckout: { enabled: true, percent: 100 },
    betaSearch: { enabled: false, percent: 0 },
    darkLaunchBilling: { enabled: true, percent: 10 },
    inlineHelp: { enabled: true, percent: 100 },
    csvImport: { enabled: true, percent: 100 },
  },
  limits: {
    maxSeats: 25,
    exportRows: 5_000,
    apiPerMinute: 600,
  },
  ui: {
    banner: "Welcome back! Have you tried the new reports?",
    theme: "light",
    locale: "en-US",
    features: ["reports", "invoices", "contacts"],
  },
  notifications: {
    email: true,
    digestHour: 9,
  },
};

/** Settings that differ by environment, applied on top of the defaults. */
export const ENV_OVERRIDES = {
  dev: {
    limits: { apiPerMinute: 6_000 },
    ui: { banner: "DEV BUILD" },
    flags: { betaSearch: { enabled: true, percent: 100 } },
  },
  staging: {
    ui: { banner: "STAGING" },
    flags: { betaSearch: { enabled: true, percent: 50 } },
  },
  prod: {},
} as const;
