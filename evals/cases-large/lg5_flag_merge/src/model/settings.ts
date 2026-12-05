import type { Settings } from "../types.ts";
import { validateFlag } from "./flag.ts";

/** Throws if the resolved settings are not usable. */
export function validateSettings(settings: Settings): Settings {
  for (const [name, flag] of Object.entries(settings.flags)) validateFlag(name, flag);
  const { maxSeats, exportRows, apiPerMinute } = settings.limits;
  if (maxSeats !== null && (!Number.isInteger(maxSeats) || maxSeats < 0)) {
    throw new Error("maxSeats must be a whole number or null");
  }
  if (!Number.isInteger(exportRows) || exportRows < 0) throw new Error("exportRows must be 0 or more");
  if (!Number.isInteger(apiPerMinute) || apiPerMinute < 0) throw new Error("apiPerMinute must be 0 or more");
  const hour = settings.notifications.digestHour;
  if (!Number.isInteger(hour) || hour < 0 || hour > 23) throw new Error("digestHour must be 0 to 23");
  if (settings.ui.theme !== "light" && settings.ui.theme !== "dark") throw new Error("theme must be light or dark");
  return settings;
}

export function seatsLabel(settings: Settings): string {
  return settings.limits.maxSeats === null ? "unlimited seats" : `${settings.limits.maxSeats} seats`;
}
