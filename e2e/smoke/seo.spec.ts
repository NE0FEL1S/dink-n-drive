import { expect, test, type APIRequestContext } from "@playwright/test";

/**
 * Search and sharing: robots.txt, the sitemap, and the head tags crawlers and link previews read.
 * Plain HTTP requests (no browser), as a crawler sends them: bots get the metadata in the <head>.
 */
const BOT = { "user-agent": "facebookexternalhit/1.1" };

async function head(request: APIRequestContext, path: string) {
  const res = await request.get(path, { headers: BOT, maxRedirects: 0 });
  const html = await res.text();
  const meta = (key: string) =>
    html.match(new RegExp(`<meta (?:name|property)="${key}" content="([^"]*)"`))?.[1]?.replaceAll("&#x27;", "'") ?? null;
  return {
    status: res.status(),
    title: html.match(/<title>([^<]*)<\/title>/)?.[1]?.replaceAll("&#x27;", "'") ?? null,
    description: meta("description"),
    robots: meta("robots"),
    ogTitle: meta("og:title"),
    ogUrl: meta("og:url"),
    ogImage: meta("og:image"),
    canonical: html.match(/<link rel="canonical" href="([^"]*)"/)?.[1] ?? null,
  };
}

test.describe("search and sharing", () => {
  test.beforeEach(({}, info) => {
    test.skip(info.project.name !== "desktop", "plain HTTP requests: one project is enough");
  });

  test("robots.txt keeps crawlers out of the dashboard and points at the sitemap", async ({ request }) => {
    const body = await (await request.get("/robots.txt")).text();
    expect(body).toContain("Allow: /");
    expect(body).toContain("Disallow: /admin");
    expect(body).toContain("Disallow: /api/");
    expect(body).toMatch(/Sitemap: https?:\/\/\S+\/sitemap\.xml/);
  });

  test("the sitemap lists the public pages and no private ones", async ({ request }) => {
    const body = await (await request.get("/sitemap.xml")).text();
    for (const path of ["/book", "/open-play", "/community", "/feedback"]) expect(body).toContain(`${path}</loc>`);
    for (const path of ["/admin", "/my-bookings", "/profile", "/login"]) expect(body).not.toContain(`${path}</loc>`);
  });

  test("public pages have their own description and link preview", async ({ request }) => {
    for (const [path, title] of [
      ["/book", "Book the court"],
      ["/open-play", "Open play"],
      ["/community", "Community"],
      ["/feedback", "Feedback"],
    ]) {
      const h = await head(request, path);
      expect(h.status, path).toBe(200);
      expect(h.title, path).toBe(`${title} · Dink n' Drive`);
      expect(h.ogTitle, path).toBe(`${title} · Dink n' Drive`);
      expect(h.description, path).toBeTruthy();
      expect(h.description, path).not.toContain("Book Luyang's own pickleball court by the hour"); // not the homepage's
      expect(h.canonical, path).toMatch(new RegExp(`${path}$`));
      expect(h.ogUrl, path).toMatch(new RegExp(`${path}$`));
      expect(h.ogImage, path).toMatch(/\/opengraph-image/);
      expect(h.robots, path).toBeNull();
    }
  });

  test("personal pages ask search engines not to index them", async ({ request }) => {
    for (const path of ["/login", "/my-bookings"]) {
      const h = await head(request, path);
      expect(h.status, path).toBe(200);
      expect(h.robots, path).toContain("noindex");
    }
  });

  test("an unknown open play isn't indexed", async ({ request }) => {
    const h = await head(request, "/open-play/00000000-0000-0000-0000-000000000000");
    expect(h.robots).toContain("noindex");
  });
});
