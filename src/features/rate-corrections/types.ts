// A loan's current rate figures, shown before an Admin corrects them.
export type RateLoan = {
  id: string;
  agreementNo: string;
  customerName: string;
  status: "ACTIVE" | "CLOSED";
  roi: number | null; // % a year
  emiAmount: number | null;
  rateCorrectedAt: string | null; // set once any correction was made
};

// One row of the correction history.
export type RateCorrectionItem = {
  id: string;
  loanId: string;
  agreementNo: string;
  customerName: string;
  field: "roi" | "emiAmount";
  fromValue: number | null;
  toValue: number;
  reason: string;
  by: string | null; // the Admin's name
  createdAt: string;
};

export type RateCorrectionsResponse = { items: RateCorrectionItem[]; total: number; page: number; pageSize: number };
