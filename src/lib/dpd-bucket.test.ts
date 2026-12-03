import { expect, test } from "bun:test";
import { DPD_BUCKETS, DPD_FILTERS, DPD_FILTER_LABELS, dpdBucket, dpdBucketWhere, dpdFilterWhere } from "./dpd-bucket";

test("the exact buckets are unchanged", () => {
  expect(DPD_BUCKETS).toEqual(["0-30", "31-60", "61-90", "90+", "none"]);
  expect(dpdBucket(30)).toBe("0-30");
  expect(dpdBucket(31)).toBe("31-60");
  expect(dpdBucket(null)).toBe("none");
});

test("list filters add the cumulative under-N options and a label for each", () => {
  expect(DPD_FILTERS).toEqual([...DPD_BUCKETS, "under-50", "under-60", "under-90"]);
  for (const f of DPD_FILTERS) expect(DPD_FILTER_LABELS[f]).toBeTruthy();
});

test("under-N covers 0 up to N-1 days", () => {
  expect(dpdFilterWhere("under-50")).toEqual({ dpd: { gte: 0, lt: 50 } });
  expect(dpdFilterWhere("under-60")).toEqual({ dpd: { gte: 0, lt: 60 } });
  expect(dpdFilterWhere("under-90")).toEqual({ dpd: { gte: 0, lt: 90 } });
});

test("bucket filters, 'all' and unknown values behave as before", () => {
  expect(dpdFilterWhere("31-60")).toEqual(dpdBucketWhere("31-60"));
  expect(dpdFilterWhere("90+")).toEqual({ dpd: { gte: 91 } });
  expect(dpdFilterWhere("none")).toEqual({ dpd: null });
  expect(dpdFilterWhere("all")).toEqual({});
  expect(dpdFilterWhere("under-70")).toEqual({});
  expect(dpdFilterWhere(null)).toEqual({});
});

test("a user limited to some buckets only takes cases in them; no list means no limit", async () => {
  const { agentTakesBucket, parseBuckets } = await import("./dpd-bucket");
  expect(agentTakesBucket([], 200)).toBe(true);
  expect(agentTakesBucket(null, null)).toBe(true);
  expect(agentTakesBucket(["90+"], 120)).toBe(true);
  expect(agentTakesBucket(["90+"], 45)).toBe(false);
  expect(agentTakesBucket(["0-30"], null)).toBe(false); // no DPD is its own bucket, not part of 0-30
  expect(parseBuckets(["0-30", "bogus", 5])).toEqual(["0-30"]);
  expect(parseBuckets(null)).toEqual([]);
});
