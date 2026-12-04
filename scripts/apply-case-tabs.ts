import { addDays, toDbDate, todayIst } from "../src/lib/dates";
import { prisma } from "../src/lib/prisma";

// One-off: puts the cases that already exist into the right Cases tab without waiting for the next sync (the sync does the same from now on).
//  - loans missing from the latest saved report, and loans with nothing overdue  -> CLOSED
//  - loans that got an LMS payment and still owe money, with no future follow-up  -> follow up tomorrow (Follow-up tab)
// Dry run by default: `bun scripts/apply-case-tabs.ts`; add `--apply` to write.
const main = async () => {
  const apply = process.argv.includes("--apply");
  const today = todayIst();
  const latest = await prisma.emiSyncRun.findFirstOrThrow({ where: { isActive: true }, select: { startedAt: true } });
  const toClose = { status: "ACTIVE" as const, OR: [{ lastSyncedAt: { not: null, lt: latest.startedAt } }, { overdueAmount: { lte: 0 } }] };
  const toFollow = {
    status: "ACTIVE" as const,
    overdueAmount: { gt: 0 },
    payments: { some: { source: "LMS_SYNC" } },
    OR: [{ nextFollowUpOn: null }, { nextFollowUpOn: { lte: toDbDate(today) } }],
  };
  console.log("to close:", await prisma.loan.count({ where: toClose }), "| to follow up:", await prisma.loan.count({ where: toFollow }));
  if (!apply) return console.log("Dry run. Add --apply to write.");
  const closed = await prisma.loan.updateMany({ where: toClose, data: { status: "CLOSED" } });
  const followed = await prisma.loan.updateMany({ where: toFollow, data: { nextFollowUpOn: toDbDate(addDays(today, 1)) } });
  console.log(`Closed ${closed.count}, moved to follow-up ${followed.count}`);
};

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
