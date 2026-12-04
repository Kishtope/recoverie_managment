"use client";

import Link from "next/link";
import { format } from "date-fns";
import { PhoneIncomingIcon } from "lucide-react";
import { LoadingView } from "@/components/entity-components/loading-view";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { useGetCalls } from "@/features/calls/hooks/use-get-calls";
import type { CallItem } from "@/features/calls/types";
import { formatInr } from "@/lib/format";
import { getErrorMessage } from "@/lib/get-error-message";

// How many callbacks the sheet lists (oldest first); the full list lives on the Calls page.
const SHEET_SIZE = 20;

// One customer who called and got no answer: who, when, what they owe, and a button that opens the case to call back.
const MissedCallRow = ({ call }: { call: CallItem }) => (
  <li className="flex items-center gap-3 rounded-[14px] border border-border p-3">
    <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
      <PhoneIncomingIcon className="size-4" />
    </span>
    <div className="flex min-w-0 flex-1 flex-col gap-0.5">
      <span className="truncate font-medium">{call.customerName}</span>
      <span className="truncate text-xs text-muted-foreground">Called {format(new Date(call.startedAt), "dd MMM, h:mm a")}</span>
      <span className="truncate text-xs text-muted-foreground">Overdue {formatInr(call.overdueAmount)}</span>
    </div>
    <Button size="sm" variant="accent" nativeButton={false} render={<Link href={`/cases/${call.loanId}`} />}>
      Call back
    </Button>
  </li>
);

/**
 * @component MissedCallsSheet
 * @description A "Missed calls" button (with the waiting count) that opens a side sheet listing customers who called and nobody answered,
 * oldest first. It reads the same list API as the Calls page (inbound, missed, not yet called back), so the counts always match.
 */
export const MissedCallsSheet = () => {
  const { data, isPending, isError, error } = useGetCalls({
    status: "MISSED",
    direction: "INBOUND",
    callback: "pending",
    date: "",
    agentId: "",
    unmatched: "",
    q: "",
    page: 1,
    pageSize: SHEET_SIZE,
  });
  // Rows without a case cannot be opened, so they are left out of the list.
  const items = data?.items.filter((c) => c.loanId) ?? [];

  return (
    <Sheet>
      <SheetTrigger render={<Button variant="outline" size="medium" />}>
        <PhoneIncomingIcon data-icon="inline-start" />
        Missed calls
        {data && data.total > 0 && <Badge variant="secondary">{data.total}</Badge>}
      </SheetTrigger>
      <SheetContent className="data-[side=right]:sm:max-w-md">
        <SheetHeader className="border-b border-border pr-12">
          <SheetTitle>Missed calls{data ? ` (${data.total})` : ""}</SheetTitle>
          <SheetDescription>Customers who called and are waiting for a callback.</SheetDescription>
        </SheetHeader>
        <ScrollArea className="min-h-0 flex-1">
          <div className="px-4 pb-4">
            {isPending ? (
              <LoadingView message="Loading missed calls…" />
            ) : isError ? (
              <p className="text-sm text-destructive">{getErrorMessage(error, "Couldn't load missed calls.")}</p>
            ) : items.length === 0 ? (
              <Empty>
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <PhoneIncomingIcon />
                  </EmptyMedia>
                  <EmptyTitle>No missed calls</EmptyTitle>
                  <EmptyDescription>No customers are waiting for a callback.</EmptyDescription>
                </EmptyHeader>
              </Empty>
            ) : (
              <ul className="flex flex-col gap-2">
                {items.map((c) => (
                  <MissedCallRow key={c.id} call={c} />
                ))}
              </ul>
            )}
          </div>
        </ScrollArea>
      </SheetContent>
    </Sheet>
  );
};
