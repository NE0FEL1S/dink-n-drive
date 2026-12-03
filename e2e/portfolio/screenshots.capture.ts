import { mkdirSync, renameSync, rmSync } from "node:fs";
import path from "node:path";
import { expect, test, type Browser, type BrowserContext, type Page } from "@playwright/test";
import sharp from "sharp";
import { addDays, dayLabel } from "../../src/lib/booking-time";
import { testEmail } from "../support/admin";
import { button, field, gotoLanding, signIn } from "../support/ui";
import { seedDemo, type Demo } from "./demo-data";
import { placeholderQr } from "./images";

/**
 * Portfolio screenshots (README, docs/screenshots/). Run with `npm run screenshots`.
 *
 * - Every person, booking, payment and post on screen is seeded demo data; the e2e teardown
 *   deletes it afterwards.
 * - The court's real GCash QR is swapped for a placeholder before any page loads it.
 * - Tagged test emails (`e2e+…@dinkndrive.test`) are shown as made-up `@example.com` ones.
 */

const OUT = path.resolve("docs/screenshots"); // WebP, committed
const RAW = path.resolve(".screenshots"); // full-size PNG + the walkthrough video, git-ignored

const PHONE = { viewport: { width: 393, height: 852 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true };
const DESKTOP = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 };

let demo: Demo;
let qr: Buffer;

// one seed, one pass: a failure stops the run instead of seeding again in a new worker
test.describe.configure({ mode: "serial" });

/** The landing teaser is cached for about a minute: reload until the demo session shows. */
async function landingWithTeaser(page: Page) {
  await expect(async () => {
    await gotoLanding(page);
    await expect(page.locator(".l-teaser").filter({ visible: true })).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 150_000, intervals: [5_000] });
}

test.beforeAll(async () => {
  rmSync(RAW, { recursive: true, force: true });
  mkdirSync(RAW, { recursive: true });
  mkdirSync(OUT, { recursive: true });
  qr = await placeholderQr();
  demo = await seedDemo(path.resolve("public/landing/court.webp"));
});

async function open(browser: Browser, device: typeof PHONE | typeof DESKTOP, video?: string): Promise<BrowserContext> {
  const context = await browser.newContext({
    ...device,
    reducedMotion: "reduce",
    ...(video ? { recordVideo: { dir: video, size: device.viewport } } : {}),
  });
  // never the real GCash QR
  await context.route(/\/storage\/v1\/object\/public\/site-assets\//, (route) => route.fulfill({ body: qr, contentType: "image/png" }));
  return context;
}

/** Shows made-up emails instead of tagged test ones, and hides scrollbars. */
async function tidy(page: Page) {
  await page.evaluate((emails) => {
    const tag = /e2e\+[a-z0-9-]+@dinkndrive\.test/g;
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      if (n.nodeValue && tag.test(n.nodeValue)) n.nodeValue = n.nodeValue.replace(tag, (m) => emails[m] ?? "player@example.com");
    }
    for (const el of document.querySelectorAll<HTMLAnchorElement>("a[href^='mailto:e2e+']")) el.href = "mailto:player@example.com";
    if (!document.getElementById("shot-style")) {
      const style = document.createElement("style");
      style.id = "shot-style";
      style.textContent = "html{scrollbar-width:none} ::-webkit-scrollbar{display:none} nextjs-portal{display:none}";
      document.head.append(style);
    }
  }, demo.emails);
}

async function settle(page: Page) {
  // bounded: streamed pages can keep a request open, and lazy images below the fold never load
  await page.waitForLoadState("networkidle", { timeout: 5_000 }).catch(() => undefined);
  await page.evaluate(async () => {
    await document.fonts.ready;
    const onScreen = [...document.images].filter((i) => !i.complete && i.getBoundingClientRect().top < innerHeight);
    const loaded = Promise.all(
      onScreen.map(
        (i) =>
          new Promise((r) => {
            i.addEventListener("load", r, { once: true });
            i.addEventListener("error", r, { once: true });
          }),
      ),
    );
    await Promise.race([loaded, new Promise((r) => setTimeout(r, 5_000))]);
  });
  await page.waitForTimeout(600);
}

const shots: string[] = [];

