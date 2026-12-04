import { z } from "zod";
import { DISPUTE_CATEGORIES, OUTCOMES, OUTCOME_DETAILS } from "@/lib/constants";
import { DPD_BUCKETS } from "@/lib/dpd-bucket";
import { todayIst } from "@/lib/dates";

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a valid date");
const amount = z.number({ error: "Enter an amount" }).positive("Amount must be more than 0").max(99_999_999);
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Pick a valid time");

// One promised instalment: the day the customer says they will pay and how much.
export const ptpInstalmentSchema = z.object({
  date: z.string({ error: "Pick the promised date" }).regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a valid date"),
  amount,
});
export type PtpInstalmentInput = z.infer<typeof ptpInstalmentSchema>;
// A promise can be split into up to this many dated instalments.
export const MAX_PTP_INSTALMENTS = 6;
// Who a voice note came from.
export const VOICE_SOURCES = ["CUSTOMER", "RETAILER"] as const;

// One customer answer sent with an outcome. Only the question id and the answer travel: the server copies the question text itself.
export const responseSchema = z.object({
  questionId: z.string().min(1),
  response: z.string().trim().min(1, "Write the customer's answer").max(1000, "Keep each answer under 1000 characters"),
  remarks: z.string().trim().max(500, "Keep remarks under 500 characters").optional(),
});
export type ResponseInput = z.infer<typeof responseSchema>;

