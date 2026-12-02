import { after, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { finishEmiDueSync, getLatestEmiSync, startEmiDueSync, SyncBusyError } from "@/lib/lms/emi-due-sync";

// Latest sync state for the Refresh button (Admin / Manager): whether one is running and how the last one ended.
export const GET = async () => {
  const auth = await requireUser(["ADMIN", "MANAGER"]);
  if ("error" in auth) return auth.error;
  return NextResponse.json({ run: await getLatestEmiSync() });
};

// Starts the EMI Due Report sync for today (Admin / Manager). Answers 202 at once and finishes in the background: the page polls GET for the result.
// Only one sync runs at a time; a second request gets 409.
export const POST = async () => {
  const auth = await requireUser(["ADMIN", "MANAGER"]);
  if ("error" in auth) return auth.error;
  try {
    const run = await startEmiDueSync(auth.user.id);
    after(() => finishEmiDueSync(run));
    return NextResponse.json({ run }, { status: 202 });
  } catch (error) {
    if (error instanceof SyncBusyError) return NextResponse.json({ error: error.message }, { status: 409 });
    throw error;
  }
};
