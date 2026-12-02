import { expect, test } from "@playwright/test";
import { createTestOwner } from "../support/admin";
import { freeTestDay } from "../support/booking";
import { insertTestOpenPlay } from "../support/open-play";
import { expectNoHorizontalScroll, gotoLanding } from "../support/ui";

test.describe("Landing teaser", () => {
  test("with an open play coming up, the landing page links to it under Book now", async ({ page }, testInfo) => {
    const owner = await createTestOwner("teaser-owner");
    const day = await freeTestDay(testInfo.project.name, "teaser");
    await insertTestOpenPlay(owner, { day, hour: 20, hours: 2, maxPlayers: 8 });

    // The teaser is cached for about a minute (posting from Admin refreshes it at once; this
    // test inserts directly), and other runs may have an earlier session: so wait for any teaser.
    const teaser = page.locator(".l-teaser").filter({ visible: true });
    await expect(async () => {
      await gotoLanding(page);
      await expect(teaser).toBeVisible({ timeout: 2_000 });
    }).toPass({ timeout: 90_000, intervals: [5_000] });

    await expect(teaser).toContainText("Open play");
    await expect(teaser).toContainText(/\d+ (spots? )?left|Full|going|Join in/);
    await expectNoHorizontalScroll(page);
    // The cached teaser can still point at another run's session that was just deleted (a
    // real cancelled session still opens): if so, wait for the cache and try again.
    await expect(async () => {
      await gotoLanding(page);
      await teaser.click({ timeout: 2_000 });
      await expect(page).toHaveURL(/\/open-play\/[0-9a-f-]{36}$/);
      await expect(page.getByRole("region", { name: "Session" }).filter({ visible: true })).toBeVisible({ timeout: 5_000 });
    }).toPass({ timeout: 90_000, intervals: [10_000] });
  });
});
