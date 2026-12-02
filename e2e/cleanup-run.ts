/**
 * Deletes one run's tagged test data: `E2E_RUN_ID=<run> npx tsx e2e/cleanup-run.ts`.
 *
 * CI runs it when a run is cancelled (a newer push to staging cancels the run in progress),
 * because a cancelled run never reaches Playwright's global teardown. Without it, that run's
 * day claims and bookings stayed for an hour and newer runs ran out of empty days.
 */
import { cleanupTestData, runId } from "./support/admin";

cleanupTestData("run").then(
  (removed) => console.log(`[e2e] run ${runId()} · cleaned up after a cancelled run: ${JSON.stringify(removed)}`),
  (error: unknown) => {
    console.error(error);
    process.exit(1);
  },
);
