import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { getEmiDueReport } from "@/lib/lms/emi-report";
import { syncEmiDue } from "@/lib/lms/emi-sync";
import { lmsFailureResponse } from "@/lib/lms/failures";
import { syncEmiReportSchema } from "@/features/lms-sync/schemas";

// Step 2 of the EMI due sync (Admin only): reads the report for the request id and refreshes overdue amount, pending EMIs, penalty charges and EMI on
// loans we already hold. A dry run (the default) only reports what would change; send { "apply": true } to write it. Answers 202 while the LMS is still
// building the report, so the caller tries again later. Loans are never created or closed here, and CLOSED loans are skipped.
export const POST = async (req: Request, ctx: { params: Promise<{ requestId: string }> }) => {
  const auth = await requireUser(["ADMIN"]);
  if ("error" in auth) return auth.error;

  const { requestId: raw } = await ctx.params;
  const requestId = Number(raw);
  if (!Number.isInteger(requestId) || requestId <= 0) return NextResponse.json({ error: "Invalid request id" }, { status: 400 });

  const parsed = syncEmiReportSchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid request" }, { status: 400 });
  const { apply } = parsed.data;

  try {
    const report = await getEmiDueReport(requestId);
    if (report.state === "PENDING") {
      return NextResponse.json({ state: "PENDING", message: `The LMS is still building this report (${report.jobState}). Try again in a minute.` }, { status: 202 });
    }

    const plan = await syncEmiDue(report.rows, apply);
    const summary = { reportRows: report.rows.length, toUpdate: plan.changes.length, unchanged: plan.unchanged, notInApp: plan.notInApp, closed: plan.closed, invalid: plan.invalid };
    if (apply) await logAudit(auth.user.id, "lms.emi-report.sync", "LmsReport", String(requestId), summary);

    // A dry run also lists a few of the planned changes so the Admin can eyeball them before applying.
    return NextResponse.json({ state: "READY", applied: apply, summary, sample: apply ? [] : plan.changes.slice(0, 10) });
  } catch (error) {
    return lmsFailureResponse(error);
  }
};
