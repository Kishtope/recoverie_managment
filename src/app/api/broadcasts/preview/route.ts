import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { loadAudienceLoans, parseNumbers, planRecipients, summarisePlan } from "@/lib/broadcast";
import { maskMobile } from "@/lib/mask";
import { broadcastPreviewSchema, MAX_BROADCAST_RECIPIENTS } from "@/features/broadcasts/schemas";
import type { BroadcastPreview } from "@/features/broadcasts/types";

// Counts who a broadcast would reach before anything is saved: how many can be messaged, how many are skipped and why, which pasted entries are not valid numbers,
// and the first few filled-in messages (numbers masked) as examples. Admin only.
export const POST = async (req: Request) => {
  const auth = await requireUser(["ADMIN"]);
  if ("error" in auth) return auth.error;

  const parsed = broadcastPreviewSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid audience" }, { status: 400 });
  const v = parsed.data;

  const loans = v.useFilters ? await loadAudienceLoans(auth.user, v.filters) : [];
  const { valid, invalid } = parseNumbers(v.numbers);
  const plan = planRecipients(v.body, loans, valid);
  if (plan.length > MAX_BROADCAST_RECIPIENTS) return NextResponse.json({ error: `That is more than ${MAX_BROADCAST_RECIPIENTS} recipients. Narrow the filters or split it in two.` }, { status: 400 });

  const body: BroadcastPreview = {
    ...summarisePlan(plan),
    invalidNumbers: invalid.slice(0, 20),
    sample: plan.filter((r) => r.status === "PENDING").slice(0, 3).map((r) => ({ customerName: r.customerName, mobile: maskMobile(r.mobile) ?? "", text: r.text })),
  };
  return NextResponse.json(body);
};