/** Saves the visible screen: a full-size PNG in .screenshots/ and a WebP in docs/screenshots/. */
async function shot(page: Page, name: string) {
  await settle(page);
  await tidy(page);
  const png = await page.screenshot({ animations: "disabled", caret: "hide" });
  await sharp(png).toFile(path.join(RAW, `${name}.png`));
  const width = name.startsWith("phone") ? 786 : 1920;
  await sharp(png).resize({ width }).webp({ quality: 84 }).toFile(path.join(OUT, `${name}.webp`));
  shots.push(name);
}

/** Scrolls so this element sits just under whatever is pinned at the top (site header, admin title bar). */
async function top(page: Page, el: ReturnType<Page["locator"]>, gap = 16) {
  await el.evaluate((node, gap) => {
    const pinned = [...document.querySelectorAll<HTMLElement>("body *")].filter((e) => {
      const st = getComputedStyle(e);
      return (st.position === "sticky" || st.position === "fixed") && e.getBoundingClientRect().top <= 1 && e.offsetWidth > innerWidth / 2;
    });
    const header = Math.max(0, ...pinned.map((e) => e.getBoundingClientRect().bottom));
    window.scrollTo({ top: window.scrollY + node.getBoundingClientRect().top - header - gap, behavior: "instant" });
  }, gap);
}

const visible = (page: Page, text: string | RegExp) => page.getByText(text).filter({ visible: true }).first();

test("phone screens", async ({ browser }) => {
  // a guest browsing and booking
  const guest = await open(browser, PHONE);
  const page = await guest.newPage();

  await landingWithTeaser(page);
  await shot(page, "phone-landing");

  await page.goto("/book");
  await page.getByRole("button", { name: dayLabel(demo.gridDay), exact: true }).filter({ visible: true }).click();
  const slot = (label: RegExp) => page.getByRole("button", { name: label }).filter({ visible: true });
  await slot(/^10:00\sAM to 11:00\sAM/).click();
  await slot(/^11:00\sAM to 12:00\sPM/).click();
  await page.getByText(/^Rent paddles/).filter({ visible: true }).click();
  await top(page, page.getByRole("button", { name: dayLabel(demo.gridDay), exact: true }).filter({ visible: true }));
  await shot(page, "phone-book-hours");

  await button(page, "Continue").click();
  await field(page, "Full name").fill("Mark Dizon");
  const email = testEmail("demo-checkout");
  demo.emails[email] = "mark.dizon@example.com";
  await field(page, "Email").fill(email);
  await field(page, "Mobile number").fill("09171234567");
  await page.getByRole("button", { name: /^Book and pay/ }).filter({ visible: true }).click();
  await expect(visible(page, /^Pay within/)).toBeVisible();
  await expect(page.getByRole("img", { name: /GCash QR code/ }).filter({ visible: true })).toBeVisible();
  await top(page, visible(page, /^Pay within/));
  await shot(page, "phone-pay");
  await guest.close();

  // Maria, a member
  const member = await open(browser, PHONE);
  const mp = await member.newPage();
  await signIn(mp, demo.players["Maria Santos"], "/my-bookings");
  await expect(visible(mp, "Pending review")).toBeVisible();
  await shot(mp, "phone-my-bookings");

  await mp.goto(`/open-play/${demo.openPlayId}`);
  await expect(mp.getByRole("region", { name: "Who's going" }).filter({ visible: true })).toBeVisible();
  await shot(mp, "phone-open-play");

  await mp.goto("/community");
  await expect(visible(mp, "Sunday doubles")).toBeVisible();
  await shot(mp, "phone-community");

  await mp.goto("/feedback");
  await expect(mp.getByRole("article").filter({ visible: true }).first()).toBeVisible();
  await shot(mp, "phone-feedback");
  await member.close();
});

