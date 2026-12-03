import { z } from "zod";

// Body of POST /api/loans/[id]/rate-correction: the corrected ROI (% a year) and / or EMI amount, with the reason it is being corrected. At least one value is needed.
export const rateCorrectionSchema = z
  .object({
    roi: z.number({ error: "Enter the ROI as a number" }).min(0.01, "ROI must be more than 0").max(100, "ROI can't be more than 100").multipleOf(0.01, "Use at most two decimals").optional(),
    emiAmount: z.number({ error: "Enter the EMI as a number" }).positive("EMI must be more than 0").max(99_999_999, "EMI is too large").multipleOf(0.01, "Use at most two decimals").optional(),
    reason: z.string().trim().min(5, "Give a reason (at least 5 characters)").max(300, "Keep the reason under 300 characters"),
  })
  .refine((v) => v.roi !== undefined || v.emiAmount !== undefined, { message: "Enter a new ROI or a new EMI", path: ["roi"] });
export type RateCorrectionInput = z.infer<typeof rateCorrectionSchema>;
