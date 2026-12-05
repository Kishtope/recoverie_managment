import { NextResponse } from "next/server";
import { requireUser, ownCaseWhere } from "@/lib/auth";
import { callingWindowMessage, isWithinCallingWindow } from "@/lib/calling-window";
import { checkCallRules } from "@/lib/call-rules";
import { countCallsToday } from "@/lib/calls-today";
import { maskMobile } from "@/lib/mask";
import { prisma } from "@/lib/prisma";
import { getSetting } from "@/lib/settings";
import { pickCallerId } from "@/lib/telephony/caller-id";
import { TelephonyError } from "@/lib/telephony/errors";
import { devCallToolsEnabled, getTelephonyProvider } from "@/lib/telephony";
import { findPendingCall } from "@/lib/telephony/pending";
import { callItemSelect, toCallItem } from "@/lib/telephony/serialize";
import { startCallSchema } from "@/features/calls/schemas";

// Places a call from the agent to a customer through the telephony provider. Order of checks: window (403) -> case in scope (404) /
// closed (409) -> agent has no call waiting for an outcome (409) -> agent mobile or DeepCall agent id (400) -> create the Call -> ask the provider.
// The customer's real number is read from the DB here and goes only to the provider; the browser sends just "primary" or "alt".
export const POST = async (req: Request) => {
  const auth = await requireUser(["AGENT", "CALLER"]);
  if ("error" in auth) return auth.error;

  const parsed = startCallSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid request" }, { status: 400 });
  const { loanId, numberSlot } = parsed.data;

  // The window is an Admin setting (default 9 AM-7 PM IST).
  const window = await getSetting("calling.window");
  if (!isWithinCallingWindow(new Date(), window)) return NextResponse.json({ error: callingWindowMessage(window) }, { status: 403 });

  const loan = await prisma.loan.findFirst({
    where: { AND: [{ id: loanId }, ownCaseWhere(auth.user.id)] },
    select: { status: true, escalatedAt: true, customer: { select: { mobilePrimary: true, mobileAlt: true, doNotCall: true, phones: { select: { id: true, mobile: true } } } } },
  });
  if (!loan) return NextResponse.json({ error: "Case not found" }, { status: 404 });
  if (loan.status === "CLOSED") return NextResponse.json({ error: "This loan is closed" }, { status: 409 });

  // Compliance: dispute pause, do-not-call and the per-customer daily cap.
  const blocked = checkCallRules({ disputed: !!loan.escalatedAt, doNotCall: loan.customer.doNotCall, callsToday: await countCallsToday(loanId) });
  if (blocked) return NextResponse.json({ error: blocked.message, reason: blocked.reason }, { status: blocked.status });

  const pending = await findPendingCall(prisma, auth.user.id);
  if (pending) {
    return NextResponse.json(
      { error: `Record the outcome of your call with ${pending.loan?.customer.name ?? "the customer"} first`, loanId: pending.loanId },
      { status: 409 },
    );
  }

  // How the agent is reached depends on the provider: their mobile (mock/Sarv) or their DeepCall agent id (browser softphone).
  const provider = getTelephonyProvider();
  const agent = await prisma.user.findUnique({ where: { id: auth.user.id }, select: { mobile: true, deepcallAgentId: true } });
  if (provider.agentIdentity === "AGENT_ID") {
    if (!agent?.deepcallAgentId) return NextResponse.json({ error: "Ask Admin to add your DeepCall agent ID on the Team page" }, { status: 400 });
  } else if (!agent?.mobile) {
    return NextResponse.json({ error: "Add your mobile on the Team page first" }, { status: 400 });
  }

  const customerNumber =
    numberSlot === "primary"
      ? loan.customer.mobilePrimary
      : numberSlot === "alt"
        ? loan.customer.mobileAlt
        : (loan.customer.phones.find((ph) => `extra:${ph.id}` === numberSlot)?.mobile ?? null);
  if (!customerNumber) return NextResponse.json({ error: "This customer has no such number on file" }, { status: 400 });

  // The caller ID the customer will see, taken from the Admin pool (undefined = provider default). Only DeepCall uses it.
  const pool = provider.name === "DEEPCALL" ? await getSetting("telephony.callerIds") : [];
  const callerId = await pickCallerId(pool, await getSetting("telephony.callerIdStrategy"), async () => {
    const last = await prisma.call.findFirst({ where: { provider: "DEEPCALL", callerId: { in: pool } }, orderBy: { startedAt: "desc" }, select: { callerId: true } });
    return last?.callerId ?? null;
  });

  const created = await prisma.call.create({
    data: {
      provider: provider.name,
      direction: "OUTBOUND",
      loanId,
      agentId: auth.user.id,
      numberSlot: numberSlot.startsWith("extra:") ? "extra" : numberSlot,
      customerNumberMask: maskMobile(customerNumber),
      callerId,
    },
    select: { id: true },
  });

  try {
    const { providerCallId } = await provider.startCall({ callId: created.id, agentNumber: agent?.mobile ?? undefined, agentId: agent?.deepcallAgentId ?? undefined, customerNumber, callerId });
    // The webhook may already have filled the row by our call id; this only makes sure the provider id is stored.
    const call = await prisma.call.update({ where: { id: created.id }, data: { providerCallId }, select: callItemSelect });
    // Calling the customer back answers any of their missed calls on this case.
    await prisma.call.updateMany({
      where: { loanId, direction: "INBOUND", status: "MISSED", callbackResolvedAt: null },
      data: { callbackResolvedAt: new Date() },
    });
    return NextResponse.json({ call: toCallItem(call), canSimulate: devCallToolsEnabled() }, { status: 201 });
  } catch (error) {
    console.error("Telephony startCall failed", error);
    // A refusal the agent can act on (not logged in, DND number...) shows its own message; anything else stays a generic 502.
    const refusal = error instanceof TelephonyError ? error : null;
    // Only an INITIATED call may fail: a webhook may already have connected it, and a final status never changes.
    await prisma.call.updateMany({ where: { id: created.id, status: "INITIATED" }, data: { status: "FAILED", failureReason: refusal?.message ?? "Provider error", endedAt: new Date() } });
    if (refusal) return NextResponse.json({ error: refusal.message }, { status: refusal.status });
    return NextResponse.json({ error: "Couldn't place the call" }, { status: 502 });
  }
};