test("desktop screens", async ({ browser }) => {
  const guest = await open(browser, DESKTOP);
  const gp = await guest.newPage();
  await landingWithTeaser(gp);
  await shot(gp, "desktop-landing");
  await gp.goto("/book");
  await expect(visible(gp, "How it works")).toBeVisible();
  await shot(gp, "desktop-book");
  await gp.goto("/login");
  await expect(visible(gp, "Welcome to the court.")).toBeVisible();
  await shot(gp, "desktop-login");
  await guest.close();

  // Maria, a member, on the wide customer pages
  const member = await open(browser, DESKTOP);
  const mp = await member.newPage();
  await signIn(mp, demo.players["Maria Santos"], "/community");
  await expect(visible(mp, "Sunday doubles")).toBeVisible();
  await shot(mp, "desktop-community");
  await mp.goto(`/open-play/${demo.openPlayId}`);
  await expect(mp.getByRole("region", { name: "Who's going" }).filter({ visible: true })).toBeVisible();
  await shot(mp, "desktop-open-play");
  await mp.goto("/my-bookings");
  await expect(visible(mp, "Pending review")).toBeVisible();
  await shot(mp, "desktop-my-bookings");
  await member.close();

  const ctx = await open(browser, DESKTOP);
  const page = await ctx.newPage();
  const month = `period=custom&from=${addDays(demo.today, -29)}&to=${demo.today}`;
  await signIn(page, demo.owner, `/admin?${month}`);
  await expect(page.getByRole("heading", { name: /^Earnings per (day|week)$/ }).filter({ visible: true })).toBeVisible();
  await top(page, visible(page, "Court revenue"), 60); // the summary cards and the chart, past the filters
  await shot(page, "desktop-admin-overview");

  await page.goto("/admin/payments");
  await expect(visible(page, "Bea Lim")).toBeVisible();
  await shot(page, "desktop-admin-payments");

  await page.goto(`/admin/bookings?period=custom&from=${demo.today}&to=${addDays(demo.today, 6)}`);
  await expect(visible(page, "Kristine Tan")).toBeVisible();
  await top(page, visible(page, /^\d+ bookings$/)); // the table, past the filters
  await shot(page, "desktop-admin-bookings");

  await page.goto("/admin/refunds?view=done");
  await expect(visible(page, "Carla Ong")).toBeVisible();
  await shot(page, "desktop-admin-refunds");

  await page.goto("/admin/open-play");
  await expect(visible(page, /Round-robin doubles/)).toBeVisible();
  await shot(page, "desktop-admin-open-play");

  await page.goto("/admin/customers");
  await expect(visible(page, "Maria Santos")).toBeVisible();
  await shot(page, "desktop-admin-customers");
  await ctx.close();

  // the admin tour: the admin screens as one animated WebP for the README
  const frames = shots.filter((s) => s.startsWith("desktop-admin"));
  const buffers = await Promise.all(frames.map((f) => sharp(path.join(RAW, `${f}.png`)).resize({ width: 1280 }).png().toBuffer()));
  await sharp(buffers, { join: { animated: true } })
    .webp({ quality: 80, loop: 0, delay: frames.map(() => 2600) })
    .toFile(path.join(OUT, "admin-tour.webp"));
});

test("admin walkthrough video", async ({ browser }) => {
  const dir = path.join(RAW, "video");
  const ctx = await open(browser, { viewport: DESKTOP.viewport, deviceScaleFactor: 1 }, dir);
  const page = await ctx.newPage();
  // sidebar links carry their badge count ("Payments 4"), so match the start of the name
  const nav = (name: string) => page.getByRole("link", { name: new RegExp(`^${name}`) }).filter({ visible: true }).last();
  const pause = (ms = 1800) => page.waitForTimeout(ms);
  const tidyLoop = setInterval(() => void tidy(page).catch(() => undefined), 150);

  await signIn(page, demo.owner, `/admin?period=custom&from=${addDays(demo.today, -29)}&to=${demo.today}`);
  await settle(page);
  await pause(2200);
  await page.mouse.wheel(0, 500);
  await pause();
  await page.mouse.wheel(0, -500);

  await nav("Payments").click();
  await expect(visible(page, "Bea Lim")).toBeVisible();
  await pause(2400);
  await page.mouse.wheel(0, 400);
  await pause();

  await nav("Bookings").click();
  await expect(page).toHaveURL(/\/admin\/bookings/);
  await settle(page);
  await pause(2200);

  await nav("Refunds").click();
  await expect(page).toHaveURL(/\/admin\/refunds/);
  await pause();
  await page.getByRole("navigation", { name: "Refunds" }).getByRole("link", { name: /Refunded/ }).filter({ visible: true }).click();
  await expect(visible(page, "Carla Ong")).toBeVisible();
  await pause();
  const thumb = page.getByRole("button", { name: /screenshot/i }).filter({ visible: true }).first();
  if (await thumb.count()) {
    await thumb.click();
    await pause(2200);
    await page.keyboard.press("Escape");
    await pause(800);
  }

  await nav("Open Play").click();
  await expect(visible(page, /Round-robin doubles/)).toBeVisible();
  await pause(2400);

  clearInterval(tidyLoop);
  const video = page.video();
  await ctx.close();
  if (video) renameSync(await video.path(), path.join(RAW, "admin-walkthrough.webm"));
  rmSync(dir, { recursive: true, force: true });
});
