import { NextResponse } from "next/server";
import type { Prisma } from "@/generated/prisma/client";
import { requireUser, loanScopeWhere, ownCaseWhere } from "@/lib/auth";
import { isWorkerRole } from "@/lib/constants";
import { toDbDate, todayIst } from "@/lib/dates";
import { partyWhere } from "@/lib/follow-up-where";
import { maskMobile } from "@/lib/mask";
import { completeCovered, partPaymentSelect, toPartPaymentItem } from "@/lib/part-payment";
import { prisma } from "@/lib/prisma";
import { PART_PAYMENT_FILTERS, type PartPaymentFilter, type PartPaymentListItem } from "@/features/part-payments/types";

// Lists part-payment plans on the cases the caller may see (a worker: their own cases), for the Follow-ups "Part payment" tab. filter=active (open plans, default),
// overdue (open with the next payment date passed) or done (completed or cancelled). Soonest next payment date first. Plans that payments have already covered are
// marked completed first, so an imported payment moves a plan out of Active without anyone touching it.
export const GET = async (req: Request) => {
  const auth = await requireUser(["ADMIN", "MANAGER", "AGENCY_OWNER", "AGENT", "CALLER"]);
  if ("error" in auth) return auth.error;

  const sp = new URL(req.url).searchParams;
  const q = sp.get("q")?.trim();
  const raw = sp.get("filter");
  const filter: PartPaymentFilter = (PART_PAYMENT_FILTERS as readonly string[]).includes(raw ?? "") ? (raw as PartPaymentFilter) : "active";
  const page = Math.max(1, Number.parseInt(sp.get("page") ?? "1", 10) || 1);
  const pageSize = Math.min(100, Math.max(1, Number.parseInt(sp.get("pageSize") ?? "10", 10) || 10));
  const today = todayIst();

  const loanWhere: Prisma.LoanWhereInput = {
    AND: [
      isWorkerRole(auth.user.role) ? ownCaseWhere(auth.user.id) : loanScopeWhere(auth.user),
      partyWhere(sp.get("party")),
      q ? { OR: [{ agreementNo: { contains: q } }, { customer: { name: { contains: q } } }] } : {},
    ],
  };

  // Settle whatever payments have covered before filtering by status.
  const open = await prisma.partPayment.findMany({ where: { status: "ACTIVE", loan: loanWhere }, select: partPaymentSelect });
  await completeCovered(open);

  const where: Prisma.PartPaymentWhereInput =
    filter === "done"
      ? { status: { in: ["COMPLETED", "CANCELLED"] }, loan: loanWhere }
      : filter === "overdue"
        ? { status: "ACTIVE", nextPaymentOn: { lt: toDbDate(today) }, loan: loanWhere }
        : { status: "ACTIVE", loan: loanWhere };

  const [rows, total] = await Promise.all([
    prisma.partPayment.findMany({
      where,
      select: {
        ...partPaymentSelect,
        loan: {
          select: {
            agreementNo: true,
            dpd: true,
            customer: { select: { name: true, mobilePrimary: true } },
            allocations: { where: { active: true }, take: 1, select: { agent: { select: { id: true, name: true } } } },
          },
        },
      },
      orderBy: filter === "done" ? [{ closedAt: "desc" }, { id: "asc" }] : [{ nextPaymentOn: "asc" }, { id: "asc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.partPayment.count({ where }),
  ]);

  const paid = await completeCovered(rows);
  const items: PartPaymentListItem[] = rows.map((r) => ({
    ...toPartPaymentItem(r, paid.get(r.id) ?? 0, today),
    agreementNo: r.loan.agreementNo,
    customerName: r.loan.customer.name,
    mobile: maskMobile(r.loan.customer.mobilePrimary),
    dpd: r.loan.dpd,
    agent: r.loan.allocations[0]?.agent ?? null,
  }));
  return NextResponse.json({ items, total, page, pageSize });
};
