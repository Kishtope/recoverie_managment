import { z } from "zod";
import { FIELD_VISIT_OUTCOMES } from "./types";

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date");

// Cash, UPI and cheque are what a field agent can take at the door (a subset of PAYMENT_MODES).
export const FIELD_PAYMENT_MODES = ["CASH", "UPI", "CHEQUE"] as const;
export const FIELD_PAYMENT_MODE_LABELS: Record<(typeof FIELD_PAYMENT_MODES)[number], string> = { CASH: "Cash", UPI: "UPI", CHEQUE: "Cheque" };

// Body of POST /api/field-visits: send a case to the field (optionally straight to a field agent, due on a day; default today).
export const createFieldVisitSchema = z.object({
  loanId: z.string().min(1, "Choose a case"),
  fieldAgentId: z.string().min(1).optional(),
  dueOn: day.optional(),
});
export type CreateFieldVisitInput = z.infer<typeof createFieldVisitSchema>;

// What the field agent records after meeting (or not meeting) the customer. Money outcomes need an amount and a mode; a promise needs a date and an amount.
// Photo and location are optional: the photo goes through its own upload, the location is sent with check-in.
export const fieldVisitOutcomeSchema = z
  .object({
    outcome: z.enum(FIELD_VISIT_OUTCOMES, { error: "Choose what happened" }),
    collectedAmount: z.number({ error: "Enter the amount collected" }).positive("Amount must be more than 0").max(10_000_000, "Amount is too large").optional(),
    paymentMode: z.enum(FIELD_PAYMENT_MODES, { error: "Choose how it was paid" }).optional(),
    ptpDate: day.optional(),
    ptpAmount: z.number({ error: "Enter the promised amount" }).positive("Amount must be more than 0").max(10_000_000, "Amount is too large").optional(),
    remarks: z.string().trim().max(500, "At most 500 characters").optional(),
  })
  .superRefine((v, ctx) => {
    if (v.outcome === "PAID" || v.outcome === "PART_PAID") {
      if (v.collectedAmount === undefined) ctx.addIssue({ code: "custom", path: ["collectedAmount"], message: "Enter the amount collected" });
      if (!v.paymentMode) ctx.addIssue({ code: "custom", path: ["paymentMode"], message: "Choose how it was paid" });
    }
    if (v.outcome === "PTP") {
      if (!v.ptpDate) ctx.addIssue({ code: "custom", path: ["ptpDate"], message: "Pick the promised date" });
      if (v.ptpAmount === undefined) ctx.addIssue({ code: "custom", path: ["ptpAmount"], message: "Enter the promised amount" });
    }
    if (v.outcome === "REFUSED_DISPUTE" && !v.remarks) ctx.addIssue({ code: "custom", path: ["remarks"], message: "Say what the customer said" });
  });
export type FieldVisitOutcomeInput = z.infer<typeof fieldVisitOutcomeSchema>;

// Body of PATCH /api/field-visits/[id]: one action per request.
export const updateFieldVisitSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("assign"), fieldAgentId: z.string().min(1).nullable(), dueOn: day.optional() }),
  z.object({ action: z.literal("cancel") }),
  z.object({ action: z.literal("check-in"), lat: z.number().min(-90).max(90).optional(), lng: z.number().min(-180).max(180).optional() }),
  z.object({ action: z.literal("outcome"), outcome: fieldVisitOutcomeSchema }),
]);
export type UpdateFieldVisitInput = z.infer<typeof updateFieldVisitSchema>;
