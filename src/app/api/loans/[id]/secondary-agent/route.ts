import { NextResponse } from "next/server";
import { logAudit } from "@/lib/audit";
import { loanScopeWhere, requireUser, userScopeWhere } from "@/lib/auth";
import { todayIst } from "@/lib/dates";
import { agentTakesBucket, parseBuckets } from "@/lib/dpd-bucket";
import { agentTakesProduct } from "@/lib/product-fit";
import { notify } from "@/lib/notifications";
import { prisma } from "@/lib/prisma";
import { secondaryAgentSchema } from "@/features/cases/schemas";

// Sets (or removes) the backup agent of an active case. The backup can see the case and work it (call, outcomes, payments) alongside the primary
// agent, who stays the owner for the dashboard and reports. Admin: anyone; Manager: agents in their team; Agency owner: their agency. The backup must be
// an active agent / caller inside the caller's user scope, not the primary agent, and (if limited to DPD buckets) allowed this case's bucket.
export const PATCH = async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const auth = await requireUser(["ADMIN", "MANAGER", "AGENCY_OWNER"]);
  if ("error" in auth) return auth.error;
  const { id } = await ctx.params;

  const parsed = secondaryAgentSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid request" }, { status: 400 });
  const { agentId } = parsed.data;

  const loan = await prisma.loan.findFirst({
    where: { AND: [{ id }, loanScopeWhere(auth.user)] },
    select: { status: true, dpd: true, productId: true, secondaryAgentId: true, allocations: { where: { active: true }, take: 1, select: { agentId: true } } },
  });
  if (!loan) return NextResponse.json({ error: "Case not found" }, { status: 404 });
  if (loan.status === "CLOSED") return NextResponse.json({ error: "This loan is closed" }, { status: 409 });

  if (agentId) {
    if (loan.allocations[0]?.agentId === agentId) return NextResponse.json({ error: "This agent already holds the case" }, { status: 409 });
    const agent = await prisma.user.findFirst({
      where: { AND: [userScopeWhere(auth.user), { id: agentId, status: "ACTIVE", role: { in: ["AGENT", "CALLER"] } }] },
      select: { id: true, name: true, dpdBuckets: true, products: { select: { id: true } } },
    });
    if (!agent) return NextResponse.json({ error: "Choose an agent inside your team" }, { status: 400 });
    if (!agentTakesBucket(parseBuckets(agent.dpdBuckets), loan.dpd)) return NextResponse.json({ error: `${agent.name} is not given cases in this DPD bucket` }, { status: 400 });
    if (!agentTakesProduct(agent.products.map((x) => x.id), loan.productId)) return NextResponse.json({ error: `${agent.name} is not given cases of this product` }, { status: 400 });
  }

  await prisma.$transaction(async (tx) => {
    await tx.loan.update({ where: { id }, data: { secondaryAgentId: agentId } });
    if (agentId && agentId !== loan.secondaryAgentId) await notify(tx, [{ userId: agentId, type: "REASSIGNED", loanId: id, day: todayIst() }]);
  });
  await logAudit(auth.user.id, "loan.secondary_agent.set", "Loan", id, { from: loan.secondaryAgentId, to: agentId });
  return NextResponse.json({ ok: true });
};
