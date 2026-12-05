import { CALLING_WINDOW, NOT_REACHABLE_LIMIT, SETTLEMENT_MANAGER_LIMIT_PCT, SETTLEMENT_VALIDITY_DAYS } from "@/lib/constants";

// Settings an Admin can change, with the value used when the database has no row for them.
export type CallingWindow = { startHour: number; endHour: number };

// The DPD buckets that can carry their own Manager waiver limit (a case with no DPD uses the general limit). null = use the general limit.
export const LIMIT_BUCKETS = ["0-30", "31-60", "61-90", "90+"] as const;
export type SettlementDpdLimits = Record<(typeof LIMIT_BUCKETS)[number], number | null>;

export type SettingValues = {
  "calling.window": CallingWindow;
  "followUp.notReachableTries": number;
  "ptp.graceDays": number;
  "settlement.managerLimitPct": number;
  "settlement.validityDays": number;
  "settlement.dpdLimits": SettlementDpdLimits;
  "dashboard.monthlyTargetPct": number | null;
  "telephony.callerIds": string[];
  "telephony.callerIdStrategy": "random" | "round_robin";
};
export type SettingKey = keyof SettingValues;

export const SETTING_KEYS = ["calling.window", "followUp.notReachableTries", "ptp.graceDays", "settlement.managerLimitPct", "settlement.validityDays", "settlement.dpdLimits", "dashboard.monthlyTargetPct", "telephony.callerIds", "telephony.callerIdStrategy"] as const;

// Defaults come from lib/constants.ts so there is one place that says what "normal" is.
export const SETTING_DEFAULTS: SettingValues = {
  "calling.window": { startHour: CALLING_WINDOW.startHour, endHour: CALLING_WINDOW.endHour },
  "followUp.notReachableTries": NOT_REACHABLE_LIMIT,
  "ptp.graceDays": 0,
  "settlement.managerLimitPct": SETTLEMENT_MANAGER_LIMIT_PCT,
  "settlement.validityDays": SETTLEMENT_VALIDITY_DAYS,
  "settlement.dpdLimits": { "0-30": null, "31-60": null, "61-90": null, "90+": null },
  "dashboard.monthlyTargetPct": null,
  "telephony.callerIds": [],
  "telephony.callerIdStrategy": "random",
};
