"use client";

import { useState } from "react";
import { format } from "date-fns";
import { PercentIcon, SearchIcon } from "lucide-react";
import { DataTable, type DataTableColumn } from "@/components/data-table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardTitle } from "@/components/ui/card";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { useGetLoans } from "@/features/cases/hooks/use-get-loans";
import { formatInr } from "@/lib/format";
import { getErrorMessage } from "@/lib/get-error-message";
import { useCorrectRate, useGetRateCorrections, useGetRateLoan } from "../hooks/use-rate-corrections";
import { rateCorrectionSchema } from "../schemas";
import type { RateCorrectionItem } from "../types";

// Rows of history per page.
const PAGE_SIZE = 5;

// Shows a stored value the way it was corrected: ROI as a percentage, EMI in rupees, "-" when there was none.
const formatValue = (field: RateCorrectionItem["field"], v: number | null) => (v === null ? "-" : field === "roi" ? `${v}%` : formatInr(v));

// Columns of the correction history: loan, what changed (old to new), the reason, who and when.
const historyColumns: DataTableColumn<RateCorrectionItem>[] = [
  {
    key: "loan",
    header: "Loan",
    cell: (c) => (
      <div className="flex min-w-40 flex-col">
        <span className="font-medium">{c.agreementNo}</span>
        <span className="text-xs text-muted-foreground">{c.customerName}</span>
      </div>
    ),
  },
  { key: "field", header: "Changed", cell: (c) => <Badge variant="secondary">{c.field === "roi" ? "ROI" : "EMI"}</Badge> },
  { key: "values", header: "From → to", cell: (c) => `${formatValue(c.field, c.fromValue)} → ${formatValue(c.field, c.toValue)}` },
  { key: "reason", header: "Reason", cell: (c) => <span className="line-clamp-2 min-w-48 max-w-sm text-sm [overflow-wrap:anywhere]">{c.reason}</span> },
  { key: "by", header: "By", cell: (c) => c.by ?? "-" },
  { key: "when", header: "When", cell: (c) => format(new Date(c.createdAt), "dd MMM yyyy, hh:mm a") },
];

/**
 * @component RateCorrectionSection
 * @description Admin section of the Settings page: search a loan, see its current ROI and EMI, enter the corrected value(s) with a reason, and review the history of corrections.
 * A corrected loan is no longer overwritten by the LMS sync or by imports.
 */
