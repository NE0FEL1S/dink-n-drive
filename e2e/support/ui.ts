import { expect, type Locator, type Page } from "@playwright/test";
import type { TestUser } from "./admin";

/**
 * `cacheComponents` keeps recently visited routes mounted but hidden (React <Activity>),
 * so a page's form fields can still be in the DOM after navigating away. Always scope
 * locators to visible elements, or `getByLabel` matches two inputs.
 */
export function field(page: Page, label: string | RegExp): Locator {
  return page.getByLabel(label, { exact: typeof label === "string" }).filter({ visible: true });
}

export function button(page: Page, name: string | RegExp): Locator {
  return page.getByRole("button", { name }).filter({ visible: true });
}

export function heading(page: Page, name: string | RegExp): Locator {
  return page.getByRole("heading", { name }).filter({ visible: true });
}

/** Signs in through the real login form. */
export async function signIn(page: Page, user: Pick<TestUser, "email" | "password">, next = "/") {
  await page.goto(`/login?next=${encodeURIComponent(next)}`);
  await field(page, "Email").fill(user.email);
  await field(page, "Password").fill(user.password);
  await button(page, "Log in").click();
  // The redirect renders the next page inside the action's response; a cold `next dev`
  // compiling that route for several workers at once can take longer than the default 10 s.
  // In CI on staging, a busy moment (e.g. a cancelled run deleting its data next to this one)
  // once made the log-in request itself take 18.8 s, so allow well beyond that.
  await expect(page).not.toHaveURL(/\/login/, { timeout: 35_000 });
}

/** DESIGN.md §7: no screen may scroll sideways at phone widths. */
export async function expectNoHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow, "page is wider than the viewport").toBeLessThanOrEqual(0);
}

/** The landing scene positions its elements with JS; wait until it marks itself ready before tapping. */
export async function gotoLanding(page: Page) {
  await page.goto("/");
  await expect(page.locator(".l-ready")).toBeAttached();
}

/**
 * An admin item by its label ("Payment DND-…", "Request DND-…", "Refund DND-…"): a card on
 * phones and smaller laptops, a table row from 1280 px. Both carry the same aria-label.
 */
export function adminItem(page: Page, label: string): Locator {
  return page.locator(`[aria-label="${label}"]`).filter({ visible: true });
}

/** The payment's receipt photo: inline on its card, or opened in the image viewer from its table row. */
export async function showReceipt(page: Page, item: Locator, ref: string): Promise<Locator> {
  const inline = item.getByRole("img", { name: `GCash receipt for ${ref}` });
  if ((await inline.count()) > 0) return inline;
  await item.getByRole("button", { name: `View the GCash receipt for ${ref}` }).click();
  return page.getByRole("dialog").filter({ visible: true }).getByRole("img", { name: `GCash receipt for ${ref}` });
}

/** Closes the image viewer if it's open (Esc). */
export async function closeViewer(page: Page) {
  if ((await page.getByRole("dialog").filter({ visible: true }).count()) > 0) await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog").filter({ visible: true })).toHaveCount(0);
}

/**
 * A To refund item's send form (amount, GCash, screenshot upload): the card itself on smaller
 * screens; from 1280 px it opens from the table row's "Send refund…" button in a sheet.
 */
export async function sendForm(page: Page, ref: string): Promise<Locator> {
  await expect(adminItem(page, `Refund ${ref}`).first()).toBeVisible(); // the list has loaded
  const row = page.locator(`tr[aria-label="Refund ${ref}"]`).filter({ visible: true });
  if ((await row.count()) > 0) {
    await row.getByRole("button", { name: "Send refund…" }).click();
    return page.getByRole("dialog").filter({ visible: true }).getByRole("article", { name: `Refund ${ref}` });
  }
  return page.getByRole("article", { name: `Refund ${ref}` }).filter({ visible: true });
}
