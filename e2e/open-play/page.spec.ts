import { expect, test, type Page } from "@playwright/test";
import { dayLabel, rangeLabel } from "../../src/lib/booking-time";
import { admin, createTestOwner, createTestUser } from "../support/admin";
import { freeAdminDay } from "../support/booking";
import { insertTestOpenPlay, insertTestRegistration } from "../support/open-play";
import { expectNoHorizontalScroll, signIn } from "../support/ui";

/** Other runs share the database, so find this test's session by its date and time. */
const listCard = (page: Page, day: string, start: number, end: number) =>
  page.getByRole("link", { name: `Open play ${dayLabel(day)}, ${rangeLabel(start, end)}` }).filter({ visible: true });
const session = (page: Page) => page.getByRole("region", { name: "Session" }).filter({ visible: true });
const players = (page: Page) => page.getByRole("region", { name: "Who's going" }).filter({ visible: true });

test.describe("Open play pages", () => {
  test("a guest sees the session, who's confirmed (first name + initial), and logs in to join", async ({ page }, testInfo) => {
    const [owner, ana, ben] = await Promise.all([createTestOwner("pub-owner"), createTestUser("pub ana"), createTestUser("pub ben")]);
    const day = await freeAdminDay(testInfo.project.name, "op-public");
    const s = await insertTestOpenPlay(owner, { day, hour: 18, hours: 2, fee: 150, maxPlayers: 4, level: "beginner", note: "Bring water" });
    await insertTestRegistration(ana, s.id, { status: "confirmed", fee: 150 });
    await insertTestRegistration(ben, s.id, { status: "pending_review", fee: 150 });

    await page.goto("/open-play");
    const card = listCard(page, day, 18, 20);
    await expect(card).toContainText("Beginner");
    await expect(card).toContainText("2 of 4 spots taken");
    await expect(card).toContainText("2 spots left");
    await expect(card).toContainText("₱150 per player");
    await expectNoHorizontalScroll(page);

    await card.click();
    await expect(page).toHaveURL(new RegExp(`/open-play/${s.id}$`));
    await expect(session(page)).toContainText(rangeLabel(18, 20));
    await expect(session(page)).toContainText("Bring water");
    // only the confirmed player, never the full name, phone or email
    await expect(players(page)).toContainText("E2E A.");
    await expect(players(page)).not.toContainText("E2E B.");
    await expect(page.getByText("pub ana")).toHaveCount(0);
    await expect(page.getByText(ana.email)).toHaveCount(0);
    await expectNoHorizontalScroll(page);

    const join = session(page).getByRole("link", { name: "Log in to join" });
    await expect(join).toHaveAttribute("href", `/login?next=${encodeURIComponent(`/open-play/${s.id}`)}`);
  });

  test("a player who's in sees it; a full session says Full", async ({ page }, testInfo) => {
    const [owner, ana, ben] = await Promise.all([createTestOwner("pub-owner"), createTestUser("pub ana"), createTestUser("pub ben")]);
    const day = await freeAdminDay(testInfo.project.name, "op-mine");
    const s = await insertTestOpenPlay(owner, { day, hour: 9, hours: 2, maxPlayers: 2 });
    await insertTestRegistration(ana, s.id, { status: "confirmed" });
    await insertTestRegistration(ben, s.id, { status: "confirmed" });
    const other = await createTestUser("pub cy");

    await signIn(page, ana, "/open-play");
    await expect(listCard(page, day, 9, 11)).toContainText("You're in");
    await page.goto(`/open-play/${s.id}`);
    await expect(session(page)).toContainText("You're in! See you on the court.");
    await expect(players(page).getByText("You", { exact: true })).toBeVisible();

    const ctx = await page.context().browser()!.newContext({ ...testInfo.project.use });
    const theirs = await ctx.newPage();
    await signIn(theirs, other, `/open-play/${s.id}`);
    await expect(session(theirs)).toContainText("Every spot is taken");
    await expect(session(theirs).getByText("Full", { exact: true }).first()).toBeVisible();
    await ctx.close();
  });

  test("a cancelled session's link explains itself; an unknown one is not found", async ({ page }, testInfo) => {
    const owner = await createTestOwner("pub-owner");
    const day = await freeAdminDay(testInfo.project.name, "op-gone");
    const s = await insertTestOpenPlay(owner, { day, hour: 12, hours: 1 });
    await admin().from("open_plays").update({ status: "cancelled", cancelled_at: new Date().toISOString(), block_id: null }).eq("id", s.id).throwOnError();
    await admin().from("bookings").delete().eq("id", s.blockId).throwOnError();

    await page.goto("/open-play");
    await expect(listCard(page, day, 12, 13)).toHaveCount(0);
    await page.goto(`/open-play/${s.id}`);
    await expect(session(page)).toContainText("This open play was cancelled.");

    // streamed pages have already sent 200 when notFound() runs; the page shows "not found" (and is noindex)
    await page.goto("/open-play/00000000-0000-0000-0000-000000000000");
    await expect(page.getByRole("heading", { name: "Page not found" }).filter({ visible: true })).toBeVisible();
  });

  test("Open play is in the site menu", async ({ page, isMobile }) => {
    await page.goto("/community");
    if (isMobile) await page.getByRole("button", { name: "Menu" }).filter({ visible: true }).click();
    await page.getByRole(isMobile ? "menuitem" : "link", { name: "Open play" }).filter({ visible: true }).first().click();
    await expect(page).toHaveURL(/\/open-play$/);
  });
});
