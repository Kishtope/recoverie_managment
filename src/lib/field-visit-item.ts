import type { Prisma } from "@/generated/prisma/client";
import { fromDbDate } from "@/lib/dates";
import { maskMobile } from "@/lib/mask";
import type { FieldVisitItem } from "@/features/field-visits/types";

// What the list needs from a visit, its loan, the customer and the payment (for the receipt number).
export const fieldVisitSelect = {
  id: true,
  loanId: true,
  status: true,
  source: true,
  dueOn: true,
  checkInAt: true,
  outcome: true,
  visitedAt: true,
  collectedAmount: true,
  paymentMode: true,
  ptpDate: true,
  ptpAmount: true,
  photoKey: true,
  remarks: true,
  createdAt: true,
  fieldAgent: { select: { id: true, name: true } },
  payment: { select: { receiptNo: true } },
  loan: {
    select: {
      agreementNo: true,
      dpd: true,
      overdueAmount: true,
      customer: { select: { name: true, mobilePrimary: true, address: true, area: true, pin: true, landmark: true } },
    },
  },
} satisfies Prisma.FieldVisitSelect;

type VisitRow = Prisma.FieldVisitGetPayload<{ select: typeof fieldVisitSelect }>;

// Turns a database row into the plain item the client uses (masked mobile, "yyyy-MM-dd" dates, numbers instead of Decimals).
export const toFieldVisitItem = (v: VisitRow): FieldVisitItem => ({
  id: v.id,
  loanId: v.loanId,
  agreementNo: v.loan.agreementNo,
  customerName: v.loan.customer.name,
  mobile: maskMobile(v.loan.customer.mobilePrimary),
  address: v.loan.customer.address,
  area: v.loan.customer.area,
  pin: v.loan.customer.pin,
  landmark: v.loan.customer.landmark,
  dpd: v.loan.dpd,
  overdueAmount: v.loan.overdueAmount?.toNumber() ?? null,
  status: v.status,
  source: v.source,
  dueOn: fromDbDate(v.dueOn) as string,
  fieldAgent: v.fieldAgent,
  checkInAt: v.checkInAt?.toISOString() ?? null,
  outcome: v.outcome,
  visitedAt: v.visitedAt?.toISOString() ?? null,
  collectedAmount: v.collectedAmount?.toNumber() ?? null,
  paymentMode: v.paymentMode,
  receiptNo: v.payment?.receiptNo ?? null,
  ptpDate: fromDbDate(v.ptpDate),
  ptpAmount: v.ptpAmount?.toNumber() ?? null,
  hasPhoto: !!v.photoKey,
  remarks: v.remarks,
  createdAt: v.createdAt.toISOString(),
});

// The "yyyy-MM-dd" day compared against in each list filter: Prisma `where` for one filter, given today's Indian day as a Date at midnight UTC.
export const fieldVisitFilterWhere = (filter: string, today: Date): Prisma.FieldVisitWhereInput => {
  const active = { status: { in: ["OPEN", "ASSIGNED", "CHECKED_IN"] as ("OPEN" | "ASSIGNED" | "CHECKED_IN")[] } };
  switch (filter) {
    case "unassigned":
      return { status: "OPEN" };
    case "today":
      return { ...active, dueOn: today };
    case "overdue":
      return { ...active, dueOn: { lt: today } };
    case "upcoming":
      return { ...active, dueOn: { gt: today } };
    case "done":
      return { status: { in: ["COMPLETED", "CANCELLED"] } };
    default:
      return active;
  }
};
