import { NextResponse } from "next/server";
import { generateDueNotifications } from "@/lib/notifications-job";
import { hasValidSecret } from "@/lib/secret";
import { notifyExpiringSettlements } from "@/lib/settlement-notify";
import { expireSettlements, reconcileOpenSettlements } from "@/lib/settlements-job";

// The morning job's trigger: an external scheduler calls this with header x-cron-secret = CRON_SECRET (no login, so the secret is the only
// protection; an empty / missing CRON_SECRET rejects everything). Creates today's follow-up-due and PTP-due notifications, once each, completes settlements the payments already cover, expires approved ones past their deadline, and warns agents two days before an offer lapses.
export const POST = async (req: Request) => {
  if (!hasValidSecret(req, "x-cron-secret", process.env.CRON_SECRET)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const due = await generateDueNotifications();
  // Payments first, so an offer paid on its last day completes instead of expiring.
  const { completed } = await reconcileOpenSettlements();
  const { expired } = await expireSettlements();
  const { expiring } = await notifyExpiringSettlements();
  return NextResponse.json({ ...due, completed, expired, expiring });
};
