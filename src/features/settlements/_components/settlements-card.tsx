"use client";

import { useState } from "react";
import { format } from "date-fns";
import { BadgePercentIcon, CheckIcon, FileTextIcon, XIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatInr } from "@/lib/format";
import type { LetterContext } from "@/lib/settlement-letter";
import { cn } from "@/lib/utils";
import { DecideSettlementDialog } from "./decide-settlement-dialog";
import { RequestSettlementDialog } from "./request-settlement-dialog";
import { SettlementLetterDialog } from "./settlement-letter-dialog";
import type { SettlementItem } from "../types";

// The deadline line for an offer: how long is left while approved, when it lapsed once expired, when it was completed; nothing for the rest.
// How much has come in so far is on its own line (`paidText`).
const deadlineText = (s: SettlementItem) => {
  if (s.status === "COMPLETED" && s.completedAt) return `Completed on ${format(new Date(s.completedAt), "dd MMM yyyy")}`;
  if (s.status === "APPROVED") {
    if (!s.validTill) return "No deadline";
    const left = s.daysLeft ?? 0;
    return `Pay by ${format(new Date(s.validTill), "dd MMM yyyy")} · ${left <= 0 ? "last day today" : left === 1 ? "1 day left" : `${left} days left`}`;
  }
  if (s.status === "EXPIRED" && s.validTill) return `Expired on ${format(new Date(s.validTill), "dd MMM yyyy")}`;
  return null;
};

// How much of the agreed amount has been received, and what is still short while an offer is open or has just lapsed; for a completed one the
// final figures: what was received and what was waived.
const paidText = (s: SettlementItem) =>
  s.status === "COMPLETED" && s.recoveredAmount !== null
    ? `Final: received ${formatInr(s.recoveredAmount)} · waived ${formatInr(s.waiverAmount)}`
    : s.paidAmount === null || s.shortBy === null || (s.status === "EXPIRED" && s.paidAmount === 0)
    ? null
    : `Received ${formatInr(s.paidAmount)} of ${formatInr(s.requestedAmount)}${s.shortBy > 0 ? ` · ${formatInr(s.shortBy)} short` : ""}`;

// Badge per status: waiting is neutral, approved and completed are green, rejected is red, expired is muted.
export const StatusBadge = ({ status }: { status: SettlementItem["status"] }) =>
  status === "APPROVED" ? (
    <Badge className="bg-success text-success-foreground">Approved</Badge>
  ) : status === "COMPLETED" ? (
    <Badge className="bg-success text-success-foreground">Completed</Badge>
  ) : status === "REJECTED" ? (
    <Badge variant="destructive">Rejected</Badge>
  ) : status === "EXPIRED" ? (
    <Badge variant="outline">Expired</Badge>
  ) : (
    <Badge variant="secondary">Waiting</Badge>
  );

/**
 * @component SettlementsCard
 * @description Settlement offers on a case: who asked, how much the customer would pay and how much is waived. The owning agent can request
 * one; a Manager (within the Admin's limit) or Admin can approve, and either can reject.
 * @param canRequest Whether the signed-in user may ask for a settlement on this case.
 * @param requestBlock Why asking is not possible right now (dispute, do-not-call, an open offer); shown with a disabled Request button.
 * @param overdue The loan's overdue amount, shown while asking so the agent sees what is being waived.
 * @param letterContext Customer and loan details for the settlement / closure letters offered on approved and completed offers.
 */
