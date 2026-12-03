import { ownCaseWhere } from "@/lib/access";
import { fromDbDate, todayIst } from "@/lib/dates";
import { formatDay, formatInr } from "@/lib/format";
import { getLmsLoanByAgreementNo } from "@/lib/lms/client";
import { buildAmountDue } from "@/lib/lms/amount-due";
import { toLmsStatement } from "@/lib/lms/map-loan";
import { fillTemplate, whatsappUrl } from "@/lib/message-template";
import { prisma } from "@/lib/prisma";
import type { MessageItem } from "@/features/message-templates/types";

// Messages sent from a case, newest first, with the sender's name and the template's name (the sender is looked up here because the log only stores the id).
export const loadMessages = async (loanId: string): Promise<MessageItem[]> => {
  const rows = await prisma.messageLog.findMany({
    where: { loanId },
    orderBy: { createdAt: "desc" },
    take: 50,
    select: { id: true, text: true, channel: true, agentId: true, createdAt: true, template: { select: { name: true } } },
  });
  if (rows.length === 0) return [];
  const users = await prisma.user.findMany({ where: { id: { in: [...new Set(rows.map((r) => r.agentId))] } }, select: { id: true, name: true } });
  const nameById = new Map(users.map((u) => [u.id, u.name]));
  return rows.map((r) => ({
    id: r.id,
    text: r.text,
    channel: r.channel,
    templateName: r.template?.name ?? null,
    agent: nameById.has(r.agentId) ? { id: r.agentId, name: nameById.get(r.agentId) as string } : null,
    createdAt: r.createdAt.toISOString(),
  }));
};

// Why a message can't be prepared: no such case for this caller, the loan is closed, the customer asked not to be contacted, or the template is gone / switched off.
export type PrepareFailure = { status: 404 | 409; error: string };

// Prepares the message for one case and template: checks the case is the caller's own and contactable, then fills the template. The amount is the LMS "Total due"
// (same as the case page) and falls back to the imported overdue amount when the LMS can't be reached. `url` is built here so the real number never reaches the browser.
export const prepareMessage = async (loanId: string, templateId: string, userId: string) => {
  const loan = await prisma.loan.findFirst({
    where: { AND: [{ id: loanId }, ownCaseWhere(userId)] },
    select: {
      agreementNo: true,
      status: true,
      overdueAmount: true,
      oldestOverdueOn: true,
      customer: { select: { name: true, mobilePrimary: true, mobileAlt: true, doNotCall: true } },
      dispositions: { where: { outcome: "PTP", ptpDate: { gte: new Date(`${todayIst()}T00:00:00.000Z`) } }, orderBy: { createdAt: "desc" }, take: 1, select: { ptpDate: true } },
    },
  });
  if (!loan) return { failure: { status: 404, error: "Case not found" } satisfies PrepareFailure };
  if (loan.status === "CLOSED") return { failure: { status: 409, error: "This loan is closed" } satisfies PrepareFailure };
  if (loan.customer.doNotCall) return { failure: { status: 409, error: "This customer asked not to be contacted" } satisfies PrepareFailure };

  const template = await prisma.messageTemplate.findUnique({ where: { id: templateId }, select: { id: true, name: true, body: true, active: true, adminOnly: true } });
  // Admin-only templates are for Broadcasts; a caller can't send one from a case.
  if (!template || !template.active || template.adminOnly) return { failure: { status: 404, error: "Template not found" } satisfies PrepareFailure };

  // Total due and the oldest unpaid EMI date from the LMS when it answers; otherwise our imported figures.
  let amount = loan.overdueAmount?.toNumber() ?? null;
  let dueDate = fromDbDate(loan.oldestOverdueOn);
  try {
    const statement = toLmsStatement(await getLmsLoanByAgreementNo(loan.agreementNo), todayIst());
    amount = buildAmountDue(statement).total;
    dueDate = statement.schedule.find((r) => r.status === "OVERDUE" || r.status === "DUE_TODAY")?.dueDate ?? dueDate;
  } catch {
    // The LMS is a nice-to-have here; the imported amount is good enough for a reminder.
  }

  const ptpDay = fromDbDate(loan.dispositions[0]?.ptpDate ?? null);
  const { text, missing } = fillTemplate(template.body, {
    name: loan.customer.name,
    amount: amount !== null && amount > 0 ? formatInr(amount) : null,
    agreementNo: loan.agreementNo,
    dueDate: dueDate ? formatDay(dueDate) : null,
    ptpDate: ptpDay ? formatDay(ptpDay) : null,
  });
  const url = whatsappUrl(loan.customer.mobilePrimary ?? loan.customer.mobileAlt, text);
  return { template, text, missing, url };
};
