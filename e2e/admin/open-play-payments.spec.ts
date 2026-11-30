import { expect, test, type Page } from "@playwright/test";
import { dayLabel } from "../../src/lib/booking-time";
import { admin, createTestOwner, createTestUser } from "../support/admin";
import { freeAdminDay } from "../support/booking";
import { insertTestOpenPlay, insertTestRegistration } from "../support/open-play";
import { signIn } from "../support/ui";

const payment = (page: Page, ref: string) => page.getByRole("article", { name: `Payment ${ref}` }).filter({ visible: true });
const sheet = (page: Page) => page.getByRole("dialog").filter({ visible: true });

test.describe("Open play payments and earnings", () => {
  test("an open-play receipt waits in Payments; approving puts the player on the list", async ({ page }, testInfo) => {
    const [owner, ana] = await Promise.all([createTestOwner("opp-owner"), createTestUser("opp ana")]);
    const day = await freeAdminDay(testInfo.project.name, "opp-approve");
    const s = await insertTestOpenPlay(owner, { day, hour: 18, hours: 2, fee: 150, level: "intermediate" });
    const reg = await insertTestRegistration(ana, s.id, { status: "pending_review", fee: 150 });

    await signIn(page, owner, "/admin/payments");
    const card = payment(page, reg.ref);
    await expect(card).toContainText(`Open play · ${dayLabel(day)}`);
    await expect(card).toContainText("Intermediate · registration fee");
    await expect(card).toContainText("₱150");
    await expect(card).toContainText("Player");
    await expect(card.getByRole("img", { name: `GCash receipt for ${reg.ref}` })).toBeVisible();

    await card.getByRole("button", { name: "Approve" }).click();
    await expect(page.getByRole("status").filter({ hasText: `${reg.ref} approved. E2E opp ana is on the open play list.` })).toBeVisible();
    await expect(payment(page, reg.ref)).toHaveCount(0);
    const { data } = await admin().from("open_play_registrations").select("status").eq("id", reg.id).single();
    expect(data!.status).toBe("confirmed");

    await page.goto(`/open-play/${s.id}`);
    await expect(page.getByRole("region", { name: "Who's going" })).toContainText("E2E A.");
  });

  test("rejecting frees the spot and the player sees the reason", async ({ page, browser }, testInfo) => {
    const [owner, ana] = await Promise.all([createTestOwner("opp-owner"), createTestUser("opp ana")]);
    const day = await freeAdminDay(testInfo.project.name, "opp-reject");
    const s = await insertTestOpenPlay(owner, { day, hour: 9, hours: 2, fee: 120, maxPlayers: 2 });
    const reg = await insertTestRegistration(ana, s.id, { status: "pending_review", fee: 120 });

    await signIn(page, owner, "/admin/payments");
    await payment(page, reg.ref).getByRole("button", { name: "Reject" }).click();
    const form = sheet(page);
    await expect(form).toContainText("the spot opens up for someone else");
    await form.getByRole("button", { name: "Amount doesn't match" }).click();
    await form.getByRole("button", { name: "Reject payment" }).click();
    await expect(page.getByRole("status").filter({ hasText: `${reg.ref} rejected. That open play spot is free again.` })).toBeVisible();

    const { data } = await admin().from("open_play_registrations").select("status, reject_reason").eq("id", reg.id).single();
    expect(data).toMatchObject({ status: "rejected", reject_reason: "The amount on the receipt doesn't match ₱120." });

    const ctx = await browser.newContext({ ...testInfo.project.use });
    const theirs = await ctx.newPage();
    await signIn(theirs, ana, "/my-bookings");
    await expect(theirs.getByRole("article").filter({ visible: true }).filter({ hasText: reg.ref })).toContainText(
      "Payment not accepted: The amount on the receipt doesn't match ₱120.",
    );
    await ctx.close();
  });

  test("Overview counts confirmed open-play fees", async ({ page }, testInfo) => {
    const [owner, ana, ben] = await Promise.all([createTestOwner("opp-owner"), createTestUser("opp ana"), createTestUser("opp ben")]);
    const day = await freeAdminDay(testInfo.project.name, "opp-overview");
    const s = await insertTestOpenPlay(owner, { day, hour: 12, hours: 2, fee: 150 });
    await insertTestRegistration(ana, s.id, { status: "confirmed", fee: 150 });
    await insertTestRegistration(ben, s.id, { status: "pending_review", fee: 150 });

    await signIn(page, owner, `/admin?period=custom&from=${day}&to=${day}`);
    const card = page.getByTestId("stat-open-play-fees").filter({ visible: true });
    await expect(card).toContainText("₱150");
    await expect(card).toContainText("1 confirmed player");
    // the day's total: the test day's claim booking (₱250, 1 h) + ₱150 open play
    await expect(page.getByTestId("stat-total-earnings").filter({ visible: true })).toContainText("₱400");
  });
});
