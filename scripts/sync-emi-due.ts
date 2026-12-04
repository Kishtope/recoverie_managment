import { finishEmiDueSync, startEmiDueSync, SyncAlreadyDoneError, SyncBusyError } from "../src/lib/lms/emi-due-sync";
import { prisma } from "../src/lib/prisma";

// Runs the daily EMI Due Report sync and waits for it to finish: `bun scripts/sync-emi-due.ts`. Same sync as the Refresh button and
// POST /api/cases/sync/cron. Schedule it every 2 hours from 9 AM to 9 PM IST (e.g. Windows Task Scheduler). Running it again within an hour of a finished sync is
// harmless (exits 0, "already finished"). Exits 1 on failure or when a sync is already running.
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
