import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { todayIst } from "@/lib/dates";
import { requestEmiDueReport } from "@/lib/lms/emi-report";
import { lmsFailureResponse } from "@/lib/lms/failures";
import { startEmiReportSchema } from "@/features/lms-sync/schemas";

// Step 1 of the EMI due sync: asks the LMS to build the report (Admin only). Returns the request id to pass to .../[requestId]/sync once the batch job is done.
// Every call starts a new batch job on the LMS, so the caller keeps the id instead of calling again.
export const POST = async (req: Request) => {
  const auth = await requireUser(["ADMIN"]);
  if ("error" in auth) return auth.error;

  const parsed = startEmiReportSchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid request" }, { status: 400 });
  const date = parsed.data.date ?? todayIst();

  try {
    const requestId = await requestEmiDueReport(date);
    await logAudit(auth.user.id, "lms.emi-report.request", "LmsReport", String(requestId), { date });
    return NextResponse.json({ requestId, date });
  } catch (error) {
    return lmsFailureResponse(error);
  }
};
