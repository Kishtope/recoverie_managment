import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import type { RateCorrectionsResponse } from "@/features/rate-corrections/types";

// The history of rate corrections, newest first, paged. Admin only.
export const GET = async (req: Request) => {
  const auth = await requireUser(["ADMIN"]);
  if ("error" in auth) return auth.error;

  const sp = new URL(req.url).searchParams;
  const page = Math.max(1, Number(sp.get("page")) || 1);
  const pageSize = Math.min(50, Math.max(1, Number(sp.get("pageSize")) || 10));

  const [rows, total] = await Promise.all([
    prisma.loanCorrection.findMany({
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: { loan: { select: { agreementNo: true, customer: { select: { name: true } } } } },
    }),
    prisma.loanCorrection.count(),
  ]);
  const people = await prisma.user.findMany({ where: { id: { in: [...new Set(rows.map((r) => r.byId))] } }, select: { id: true, name: true } });
  const nameOf = new Map(people.map((p) => [p.id, p.name]));

  const body: RateCorrectionsResponse = {
    items: rows.map((r) => ({
      id: r.id,
      loanId: r.loanId,
      agreementNo: r.loan.agreementNo,
      customerName: r.loan.customer.name,
      field: r.field === "roi" ? "roi" : "emiAmount",
      fromValue: r.fromValue?.toNumber() ?? null,
      toValue: r.toValue.toNumber(),
      reason: r.reason,
      by: nameOf.get(r.byId) ?? null,
      createdAt: r.createdAt.toISOString(),
    })),
    total,
    page,
    pageSize,
  };
  return NextResponse.json(body);
};
