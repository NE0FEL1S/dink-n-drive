import { expect, test, type Page } from "@playwright/test";
import { dayLabel, rangeLabel } from "../../src/lib/booking-time";
import { admin, createTestOwner, createTestUser } from "../support/admin";
import { freeAdminDay, RECEIPT_PNG } from "../support/booking";
import { insertTestOpenPlay, insertTestRegistration } from "../support/open-play";
import { expectNoHorizontalScroll, signIn } from "../support/ui";

const session = (page: Page) => page.getByRole("region", { name: "Session" }).filter({ visible: true });
const sheet = (page: Page) => page.getByRole("dialog").filter({ visible: true });
const myCard = (page: Page, day: string, start: number, end: number) =>
  page.getByRole("article", { name: `Open play ${dayLabel(day)}, ${rangeLabel(start, end)}` }).filter({ visible: true });

test.describe("Joining open play", () => {
  test("a member joins, pays by GCash and is on the list once the owner confirms", async ({ page }, testInfo) => {
    const [owner, ana] = await Promise.all([createTestOwner("join-owner"), createTestUser("join ana")]);
    const day = await freeAdminDay(testInfo.project.name, "op-join");
    const s = await insertTestOpenPlay(owner, { day, hour: 18, hours: 2, fee: 150, maxPlayers: 6, level: "intermediate" });

    await signIn(page, ana, `/open-play/${s.id}`);
    await session(page).getByRole("button", { name: "Join · ₱150" }).click();
    const flow = sheet(page);
    await expect(flow.getByRole("heading", { name: "Join this open play?" })).toBeVisible();
    await expect(flow).toContainText(`${dayLabel(day)} · ${rangeLabel(18, 20)} · Intermediate`);
    await flow.getByRole("button", { name: "Hold my spot and pay" }).click();

    await expect(flow.getByRole("heading", { name: "Pay to keep your spot" })).toBeVisible();
    await expect(flow.getByRole("timer")).toContainText("Pay within");
    await expect(flow).toContainText("₱150");
    await expectNoHorizontalScroll(page);
    await flow.locator("[data-proof-file]").setInputFiles({ name: "receipt.png", mimeType: "image/png", buffer: RECEIPT_PNG });
    await flow.getByRole("button", { name: "Send payment proof" }).click();
    await expect(flow.getByText("Payment sent for review")).toBeVisible({ timeout: 30_000 });
    await flow.getByRole("button", { name: "Done" }).click();

    await expect(session(page)).toContainText("Your payment screenshot is with the owner.");
    await expect(session(page)).toContainText("1 of 6 spots taken");
    const { data: reg } = await admin().from("open_play_registrations").select("id, status, fee, payment_proof_path").eq("user_id", ana.id).single();
    expect(reg).toMatchObject({ status: "pending_review", fee: 150 });
    expect(reg!.payment_proof_path).toMatch(new RegExp(`^${reg!.id}/`));

    // My bookings shows it too
    await page.goto("/my-bookings");
    await expect(myCard(page, day, 18, 20)).toContainText("Payment being checked");

    // the owner confirms (Payments queue comes in part E): Ana is in, and on the list
    await admin().from("open_play_registrations").update({ status: "confirmed", reviewed_at: new Date().toISOString() }).eq("id", reg!.id).throwOnError();
    await page.goto(`/open-play/${s.id}`);
    await expect(session(page)).toContainText("You're in!");
    await expect(page.getByRole("region", { name: "Who's going" })).toContainText("E2E A.");
  });

  test("a held spot can be paid later or given up, here or from My bookings", async ({ page }, testInfo) => {
    const [owner, ana] = await Promise.all([createTestOwner("join-owner"), createTestUser("join ana")]);
    const day = await freeAdminDay(testInfo.project.name, "op-hold");
    const s = await insertTestOpenPlay(owner, { day, hour: 9, hours: 2, fee: 100 });
    await insertTestRegistration(ana, s.id, { status: "pending_payment" });

    await signIn(page, ana, "/my-bookings");
    const card = myCard(page, day, 9, 11);
    await expect(card).toContainText("Your spot is held until");
    await card.getByRole("button", { name: "Pay now" }).click();
    await expect(sheet(page).getByRole("timer")).toContainText("Pay within");
    page.once("dialog", (d) => d.accept()); // "Your spot is held while you pay… Close anyway?"
    await sheet(page).getByRole("button", { name: "Close" }).click();
    await expect(sheet(page)).toHaveCount(0);

    await myCard(page, day, 9, 11).getByRole("button", { name: "Give up my spot" }).click();
    await myCard(page, day, 9, 11).getByRole("button", { name: "Yes, give it up" }).click();
    await expect(myCard(page, day, 9, 11)).toContainText("You gave up this spot.");

    // the session page offers Join again
    await page.goto(`/open-play/${s.id}`);
    await expect(session(page).getByRole("button", { name: "Join · ₱100" })).toBeVisible();
  });

  test("if the last spot goes while deciding, joining says so", async ({ page }, testInfo) => {
    const [owner, ana, ben, cy] = await Promise.all([createTestOwner("join-owner"), createTestUser("join ana"), createTestUser("join ben"), createTestUser("join cy")]);
    const day = await freeAdminDay(testInfo.project.name, "op-last");
    const s = await insertTestOpenPlay(owner, { day, hour: 14, hours: 1, maxPlayers: 2 });
    await insertTestRegistration(ben, s.id, { status: "confirmed" });

    await signIn(page, ana, `/open-play/${s.id}`);
    await session(page).getByRole("button", { name: /^Join/ }).click();
    await insertTestRegistration(cy, s.id, { status: "confirmed" }); // someone else takes the last spot
    await sheet(page).getByRole("button", { name: "Hold my spot and pay" }).click();
    await expect(sheet(page)).toContainText("Sorry, the last spot was just taken.");
  });

  test("My bookings shows the refund of a session the owner cancelled", async ({ page }, testInfo) => {
    const [owner, ana] = await Promise.all([createTestOwner("join-owner"), createTestUser("join ana")]);
    const day = await freeAdminDay(testInfo.project.name, "op-refund");
    const s = await insertTestOpenPlay(owner, { day, hour: 12, hours: 1, fee: 150 });
    const reg = await insertTestRegistration(ana, s.id, { status: "confirmed", fee: 150 });
    await admin().from("open_play_registrations").update({ status: "cancelled", cancelled_by: "owner", cancelled_at: new Date().toISOString() }).eq("id", reg.id).throwOnError();
    await admin().from("open_plays").update({ status: "cancelled", cancelled_at: new Date().toISOString(), block_id: null }).eq("id", s.id).throwOnError();
    await admin().from("bookings").delete().eq("id", s.blockId).throwOnError();
    await admin()
      .from("refunds")
      .insert({ registration_id: reg.id, cancel_fee: 0, refund_amount: 150, gcash_name: ana.fullName, gcash_number: `+63${ana.phone!.slice(1)}`, status: "approved", decided_at: new Date().toISOString() })
      .throwOnError();

    await signIn(page, ana, "/my-bookings");
    const card = myCard(page, day, 12, 13);
    await expect(card).toContainText("The court owner cancelled this session.");
    await expect(card).toContainText("Your ₱150 refund is on its way by GCash.");
  });
});
