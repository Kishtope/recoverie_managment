"use client";

import { useState } from "react";
import { SplitIcon } from "lucide-react";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Spinner } from "@/components/ui/spinner";
import { formatDay, formatInr } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useCancelPartPayment } from "../hooks/use-cancel-part-payment";
import type { PartPaymentItem } from "../types";
import { PartPaymentDialog } from "./part-payment-dialog";
import { PartPaymentStateBadge } from "./part-payment-state-badge";

/**
 * @component PartPaymentCard
 * @description The part-payment plan on the case page, as one compact block. With an open plan: agreed, paid and pending amounts, a thin progress bar, the due date and how many
 * days are left, and a Cancel button (behind a confirmation). Without one: a single line that opens the form to start a plan (only for people who may record payments).
 * Amounts come from the server, which works paid and pending out from the loan's payments, so imported payments move them too.
 * @param plan The open plan, or null.
 * @param canManage Whether the signed-in user may start or cancel a plan on this case.
 * @param overdueAmount The case's overdue amount, offered as the starting agreed amount.
 */
export const PartPaymentCard = ({ loanId, plan, canManage, overdueAmount, className }: { loanId: string; plan: PartPaymentItem | null; canManage: boolean; overdueAmount: number | null; className?: string }) => {
  const [formOpen, setFormOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const { mutate, isPending } = useCancelPartPayment();

  if (!plan) {
    if (!canManage) return null;
    return (
      <div className={className}>
        <Button size="sm" variant="ghost" className="-ml-2 h-7 text-muted-foreground" onClick={() => setFormOpen(true)}>
          <SplitIcon data-icon="inline-start" />
          Customer agreed to pay in parts?
        </Button>
        {/* Remounted per open so the form always starts from the case's current figures. */}
        {formOpen && <PartPaymentDialog loanId={loanId} overdueAmount={overdueAmount} open onOpenChange={setFormOpen} />}
      </div>
    );
  }

  const percent = plan.agreedAmount > 0 ? Math.min(Math.round((plan.paid / plan.agreedAmount) * 100), 100) : 0;
  return (
    <section aria-label="Part-payment plan" className={cn("flex flex-col gap-1.5 rounded-[14px] bg-muted px-3 py-2", className)}>
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm">Part-payment plan</h3>
        <PartPaymentStateBadge item={plan} />
      </div>
      <div className="flex flex-wrap items-baseline gap-x-3 text-[13px] tabular-nums">
        <span>
          <span className="text-muted-foreground">Agreed </span>
          <span className="font-medium">{formatInr(plan.agreedAmount)}</span>
        </span>
        <span>
          <span className="text-muted-foreground">Paid </span>
          <span className="font-medium">{formatInr(plan.paid)}</span>
        </span>
        <span>
          <span className="text-muted-foreground">Pending </span>
          <span className="font-semibold">{formatInr(plan.balance)}</span>
        </span>
      </div>
      <Progress value={percent} aria-label={`${percent}% of the agreed amount paid`} />
      <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
        <span className="tabular-nums">Balance due {formatDay(plan.nextPaymentOn)}</span>
        {canManage && (
          <Button size="xs" variant="ghost" disabled={isPending} onClick={() => setConfirmOpen(true)}>
            {isPending && <Spinner data-icon="inline-start" />}
            Cancel plan
          </Button>
        )}
      </div>
      {plan.remarks && <p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">{plan.remarks}</p>}

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Cancel this part-payment plan?</AlertDialogTitle>
            <AlertDialogDescription>Payments already received stay on the case. The pending {formatInr(plan.balance)} is still owed; only the plan is removed.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep plan</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                mutate({ id: plan.id, loanId });
                setConfirmOpen(false);
              }}
            >
              Cancel plan
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
};
