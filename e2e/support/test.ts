import { test as base } from "@playwright/test";

/**
 * Playwright's `test`, minus Vercel's preview toolbar. On preview and staging sites Vercel
 * floats a round button on the right edge; on phones it could cover the very button a test
 * was tapping. Customers never see it. A constructed stylesheet leaves the page's HTML alone,
 * so React's hydration doesn't notice.
 */
export const test = base.extend({
  context: async ({ context }, provide) => {
    await context.addInitScript(() => {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync("vercel-live-feedback { display: none !important; }");
      document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
    });
    await provide(context);
  },
});

export { expect } from "@playwright/test";
export type { APIRequestContext, Browser, BrowserContext, Locator, Page } from "@playwright/test";
