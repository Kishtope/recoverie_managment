import ExcelJS from "exceljs";
import { addSheet } from "@/lib/reports/daily-mis";
import type { ReportLine, SettlementSummary } from "@/lib/settlement-report";

// One exported case; mirrors the Cases table columns (mobile numbers are already masked).
export type CaseExportRow = (string | number)[];

const HEADER = ["Customer", "Mobile", "Area", "Agreement no.", "Company", "Branch", "DPD", "Pending EMIs", "Overdue (₹)", "Status", "Last outcome", "PTP amount (₹)", "Last contacted", "Next follow-up", "Field visit", "Escalated", "Agent", "Assigned on"];
// The newest settlement on each case (cells are "-" when the case has none). Sits before the Admin-only retailer column.
export const SETTLEMENT_HEADER = ["Settlement status", "Settlement agreed (₹)", "Settlement waived (₹)", "Waiver %", "Pay by", "Recovered (₹)"];
const RETAILER_HEADER = "Retailer";

// One line of the summary sheet: who it is for, and their requests, completions and money.
const summaryRow = (kind: string, l: ReportLine) => [kind, l.name, l.requests, l.completed, l.recovered, l.waived, l.waiverPct];

// Builds the Cases workbook: the cases sheet, and, when the exported cases have settlements, a "Settlement summary" sheet with recovered vs waived by
// agent and by agency. The retailer column is only added for Admins, like the table.
export const buildCasesXlsx = async (rows: CaseExportRow[], withRetailer: boolean, settlementSummary?: SettlementSummary | null): Promise<Buffer> => {
  const wb = new ExcelJS.Workbook();
  wb.created = new Date();
  const header = [...HEADER, ...SETTLEMENT_HEADER, ...(withRetailer ? [RETAILER_HEADER] : [])];
  const sheet = addSheet(wb, "Cases", header, rows);
  sheet.views = [{ state: "frozen", ySplit: 1 }];
  sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: header.length } };
  if (settlementSummary && (settlementSummary.byAgent.length || settlementSummary.byAgency.length)) {
    const summary = addSheet(
      wb,
      "Settlement summary",
      ["Group", "Name", "Requests", "Completed", "Recovered (₹)", "Waived (₹)", "Waiver %"],
      [...settlementSummary.byAgent.map((l) => summaryRow("Agent", l)), ...settlementSummary.byAgency.map((l) => summaryRow("Agency", l))],
    );
    summary.views = [{ state: "frozen", ySplit: 1 }];
  }
  return Buffer.from(await wb.xlsx.writeBuffer());
};
