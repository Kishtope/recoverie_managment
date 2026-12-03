export const DPD_BUCKETS = ["0-30", "31-60", "61-90", "90+", "none"] as const;
export type DpdBucket = (typeof DPD_BUCKETS)[number];

// Display labels for the buckets ("none" = the loan has no DPD value).
export const DPD_BUCKET_LABELS: Record<DpdBucket, string> = { "0-30": "0–30", "31-60": "31–60", "61-90": "61–90", "90+": "90+", none: "No DPD" };

// Which days-past-due bucket a loan falls in; a missing DPD is its own bucket so totals still add up.
export const dpdBucket = (dpd: number | null | undefined): DpdBucket => {
  if (dpd === null || dpd === undefined) return "none";
  if (dpd <= 30) return "0-30";
  if (dpd <= 60) return "31-60";
  if (dpd <= 90) return "61-90";
  return "90+";
};

// Prisma `where` on Loan.dpd for a bucket filter; unknown / "all" adds no condition.
export const dpdBucketWhere = (bucket: string | null | undefined) => {
  switch (bucket) {
    case "0-30":
      return { dpd: { gte: 0, lte: 30 } };
    case "31-60":
      return { dpd: { gte: 31, lte: 60 } };
    case "61-90":
      return { dpd: { gte: 61, lte: 90 } };
    case "90+":
      return { dpd: { gte: 91 } };
    case "none":
      return { dpd: null };
    default:
      return {};
  }
};

// Cumulative "under N days" options for list filters, alongside the exact buckets. Kept apart from DPD_BUCKETS because commission rules and charts store bucket strings.
export const DPD_UNDER_FILTERS = ["under-50", "under-60", "under-90"] as const;
export const DPD_FILTERS = [...DPD_BUCKETS, ...DPD_UNDER_FILTERS] as const;
export type DpdFilter = (typeof DPD_FILTERS)[number];

// What the filter dropdowns offer: every bucket except "none" (loans with no DPD), which is not a useful thing to filter on. The "none" bucket still exists for totals and old links.
export const DPD_BUCKET_CHOICES = DPD_BUCKETS.filter((b) => b !== "none");
export const DPD_FILTER_CHOICES = DPD_FILTERS.filter((f) => f !== "none");

// Display labels for every list filter option (without the "DPD " prefix).
export const DPD_FILTER_LABELS: Record<DpdFilter, string> = {
  ...DPD_BUCKET_LABELS,
  "under-50": "under 50",
  "under-60": "under 60",
  "under-90": "under 90",
};

// Prisma `where` on Loan.dpd for any list filter: buckets as before, "under-N" = 0 up to N-1 days; unknown / "all" adds no condition.
export const dpdFilterWhere = (filter: string | null | undefined) => {
  const under = /^under-(50|60|90)$/.exec(filter ?? "");
  if (under) return { dpd: { gte: 0, lt: Number(under[1]) } };
  return dpdBucketWhere(filter);
};

// The DPD buckets an Admin can limit a user to on the Team form ("none" — no DPD value — is not a choice).
export const TEAM_DPD_BUCKETS = ["0-30", "31-60", "61-90", "90+"] as const;

// Reads a user's stored `dpdBuckets` JSON as a clean list of valid buckets; anything else counts as "no limit".
export const parseBuckets = (value: unknown): DpdBucket[] =>
  Array.isArray(value) ? value.filter((b): b is DpdBucket => (TEAM_DPD_BUCKETS as readonly string[]).includes(b)) : [];

// Whether a user limited to `buckets` is given a case with this DPD. An empty list means no limit, so every case fits.
export const agentTakesBucket = (buckets: readonly string[] | null | undefined, dpd: number | null | undefined) =>
  !buckets || buckets.length === 0 || buckets.includes(dpdBucket(dpd));