export const SettlementsCard = ({
  loanId,
  settlements,
  canRequest,
  requestBlock,
  overdue,
  letterContext,
  className,
}: {
  loanId: string;
  settlements: SettlementItem[];
  canRequest: boolean;
  requestBlock: string | null;
  overdue: number | null;
  letterContext: LetterContext;
  className?: string;
}) => {
  const [requestOpen, setRequestOpen] = useState(false);
  // The offer being decided and which way; null keeps the dialog closed.
  // The letter being shown (settlement terms or closure); null keeps the dialog closed.
  const [letter, setLetter] = useState<{ item: SettlementItem; kind: "settlement" | "closure" } | null>(null);
  const [deciding, setDeciding] = useState<{ item: SettlementItem; decision: "APPROVED" | "REJECTED" } | null>(null);

  // Nothing to show to someone who cannot act and has nothing to read.
  if (settlements.length === 0 && !canRequest && !requestBlock) return null;

  return (
    // Compact card (size="sm" = p-4) that is only as tall as its content; gap-2 keeps header, reason and offers close together.
    <Card size="sm" className={cn("gap-2", className)}>
      {/* Title and Request share one row; the description sits under both so it can use the full width instead of the column beside the button. */}
      <CardHeader className="gap-1">
        <div className="flex items-center justify-between gap-2">
          <CardTitle>Settlement</CardTitle>
          {(canRequest || requestBlock) && (
            <Button size="sm" variant="outline" className="shrink-0" disabled={!canRequest} title={requestBlock ?? undefined} onClick={() => setRequestOpen(true)}>
              <BadgePercentIcon data-icon="inline-start" />
              Request
            </Button>
          )}
        </div>
        <CardDescription className="text-xs">A one-time offer: the customer pays less than the overdue amount and the rest is waived. Shows this customer&apos;s offers on all their loans.</CardDescription>
      </CardHeader>
      <CardContent className="gap-2">
        {/* A disabled Request button alone does not say why, so the reason is written out. */}
        {!canRequest && requestBlock && <p className="text-xs font-medium text-muted-foreground">{requestBlock}</p>}
        {settlements.length === 0 ? (
          <p className="text-sm text-muted-foreground">No settlement requested on this case.</p>
        ) : (
          <ul className="flex flex-col divide-y divide-border">
            {settlements.map((s) => (
              <li key={s.id} className="flex flex-col gap-1.5 py-2 text-sm first:pt-0 last:pb-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium">
                    Pays {formatInr(s.requestedAmount)} · waives {formatInr(s.waiverAmount)} ({s.waiverPct}%)
                  </span>
                  <StatusBadge status={s.status} />
                </div>
                {!s.thisCase && <p className="text-xs font-medium">On another loan of this customer: {s.agreementNo}</p>}
                <p className="text-xs text-muted-foreground">
                  Asked by {s.requestedBy ?? "unknown"} on {format(new Date(s.createdAt), "dd MMM yyyy")}
                  {s.decidedBy && s.decidedAt ? ` · ${s.status === "REJECTED" ? "rejected" : "approved"} by ${s.decidedBy} on ${format(new Date(s.decidedAt), "dd MMM yyyy")}` : ""}
                </p>
                {deadlineText(s) && <p className="text-xs font-medium">{deadlineText(s)}</p>}
                {paidText(s) && <p className="text-xs text-muted-foreground">{paidText(s)}</p>}
                {s.remarks && <p>{s.remarks}</p>}
                {s.decisionNote && <p className="text-muted-foreground">Decision note: {s.decisionNote}</p>}
                {s.thisCase && (s.status === "APPROVED" || s.status === "COMPLETED") && (
                  <div className="flex flex-wrap items-center gap-2">
                    <Button size="sm" variant="outline" onClick={() => setLetter({ item: s, kind: "settlement" })}>
                      <FileTextIcon data-icon="inline-start" />
                      Settlement letter
                    </Button>
                    {s.status === "COMPLETED" && (
                      <Button size="sm" variant="outline" onClick={() => setLetter({ item: s, kind: "closure" })}>
                        <FileTextIcon data-icon="inline-start" />
                        Closure letter
                      </Button>
                    )}
                  </div>
                )}
                {s.status === "PENDING" && (s.canApprove || s.canReject) && (
                  <div className="flex flex-wrap items-center gap-2">
                    {s.canApprove && (
                      <Button size="sm" onClick={() => setDeciding({ item: s, decision: "APPROVED" })}>
                        <CheckIcon data-icon="inline-start" />
                        Approve
                      </Button>
                    )}
                    {s.canReject && (
                      <Button size="sm" variant="outline" onClick={() => setDeciding({ item: s, decision: "REJECTED" })}>
                        <XIcon data-icon="inline-start" />
                        Reject
                      </Button>
                    )}
                    {!s.canApprove && <span className="text-xs text-muted-foreground">{s.approveBlockedReason ?? "Above your approval limit: an Admin has to approve."}</span>}
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </CardContent>
      {canRequest && <RequestSettlementDialog loanId={loanId} overdue={overdue} open={requestOpen} onOpenChange={setRequestOpen} />}
      <DecideSettlementDialog loanId={loanId} target={deciding} onClose={() => setDeciding(null)} />
      <SettlementLetterDialog target={letter} context={letterContext} onClose={() => setLetter(null)} />
    </Card>
  );
};
