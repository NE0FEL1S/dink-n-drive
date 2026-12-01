import { expect, test, type Page } from "@playwright/test";
import { dayLabel, rangeLabel } from "../../src/lib/booking-time";
import { admin, createTestOwner, createTestUser } from "../support/admin";
import { freeAdminDay } from "../support/booking";
import { insertTestOpenPlay, insertTestRegistration } from "../support/open-play";
import { expectNoHorizontalScroll, signIn } from "../support/ui";

/** Other runs share the database, so find this test's session by its date and time. */
const card = (page: Page, day: string, start: number, end: number) =>
  page.getByRole("article", { name: `Open play ${dayLabel(day)}, ${rangeLabel(start, end)}` }).filter({ visible: true });
const sheet = (page: Page) => page.getByRole("dialog").filter({ visible: true });

test.describe("Admin open play", () => {
  test("the owner posts a session with a player limit, and its hours are reserved", async ({ page }, testInfo) => {
    const owner = await createTestOwner("op-owner");
    const day = await freeAdminDay(testInfo.project.name, "op-post");

    await signIn(page, owner, "/admin/open-play");
    await expect(page.getByRole("heading", { name: "Open Play", exact: true }).filter({ visible: true })).toBeVisible();
    await page.getByRole("button", { name: "New open play" }).filter({ visible: true }).click();

    const form = sheet(page);
    await expect(form.getByRole("heading", { name: "New open play" })).toBeVisible();
    await form.getByLabel("Day").fill(day);
    await form.getByLabel("Starts").selectOption({ label: "6:00 PM" });
    await form.getByLabel("Ends").selectOption({ label: "9:00 PM" });
    await form.getByText("Intermediate", { exact: true }).click();
    await form.getByLabel("Fee per player").fill("150");
    await form.getByText("Limit spots", { exact: true }).click();
    await form.getByLabel("Spots", { exact: true }).fill("8");
    await form.getByLabel(/Note/).fill("Round robin, bring water");
    await expectNoHorizontalScroll(page);
    await form.getByRole("button", { name: "Post open play" }).click();

    await expect(page.getByRole("status").filter({ hasText: "Open play posted" })).toBeVisible();
    const session = card(page, day, 18, 21);
    await expect(session).toContainText("Intermediate");
    await expect(session).toContainText("0 of 8 spots taken");
    await expect(session).toContainText("₱150 per player");
    await expect(session).toContainText("Round robin, bring water");

    // the court is reserved: a block row "Open play" for 6–9 PM
    const { data } = await admin().from("open_plays").select("id, block:bookings!open_plays_block_id_fkey(block_note, hours)").eq("created_by", owner.id).single();
    expect(data!.block).toMatchObject({ block_note: "Open play", hours: 3 });

    // the same hours on the bookings page are managed from Open Play, not removable there
    await page.goto(`/admin/bookings?period=custom&from=${day}&to=${day}&status=blocked`);
    await expect(page.getByRole("link", { name: "Manage in Open Play →" }).filter({ visible: true }).first()).toBeVisible();
    await expect(page.getByRole("button", { name: "Remove block" }).filter({ visible: true })).toHaveCount(0);
  });

  test("with players in, the date is locked and the limit can't drop below them; no limit works", async ({ page }, testInfo) => {
    const [owner, ana, ben] = await Promise.all([createTestOwner("op-owner"), createTestUser("op-ana"), createTestUser("op-ben")]);
    const day = await freeAdminDay(testInfo.project.name, "op-edit");
    const s = await insertTestOpenPlay(owner, { day, hour: 9, hours: 2, maxPlayers: 4 });
    await insertTestRegistration(ana, s.id, { status: "confirmed" });
    await insertTestRegistration(ben, s.id, { status: "pending_review" });

    await signIn(page, owner, "/admin/open-play");
    const session = card(page, day, 9, 11);
    await expect(session).toContainText("2 of 4 spots taken");
    await expect(session).toContainText("1 confirmed · 1 to review");
    await expect(session).toContainText("E2E op-ana");

    await session.getByRole("button", { name: "Edit" }).click();
    const form = sheet(page);
    await expect(form).toContainText("2 players have joined, so the date and time can't change");
    await expect(form.getByLabel("Day")).toBeDisabled();
    await expect(form.getByLabel("Starts")).toBeDisabled();
    await form.getByLabel("Spots", { exact: true }).fill("1");
    await form.getByRole("button", { name: "Save changes" }).click();
    await expect(form).toContainText("Use a limit between 2 and 100 players.");

    await form.getByText("No limit", { exact: true }).click();
    await form.getByRole("button", { name: "Save changes" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Changes saved." })).toBeVisible();
    await expect(card(page, day, 9, 11)).toContainText("2 players going");
    const { data } = await admin().from("open_plays").select("max_players").eq("id", s.id).single();
    expect(data!.max_players).toBeNull();
  });

  test("cancelling refunds the paid players in full and frees the court", async ({ page }, testInfo) => {
    const [owner, ana, ben] = await Promise.all([createTestOwner("op-owner"), createTestUser("op-ana"), createTestUser("op-ben")]);
    const day = await freeAdminDay(testInfo.project.name, "op-cancel");
    const s = await insertTestOpenPlay(owner, { day, hour: 14, hours: 2, fee: 150 });
    const paid = await insertTestRegistration(ana, s.id, { status: "confirmed", fee: 150 });
    await insertTestRegistration(ben, s.id, { status: "pending_payment", fee: 150 });

    await signIn(page, owner, "/admin/open-play");
    await card(page, day, 14, 16).getByRole("button", { name: "Cancel session" }).click();
    const confirm = sheet(page);
    await expect(confirm.getByRole("heading", { name: "Cancel this open play?" })).toBeVisible();
    await expect(confirm).toContainText("1 paid player gets a full refund (₱150 in all)");
    await expect(confirm).toContainText("1 player who hasn't paid yet is removed");
    await confirm.getByRole("button", { name: "Cancel and refund everyone" }).click();

    await expect(confirm.getByRole("heading", { name: "Open play cancelled" })).toBeVisible();
    await expect(confirm).toContainText("Send ₱150 back by GCash to 1 player");
    await confirm.getByRole("button", { name: "Done" }).click();
    await expect(card(page, day, 14, 16)).toHaveCount(0);

    const { data: session } = await admin().from("open_plays").select("status, block_id").eq("id", s.id).single();
    expect(session).toMatchObject({ status: "cancelled", block_id: null });
    const { data: refund } = await admin().from("refunds").select("status, refund_amount").eq("registration_id", paid.id).single();
    expect(refund).toMatchObject({ status: "approved", refund_amount: 150 });
    const { count } = await admin().from("bookings").select("id", { count: "exact", head: true }).eq("id", s.blockId);
    expect(count).toBe(0);

    await page.goto("/admin/open-play?view=past");
    // (a cancelled session frees its day, so another run's leftover may share date and time)
    await expect(card(page, day, 14, 16).filter({ hasText: "Cancelled" }).first()).toBeVisible();
  });
});
