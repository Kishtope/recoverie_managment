import { describe, expect, test } from "bun:test";
import { isActiveVisitStatus, isWithinFieldWindow, statusAfterAssign, visitBlockReason } from "./field-visit";

describe("isWithinFieldWindow", () => {
  // 02:30 UTC = 08:00 IST, 13:29 UTC = 18:59 IST, 13:30 UTC = 19:00 IST
  test("opens at 8 AM IST", () => {
    expect(isWithinFieldWindow(new Date("2026-12-03T02:29:00Z"))).toBe(false);
    expect(isWithinFieldWindow(new Date("2026-12-03T02:30:00Z"))).toBe(true);
  });
  test("closes at 7 PM IST", () => {
    expect(isWithinFieldWindow(new Date("2026-12-03T13:29:00Z"))).toBe(true);
    expect(isWithinFieldWindow(new Date("2026-12-03T13:30:00Z"))).toBe(false);
  });
});

describe("visitBlockReason", () => {
  const ok = { loanStatus: "ACTIVE" as const, escalatedAt: null, doNotCall: false };
  test("allows an ordinary case", () => expect(visitBlockReason(ok)).toBeNull());
  test("blocks closed, disputed and do-not-contact cases", () => {
    expect(visitBlockReason({ ...ok, loanStatus: "CLOSED" })).toContain("closed");
    expect(visitBlockReason({ ...ok, escalatedAt: new Date() })).toContain("dispute");
    expect(visitBlockReason({ ...ok, doNotCall: true })).toContain("contacted");
  });
});

describe("statuses", () => {
  test("active statuses", () => {
    expect(isActiveVisitStatus("OPEN")).toBe(true);
    expect(isActiveVisitStatus("COMPLETED")).toBe(false);
  });
  test("assign keeps CHECKED_IN", () => {
    expect(statusAfterAssign("OPEN", true)).toBe("ASSIGNED");
    expect(statusAfterAssign("ASSIGNED", false)).toBe("OPEN");
    expect(statusAfterAssign("CHECKED_IN", true)).toBe("CHECKED_IN");
  });
});
