"use client";

import type { UseQueryResult } from "@tanstack/react-query";
import { isAxiosError } from "axios";
import { format } from "date-fns";
import { RefreshCwIcon } from "lucide-react";
import { Alert, AlertAction, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { getErrorMessage } from "@/lib/get-error-message";
import { cn } from "@/lib/utils";
import type { ImportedFigures, LmsStatementResponse } from "../types";
import { LmsComparisonTable } from "./lms-comparison-table";
import { LmsLoanTerms } from "./lms-loan-terms";
import { LmsScheduleTable } from "./lms-schedule-table";
import { LmsSummaryStrip } from "./lms-summary-strip";

// Placeholder shaped like the loaded card while the LMS answers.
const StatementSkeleton = () => (
  <div className="flex flex-col gap-5" aria-busy="true">
    <Skeleton className="h-24 w-full" />
    <Skeleton className="h-40 w-full" />
    <Skeleton className="h-56 w-full" />
  </div>
);

/**
 * @component LoanStatementCard
 * @description The case as the LMS reports it right now, next to what we imported: summary strip, imported-vs-LMS comparison, loan terms and the EMI schedule, each its own
 * component. Read-only. It takes the query state from the case page, which loads it in parallel with the case itself, so a slow or failing LMS only affects this tab.
 * @param lms The LMS query (useGetLoanLms) owned by the case page.
 * @param imported Our own figures for the case, compared with the LMS ones.
 */
export const LoanStatementCard = ({ lms, imported, className }: { lms: UseQueryResult<LmsStatementResponse>; imported: ImportedFigures; className?: string }) => {
  const { data, isPending, isError, error, isFetching, refetch } = lms;
  // A 404 means the loan is simply not in the LMS: a calm empty state, not an error.
  const notFound = isAxiosError(error) && error.response?.status === 404;

  return (
    <Card className={cn(className)}>
      <CardHeader>
        <CardTitle>Loan statement</CardTitle>
        <CardDescription>{data ? `Live from the LMS · updated ${format(new Date(data.fetchedAt), "hh:mm a")}` : "Terms, dues and the EMI schedule as the LMS has them."}</CardDescription>
        <CardAction>
          <Button size="sm" variant="outline" disabled={isFetching} onClick={() => refetch()}>
            {isFetching ? <Spinner data-icon="inline-start" /> : <RefreshCwIcon data-icon="inline-start" />}
            {isFetching ? "Refreshing…" : "Refresh"}
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent className="flex flex-col gap-6">
        {isPending && <StatementSkeleton />}

        {isError && notFound && (
          <Empty className="p-4">
            <EmptyHeader>
              <EmptyTitle>Not in the LMS</EmptyTitle>
              <EmptyDescription>{getErrorMessage(error, "This loan was not found in the LMS.")}</EmptyDescription>
            </EmptyHeader>
          </Empty>
        )}

        {isError && !notFound && (
          <Alert variant="destructive">
            <AlertTitle>Could not load the LMS statement</AlertTitle>
            <AlertDescription>{getErrorMessage(error, "Please try again.")}</AlertDescription>
            <AlertAction>
              <Button size="sm" variant="outline" onClick={() => refetch()}>
                Try again
              </Button>
            </AlertAction>
          </Alert>
        )}

        {data && (
          <>
            <LmsSummaryStrip statement={data.statement} />
            <section className="flex flex-col gap-3">
              <h3 className="text-base">Imported file vs LMS</h3>
              <LmsComparisonTable imported={imported} statement={data.statement} />
            </section>
            <section className="flex flex-col gap-3">
              <h3 className="text-base">Loan terms</h3>
              <LmsLoanTerms statement={data.statement} />
            </section>
            <section className="flex flex-col gap-3">
              <h3 className="text-base">EMI schedule</h3>
              <LmsScheduleTable schedule={data.statement.schedule} />
            </section>
          </>
        )}
      </CardContent>
    </Card>
  );
};
