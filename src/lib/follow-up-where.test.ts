import { expect, test } from "bun:test";
import { FOLLOW_UP_TABS, casesTabWhere, followUpTabWhere, followUpWhere, isVoiceTab, notCalledTodayWhere, partyWhere } from "./follow-up-where";

const TODAY = "2026-11-17";
const START = new Date(`${TODAY}T00:00:00+05:30`);
const day = (s: string) => new Date(`${s}T00:00:00.000Z`);

test("today, overdue and upcoming compare against the given day", () => {
  expect(followUpWhere("today", TODAY)).toEqual({ nextFollowUpOn: day(TODAY) });
  expect(followUpWhere("overdue", TODAY)).toEqual({ nextFollowUpOn: { lt: day(TODAY) } });
  expect(followUpWhere("upcoming", TODAY)).toEqual({ nextFollowUpOn: { gt: day(TODAY) } });
});

test("next7 is after today up to and including today + 7", () => {
  expect(followUpWhere("next7", TODAY)).toEqual({ nextFollowUpOn: { gt: day(TODAY), lte: day("2026-11-24") } });
});

test("none matches loans with no follow-up; unknown or all adds no condition", () => {
  expect(followUpWhere("none", TODAY)).toEqual({ nextFollowUpOn: null });
  expect(followUpWhere("all", TODAY)).toEqual({});
  expect(followUpWhere("<script>", TODAY)).toEqual({});
  expect(followUpWhere(null, TODAY)).toEqual({});
});

test("the voice tabs list active cases by who the latest voice note came from", () => {
  expect(followUpTabWhere("customer-voice", TODAY)).toEqual({ status: "ACTIVE", lastVoiceSource: "CUSTOMER" });
  expect(followUpTabWhere("retailer-voice", TODAY)).toEqual({ status: "ACTIVE", lastVoiceSource: "RETAILER" });
  expect(isVoiceTab("customer-voice")).toBe(true);
  expect(isVoiceTab("retailer-voice")).toBe(true);
  expect(isVoiceTab("today")).toBe(false);
  expect(isVoiceTab(null)).toBe(false);
});

test("the existing tabs are unchanged and part-payment (its own API) or an unknown tab adds no loans condition", () => {
  expect(followUpTabWhere("new", TODAY)).toEqual({ status: "ACTIVE", lastContactedAt: null });
  expect(followUpTabWhere("today", TODAY)).toEqual({
    status: "ACTIVE", nextFollowUpOn: { lte: day(TODAY) }, OR: [{ lastContactedAt: null }, { lastContactedAt: { lt: START } }],
  });
  expect(followUpTabWhere("closed", TODAY)).toEqual({ status: "CLOSED" });
  expect(followUpTabWhere("part-payment", TODAY)).toEqual({});
  expect(followUpTabWhere("nope", TODAY)).toEqual({});
});

test("the page and the server agree on the tab list", async () => {
  const { FOLLOW_UP_TABS: pageTabs } = await import("@/features/follow-ups/types");
  expect([...pageTabs]).toEqual([...FOLLOW_UP_TABS]);
});

test("the party split keeps customers without a retailer apart from retailer-held ones; anything else adds no condition", () => {
  expect(partyWhere("customer")).toEqual({ customer: { retailerId: null } });
  expect(partyWhere("retailer")).toEqual({ customer: { retailerId: { not: null } } });
  expect(partyWhere("nope")).toEqual({});
  expect(partyWhere(null)).toEqual({});
});

test("the Cases Today tab includes active cases with no follow-up date yet", () => {
  expect(casesTabWhere("today", TODAY)).toEqual({ status: "ACTIVE", OR: [{ nextFollowUpOn: null }, { nextFollowUpOn: { lte: day(TODAY) } }] });
  expect(casesTabWhere("followup", TODAY)).toEqual({ status: "ACTIVE", nextFollowUpOn: { gt: day(TODAY) } });
  expect(casesTabWhere("closed", TODAY)).toEqual({ status: "CLOSED" });
});

test("a case called today leaves Today and lands in Post; one called earlier with a due date is back in Today", () => {
  expect(followUpTabWhere("post", TODAY)).toEqual({
    status: "ACTIVE", lastContactedAt: { not: null },
    OR: [{ nextFollowUpOn: null }, { nextFollowUpOn: { gt: day(TODAY) } }, { lastContactedAt: { gte: START } }],
  });
  expect(notCalledTodayWhere(TODAY)).toEqual({ OR: [{ lastContactedAt: null }, { lastContactedAt: { lt: START } }] });
});
