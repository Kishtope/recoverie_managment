import { z } from "zod";
import { PAYMENT_MODES } from "@/features/payments/schemas";

// Body of POST /api/loans/[id]/part-payments (shared by the form and the route). The route also checks that the next payment date is not in the past.
// "Paid now" is optional; when given it is recorded as a payment, so it needs a mode, and it must leave a balance (a full payment is just a payment).
export const createPartPaymentSchema = z
  .object({
    agreedAmount: z.number({ error: "Enter the total amount the customer agreed to pay" }).positive("Amount must be more than 0").max(10_000_000, "Amount is too large"),
    paidNow: z.number({ error: "Enter a valid amount" }).min(0, "Amount cannot be negative").max(10_000_000, "Amount is too large").optional(),
    mode: z.enum(PAYMENT_MODES, { error: "Choose how it was paid" }).optional(),
    nextPaymentOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick the day the next payment is due"),
    remarks: z.string().trim().max(500, "At most 500 characters").optional(),
  })
  .superRefine((v, ctx) => {
    const paid = v.paidNow ?? 0;
    if (paid >= v.agreedAmount) ctx.addIssue({ code: "custom", path: ["paidNow"], message: "Paid now must be less than the agreed amount. Record a payment instead." });
    if (paid > 0 && !v.mode) ctx.addIssue({ code: "custom", path: ["mode"], message: "Choose how it was paid" });
  });
export type CreatePartPaymentInput = z.infer<typeof createPartPaymentSchema>;

// Body of PATCH /api/part-payments/[id].
export const updatePartPaymentSchema = z.object({ action: z.literal("cancel") });
export type UpdatePartPaymentInput = z.infer<typeof updatePartPaymentSchema>;
