import { finishEmiDueSync, startEmiDueSync, SyncAlreadyDoneError, SyncBusyError } from "../src/lib/lms/emi-due-sync";
import { prisma } from "../src/lib/prisma";

// Runs the daily EMI Due Report sync and waits for it to finish: `bun scripts/sync-emi-due.ts`. Same sync as the Refresh button and
// POST /api/cases/sync/cron. Schedule it once a day (e.g. 6:00 AM IST, Windows Task Scheduler). Running it again the same day is harmless (exits 0, "already synced").
// Exits 1 on failure or when a sync is already running.
const main = async () => {
  const run = await startEmiDueSync("CRON");
  await finishEmiDueSync(run);
  const done = await prisma.emiSyncRun.findUniqueOrThrow({ where: { id: run.id } });
  console.log(done);
  if (done.status !== "DONE") process.exitCode = 1;
};

main()
  .catch((error) => {
    if (error instanceof SyncAlreadyDoneError) {
      console.log(error.message);
      return;
    }
    console.error(error instanceof SyncBusyError ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
