import { after, NextResponse } from "next/server";
import { finishEmiDueSync, startEmiDueSync, SyncAlreadyDoneError, SyncBusyError } from "@/lib/lms/emi-due-sync";
import { hasValidSecret } from "@/lib/secret";

// The daily sync's trigger: an external scheduler calls this with header x-cron-secret = CRON_SECRET (no login, so the secret is the only protection;
// an empty / missing CRON_SECRET rejects everything). Starts the same sync as the Refresh button and answers 202 while it finishes in the background.
export const POST = async (req: Request) => {
  if (!hasValidSecret(req, "x-cron-secret", process.env.CRON_SECRET)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const run = await startEmiDueSync("CRON");
    after(() => finishEmiDueSync(run));
    return NextResponse.json({ run }, { status: 202 });
  } catch (error) {
    // Today's report is already saved: the daily trigger firing again is harmless, not an error.
    if (error instanceof SyncAlreadyDoneError) return NextResponse.json({ skipped: true, message: error.message });
    if (error instanceof SyncBusyError) return NextResponse.json({ error: error.message }, { status: 409 });
    throw error;
  }
};
