import type { Prisma } from "@/generated/prisma/client";
import { fromDbDate, toDbDate, todayIst } from "@/lib/dates";
import { prisma } from "@/lib/prisma";
import type { PartPaymentItem, PartPaymentState } from "@/features/part-payments/types";

// The columns every part-payment query needs.
export const partPaymentSelect = {
  id: true,
  loanId: true,
  agreedAmount: true,
  startedOn: true,
  nextPaymentOn: true,
  remarks: true,
  status: true,
  createdBy: { select: { name: true } },
} satisfies Prisma.PartPaymentSelect;
export type PartPaymentRow = Prisma.PartPaymentGetPayload<{ select: typeof partPaymentSelect }>;

// Whole days from `from` to `to` (both "yyyy-MM-dd"); negative when `to` is earlier.
const daysBetween = (from: string, to: string) => Math.round((toDbDate(to).getTime() - toDbDate(from).getTime()) / 86_400_000);

// Money received on each commitment's loan on or after the day it started, by commitment id. Payments are the source of truth, so imported ones count too.
export const loadPaid = async (rows: { id: string; loanId: string; startedOn: Date }[]) => {
  const paid = new Map<string, number>(rows.map((r) => [r.id, 0]));
  if (rows.length === 0) return paid;
  const earliest = rows.reduce((min, r) => (r.startedOn < min ? r.startedOn : min), rows[0].startedOn);
  const payments = await prisma.payment.findMany({ where: { loanId: { in: [...new Set(rows.map((r) => r.loanId))] }, paidOn: { gte: earliest } }, select: { loanId: true, paidOn: true, amount: true } });
  for (const r of rows) {
    const sum = payments.filter((p) => p.loanId === r.loanId && p.paidOn >= r.startedOn).reduce((total, p) => total + p.amount.toNumber(), 0);
    paid.set(r.id, sum);
  }
  return paid;
};

// True when `paid` covers `agreed`; compared in whole paise so float drift (0.1 + 0.2) can never block completion.
export const isCovered = (agreed: number, paid: number) => Math.round(paid * 100) >= Math.round(agreed * 100);

// Marks ACTIVE commitments whose payments now cover the agreed amount as COMPLETED (idempotent; safe to call on every read). Returns the paid map for `rows`.
export const completeCovered = async (rows: PartPaymentRow[]) => {
  const paid = await loadPaid(rows);
  const covered = rows.filter((r) => r.status === "ACTIVE" && isCovered(r.agreedAmount.toNumber(), paid.get(r.id) ?? 0));
  if (covered.length > 0) {
    await prisma.partPayment.updateMany({ where: { id: { in: covered.map((r) => r.id) }, status: "ACTIVE" }, data: { status: "COMPLETED", closedAt: new Date() } });
    for (const r of covered) r.status = "COMPLETED";
  }
  return paid;
};

// Shapes a row and its paid amount into the item the pages show, with the state worked out for `today`.
export const toPartPaymentItem = (row: PartPaymentRow, paid: number, today: string = todayIst()): PartPaymentItem => {
  const agreedAmount = row.agreedAmount.toNumber();
  const nextPaymentOn = fromDbDate(row.nextPaymentOn) as string;
  // Rounded to paise so 89.1 + 10.9 never leaves a floating-point crumb.
  const balance = Math.max(Math.round((agreedAmount - paid) * 100) / 100, 0);
  const daysLeft = daysBetween(today, nextPaymentOn);
  const state: PartPaymentState = row.status === "ACTIVE" ? (daysLeft < 0 ? "OVERDUE" : "ACTIVE") : row.status;
  return {
    id: row.id,
    loanId: row.loanId,
    agreedAmount,
    paid,
    balance,
    startedOn: fromDbDate(row.startedOn) as string,
    nextPaymentOn,
    daysLeft,
    remarks: row.remarks,
    state,
    createdByName: row.createdBy.name,
  };
};
