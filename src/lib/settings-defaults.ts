import { CALLING_WINDOW, NOT_REACHABLE_LIMIT, SETTLEMENT_MANAGER_LIMIT_PCT, SETTLEMENT_VALIDITY_DAYS } from "@/lib/constants";

// Settings an Admin can change, with the value used when the database has no row for them.
export type CallingWindow = { startHour: number; endHour: number };

export type SettingValues = {
  "calling.window": CallingWindow;
  "followUp.notReachableTries": number;
  "ptp.graceDays": number;
  "settlement.managerLimitPct": number;
  "settlement.validityDays": number;
  "dashboard.monthlyTargetPct": number | null;
};
export type SettingKey = keyof SettingValues;

export const SETTING_KEYS = ["calling.window", "followUp.notReachableTries", "ptp.graceDays", "settlement.managerLimitPct", "settlement.validityDays", "dashboard.monthlyTargetPct"] as const;

// Defaults come from lib/constants.ts so there is one place that says what "normal" is.
export const SETTING_DEFAULTS: SettingValues = {
  "calling.window": { startHour: CALLING_WINDOW.startHour, endHour: CALLING_WINDOW.endHour },
  "followUp.notReachableTries": NOT_REACHABLE_LIMIT,
  "ptp.graceDays": 0,
  "settlement.managerLimitPct": SETTLEMENT_MANAGER_LIMIT_PCT,
  "settlement.validityDays": SETTLEMENT_VALIDITY_DAYS,
  "dashboard.monthlyTargetPct": null,
};
