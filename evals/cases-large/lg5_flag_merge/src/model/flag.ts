import type { FlagSetting, Settings } from "../types.ts";

export function flagNames(settings: Settings): string[] {
  return Object.keys(settings.flags).sort();
}

export function validateFlag(name: string, flag: FlagSetting): void {
  if (typeof flag.enabled !== "boolean") throw new Error(`flag ${name}: enabled must be true or false`);
  if (!Number.isFinite(flag.percent) || flag.percent < 0 || flag.percent > 100) {
    throw new Error(`flag ${name}: percent must be 0 to 100`);
  }
}

export function describeFlag(name: string, flag: FlagSetting): string {
  if (!flag.enabled) return `${name}: off`;
  return flag.percent >= 100 ? `${name}: on` : `${name}: on for ${flag.percent}%`;
}
