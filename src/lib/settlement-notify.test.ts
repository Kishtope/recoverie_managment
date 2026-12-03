import { beforeEach, expect, mock, test } from "bun:test";

// Fakes: a notification table that honours the unique dedupe key, and the approved offers the warning looks at.
let rows: { userId: string; type: string; entityId: string; dedupeKey: string }[] = [];
let offers: { loanId: string; requestedById: string }[] = [];
let validTillAsked: Date | null = null;
let failWrites = false;

mock.module("@/lib/prisma", () => ({
  prisma: {
    settlement: {
      findMany: async ({ where }: { where: { validTill: Date } }) => ((validTillAsked = where.validTill), offers),
    },
    notification: {
      createMany: async ({ data }: { data: typeof rows }) => {
        if (failWrites) throw new Error("db down");
        let count = 0;
        for (const d of data) {
          if (rows.some((r) => r.dedupeKey === d.dedupeKey)) continue;
          rows.push(d);
          count += 1;
        }
        return { count };
      },
    },
  },
}));
const { notifyExpiringSettlements, notifySettlementEvent } = await import("./settlement-notify");

beforeEach(() => {
  rows = [];
  offers = [{ loanId: "L1", requestedById: "a1" }];
  validTillAsked = null;
  failWrites = false;
});

test("the agent who asked is told about the decision, once per day", async () => {
  expect(await notifySettlementEvent("SETTLEMENT_APPROVED", { loanId: "L1", requestedById: "a1" }, "2026-12-01")).toBe(1);
  expect(await notifySettlementEvent("SETTLEMENT_APPROVED", { loanId: "L1", requestedById: "a1" }, "2026-12-01")).toBe(0);
  expect(rows.map((r) => `${r.userId}:${r.type}:${r.entityId}`)).toEqual(["a1:SETTLEMENT_APPROVED:L1"]);
});

test("a missing requester writes nothing, and a failed write never throws", async () => {
  expect(await notifySettlementEvent("SETTLEMENT_REJECTED", { loanId: "L1", requestedById: null })).toBe(0);
  failWrites = true;
  expect(await notifySettlementEvent("SETTLEMENT_COMPLETED", { loanId: "L1", requestedById: "a1" })).toBe(0);
  expect(rows).toHaveLength(0);
});

test("the warning looks exactly two days ahead and runs safely twice", async () => {
  expect(await notifyExpiringSettlements("2026-12-01")).toEqual({ expiring: 1, created: 1 });
  expect(validTillAsked).toEqual(new Date("2026-12-03T00:00:00.000Z"));
  expect(await notifyExpiringSettlements("2026-12-01")).toEqual({ expiring: 1, created: 0 });
  expect(rows[0].type).toBe("SETTLEMENT_EXPIRING");
});