export const RateCorrectionSection = () => {
  // The search text being typed, the term actually searched (set on submit) and the loan picked from the results.
  const [typed, setTyped] = useState("");
  const [term, setTerm] = useState("");
  const [loanId, setLoanId] = useState<string | null>(null);
  const [page, setPage] = useState(1);

  const results = useGetLoans({ q: term, agentId: "all", company: "all", branch: "all", outcome: "all", flag: "all", page: 1, pageSize: 5 }, term.length >= 3);
  const rateLoan = useGetRateLoan(loanId);
  const history = useGetRateCorrections(page, PAGE_SIZE);
  const correct = useCorrectRate();

  const [values, setValues] = useState({ roi: "", emi: "", reason: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});

  // Picking a loan clears the form so a previous loan's numbers never carry over.
  const pick = (id: string) => {
    setLoanId(id);
    setValues({ roi: "", emi: "", reason: "" });
    setErrors({});
  };

  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!loanId) return;
    const parsed = rateCorrectionSchema.safeParse({
      roi: values.roi.trim() === "" ? undefined : Number(values.roi),
      emiAmount: values.emi.trim() === "" ? undefined : Number(values.emi),
      reason: values.reason,
    });
    if (!parsed.success) {
      setErrors(Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0] ?? "form"), i.message])));
      return;
    }
    setErrors({});
    correct.mutate({ loanId, ...parsed.data }, { onSuccess: () => setValues({ roi: "", emi: "", reason: "" }) });
  };

  const totalPages = history.data ? Math.max(1, Math.ceil(history.data.total / history.data.pageSize)) : 1;
  const loan = rateLoan.data;

  return (
    <Card>
      <CardContent className="flex flex-col gap-5">
        <div className="flex items-start gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-accent text-accent-foreground">
            <PercentIcon className="size-5" />
          </span>
          <div className="flex flex-col gap-1">
            <CardTitle>Rate correction</CardTitle>
            <CardDescription>Correct a loan&apos;s ROI or EMI amount. Every change is recorded with its reason, and the LMS sync and imports then leave that loan&apos;s EMI and ROI alone.</CardDescription>
          </div>
        </div>

        <form
          className="flex flex-wrap items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            setTerm(typed.trim());
            setLoanId(null);
          }}
        >
          <Field className="min-w-60 flex-1">
            <FieldLabel htmlFor="rate-search">Find a loan</FieldLabel>
            <Input id="rate-search" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Agreement number, customer name or mobile" />
          </Field>
          <Button type="submit" variant="outline" disabled={typed.trim().length < 3}>
            <SearchIcon data-icon="inline-start" />
            Search
          </Button>
        </form>

        {term.length >= 3 && (
          <div className="flex flex-col gap-1.5">
            {results.isPending ? (
              <Spinner />
            ) : results.isError ? (
              <p className="text-sm text-destructive">{getErrorMessage(results.error, "Couldn't search loans.")}</p>
            ) : results.data.items.length === 0 ? (
              <p className="text-sm text-muted-foreground">No loan matches &quot;{term}&quot;.</p>
            ) : (
              results.data.items.map((l) => (
                <Button key={l.id} type="button" variant={l.id === loanId ? "secondary" : "outline"} className="h-auto justify-between gap-3 py-2" onClick={() => pick(l.id)}>
                  <span className="flex flex-col items-start">
                    <span className="font-medium">{l.agreementNo}</span>
                    <span className="text-xs font-normal text-muted-foreground">{l.customerName}</span>
                  </span>
                  <Badge variant={l.status === "ACTIVE" ? "secondary" : "outline"}>{l.status === "ACTIVE" ? "Active" : "Closed"}</Badge>
                </Button>
              ))
            )}
          </div>
        )}

        {loanId && (
          <div className="flex flex-col gap-3 rounded-card border border-border p-4">
            {rateLoan.isPending ? (
              <Spinner />
            ) : rateLoan.isError || !loan ? (
              <p className="text-sm text-destructive">{getErrorMessage(rateLoan.error, "Couldn't load the loan.")}</p>
            ) : (
              <form onSubmit={onSubmit} className="flex flex-col gap-4">
                <div className="flex flex-wrap items-center gap-x-6 gap-y-1 text-sm">
                  <span className="font-medium">{loan.agreementNo}</span>
                  <span className="text-muted-foreground">{loan.customerName}</span>
                  <span>
                    Current ROI: <b className="tabular-nums">{loan.roi !== null ? `${loan.roi}%` : "-"}</b>
                  </span>
                  <span>
                    Current EMI: <b className="tabular-nums">{loan.emiAmount !== null ? formatInr(loan.emiAmount) : "-"}</b>
                  </span>
                  {loan.rateCorrectedAt && <Badge variant="outline">Corrected before</Badge>}
                </div>
                {loan.status === "CLOSED" ? (
                  <p className="text-sm text-muted-foreground">This loan is closed, so its rate can&apos;t be corrected.</p>
                ) : (
                  <FieldGroup>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <Field data-invalid={!!errors.roi}>
                        <FieldLabel htmlFor="rate-roi">New ROI (% a year)</FieldLabel>
                        <Input id="rate-roi" inputMode="decimal" value={values.roi} onChange={(e) => setValues((v) => ({ ...v, roi: e.target.value }))} placeholder="Leave blank to keep" aria-invalid={!!errors.roi} />
                        {errors.roi && <FieldError>{errors.roi}</FieldError>}
                      </Field>
                      <Field data-invalid={!!errors.emiAmount}>
                        <FieldLabel htmlFor="rate-emi">New EMI amount</FieldLabel>
                        <Input id="rate-emi" inputMode="decimal" value={values.emi} onChange={(e) => setValues((v) => ({ ...v, emi: e.target.value }))} placeholder="Leave blank to keep" aria-invalid={!!errors.emiAmount} />
                        {errors.emiAmount && <FieldError>{errors.emiAmount}</FieldError>}
                      </Field>
                    </div>
                    <Field data-invalid={!!errors.reason}>
                      <FieldLabel htmlFor="rate-reason">Reason</FieldLabel>
                      <Input id="rate-reason" value={values.reason} onChange={(e) => setValues((v) => ({ ...v, reason: e.target.value }))} aria-invalid={!!errors.reason} />
                      {errors.reason ? <FieldError>{errors.reason}</FieldError> : <FieldDescription>Kept in the history below and in the audit log.</FieldDescription>}
                    </Field>
                    <div>
                      <Button type="submit" variant="accent" disabled={correct.isPending}>
                        {correct.isPending && <Spinner data-icon="inline-start" />}
                        {correct.isPending ? "Saving…" : "Correct rate"}
                      </Button>
                    </div>
                  </FieldGroup>
                )}
              </form>
            )}
          </div>
        )}

        <div className="flex flex-col gap-2">
          <h3 className="text-sm font-semibold">Correction history</h3>
          {history.isPending ? (
            <Spinner />
          ) : history.isError ? (
            <p className="text-sm text-destructive">{getErrorMessage(history.error, "Couldn't load the history.")}</p>
          ) : history.data.items.length === 0 ? (
            <p className="text-sm text-muted-foreground">No corrections yet.</p>
          ) : (
            <>
              <DataTable columns={historyColumns} rows={history.data.items} getRowKey={(c) => c.id} startIndex={(history.data.page - 1) * history.data.pageSize} className={history.isPlaceholderData ? "opacity-60" : undefined} />
              {totalPages > 1 && (
                <div className="flex items-center justify-end gap-2 text-sm text-muted-foreground">
                  <span>
                    Page {page} of {totalPages}
                  </span>
                  <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                    Previous
                  </Button>
                  <Button size="sm" variant="outline" disabled={page >= totalPages || history.isPlaceholderData} onClick={() => setPage((p) => p + 1)}>
                    Next
                  </Button>
                </div>
              )}
            </>
          )}
        </div>
      </CardContent>
    </Card>
  );
};
