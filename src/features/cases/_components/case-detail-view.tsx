"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeftIcon, IndianRupeeIcon, InfoIcon, PlusIcon, UserPlusIcon, UserRoundIcon, UsersRoundIcon } from "lucide-react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Separator } from "@/components/ui/separator";
import { ErrorView } from "@/components/entity-components/error-view";
import { LoadingView } from "@/components/entity-components/loading-view";
import { CaseStatusBadge, PtpStatusBadge, RiskTagBadge } from "@/components/case-status-badge";
import { FollowUpBadge } from "@/components/follow-up-badge";
import { OutcomeBadge } from "@/components/outcome-badge";
import { PartPaymentCard } from "@/features/part-payments/_components/part-payment-card";
import { SettlementsCard } from "@/features/settlements/_components/settlements-card";
import { RecordPaymentDialog } from "@/features/payments/_components/record-payment-dialog";
import { ReceiptDialog } from "@/features/payments/_components/receipt-dialog";
import { CallButton } from "@/features/calls/_components/call-button";
import { CallPanel } from "@/features/calls/_components/call-panel";
import { SendMessagePopover } from "@/features/message-templates/_components/send-message-popover";
import { useMe } from "@/features/auth/hooks/use-me";
import { isWorkerRole } from "@/lib/constants";
import { getErrorMessage } from "@/lib/get-error-message";
import { getInitials } from "@/lib/get-initials";
import type { CallItem } from "@/features/calls/types";
import { useCaseShortcuts } from "../hooks/use-case-shortcuts";
import { useGetLoan } from "../hooks/use-get-loan";
import { useGetLoanLms } from "../hooks/use-get-loan-lms";
import { CaseBrief } from "./case-brief";
import { CaseDetailsCard } from "./case-details-card";
import { ComplianceActions } from "./compliance-actions";
import { CopyButton } from "./copy-button";
import { CustomerQueryCard, type Answer, type Answers } from "./customer-query-card";
import { DispositionHistory } from "./disposition-history";
import { LoanStatementCard } from "./loan-statement-card";
import { OutcomePanel } from "./outcome-panel";
import { DocumentsCard } from "@/features/documents/_components/documents-card";
import { ProductPicker } from "@/features/products/_components/product-picker";
import { BackupAgentDialog } from "./backup-agent-dialog";
import { ReassignDialog } from "./reassign-dialog";

// Moves keyboard focus to the outcome form's picked choice (or its first one) and brings it into view.
const focusOutcomeForm = () => {
  const form = document.getElementById("outcome-panel");
  form?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  (form?.querySelector<HTMLElement>('[aria-pressed="true"]') ?? form?.querySelector<HTMLElement>("button"))?.focus({ preventScroll: true });
};

/**
 * @component CaseDetailView
 * @description One case as a one-screen caller workspace. From lg up the page is exactly the viewport tall and never scrolls; only the EMI list, the outcome form and the activity
 * timeline scroll inside their own boxes. Layout: a slim header (who, flags, follow-up, owner, Do not call / Reassign / Call), the KPI strip, then three columns: customer and contact
 * (xl only; on lg it opens from the header's "Customer" popover), Loan & EMIs as tabs, and the action column (log outcome, record payment, activity). Below lg everything stacks and
 * the page scrolls; on phones Call and "Record outcome" are pinned to the bottom. Shortcuts: C call, O outcome form, P record payment.
 * Only the agent the case is allocated to gets the Call button, the questions and the outcome form. A live call shows under the header; when it ends the outcome form is focused.
 * @param id The loan id from the route.
 */
