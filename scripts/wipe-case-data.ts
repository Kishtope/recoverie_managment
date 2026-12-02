import { prisma } from "../src/lib/prisma";

// Deletes every case and everything hanging off one (customers, allocations, outcomes, calls, payments, schedules) so the EMI Due Report sync can
// load a clean set: `bun scripts/wipe-case-data.ts --yes`. Users, agencies, retailers, settings and the audit log are kept. Irreversible.
const main = async () => {
  if (!process.argv.includes("--yes")) throw new Error("This deletes all cases. Re-run with --yes to confirm.");
  // Children first, because the foreign keys point from them to the loan / customer.
  const steps = [
    ["interaction responses", () => prisma.interactionResponse.deleteMany()],
    ["dispositions", () => prisma.disposition.deleteMany()],
    ["calls", () => prisma.call.deleteMany()],
    ["payments", () => prisma.payment.deleteMany()],
    ["allocations", () => prisma.allocation.deleteMany()],
    ["installments", () => prisma.loanInstallment.deleteMany()],
    ["complaint links", () => prisma.agencyComplaint.updateMany({ data: { loanId: null } })],
    ["loans", () => prisma.loan.deleteMany()],
    ["customer phones", () => prisma.customerPhone.deleteMany()],
    ["customers", () => prisma.customer.deleteMany()],
  ] as const;
  for (const [name, run] of steps) console.log(`${name}: ${(await run()).count}`);
};

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
