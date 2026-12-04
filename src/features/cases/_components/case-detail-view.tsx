"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeftIcon, ChevronDownIcon, IndianRupeeIcon, InfoIcon, MapPinIcon, PhoneIcon, PlusIcon, UserPlusIcon, UserRoundIcon, UsersRoundIcon } from "lucide-react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Separator } from "@/components/ui/separator";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { FormDialog } from "@/components/form-dialog";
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
import { AssignFieldAgentDialog } from "@/components/assign-field-agent-dialog";
import { useCreateFieldVisit } from "@/features/field-visits/hooks/use-field-visit-mutations";
import { useGetFieldAgents } from "@/features/field-visits/hooks/use-get-field-visits";
import { isWorkerRole } from "@/lib/constants";
import { getErrorMessage } from "@/lib/get-error-message";
import { getInitials } from "@/lib/get-initials";
import type { CallItem } from "@/features/calls/types";
import { useCaseShortcuts } from "../hooks/use-case-shortcuts";
import { useGetLoan } from "../hooks/use-get-loan";
import { useGetLoanLms } from "../hooks/use-get-loan-lms";
import { useGetLoanLmsCustomer } from "../hooks/use-get-loan-lms-customer";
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

/**
 * @component CaseDetailView
 * @description One case as a one-screen caller workspace. From lg up the page is exactly the viewport tall and never scrolls; only the EMI list, the outcome form and the activity
 * timeline scroll inside their own boxes. Layout: a slim header (who, flags, follow-up, owner, Do not call / Reassign / Call), the KPI strip, then three columns: customer and contact
 * (xl only; on lg it opens from the header's "Customer" popover), Loan & EMIs as tabs, and the action column (log outcome, record payment, activity). Below lg everything stacks and
 * the page scrolls; on phones Call and "Add feedback" are pinned to the bottom. Shortcuts: C call, O add feedback, P record payment.
 * Only the agent the case is allocated to gets the Call button, the questions and the outcome form. A live call shows under the header; when it ends the outcome form is focused.
 * @param id The loan id from the route.
 */