// Validates an outcome form / POST body. Which fields are required depends on the outcome; fields that don't apply are dropped.
// `today` is injectable so tests can pin the date; past follow-up dates and future payment dates are rejected.
export const buildDispositionSchema = (today: string = todayIst()) =>
  z
    .object({
      outcome: z.enum(OUTCOMES, { error: "Choose an outcome" }),
      outcomeDetail: z.enum(OUTCOME_DETAILS).optional(),
      ptpDate: day.optional(),
      ptpAmount: amount.optional(),
      // 1-6 dated instalments; the older single ptpDate + ptpAmount pair is still accepted as a one-row plan.
      ptpPlan: z.array(ptpInstalmentSchema).min(1, "Add at least one promised date").max(MAX_PTP_INSTALMENTS, `At most ${MAX_PTP_INSTALMENTS} dates`).optional(),
      voiceSource: z.enum(VOICE_SOURCES).optional(),
      voiceNote: z.string().trim().max(500, "Keep the voice note under 500 characters").optional(),
      paidAmount: amount.optional(),
      paymentDate: day.optional(),
      transactionRef: z.string().trim().max(100, "Keep the reference under 100 characters").optional(),
      callbackTime: time.optional(),
      nextFollowUpOn: day.optional(),
      reason: z.string().trim().max(500, "Keep this under 500 characters").optional(),
      category: z.enum(DISPUTE_CATEGORIES).optional(),
      remarks: z.string().trim().max(1000, "Keep remarks under 1000 characters").optional(),
      responses: z.array(responseSchema).max(50).optional(),
    })
    .superRefine((v, ctx) => {
      const need = (field: keyof typeof v, message: string) => {
        const value = v[field];
        if (value === undefined || value === "") ctx.addIssue({ code: "custom", path: [field], message });
      };
      const detail = v.outcomeDetail;
      if (detail && (detail === "NO_ANSWER" || detail === "BUSY" ? v.outcome !== "NOT_REACHABLE" : v.outcome !== "REFUSED_DISPUTE")) {
        ctx.addIssue({ code: "custom", path: ["outcomeDetail"], message: "This detail doesn't match the outcome" });
      }
      if (v.outcome === "PTP") {
        if (!v.ptpPlan) {
          need("ptpDate", "Enter the promised date");
          need("ptpAmount", "Enter the promised amount");
        } else {
          const dates = v.ptpPlan.map((r) => r.date);
          if (new Set(dates).size !== dates.length) ctx.addIssue({ code: "custom", path: ["ptpPlan"], message: "Each promised date must be different" });
          v.ptpPlan.forEach((r, i) => {
            if (r.date < today) ctx.addIssue({ code: "custom", path: ["ptpPlan", i, "date"], message: "Date can't be in the past" });
          });
        }
      }
      // A voice note needs its source and the source needs a note: both or neither.
      const voiceText = v.voiceNote ?? "";
      if (v.voiceSource && !voiceText) ctx.addIssue({ code: "custom", path: ["voiceNote"], message: "Write what the customer or retailer said" });
      if (!v.voiceSource && voiceText) ctx.addIssue({ code: "custom", path: ["voiceSource"], message: "Choose customer or retailer" });
      if (v.outcome === "PAID" || v.outcome === "PART_PAID") {
        need("paidAmount", "Enter the amount paid");
        need("paymentDate", "Enter the payment date");
      }
      if (v.outcome === "PART_PAID") need("nextFollowUpOn", "Pick the next follow-up date");
      if (v.outcome === "CALLBACK") {
        need("nextFollowUpOn", "Pick the callback date");
        need("callbackTime", "Pick the callback time");
      }
      if (v.outcome === "REFUSED_DISPUTE") {
        if (detail === "REFUSED") need("reason", "Enter the reason for refusing");
        else if (detail === "DISPUTE") {
          need("category", "Choose a dispute category");
          need("reason", "Describe the dispute");
        }
      }
      // Remarks are required for every outcome: they say what was actually discussed.
      need("remarks", "Remarks are required");
      for (const field of ["ptpDate", "nextFollowUpOn"] as const) {
        const value = v[field];
        if (value && value < today) ctx.addIssue({ code: "custom", path: [field], message: "Date can't be in the past" });
      }
      if (v.paymentDate && v.paymentDate > today) ctx.addIssue({ code: "custom", path: ["paymentDate"], message: "Payment date can't be in the future" });
      const ids = (v.responses ?? []).map((r) => r.questionId);
      if (new Set(ids).size !== ids.length) ctx.addIssue({ code: "custom", path: ["responses"], message: "A question was answered twice" });
    })
    .transform((v) => {
      // The promise as dated instalments, earliest first; an old single-date payload becomes one row.
      const plan =
        v.outcome !== "PTP"
          ? undefined
          : (v.ptpPlan ?? (v.ptpDate && v.ptpAmount !== undefined ? [{ date: v.ptpDate, amount: v.ptpAmount }] : undefined))?.slice().sort((a, b) => a.date.localeCompare(b.date));
      const planTotal = plan ? Math.round(plan.reduce((sum, r) => sum + r.amount, 0) * 100) / 100 : undefined;
      const paid = v.outcome === "PAID" || v.outcome === "PART_PAID";
      const refusedOrDispute = v.outcome === "REFUSED_DISPUTE";
      return {
        outcome: v.outcome,
        outcomeDetail: v.outcomeDetail,
        ptpPlan: plan,
        // Summary kept on the Disposition: the earliest promised day and the total promised.
        ptpDate: plan?.[0]?.date,
        ptpAmount: planTotal,
        voiceSource: v.voiceSource && v.voiceNote ? v.voiceSource : undefined,
        voiceNote: v.voiceSource && v.voiceNote ? v.voiceNote : undefined,
        paidAmount: paid ? v.paidAmount : undefined,
        paymentDate: paid ? v.paymentDate : undefined,
        transactionRef: v.outcome === "PAID" ? v.transactionRef || undefined : undefined,
        callbackTime: v.outcome === "CALLBACK" ? v.callbackTime : undefined,
        nextFollowUpOn: v.outcome === "PART_PAID" || v.outcome === "CALLBACK" || v.outcome === "NOT_REACHABLE" || v.outcome === "OTHER" ? v.nextFollowUpOn : undefined,
        reason: v.outcome === "CALLBACK" || refusedOrDispute || v.outcome === "NOT_INTERESTED" ? v.reason || undefined : undefined,
        category: v.outcomeDetail === "DISPUTE" ? v.category : undefined,
        remarks: v.remarks || undefined,
        responses: v.responses?.map((r) => ({ ...r, remarks: r.remarks || undefined })) ?? [],
      };
    });

