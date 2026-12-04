import { prisma } from "../src/lib/prisma";

// One-off: turns EMIs the LMS already shows as paid, on or after the day their customer was assigned, into Payment rows (source "LMS_SYNC") so the
// assigned agent's collection counts them. Later syncs keep this up to date by themselves (paymentsBetweenSyncs). Dry run by default: `bun scripts/backfill-lms-payments.ts`,
// add `--apply` to write. Safe to repeat: the dedupe key is the same one the sync uses, so nothing is counted twice.
const main = async () => {
  const apply = process.argv.includes("--apply");
  const allocations = await prisma.allocation.findMany({ where: { active: true, agentId: { not: null } }, select: { loanId: true, assignedOn: true } });
  const since = new Map(allocations.map((a) => [a.loanId, new Date(a.assignedOn.toISOString().slice(0, 10) + "T00:00:00.000Z")]));

  const rows: { loanId: string; amount: number; paidOn: Date; source: string; dedupeKey: string }[] = [];
  const loanIds = [...since.keys()];
  for (let i = 0; i < loanIds.length; i += 1000) {
    const part = loanIds.slice(i, i + 1000);
    const installments = await prisma.loanInstallment.findMany({
      where: { loanId: { in: part }, paidAmount: { gt: 0 }, paymentDate: { not: null } },
      select: { loanId: true, installmentNo: true, paidAmount: true, paymentDate: true },
    });
    for (const r of installments) {
      if (r.paymentDate! < since.get(r.loanId)!) continue;
      const amount = r.paidAmount.toNumber();
      rows.push({ loanId: r.loanId, amount, paidOn: r.paymentDate!, source: "LMS_SYNC", dedupeKey: `lms|${r.loanId}|${r.installmentNo}|${amount.toFixed(2)}` });
    }
  }
  const total = rows.reduce((s, r) => s + r.amount, 0);
  console.log(`${rows.length} payments on ${new Set(rows.map((r) => r.loanId)).size} loans, total ${total}`);
  if (!apply) return console.log("Dry run. Add --apply to write.");
  const res = await prisma.payment.createMany({ data: rows, skipDuplicates: true });
  console.log(`Created ${res.count}`);
};

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