export const CaseDetailView = ({ id }: { id: string }) => {
  const { data: loan, isPending, isError, error } = useGetLoan(id);
  // The LMS's live view of the same case, fetched in parallel; the page never waits for it.
  const lms = useGetLoanLms(id);
  // Workers reach cases from Follow-ups, so "back" returns there.
  const { data: me } = useMe();
  const isWorker = isWorkerRole(me?.role);
  const [reassignOpen, setReassignOpen] = useState(false);
  const [backupOpen, setBackupOpen] = useState(false);
  const [paymentOpen, setPaymentOpen] = useState(false);
  // The payment whose receipt is open; set right after recording one so the receipt shows at once.
  const [receiptId, setReceiptId] = useState<string | null>(null);
  // What the customer said to each question, by question id; saved with the outcome, then cleared.
  const [answers, setAnswers] = useState<Answers>({});
  // Bumped to remount the outcome form fresh (after a save, or when a call ends); a missed call selects "No answer".
  const [seed, setSeed] = useState<{ key: number; choice?: string }>({ key: 0 });

  useCaseShortcuts({
    onCall: loan?.canAddOutcome && loan.canCall ? () => document.querySelector<HTMLElement>("[data-shortcut=call] button")?.click() : undefined,
    onOutcome: loan?.canAddOutcome ? focusOutcomeForm : undefined,
    onPayment: loan?.canRecordPayment ? () => setPaymentOpen(true) : undefined,
  });

  // Updates part of one answer.
  const changeAnswer = (questionId: string, patch: Partial<Answer>) =>
    setAnswers((a) => ({ ...a, [questionId]: { ...(a[questionId] ?? { response: "", remarks: "" }), ...patch } }));

  // Brings the outcome form into view; a call that just ended also preselects its likely result.
  const openOutcomeForm = (call?: CallItem) => {
    if (call) setSeed((s) => ({ key: s.key + 1, choice: call.status === "MISSED" ? "NO_ANSWER" : undefined }));
    requestAnimationFrame(focusOutcomeForm);
  };

  // After a save: forget the answers and start the form over; the new entry appears at the top of the activity list.
  const onSaved = () => {
    setAnswers({});
    setSeed((s) => ({ key: s.key + 1 }));
  };

  if (isPending) return <LoadingView message="Loading case…" />;
  if (isError) return <ErrorView message={getErrorMessage(error, "Couldn't load this case.")} />;
  // Our own figures for this case, compared with the LMS ones (badge beside the loan tabs).
  const imported = {
    dpd: loan.dpd,
    emiAmount: loan.emiAmount,
    pendingEmis: loan.pendingEmis,
    overdueAmount: loan.overdueAmount,
    totalPaid: loan.payments.reduce((sum, p) => sum + p.amount, 0),
  };
  // The LMS shows the disbursal date in the Loan tab; the imported one is only shown when the LMS has none.
  const showDisbursed = !lms.data?.statement.disbursedOn;
  // Whether the customer has any number to call (the contact panel shows the "no phone" warning otherwise).
  const hasPhone = [loan.customer.mobilePrimary, loan.customer.mobileAlt].some((m) => !!m && m.trim() !== "" && m.trim() !== "-");
  const customerPanel = <CaseDetailsCard loan={loan} showDisbursed={showDisbursed} />;

  return (
    <>
      <div className="mx-auto flex w-full min-w-0 max-w-[1680px] flex-col gap-3 pb-24 md:pb-2 lg:h-[calc(100dvh-5.5rem)] lg:min-h-136 lg:pb-0">
        {/* Header: identity and flags on the left; follow-up, owner and the case actions on the right. One row on wide screens. */}
        <header className="flex shrink-0 flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <Button variant="outline" size="icon" aria-label={isWorker ? "Back to follow-ups" : "Back to cases"} nativeButton={false} render={<Link href={isWorker ? "/follow-ups" : "/cases"} />}>
              <ArrowLeftIcon />
            </Button>
            <Avatar className="size-10">
              <AvatarFallback className="text-sm font-semibold">{getInitials(loan.customer.name)}</AvatarFallback>
            </Avatar>
            <div className="flex min-w-0 flex-col">
              <div className="flex min-w-0 items-center gap-1.5">
                <h1 className="truncate text-xl">{loan.customer.name}</h1>
                <span className="flex shrink-0 items-center font-mono text-xs text-muted-foreground">
                  {loan.agreementNo}
                  <CopyButton value={loan.agreementNo} label="loan ID" />
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <CaseStatusBadge status={loan.caseStatus} />
                <PtpStatusBadge status={loan.ptpStatus} />
                <RiskTagBadge tag={loan.riskTag} />
                {loan.doNotCall && <Badge variant="destructive">Do not call</Badge>}
                {loan.lastOutcome && <OutcomeBadge outcome={loan.lastOutcome} />}
                {loan.fieldVisitFlag && <Badge variant="outline">Field visit pending</Badge>}
                {loan.escalatedAt && <Badge variant="destructive">Escalated</Badge>}
                {loan.status === "CLOSED" && <Badge variant="secondary">Closed</Badge>}
                {loan.settled && <Badge className="bg-success text-success-foreground">Settled</Badge>}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Follow-up and owner, as compact facts. */}
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              Follow-up
              {loan.nextFollowUpOn ? <FollowUpBadge day={loan.nextFollowUpOn} /> : <Badge variant="outline">None set</Badge>}
            </div>
            <ProductPicker loanId={loan.id} product={loan.product} canSet={loan.canSetProduct} />
            {loan.secondaryAgent && (
              <Badge variant="outline" className="gap-1.5 pl-0.5">
                <Avatar size="sm" className="size-5">
                  <AvatarFallback className="text-[10px]">{getInitials(loan.secondaryAgent.name)}</AvatarFallback>
                </Avatar>
                Backup: {loan.secondaryAgent.name}
              </Badge>
            )}
            {loan.agent ? (
              <Badge variant="secondary" className="gap-1.5 pl-0.5">
                <Avatar size="sm" className="size-5">
                  <AvatarFallback className="text-[10px]">{getInitials(loan.agent.name)}</AvatarFallback>
                </Avatar>
                {loan.agent.name}
              </Badge>
            ) : (
              <Badge variant="outline">
                <UserRoundIcon data-icon="inline-start" />
                Unassigned
              </Badge>
            )}
            <Separator orientation="vertical" className="mx-1 hidden h-6 lg:block" />
            {/* Customer details live in column 1 on xl; on lg that column is gone, so they open from here. */}
            <Popover>
              <PopoverTrigger render={<Button variant="outline" className="hidden lg:inline-flex xl:hidden" />}>
                <UserRoundIcon data-icon="inline-start" />
                Customer
              </PopoverTrigger>
              <PopoverContent align="end" className="w-80">
                {customerPanel}
              </PopoverContent>
            </Popover>
            <ComplianceActions loan={loan} />
            {loan.canReassign && (
              <Button variant="outline" onClick={() => setReassignOpen(true)}>
                <UsersRoundIcon data-icon="inline-start" />
                {loan.agent ? "Reassign" : "Assign"}
              </Button>
            )}
            {loan.canReassign && loan.agent && (
              <Button variant="outline" onClick={() => setBackupOpen(true)}>
                <UserPlusIcon data-icon="inline-start" />
                Backup
              </Button>
            )}
            {loan.canAddOutcome && (
              <span data-shortcut="call" className="hidden md:contents">
                <CallButton loanId={loan.id} primaryMask={loan.customer.mobilePrimary} altMask={loan.customer.mobileAlt} canCall={loan.canCall} />
              </span>
            )}
          </div>
        </header>

        {loan.currentCall && <CallPanel key={loan.currentCall.id} initial={loan.currentCall} loanId={loan.id} customerName={loan.customer.name} onAddOutcome={openOutcomeForm} />}

        <CaseBrief loan={loan} lms={lms} className="shrink-0" />

        {/* Main area: lg = loan | actions; xl adds customer on the left (28 / 40 / 32). Each column fills the remaining height and scrolls only inside its own boxes. */}
        <div className="grid min-w-0 gap-3 lg:min-h-0 lg:flex-1 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] xl:grid-cols-[minmax(0,0.7fr)_minmax(0,1fr)_minmax(0,0.8fr)]">
          <div className="min-w-0 rounded-card border border-border bg-card p-3 lg:hidden xl:block xl:min-h-0 xl:overflow-y-auto">{customerPanel}</div>

          <LoanStatementCard
            lms={lms}
            imported={imported}
            className="min-h-96 lg:min-h-0"
            questions={loan.canAddOutcome ? <CustomerQueryCard flat answers={answers} onChange={changeAnswer} /> : undefined}
          />

          {/* Action column: log the outcome, record a payment, then everything that has happened on the case. */}
          <section aria-label="Actions" className="flex min-h-0 min-w-0 flex-col gap-2 rounded-card border border-border bg-card p-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-1.5 text-base whitespace-nowrap">
                Log call outcome
                {loan.canAddOutcome && <Kbd className="hidden lg:inline-flex">O</Kbd>}
              </h2>
              <div className="flex items-center gap-1.5">
                {loan.canAddOutcome && <SendMessagePopover loanId={loan.id} disabledReason={loan.doNotCall ? "Do not contact" : undefined} />}
                {loan.canRecordPayment && (
                  <Button size="sm" variant="outline" onClick={() => setPaymentOpen(true)}>
                    <IndianRupeeIcon data-icon="inline-start" />
                    Record payment
                    <Kbd className="hidden 2xl:inline-flex">P</Kbd>
                  </Button>
                )}
              </div>
            </div>

            {/* Why calling is off right now (outside 9 AM-7 PM, a call still needs its outcome...), with a link to that case when it is another one. Left out when there is no number at all: the contact panel already says so. */}
            {loan.callBlocked && hasPhone && (
              <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
                <InfoIcon className="mt-px size-3.5 shrink-0" aria-hidden />
                <span>
                  {loan.callBlocked.message}
                  {loan.callBlocked.pendingLoanId && loan.callBlocked.pendingLoanId !== loan.id && (
                    <>
                      {" "}
                      <Link href={`/cases/${loan.callBlocked.pendingLoanId}`} className="font-medium text-foreground underline">
                        Open case
                      </Link>
                    </>
                  )}
                </span>
              </p>
            )}

            {loan.canAddOutcome ? (
              <div className="min-h-0 overflow-y-auto lg:flex-1">
                <OutcomePanel
                  key={seed.key}
                  loanId={loan.id}
                  overdueAmount={loan.overdueAmount}
                  notReachableCount={loan.notReachableCount}
                  answers={answers}
                  onSaved={onSaved}
                  initialChoice={seed.choice}
                />
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">{loan.agent ? `Only ${loan.agent.name} can log outcomes on this case.` : "Assign the case to an agent to log outcomes."}</p>
            )}

            {/* Part-payment plan: the open plan with its progress, or one line to start one. */}
            <PartPaymentCard loanId={loan.id} plan={loan.partPayment} canManage={loan.canRecordPayment} overdueAmount={loan.overdueAmount} className="shrink-0" />
            {/* One-time settlement offers: only renders when there is something to read or the user may ask; its own list scrolls so the column stays on one screen. */}
            <SettlementsCard
              loanId={loan.id}
              settlements={loan.settlements}
              canRequest={loan.canRequestSettlement}
              requestBlock={loan.settlementRequestBlock}
              overdue={loan.overdueAmount}
              letterContext={{ customerName: loan.customer.name, agreementNo: loan.agreementNo, company: loan.company, branch: loan.branch }}
              className="max-h-56 shrink-0 overflow-y-auto"
            />
            {/* Attachments: IDs, receipts and letters for this case; its own list scrolls so the column stays on one screen. */}
            <DocumentsCard loanId={loan.id} className="max-h-48 shrink-0 overflow-y-auto" />
            <Separator />
            <DispositionHistory items={loan.dispositions} calls={loan.calls} payments={loan.payments} messages={loan.messages} onReceipt={setReceiptId} className="shrink-0 lg:max-h-[45%]" />
          </section>
        </div>
      </div>

      {loan.canAddOutcome && (
        <div className="fixed inset-x-0 bottom-0 z-10 flex gap-2 border-t border-border bg-background p-3 md:hidden">
          <span data-shortcut="call" className="contents">
            <CallButton className="flex-1" loanId={loan.id} primaryMask={loan.customer.mobilePrimary} altMask={loan.customer.mobileAlt} canCall={loan.canCall} />
          </span>
          <Button variant="outline" size="lg" className="flex-1" onClick={() => openOutcomeForm()}>
            <PlusIcon data-icon="inline-start" />
            Record outcome
          </Button>
        </div>
      )}
      {loan.canReassign && loan.agent && <BackupAgentDialog loanId={loan.id} primaryAgentId={loan.agent.id} currentBackupId={loan.secondaryAgent?.id ?? null} open={backupOpen} onOpenChange={setBackupOpen} />}
      {loan.canReassign && <ReassignDialog loanId={loan.id} currentAgentId={loan.agent?.id ?? null} open={reassignOpen} onOpenChange={setReassignOpen} />}
      {loan.canRecordPayment && <RecordPaymentDialog loanId={loan.id} open={paymentOpen} onOpenChange={setPaymentOpen} onRecorded={(p) => setReceiptId(p.id)} />}
      <ReceiptDialog paymentId={receiptId} onClose={() => setReceiptId(null)} />
    </>
  );
};