export type DispositionFormInput = z.input<ReturnType<typeof buildDispositionSchema>>;
export type DispositionValues = z.output<ReturnType<typeof buildDispositionSchema>>;

// Body of POST /api/loans/[id]/reassign: the agent the case moves to.
export const reassignSchema = z.object({ agentId: z.string().min(1, "Choose an agent") });
export type ReassignInput = z.infer<typeof reassignSchema>;

// Body of PATCH /api/loans/[id]/secondary-agent: the backup agent, or null to remove the backup.
export const secondaryAgentSchema = z.object({ agentId: z.string().min(1, "Choose an agent").nullable() });
export type SecondaryAgentInput = z.infer<typeof secondaryAgentSchema>;

// Body of PATCH /api/loans/[id]: an Admin or Manager corrects the case's overdue amount (in rupees, two decimals at most).
export const updateOverdueSchema = z.object({
  overdueAmount: z.number({ error: "Enter the overdue amount" }).min(0, "Amount can't be negative").max(9_999_999_999.99, "Amount is too large").multipleOf(0.01, "Use at most two decimals"),
});
export type UpdateOverdueInput = z.infer<typeof updateOverdueSchema>;

// Body of POST /api/loans/[id]/compliance: a manager lifts a dispute pause or sets / clears the customer's do-not-call flag.
export const complianceSchema = z.object({ action: z.enum(["RESOLVE_DISPUTE", "SET_DO_NOT_CALL", "CLEAR_DO_NOT_CALL"]) });
export type ComplianceInput = z.infer<typeof complianceSchema>;

// Body of POST /api/loans/bulk-reassign: up to 200 selected cases move to one agent, or are spread across one agency's members (exactly one of the two).
export const bulkReassignSchema = z
  .object({
    loanIds: z.array(z.string().min(1)).min(1, "Select at least one case").max(200, "Select at most 200 cases at a time"),
    agentId: z.string().min(1).optional(),
    agencyId: z.string().min(1).optional(),
  })
  .superRefine((v, ctx) => {
    if (!v.agentId && !v.agencyId) ctx.addIssue({ code: "custom", path: ["agentId"], message: "Choose an agent or an agency" });
    if (v.agentId && v.agencyId) ctx.addIssue({ code: "custom", path: ["agencyId"], message: "Choose an agent or an agency, not both" });
  });
export type BulkReassignInput = z.infer<typeof bulkReassignSchema>;

// Fields of the allocation engine body, kept apart from the refined schema because zod can't `.omit()` a refined object (the import upload reuses these).
export const autoAllocateFields = z.object({
  rule: z.enum(["EQUAL", "BUCKET", "BRANCH", "AMOUNT"]),
  agentIds: z.array(z.string().min(1)).max(100, "Choose at most 100 people").default([]),
  // One agency whose active members share the cases (instead of choosing people). Admin / Manager only.
  agencyId: z.string().min(1).optional(),
  // Only allocate cases in this DPD bucket ("all" = every unassigned case).
  bucket: z.enum(["all", ...DPD_BUCKETS]).default("all"),
  // Only allocate cases of these products (empty = every product).
  productIds: z.array(z.string().min(1)).max(100).default([]),
  dryRun: z.boolean().default(false),
});

// Body of POST /api/allocation/auto: split the unassigned cases between the chosen people (or one agency's members) by a rule; dryRun only previews.
export const autoAllocateSchema = autoAllocateFields.superRefine((v, ctx) => {
  if (v.agentIds.length === 0 && !v.agencyId) ctx.addIssue({ code: "custom", path: ["agentIds"], message: "Choose at least one person or an agency" });
  if (v.agentIds.length > 0 && v.agencyId) ctx.addIssue({ code: "custom", path: ["agencyId"], message: "Choose people or an agency, not both" });
});
export type AutoAllocateInput = z.input<typeof autoAllocateSchema>;