export const CaseDetailView = ({ id }: { id: string }) => {
  const { data: loan, isPending, isError, error } = useGetLoan(id);
  // The LMS's live view of the same case, fetched in parallel; the page never waits for it.
  const lms = useGetLoanLms(id);
  // The LMS's record of the customer (numbers, email, address), also fetched in parallel; the page never waits for it either.
  const lmsCustomer = useGetLoanLmsCustomer(id);
  // Workers reach cases from Follow-ups, so "back" returns there.
  const { data: me } = useMe();
  const isWorker = isWorkerRole(me?.role);
  const [reassignOpen, setReassignOpen] = useState(false);
  const [backupOpen, setBackupOpen] = useState(false);
  const [paymentOpen, setPaymentOpen] = useState(false);
  // The "Add feedback" dialog that holds the outcome form.
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  // The dialog footer element; the outcome form renders its Save button into it.
  const [feedbackFooter, setFeedbackFooter] = useState<HTMLDivElement | null>(null);
  // "Send to field" dialog (Admin / Manager / Agency owner); the field agents load only once it opens.
  const [fieldOpen, setFieldOpen] = useState(false);
  const sendToField = useCreateFieldVisit();
  const { data: fieldAgents = [] } = useGetFieldAgents(fieldOpen);
  // The payment whose receipt is open; set right after recording one so the receipt shows at once.
  const [receiptId, setReceiptId] = useState<string | null>(null);
  // What the customer said to each question, by question id; saved with the outcome, then cleared.
  const [answers, setAnswers] = useState<Answers>({});
  // Bumped to remount the outcome form fresh (after a save, or when a call ends); a missed call selects "No answer".
  const [seed, setSeed] = useState<{ key: number; choice?: string }>({ key: 0 });

  useCaseShortcuts({
    onCall: loan?.canAddOutcome && loan.canCall ? () => document.querySelector<HTMLElement>("[data-shortcut=call] button")?.click() : undefined,
    onOutcome: loan?.canAddOutcome ? () => setFeedbackOpen(true) : undefined,
    onPayment: loan?.canRecordPayment ? () => setPaymentOpen(true) : undefined,
  });

  // Updates part of one answer.
  const changeAnswer = (questionId: string, patch: Partial<Answer>) =>
    setAnswers((a) => ({ ...a, [questionId]: { ...(a[questionId] ?? { response: "", remarks: "" }), ...patch } }));

  // Opens the feedback dialog; a call that just ended also preselects its likely result.
  const openOutcomeForm = (call?: CallItem) => {
    if (call) setSeed((s) => ({ key: s.key + 1, choice: call.status === "MISSED" ? "NO_ANSWER" : undefined }));
    setFeedbackOpen(true);
  };

  // After a save: forget the answers and start the form over; the new entry appears at the top of the activity list.
  const onSaved = () => {
    setFeedbackOpen(false);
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
  // Numbers for the header: our own file first, else the LMS's (a number shown there can still be copied, but calling needs one saved on the case).
  const isReal = (v: string | null | undefined): v is string => !!v && v.trim() !== "" && v.trim() !== "-";
  const lmsCust = lmsCustomer.data?.customer;
  const ownPhones = [{ label: "Mobile", value: loan.customer.mobilePrimary }, { label: "Alternate", value: loan.customer.mobileAlt }];
  const phones = (ownPhones.some((p) => isReal(p.value)) ? ownPhones : [{ label: "Mobile", value: lmsCust?.mobile }, { label: "Alternate", value: lmsCust?.altMobile }])
    .filter((p): p is { label: string; value: string } => isReal(p.value))
    .map((p) => ({ ...p, copyable: true }));
  const customerPanel = <CaseDetailsCard loan={loan} showDisbursed={showDisbursed} lmsCustomer={lmsCustomer} />;

  return (
    <>
      <div className="@container mx-auto flex w-full min-w-0 max-w-[1680px] flex-col gap-3 pb-24 md:pb-2 @4xl:h-[calc(100dvh-5.5rem)] @4xl:min-h-136 @4xl:pb-0">
        {/* Header: identity and flags on the left; Call and one "Actions" menu on the right. A quiet facts row (follow-up, product, owner, backup) sits underneath. */}
        <header className="flex shrink-0 flex-col gap-2.5 rounded-card border border-border bg-card px-3 py-2.5">
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
            <div className="flex min-w-0 items-center gap-3">
              <Button variant="ghost" size="icon-sm" aria-label={isWorker ? "Back to follow-ups" : "Back to cases"} nativeButton={false} render={<Link href={isWorker ? "/follow-ups" : me?.role === "FIELD_AGENT" ? "/field-visits" : "/cases"} />}>
                <ArrowLeftIcon />
              </Button>
              <div className="flex min-w-0 flex-col gap-1">
                {/* The customer's name is the page title in the breadcrumb, so the header leads with the loan ID. */}
                <h1 className="flex min-w-0 items-center font-mono text-base font-semibold">
                  <span className="sr-only">{loan.customer.name}, loan </span>
                  {loan.agreementNo}
                  <CopyButton value={loan.agreementNo} label="loan ID" />
                </h1>
                {phones.length > 0 && (
                  <ul aria-label="Customer phone numbers" className="flex flex-wrap items-center gap-x-4 gap-y-0.5 text-[13px]">
                    {phones.map((ph) => (
                      <li key={ph.label} className="flex items-center gap-1.5">
                        <PhoneIcon className="size-3.5 text-muted-foreground" aria-hidden />
                        <span className="text-xs text-muted-foreground">{ph.label}</span>
                        <span className="font-medium tabular-nums">{ph.value}</span>
                        {ph.copyable && <CopyButton value={ph.value} label={ph.label.toLowerCase()} />}
                      </li>
                    ))}
                  </ul>
                )}
                
              </div>
            </div>

            <div className="flex items-center gap-2">
              {/* Customer details live in column 1 on xl; on lg that column is gone, so they open from here. */}
              <Popover>
                <PopoverTrigger render={<Button size="sm" variant="outline" className="hidden @4xl:inline-flex @6xl:hidden" />}>
                  <UserRoundIcon data-icon="inline-start" />
                  Customer
                </PopoverTrigger>
                <PopoverContent align="end" className="w-80">
                  {customerPanel}
                </PopoverContent>
              </Popover>
              <ProductPicker loanId={loan.id} product={loan.product} canSet={loan.canSetProduct} />
              {loan.canAddOutcome && (
                <span data-shortcut="call" className="hidden md:contents">
                  <CallButton size="sm" loanId={loan.id} primaryMask={loan.customer.mobilePrimary} altMask={loan.customer.mobileAlt} canCall={loan.canCall} />
                </span>
              )}
              {/* Every secondary case action lives in one menu so the header stays on one calm row. */}
              <ComplianceActions loan={loan}>
                {(complianceItems) =>
                  loan.canReassign || complianceItems ? (
                    <DropdownMenu>
                      <DropdownMenuTrigger render={<Button size="sm" variant="outline" />}>
                        Actions
                        <ChevronDownIcon data-icon="inline-end" />
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-52">
                        {loan.canReassign && (
                          <DropdownMenuItem onClick={() => setReassignOpen(true)}>
                            <UsersRoundIcon />
                            {loan.agent ? "Reassign" : "Assign"}
                          </DropdownMenuItem>
                        )}
                        {loan.canReassign && loan.agent && (
                          <DropdownMenuItem onClick={() => setBackupOpen(true)}>
                            <UserPlusIcon />
                            {loan.secondaryAgent ? "Change backup agent" : "Add backup agent"}
                          </DropdownMenuItem>
                        )}
                        {loan.canReassign && !loan.fieldVisitFlag && (
                          <DropdownMenuItem onClick={() => setFieldOpen(true)}>
                            <MapPinIcon />
                            Send to field
                          </DropdownMenuItem>
                        )}
                        {loan.canReassign && complianceItems && <DropdownMenuSeparator />}
                        {complianceItems}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  ) : null
                }
              </ComplianceActions>
            </div>
          </div>

        </header>

        {loan.currentCall && <CallPanel key={loan.currentCall.id} initial={loan.currentCall} loanId={loan.id} customerName={loan.customer.name} onAddOutcome={openOutcomeForm} />}

        <CaseBrief loan={loan} lms={lms} className="shrink-0" />

        {/* Main area. Side by side, columns are only as tall as their content (items-start) and capped at the row height (max-h-full), so an empty column stays compact and a long one scrolls. Breakpoints follow the width of this page area (container queries), not the window, because the sidebar takes 16rem of it: @4xl = loan | actions; @6xl adds customer on the left (28 / 40 / 32). Narrower than that the sections stack and the page scrolls. Side by side, each column fills the remaining height and scrolls once, as a whole. */}
        <div className="grid min-w-0 gap-3 @4xl:min-h-0 @4xl:flex-1 @4xl:items-start @4xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] @6xl:grid-cols-[minmax(0,0.7fr)_minmax(0,1fr)_minmax(0,0.8fr)]">
          <div className="min-w-0 rounded-card border border-border bg-card p-3 @4xl:hidden @6xl:block @6xl:max-h-full @6xl:min-h-0 @6xl:overflow-y-auto">{customerPanel}</div>

          <LoanStatementCard
            lms={lms}
            imported={imported}
            className="min-h-96 @4xl:max-h-full @4xl:min-h-0"
            questions={loan.canAddOutcome ? <CustomerQueryCard answers={answers} onChange={changeAnswer} /> : undefined}
          />

          {/* Action column: log the outcome, record a payment, then everything that has happened on the case. */}
          <section aria-label="Actions" className="flex min-h-0 min-w-0 flex-col gap-2 rounded-card border border-border bg-card p-3 @4xl:max-h-full @4xl:overflow-y-auto">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-1.5 text-base whitespace-nowrap">
                Log call outcome
                {loan.canAddOutcome && <Kbd className="hidden lg:inline-flex">O</Kbd>}
              </h2>
              <div className="flex flex-wrap items-center justify-end gap-1.5">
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
              <div className="flex min-w-0 flex-col gap-2">
                <Button variant="accent" size="lg" className="w-full" onClick={() => setFeedbackOpen(true)}>
                  <PlusIcon data-icon="inline-start" />
                  Add feedback
                  <Kbd className="hidden lg:inline-flex">O</Kbd>
                </Button>
                {loan.currentCall ? null : <p className="text-xs text-muted-foreground">Record what happened on the call, a promise to pay or a callback.</p>}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">{loan.agent ? `Only ${loan.agent.name} can log outcomes on this case.` : "Assign the case to an agent to log outcomes."}</p>
            )}

            {/* Part-payment plan: the open plan with its progress, or one line to start one. */}
            <PartPaymentCard loanId={loan.id} plan={loan.partPayment} canManage={loan.canRecordPayment} overdueAmount={loan.overdueAmount} className="shrink-0" />
            {/* One-time settlement offers: only renders when there is something to read or the user may ask. */}
            <SettlementsCard
              loanId={loan.id}
              settlements={loan.settlements}
              canRequest={loan.canRequestSettlement}
              requestBlock={loan.settlementRequestBlock}
              overdue={loan.overdueAmount}
              letterContext={{ customerName: loan.customer.name, agreementNo: loan.agreementNo, company: loan.company, branch: loan.branch }}
              className="shrink-0"
            />
            {/* Attachments: IDs, receipts and letters for this case. */}
            <DocumentsCard loanId={loan.id} className="shrink-0" />
            <Separator />
            <DispositionHistory items={loan.dispositions} calls={loan.calls} payments={loan.payments} messages={loan.messages} onReceipt={setReceiptId} className="shrink-0" />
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
            Add feedback
          </Button>
        </div>
      )}
      {loan.canAddOutcome && (
        <FormDialog open={feedbackOpen} onOpenChange={setFeedbackOpen} title="Add feedback" description="What happened on this case? Only the fields the outcome needs are shown." footer={<div ref={setFeedbackFooter} className="flex w-full" />}>
          <div className="pb-4">
            <OutcomePanel
              key={seed.key}
              loanId={loan.id}
              overdueAmount={loan.overdueAmount}
              notReachableCount={loan.notReachableCount}
              answers={answers}
              onSaved={onSaved}
              initialChoice={seed.choice}
              footerTarget={feedbackFooter}
            />
          </div>
        </FormDialog>
      )}
      {loan.canReassign && loan.agent && <BackupAgentDialog loanId={loan.id} primaryAgentId={loan.agent.id} currentBackupId={loan.secondaryAgent?.id ?? null} open={backupOpen} onOpenChange={setBackupOpen} />}
      {loan.canReassign && <ReassignDialog loanId={loan.id} currentAgentId={loan.agent?.id ?? null} productId={loan.product?.id ?? null} open={reassignOpen} onOpenChange={setReassignOpen} />}
      {loan.canReassign && (
        <AssignFieldAgentDialog
          open={fieldOpen}
          onOpenChange={setFieldOpen}
          title="Send to the field"
          description="A field agent will visit the customer's address. Pick one now, or leave it unassigned and decide from the Field visits page."
          submitLabel="Send to field"
          pending={sendToField.isPending}
          agents={fieldAgents}
          onSubmit={({ fieldAgentId, dueOn }) => sendToField.mutate({ loanId: loan.id, fieldAgentId: fieldAgentId ?? undefined, dueOn }, { onSuccess: () => setFieldOpen(false) })}
        />
      )}
      {loan.canRecordPayment && <RecordPaymentDialog loanId={loan.id} open={paymentOpen} onOpenChange={setPaymentOpen} onRecorded={(p) => setReceiptId(p.id)} />}
      <ReceiptDialog paymentId={receiptId} onClose={() => setReceiptId(null)} />
    </>
  );
};
