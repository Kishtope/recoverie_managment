import { NextResponse } from "next/server";
import { requireUser, loanScopeWhere, userScopeWhere, type CurrentUser } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { prisma } from "@/lib/prisma";
import { moveCase } from "@/lib/reassign-case";
import { capAssignments, loadAllocationAgency } from "@/lib/agency-allocation";
import { planAllocation, type PlanLoan } from "@/lib/allocation-plan";
import { agentTakesBucket, parseBuckets } from "@/lib/dpd-bucket";
import { agentTakesProduct } from "@/lib/product-fit";
import { findPendingCall } from "@/lib/telephony/pending";
import { bulkReassignSchema } from "@/features/cases/schemas";
import type { BulkReassignResult } from "@/features/cases/types";

// Moves several selected cases to one agent, or (Admin / Manager) spreads them across one agency's members. Same rules as the single reassign
// (caller's scope, active agent, closed loans refused) but a case that cannot move is skipped with a reason instead of failing the whole batch.
export const POST = async (req: Request) => {
  const auth = await requireUser(["ADMIN", "MANAGER", "AGENCY_OWNER"]);
  if ("error" in auth) return auth.error;

  const parsed = bulkReassignSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid request" }, { status: 400 });
  const { loanIds, agentId, agencyId } = parsed.data;
  if (agencyId) {
    if (auth.user.role === "AGENCY_OWNER") return NextResponse.json({ error: "You don't have access to this" }, { status: 403 });
    return reassignToAgency(auth.user, loanIds, agencyId);
  }

  const agent = await prisma.user.findFirst({
    where: { AND: [userScopeWhere(auth.user), { id: agentId!, status: "ACTIVE", role: { in: ["AGENT", "CALLER", "AGENCY_OWNER"] } }] },
    select: { id: true, name: true, agencyId: true, dpdBuckets: true, products: { select: { id: true } } },
  });
  if (!agent) return NextResponse.json({ error: "Choose an agent inside your team" }, { status: 400 });
  const agentBuckets = parseBuckets(agent.dpdBuckets);
  const agentProductIds = agent.products.map((x) => x.id);

  const loans = await prisma.loan.findMany({
    where: { AND: [{ id: { in: loanIds } }, loanScopeWhere(auth.user)] },
    select: { id: true, status: true, dpd: true, productId: true, allocations: { where: { active: true }, take: 1, select: { id: true, agentId: true } } },
  });
  const found = new Map(loans.map((l) => [l.id, l]));

  const skipped: BulkReassignResult["skipped"] = [];
  const movable: { loanId: string; currentAllocationId: string | null }[] = [];
  for (const loanId of loanIds) {
    const loan = found.get(loanId);
    const current = loan?.allocations[0];
    if (!loan) skipped.push({ loanId, reason: "Case not found" });
    else if (loan.status === "CLOSED") skipped.push({ loanId, reason: "Loan is closed" });
    else if (!agentTakesBucket(agentBuckets, loan.dpd)) skipped.push({ loanId, reason: `${agent.name} is not given cases in this DPD bucket` });
    else if (!agentTakesProduct(agentProductIds, loan.productId)) skipped.push({ loanId, reason: `${agent.name} is not given cases of this product` });
    else if (current?.agentId === agent.id) skipped.push({ loanId, reason: `Already allocated to ${agent.name}` });
    else if (current?.agentId && (await findPendingCall(prisma, current.agentId, loanId))) skipped.push({ loanId, reason: "The current agent still has to record a call outcome" });
    else movable.push({ loanId, currentAllocationId: current?.id ?? null });
  }

  const now = new Date();
  await prisma.$transaction(async (tx) => {
    for (const m of movable) await moveCase(tx, { loanId: m.loanId, currentAllocationId: m.currentAllocationId, agent, actedBy: auth.user.id, now });
  });
  if (movable.length) await logAudit(auth.user.id, "loan.bulk_reassign", "Loan", undefined, { to: agent.id, moved: movable.length, loanIds: movable.map((m) => m.loanId) });

  return NextResponse.json({ moved: movable.length, skipped } satisfies BulkReassignResult);
};

