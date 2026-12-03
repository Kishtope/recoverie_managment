"use client";

import { TriangleAlertIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { compareWithLms } from "@/lib/lms/compare-with-lms";
import type { ImportedFigures, LmsLoanStatement } from "../types";

// Short names for the badge itself; the tooltip uses the full labels.
const SHORT: Record<string, string> = { dpd: "DPD", emi: "EMI", pending: "Pending", due: "Due", paid: "Paid" };

/**
 * @component LmsComparisonTable
 * @description Imported-vs-LMS check as one small amber badge next to the loan tabs ("LMS: DPD 272", "+2" when more figures disagree). The tooltip lists every figure that
 * differs, imported value next to the LMS one. Renders nothing when everything matches. Display only; nothing is written back.
 * @param imported What our database holds for the case.
 * @param statement The loan as the LMS reports it.
 */
export const LmsComparisonTable = ({ imported, statement, className }: { imported: ImportedFigures; statement: LmsLoanStatement; className?: string }) => {
  // Only the figures that disagree.
  const rows = compareWithLms(imported, statement).filter((r) => r.differs);
  if (!rows.length) return null;
  const [first] = rows;

  return (
    <Tooltip>
      <TooltipTrigger
        render={<Badge variant="outline" className={className} />}
        className="cursor-default border-brand-ember/40 bg-brand-peach text-foreground"
        aria-label={`Differs from the LMS: ${rows.map((r) => `${r.label} ${r.imported} here, ${r.lms} in the LMS`).join("; ")}`}
      >
        <TriangleAlertIcon data-icon="inline-start" className="text-brand-ember" />
        <span className="tabular-nums">
          LMS: {SHORT[first.key] ?? first.label} {first.lms}
        </span>
        {rows.length > 1 && <span className="text-muted-foreground">+{rows.length - 1}</span>}
      </TooltipTrigger>
      <TooltipContent className="flex-col items-start gap-1">
        <span className="font-medium">Differs from the LMS</span>
        {rows.map((r) => (
          <span key={r.key} className="tabular-nums">
            {r.label}: {r.imported} here, {r.lms} in the LMS
          </span>
        ))}
      </TooltipContent>
    </Tooltip>
  );
};
