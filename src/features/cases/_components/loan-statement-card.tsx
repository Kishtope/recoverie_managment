"use client";

import type { ReactNode } from "react";
import type { UseQueryResult } from "@tanstack/react-query";
import { isAxiosError } from "axios";
import { format } from "date-fns";
import { RefreshCwIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { getErrorMessage } from "@/lib/get-error-message";
import { cn } from "@/lib/utils";
import type { ImportedFigures, LmsStatementResponse } from "../types";
import { LmsComparisonTable } from "./lms-comparison-table";
import { LmsCharges, LmsLoanTerms } from "./lms-loan-terms";
import { LmsScheduleTable } from "./lms-schedule-table";

/**
 * @component LoanStatementCard
 * @description Column 2 of the case page, "Loan & EMIs": a slim header (updated time, Refresh) and tabs: EMIs (default; the schedule scrolls inside the tab), Loan (terms grid),
 * Charges, plus the customer questions when the page passes them in. The imported-vs-LMS check is a small amber badge beside the tabs. The panel fills the height it is given;
 * only the active tab's content scrolls. LMS loading, missing and failing states are one line each.
 * @param lms The LMS query (useGetLoanLms) owned by the case page.
 * @param imported Our own figures for the case, compared with the LMS ones.
 * @param questions Content of the "Questions" tab (the agent's customer query form); the tab is left out when not given.
 */
export const LoanStatementCard = ({ lms, imported, questions, className }: { lms: UseQueryResult<LmsStatementResponse>; imported: ImportedFigures; questions?: ReactNode; className?: string }) => {
  const { data, isPending, isError, error, isFetching, refetch } = lms;
  // A 404 means the loan is simply not in the LMS: a calm line, not an error.
  const notFound = isAxiosError(error) && error.response?.status === 404;

  // What the LMS tabs show when there is no statement to render.
  const lmsState = isPending ? (
    <div className="flex flex-col gap-2" aria-busy="true">
      {Array.from({ length: 6 }, (_, i) => (
        <Skeleton key={i} className="h-7 w-full" />
      ))}
    </div>
  ) : isError ? (
    <p className={cn("text-sm", notFound ? "text-muted-foreground" : "text-destructive")}>
      {notFound ? "This loan is not in the LMS." : getErrorMessage(error, "Couldn't load the LMS statement.")}{" "}
      {!notFound && (
        <Button size="xs" variant="link" className="h-auto p-0" onClick={() => refetch()}>
          Try again
        </Button>
      )}
    </p>
  ) : null;

  return (
    <section aria-label="Loan and EMIs" className={cn("flex min-h-0 min-w-0 flex-col gap-2 rounded-card border border-border bg-card p-3", className)}>
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base">Loan &amp; EMIs</h2>
        <div className="flex items-center gap-1 text-xs text-muted-foreground">
          {data && <span className="tabular-nums">updated {format(new Date(data.fetchedAt), "h:mm a")}</span>}
          <Button size="xs" variant="ghost" disabled={isFetching} onClick={() => refetch()} aria-label="Refresh from the LMS">
            {isFetching ? <Spinner data-icon="inline-start" /> : <RefreshCwIcon data-icon="inline-start" />}
            {isFetching ? "Refreshing…" : "Refresh"}
          </Button>
        </div>
      </div>

      <Tabs defaultValue="emis" className="min-h-0 flex-1 gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border">
          <TabsList variant="line" className="h-auto justify-start gap-x-1">
            <TabsTrigger value="emis" className="flex-none">
              EMIs
            </TabsTrigger>
            <TabsTrigger value="loan" className="flex-none">
              Loan
            </TabsTrigger>
            <TabsTrigger value="charges" className="flex-none">
              Charges
            </TabsTrigger>
            {questions && (
              <TabsTrigger value="questions" className="flex-none">
                Questions
              </TabsTrigger>
            )}
          </TabsList>
          {data && <LmsComparisonTable imported={imported} statement={data.statement} className="mb-1" />}
        </div>
        <TabsContent value="emis" className="flex min-h-0 flex-col">
          {data ? <LmsScheduleTable schedule={data.statement.schedule} /> : lmsState}
        </TabsContent>
        <TabsContent value="loan" className="min-h-0 overflow-y-auto">
          {data ? <LmsLoanTerms statement={data.statement} /> : lmsState}
        </TabsContent>
        <TabsContent value="charges" className="min-h-0 overflow-y-auto">
          {data ? <LmsCharges statement={data.statement} /> : lmsState}
        </TabsContent>
        {questions && (
          <TabsContent value="questions" className="min-h-0 overflow-y-auto pr-1">
            {questions}
          </TabsContent>
        )}
      </Tabs>
    </section>
  );
};