// Agency path: the selected cases are dealt out across the agency's active members by the same engine as bulk-allocate (equal count, each member's
// product / DPD settings respected). Skipped with a reason: not found, closed, already with the agency, outside the agency's branches, a call outcome
// still owed, no member who takes the case, or the agency's case limit reached. The batch is audited once.
const reassignToAgency = async (user: CurrentUser, loanIds: string[], agencyId: string) => {
  const loaded = await loadAllocationAgency(user, agencyId);
  if (!loaded.ok) return NextResponse.json({ error: loaded.error }, { status: 400 });
  const { agency, members, remaining } = loaded;

  const loans = await prisma.loan.findMany({
    where: { AND: [{ id: { in: loanIds } }, loanScopeWhere(user)] },
    select: { id: true, status: true, dpd: true, productId: true, company: true, branch: true, overdueAmount: true, allocations: { where: { active: true }, take: 1, select: { id: true, agentId: true, agencyId: true } } },
  });
  const found = new Map(loans.map((l) => [l.id, l]));
  // Same pairs as the agency's branch access; the where object is reused so the rule lives in one place.
  const branchOk = (company: string | null, branch: string | null) => {
    const where = loaded.loanWhere as { OR?: { company: string; branch: string }[] };
    return !where.OR || where.OR.some((p) => p.company === company && p.branch === branch);
  };

  const skipped: BulkReassignResult["skipped"] = [];
  const movable: PlanLoan[] = [];
  const currentOf = new Map<string, string | null>();
  for (const loanId of loanIds) {
    const loan = found.get(loanId);
    const current = loan?.allocations[0];
    if (!loan) skipped.push({ loanId, reason: "Case not found" });
    else if (loan.status === "CLOSED") skipped.push({ loanId, reason: "Loan is closed" });
    else if (current?.agencyId === agency.id) skipped.push({ loanId, reason: `Already with ${agency.name}` });
    else if (!branchOk(loan.company, loan.branch)) skipped.push({ loanId, reason: `Outside ${agency.name}'s branches` });
    else if (current?.agentId && (await findPendingCall(prisma, current.agentId, loanId))) skipped.push({ loanId, reason: "The current agent still has to record a call outcome" });
    else {
      movable.push({ id: loan.id, dpd: loan.dpd, overdueAmount: loan.overdueAmount?.toNumber() ?? 0, company: loan.company, branch: loan.branch, productId: loan.productId });
      currentOf.set(loan.id, current?.id ?? null);
    }
  }

  const planned = planAllocation(movable, members.map((m) => ({ id: m.id, load: m._count.allocations, branches: m.access.map((a) => `${a.company}|${a.branch}`), buckets: parseBuckets(m.dpdBuckets), productIds: m.products.map((x) => x.id) })), "EQUAL");
  const plan = capAssignments(planned, remaining);
  const capped = new Set(plan.unassigned.filter((id) => !planned.unassigned.includes(id)));
  for (const loanId of plan.unassigned) skipped.push({ loanId, reason: capped.has(loanId) ? "Agency case limit reached" : `No member of ${agency.name} takes this case's product / DPD` });

  const agencyOf = new Map(members.map((m) => [m.id, m.agencyId]));
  const now = new Date();
  await prisma.$transaction(async (tx) => {
    for (const a of plan.assignments) await moveCase(tx, { loanId: a.loanId, currentAllocationId: currentOf.get(a.loanId) ?? null, agent: { id: a.agentId, agencyId: agencyOf.get(a.agentId) ?? null }, actedBy: user.id, now });
  });
  if (plan.assignments.length) await logAudit(user.id, "loan.bulk_reassign", "Loan", undefined, { toAgency: agency.id, moved: plan.assignments.length, loanIds: plan.assignments.map((a) => a.loanId) });

  return NextResponse.json({ moved: plan.assignments.length, skipped } satisfies BulkReassignResult);
};
