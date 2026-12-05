import { z } from "zod";
import { SETTLEMENT_MAX_VALIDITY_DAYS } from "@/lib/constants";

// One DPD bucket's Manager limit: a percentage, or null to fall back to the general limit.
const bucketLimit = z.number({ error: "Enter a percentage" }).min(0, "0 to 100").max(100, "0 to 100").nullable();

// Body of PUT /api/settings: any subset of the settings; every present value is validated. Numbers arrive as numbers (the form converts).
export const updateSettingsSchema = z
  .object({
    "calling.window": z
      .object({
        startHour: z.number({ error: "Enter the opening hour" }).int("Whole hours only").min(0, "0 to 23").max(23, "0 to 23"),
        endHour: z.number({ error: "Enter the closing hour" }).int("Whole hours only").min(1, "1 to 24").max(24, "1 to 24"),
      })
      .refine((w) => w.startHour < w.endHour, { message: "Closing hour must be after the opening hour", path: ["endHour"] }),
    "followUp.notReachableTries": z.number({ error: "Enter a number" }).int("Whole numbers only").min(1, "At least 1").max(10, "At most 10"),
    "ptp.graceDays": z.number({ error: "Enter a number" }).int("Whole numbers only").min(0, "0 or more").max(30, "At most 30"),
    "settlement.managerLimitPct": z.number({ error: "Enter a percentage" }).min(0, "0 to 100").max(100, "0 to 100"),
    "settlement.validityDays": z.number({ error: "Enter a number" }).int("Whole numbers only").min(1, "At least 1").max(SETTLEMENT_MAX_VALIDITY_DAYS, `At most ${SETTLEMENT_MAX_VALIDITY_DAYS}`),
    // A Manager limit per DPD bucket; null (empty in the form) means "use the general limit".
    "settlement.dpdLimits": z.object({
      "0-30": bucketLimit,
      "31-60": bucketLimit,
      "61-90": bucketLimit,
      "90+": bucketLimit,
    }),
    "dashboard.monthlyTargetPct": z.number({ error: "Enter a percentage" }).min(0, "0 to 100").max(100, "0 to 100").nullable(),
    // Caller IDs (CLI) customers may see on a call: 10-13 digits each, no repeats.
    "telephony.callerIds": z
      .array(z.string().regex(/^\d{10,13}$/, "Each caller ID must be 10 to 13 digits, no spaces"))
      .max(50, "At most 50 caller IDs")
      .refine((ids) => new Set(ids).size === ids.length, { message: "Caller IDs must not repeat" }),
    "telephony.callerIdStrategy": z.enum(["random", "round_robin"], { error: "Choose random or round-robin" }),
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, { message: "Nothing to update" });

export type UpdateSettingsInput = z.infer<typeof updateSettingsSchema>;
