import { expect, test, type Page } from "@playwright/test";
import { createTestOwner } from "../support/admin";
import { signIn } from "../support/ui";

/**
 * Next.js 16.4 asked for the same link prefetch again and again (about four times a second,
 * for as long as the page was open) on pages with `?status=` / `?view=` links. Fixed by 16.5.3.
 * Only a production build prefetches, so against `next dev` this passes without checking anything.
 */
const WATCH_MS = 4_000;
const MOST_REPEATS = 8; // healthy pages stay at 3 or fewer; the bug made 30 or more in this time

function countPrefetches(page: Page) {
  const seen = new Map<string, number>();
  page.on("request", (request) => {
    const segment = request.headers()["next-router-segment-prefetch"];
    if (!segment) return;
    const url = new URL(request.url());
    url.searchParams.delete("_rsc");
    const key = `${url.pathname}${url.search} ${segment}`;
    seen.set(key, (seen.get(key) ?? 0) + 1);
  });
  return seen;
}

async function expectNoEndlessPrefetch(page: Page, paths: string[]) {
  const seen = countPrefetches(page);
  for (const path of paths) {
    seen.clear();
    await page.goto(path);
    await page.waitForTimeout(WATCH_MS);
    const repeated = [...seen].filter(([, count]) => count > MOST_REPEATS);
    expect(repeated, `${path} keeps asking for the same thing`).toEqual([]);
  }
}

test.describe("background requests", () => {
  test("customer pages settle down after loading", async ({ page }) => {
    await expectNoEndlessPrefetch(page, ["/feedback", "/community", "/open-play"]);
  });

  test("admin pages settle down after loading", async ({ page }) => {
    const owner = await createTestOwner("requests");
    await signIn(page, owner, "/admin");
    await expectNoEndlessPrefetch(page, ["/admin/bookings", "/admin/refunds"]);
  });
});
