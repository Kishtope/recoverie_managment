import { DataTable, type DataTableColumn } from "@/components/data-table";
import { Badge } from "@/components/ui/badge";
import { compareWithLms } from "@/lib/lms/compare-with-lms";
import type { ComparisonRow, ImportedFigures, LmsLoanStatement } from "../types";

// Columns: the figure, what we imported, what the LMS says now, and a flag when they disagree.
const columns: DataTableColumn<ComparisonRow>[] = [
  { key: "label", header: "Figure", cell: (r) => <span className="font-medium">{r.label}</span>, className: "whitespace-normal" },
  { key: "imported", header: "Imported", cell: (r) => r.imported, className: "text-right tabular-nums" },
  { key: "lms", header: "LMS", cell: (r) => r.lms, className: "text-right tabular-nums" },
  { key: "differs", header: "", cell: (r) => (r.differs ? <Badge variant="outline">Differs</Badge> : null), className: "w-20" },
];

/**
 * @component LmsComparisonTable
 * @description Our imported figures next to the LMS ones, listing only the figures that disagree so a stale import is easy to spot. Display only; nothing is written back.
 * @param imported What our database holds for the case.
 * @param statement The loan as the LMS reports it.
 */
export const LmsComparisonTable = ({ imported, statement, className }: { imported: ImportedFigures; statement: LmsLoanStatement; className?: string }) => {
  // Only the figures that disagree; matching ones are already on the page's stat strip.
  const rows = compareWithLms(imported, statement).filter((r) => r.differs);
  if (!rows.length) return <p className={className ? `text-sm text-muted-foreground ${className}` : "text-sm text-muted-foreground"}>Every figure matches the LMS.</p>;
  return <DataTable className={className} columns={columns} rows={rows} getRowKey={(r) => r.key} showIndex={false} />;
};
