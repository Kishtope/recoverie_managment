"use client";

import { useState, type ReactNode } from "react";
import { format, parse } from "date-fns";
import { MessageCircleIcon, ReceiptTextIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { PtpStatusBadge } from "@/components/case-status-badge";
import { CopyButton } from "@/components/copy-button";
import { OutcomeBadge } from "@/components/outcome-badge";
import { CallLine } from "@/features/calls/_components/call-line";
import type { CallItem } from "@/features/calls/types";
import type { PaymentItem } from "@/features/payments/types";
import { formatInr } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { MessageItem } from "@/features/message-templates/types";
import type { DispositionItem } from "../types";

// "yyyy-MM-dd" as "20 Nov 2026".
const day = (d: string) => format(parse(d, "yyyy-MM-dd", new Date()), "dd MMM yyyy");

// "HH:mm" as "3:30 PM".
const clock = (t: string) => format(parse(t, "HH:mm", new Date()), "h:mm a");

// Which entries the filter chips show.
type Filter = "all" | "calls" | "payments" | "messages";

// One timeline entry: an interaction (with the call it was recorded for, if any), a call that has no outcome, or a payment.
type Entry = { at: string; key: string; kind: "calls" | "payments" | "messages"; outcome?: DispositionItem; call?: CallItem; payment?: PaymentItem; message?: MessageItem };

// One fact of an interaction, inline ("Promised ₹25,000"); rendered only when it has a value.
const Fact = ({ label, children }: { label: string; children: ReactNode }) => (
  <span className="tabular-nums">
    <span className="text-muted-foreground">{label} </span>
    <span className="font-medium">{children}</span>
  </span>
);

/**
 * @component DispositionHistory
 * @description The case's activity as one timeline, newest first: interactions (outcome, promise or payment told, follow-up, the customer's answers, notes, with their call), calls
 * without an outcome, and payments received (with a Receipt button). Filter chips switch between all, calls only and payments only. The list fills the height it is given and scrolls
 * inside it; an empty list is one muted line. Nothing here is ever overwritten: every save adds a new entry.
 * @param items Interactions, newest first.
 * @param calls Calls on the case.
 * @param payments Payments received on the case.
 * @param messages WhatsApp messages sent to the customer from the case.
 * @param onReceipt Opens the receipt for a payment.
 */
export const DispositionHistory = ({
  items,
  calls,
  payments,
  messages,
  onReceipt,
  className,
}: {
  items: DispositionItem[];
  calls: CallItem[];
  payments: PaymentItem[];
  messages: MessageItem[];
  onReceipt: (paymentId: string) => void;
  className?: string;
}) => {
  const [filter, setFilter] = useState<Filter>("all");
  const callById = new Map(calls.map((c) => [c.id, c]));
  const entries: Entry[] = [
    ...items.map((d) => ({ at: d.createdAt, key: d.id, kind: "calls" as const, outcome: d, call: d.callId ? callById.get(d.callId) : undefined })),
    ...calls.filter((c) => !c.dispositionId).map((c) => ({ at: c.startedAt, key: c.id, kind: "calls" as const, call: c })),
    // Payments carry a day only; placing them at the end of that day keeps them above interactions logged the same day.
    ...messages.map((m) => ({ at: m.createdAt, key: m.id, kind: "messages" as const, message: m })),
    ...payments.map((p) => ({ at: `${p.paidOn}T23:59:59`, key: p.id, kind: "payments" as const, payment: p })),
  ].sort((a, b) => b.at.localeCompare(a.at));
  const shown = filter === "all" ? entries : entries.filter((e) => e.kind === filter);

  return (
    <section aria-label="Activity" className={cn("flex min-h-0 flex-col gap-2", className)}>
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm">Activity</h2>
        <ToggleGroup variant="outline" size="sm" spacing={1} value={[filter]} onValueChange={(v) => v[0] && setFilter(v[0] as Filter)} aria-label="Show">
          <ToggleGroupItem value="all" className="h-7 rounded-full px-2.5 text-xs">
            All
          </ToggleGroupItem>
          <ToggleGroupItem value="calls" className="h-7 rounded-full px-2.5 text-xs">
            Calls
          </ToggleGroupItem>
          <ToggleGroupItem value="payments" className="h-7 rounded-full px-2.5 text-xs">
            Payments
          </ToggleGroupItem>
          <ToggleGroupItem value="messages" className="h-7 rounded-full px-2.5 text-xs">
            Messages
          </ToggleGroupItem>
        </ToggleGroup>
      </div>

      {shown.length === 0 ? (
        <p className="text-sm text-muted-foreground">{filter === "payments" ? "No payments yet." : filter === "messages" ? "No messages sent yet." : filter === "calls" ? "No calls yet." : "No activity yet."}</p>
      ) : (
        <ol className="flex min-h-0 flex-col overflow-y-auto pr-1 pl-1">
          {shown.map(({ key, outcome: d, call, payment: p, message: m }, index) => (
            <li key={key} className="relative flex flex-col gap-1 border-l border-border pb-3 pl-4 last:pb-0">
              {/* Marker on the rule; the newest entry's is orange. */}
              <span aria-hidden className={cn("absolute top-1.5 -left-1 size-2 rounded-full", index === 0 ? "bg-accent" : "bg-border")} />
              {p && (
                <div className="flex items-center justify-between gap-2 text-[13px]">
                  <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
                    <Badge className="bg-success text-success-foreground">Payment</Badge>
                    <span className="font-semibold tabular-nums">{formatInr(p.amount)}</span>
                    <span className="text-xs text-muted-foreground tabular-nums">
                      {day(p.paidOn)}
                      {p.mode ? ` · ${p.mode}` : ""}
                    </span>
                    {p.source === "IMPORT" && <Badge variant="outline">Imported</Badge>}
                    {p.receiptNo && (
                      <span className="inline-flex items-center font-mono text-xs text-muted-foreground">
                        {p.receiptNo}
                        <CopyButton value={p.receiptNo} label="receipt number" className="size-6" />
                      </span>
                    )}
                  </div>
                  <Button size="xs" variant="ghost" aria-label={`Receipt for ${formatInr(p.amount)}`} onClick={() => onReceipt(p.id)}>
                    <ReceiptTextIcon data-icon="inline-start" />
                    Receipt
                  </Button>
                </div>
              )}
              {m && (
                <div className="flex flex-col gap-0.5 text-[13px]">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <Badge variant="secondary">
                      <MessageCircleIcon data-icon="inline-start" />
                      WhatsApp
                    </Badge>
                    <span className="text-xs text-muted-foreground tabular-nums">
                      {format(new Date(m.createdAt), "dd MMM, h:mm a")}
                      {m.agent ? ` · ${m.agent.name}` : ""}
                      {m.templateName ? ` · ${m.templateName}` : ""}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground [overflow-wrap:anywhere] whitespace-pre-wrap">“{m.text}”</p>
                </div>
              )}
              {!d && !p && !m && call && <CallLine call={call} withTime />}
              {d && (
                <>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <OutcomeBadge outcome={d.outcome} detail={d.outcomeDetail} />
                    {d.ptpStatus && <PtpStatusBadge status={d.ptpStatus} />}
                    <span className="text-xs text-muted-foreground tabular-nums">
                      {format(new Date(d.createdAt), "dd MMM, h:mm a")} · {d.agent.name}
                    </span>
                  </div>
                  {call && <CallLine call={call} />}
                  <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-xs">
                    {d.ptpInstalments.length > 1 ? (
                      <>
                        <Fact label="Promised">{`${formatInr(d.ptpAmount ?? 0)} in ${d.ptpInstalments.length} parts`}</Fact>
                        {d.ptpInstalments.map((i) => (
                          <Fact key={i.date} label={day(i.date)}>
                            {formatInr(i.amount)}
                          </Fact>
                        ))}
                      </>
                    ) : (
                      <>
                        {d.ptpAmount !== null && <Fact label="Promised">{formatInr(d.ptpAmount)}</Fact>}
                        {d.ptpDate && <Fact label="by">{day(d.ptpDate)}</Fact>}
                      </>
                    )}
                    {d.voiceSource && d.voiceNote && <Fact label={d.voiceSource === "RETAILER" ? "Retailer said" : "Customer said"}>{d.voiceNote}</Fact>}
                    {d.paidAmount !== null && <Fact label="Paid">{formatInr(d.paidAmount)}</Fact>}
                    {d.paymentDate && <Fact label="on">{day(d.paymentDate)}</Fact>}
                    {d.remainingAmount !== null && <Fact label="Remaining">{formatInr(d.remainingAmount)}</Fact>}
                    {d.transactionRef && <Fact label="Ref">{d.transactionRef}</Fact>}
                    {d.outcome === "CALLBACK" && d.nextFollowUpOn && <Fact label="Callback">{`${day(d.nextFollowUpOn)}${d.callbackTime ? `, ${clock(d.callbackTime)}` : ""}`}</Fact>}
                    {d.category && <Fact label="Dispute">{d.category}</Fact>}
                    {d.reason && <Fact label="Reason">{d.reason}</Fact>}
                    {d.outcome !== "CALLBACK" && d.nextFollowUpOn && <Fact label="Follow-up">{day(d.nextFollowUpOn)}</Fact>}
                  </div>
                  {d.responses.length > 0 && (
                    <ul className="flex flex-col gap-0.5 text-xs">
                      {d.responses.map((r) => (
                        <li key={r.id} className="[overflow-wrap:anywhere]">
                          <span className="text-muted-foreground">{r.questionText} </span>
                          <span className="font-medium">{r.response}</span>
                          {r.remarks && <span className="text-muted-foreground"> ({r.remarks})</span>}
                        </li>
                      ))}
                    </ul>
                  )}
                  {d.remarks && <p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">“{d.remarks}”</p>}
                </>
              )}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
};
