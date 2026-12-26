import { randomBytes } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { dayLabel, slotStartIso } from "../../src/lib/booking-time";
import { peso } from "../../src/lib/format";
import { admin, createTestUser, testEmail, testPhone } from "../support/admin";
import { freeTestDay, releaseTestDays } from "../support/booking";
import { button, field, signIn } from "../support/ui";


// a tiny valid PNG, standing in for a GCash receipt screenshot
const RECEIPT_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

async function hourlyRate() {
  const { data } = await admin().from("settings").select("hourly_rate").single();
  return data!.hourly_rate;
}

const slot = (page: Page, label: RegExp) => page.getByRole("button", { name: label }).filter({ visible: true });

async function pickHours(page: Page, day: string, from: RegExp, to?: RegExp) {
  await page.goto("/book");
  await page.getByRole("button", { name: dayLabel(day), exact: true }).filter({ visible: true }).click();
  await slot(page, from).click();
  if (to) await slot(page, to).click();
  await button(page, "Continue").click();
}

test.afterEach(releaseTestDays);

test.describe("checkout", () => {
  test("guest: details → GCash QR + countdown → upload receipt → pending review", async ({ page, context }, info) => {
    const rate = await hourlyRate();
    const day = await freeTestDay(info.project.name, "checkout-guest");
    const email = testEmail(`checkout-${info.project.name}`);

    await pickHours(page, day, /^10:00\sAM to 11:00\sAM/, /^11:00\sAM to 12:00\sPM/);
    await field(page, "Full name").fill("E2E Checkout Guest");
    await field(page, "Email").fill(email);
    await field(page, "Mobile number").fill(testPhone());
    await button(page, `Book and pay ${peso(2 * rate)}`).click();

    // step 3: pay
    await expect(page.getByText(/^Pay within/).filter({ visible: true })).toBeVisible();
    await expect(page.getByText(peso(2 * rate), { exact: true }).filter({ visible: true }).first()).toBeVisible();
    await expect(page.getByRole("img", { name: /GCash QR code/ }).filter({ visible: true })).toBeVisible();
    const ref = (await page.getByText(/^DND-[2-9A-HJ-NP-Z]{5}$/).filter({ visible: true }).first().textContent())!.trim();

    // the device-token cookie is httpOnly (scripts can't read it)
    const cookie = (await context.cookies()).find((c) => c.name === "dnd_device");
    expect(cookie?.httpOnly).toBe(true);

    await page.locator("[data-proof-file]").filter({ visible: true }).setInputFiles({ name: "receipt.png", mimeType: "image/png", buffer: RECEIPT_PNG });
    await button(page, "Send payment proof").click();

    // step 4: done
    // compress + upload + save: a server round trip that can pass 10 s when CI is busy
    await expect(page.getByText("Payment sent for review").filter({ visible: true })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText(ref).filter({ visible: true }).first()).toBeVisible();

    const { data: b } = await admin()
      .from("bookings")
      .select("ref_code, status, hours, total, payment_method, payment_proof_path, guest_token_hash, user_id")
      .eq("contact_email", email)
      .single();
    expect(b).toMatchObject({ ref_code: ref, status: "pending_review", hours: 2, total: 2 * rate, user_id: null, payment_method: "gcash" });
    expect(b!.guest_token_hash).toMatch(/^[0-9a-f]{64}$/);
    const file = await admin().storage.from("payment-proofs").download(b!.payment_proof_path!);
    expect(file.error).toBeNull();
  });

  test("a customer can choose GoTyme, and the receipt remembers it", async ({ page }, info) => {
    const { data: s } = await admin().from("settings").select("gcash_qr_path, gotyme_qr_path").single();
    test.skip(!s?.gcash_qr_path || !s?.gotyme_qr_path, "needs both QR images in Settings");
    const rate = await hourlyRate();
    const day = await freeTestDay(info.project.name, "checkout-gotyme");
    const email = testEmail(`gotyme-${info.project.name}`);

    await pickHours(page, day, /^10:00\sAM to 11:00\sAM/);
    await field(page, "Full name").fill("E2E Checkout GoTyme");
    await field(page, "Email").fill(email);
    await field(page, "Mobile number").fill(testPhone());
    await button(page, `Book and pay ${peso(rate)}`).click();

    // GCash first; choosing GoTyme swaps the QR, the steps and the receipt title
    const qr = (app: string) => page.getByRole("img", { name: new RegExp(`^${app} QR code`) }).filter({ visible: true });
    await expect(qr("GCash")).toBeVisible();
    await page.getByText("GoTyme", { exact: true }).filter({ visible: true }).click();
    await expect(page.getByRole("radio", { name: "GoTyme" })).toBeChecked();
    await expect(qr("GoTyme")).toBeVisible();
    await expect(qr("GCash")).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Upload your GoTyme receipt" })).toBeVisible();

    await page.locator("[data-proof-file]").filter({ visible: true }).setInputFiles({ name: "receipt.png", mimeType: "image/png", buffer: RECEIPT_PNG });
    await button(page, "Send payment proof").click();
    await expect(page.getByText("Payment sent for review").filter({ visible: true })).toBeVisible({ timeout: 30_000 });
    const { data: b } = await admin().from("bookings").select("status, payment_method").eq("contact_email", email).single();
    expect(b).toEqual({ status: "pending_review", payment_method: "gotyme" });
  });

  test("a guest can delete an unpaid booking, from the payment step and from the hours", async ({ page }, info) => {
    const rate = await hourlyRate();
    const day = await freeTestDay(info.project.name, "checkout-delete");
    const book = async (email: string) => {
      await pickHours(page, day, /^10:00\sAM to 11:00\sAM/);
      await field(page, "Full name").fill("E2E Checkout Delete");
      await field(page, "Email").fill(email);
      await field(page, "Mobile number").fill(testPhone());
      await button(page, `Book and pay ${peso(rate)}`).click();
      await expect(page.getByText(/^Pay within/).filter({ visible: true })).toBeVisible();
    };
    const row = async (email: string) => (await admin().from("bookings").select("ref_code, status, cancelled_by").eq("contact_email", email).single()).data!;
    const free = slot(page, /^10:00\sAM to 11:00\sAM, available/);

    // from the payment step: asks first, then back to the hours, which are free again
    const first = testEmail(`delete-a-${info.project.name}`);
    await book(first);
    await button(page, "Delete this booking").click();
    await button(page, "Keep it").click();
    expect((await row(first)).status).toBe("pending_payment");
    await button(page, "Delete this booking").click();
    await button(page, "Yes, delete").click();
    await page.getByRole("button", { name: dayLabel(day), exact: true }).filter({ visible: true }).click();
    await expect(free).toBeVisible();
    expect(await row(first)).toMatchObject({ status: "cancelled", cancelled_by: "customer" });

    // left without paying: the booking waits above the hours, to pay or delete
    const second = testEmail(`delete-b-${info.project.name}`);
    await book(second);
    const { ref_code: ref } = await row(second);
    await page.goto("/book");
    const waiting = page.getByRole("list", { name: "Waiting for your payment" }).filter({ visible: true });
    await expect(waiting).toContainText("Not paid yet");
    await waiting.getByRole("button", { name: "Pay" }).click();
    await expect(page.getByText(ref, { exact: true }).filter({ visible: true })).toBeVisible();

    await page.goto("/book");
    await page.getByRole("button", { name: dayLabel(day), exact: true }).filter({ visible: true }).click();
    await expect(slot(page, /^10:00\sAM to 11:00\sAM, booked/)).toBeVisible();
    await waiting.getByRole("button", { name: `Delete booking ${ref}` }).click();
    await waiting.getByRole("button", { name: "Yes, delete" }).click();
    await expect(waiting).toHaveCount(0);
    await expect(free).toBeVisible();
    expect((await row(second)).status).toBe("cancelled");
  });

  test("a phone number with 2 unpaid bookings can't book a third", async ({ page }, info) => {
    const day = await freeTestDay(info.project.name, "checkout-unpaid");
    const phone = testPhone();
    for (const hour of [18, 20]) {
      const { error } = await admin().rpc("create_booking", {
        p_start_at: slotStartIso(day, hour),
        p_hours: 1,
        p_paddles: false,
        p_name: "E2E Unpaid",
        p_email: testEmail("unpaid"),
        p_phone: `+63${phone.slice(1)}`,
        p_guest_token: randomBytes(32).toString("base64url"),
      });
      expect(error).toBeNull();
    }

    await pickHours(page, day, /^2:00\sPM to 3:00\sPM/);
    await field(page, "Full name").fill("E2E Unpaid");
    await field(page, "Email").fill(testEmail("unpaid-ui"));
    await field(page, "Mobile number").fill(phone);
    await page.getByRole("button", { name: /^Book and pay/ }).filter({ visible: true }).click();
    await expect(page.getByText(/already has 2 unpaid bookings/).filter({ visible: true })).toBeVisible();
  });

  test("signed in without a phone: details prefilled, phone asked once and saved", async ({ page }, info) => {
    const user = await createTestUser(`checkout-acct-${info.project.name}`, { complete: false });
    await signIn(page, user);
    const day = await freeTestDay(info.project.name, "checkout-account");
    const phone = testPhone();

    await pickHours(page, day, /^4:00\sPM to 5:00\sPM/);
    await expect(page.getByText("We'll use the details on your account.").filter({ visible: true })).toBeVisible();
    await expect(page.getByText(user.email).filter({ visible: true })).toBeVisible();
    await expect(field(page, "Email")).toHaveCount(0);
    await field(page, "Mobile number").fill(phone);
    await page.getByRole("button", { name: /^Book and pay/ }).filter({ visible: true }).click();
    await expect(page.getByText(/^Pay within/).filter({ visible: true })).toBeVisible();

    const { data: b } = await admin().from("bookings").select("user_id, contact_name, contact_phone").eq("user_id", user.id).single();
    expect(b).toMatchObject({ user_id: user.id, contact_name: user.fullName, contact_phone: `+63${phone.slice(1)}` });
    const { data: p } = await admin().from("profiles").select("phone").eq("id", user.id).single();
    expect(p!.phone).toBe(`+63${phone.slice(1)}`);
  });
});
