import type { MetadataRoute } from "next";
import { upcomingOpenPlayIds } from "@/lib/open-play-public";
import { SITE_URL } from "@/lib/site";

/** The public pages, plus every open play still coming up (refreshed about once a minute). */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const pages: MetadataRoute.Sitemap = [
    { url: SITE_URL, changeFrequency: "weekly", priority: 1 },
    { url: `${SITE_URL}/book`, changeFrequency: "daily", priority: 0.9 },
    { url: `${SITE_URL}/open-play`, changeFrequency: "daily", priority: 0.8 },
    { url: `${SITE_URL}/community`, changeFrequency: "daily", priority: 0.6 },
    { url: `${SITE_URL}/feedback`, changeFrequency: "weekly", priority: 0.4 },
  ];
  const sessions = (await upcomingOpenPlayIds()).map((id) => ({
    url: `${SITE_URL}/open-play/${id}`,
    changeFrequency: "daily" as const,
    priority: 0.7,
  }));
  return [...pages, ...sessions];
}
