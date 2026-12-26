import type { Metadata } from "next";

export const SITE_NAME = "Flick n' Dink";
export const SITE_TITLE = "Flick n' Dink · Pickleball court in Luyang";
export const SITE_DESCRIPTION = "Book Luyang's own pickleball court by the hour. Pick your hours, pay with GCash, then just show up and play.";

/**
 * Link previews, the sitemap and canonical links need absolute URLs: the production address on
 * Vercel (also on staging and previews, so their canonical links point at production), localhost
 * when building on a laptop. Written out because the project has two production addresses
 * (dink-n-drive.vercel.app still works) and VERCEL_PROJECT_PRODUCTION_URL could name either.
 */
export const SITE_URL = process.env.VERCEL ? "https://flick-n-dink.vercel.app" : "http://localhost:3000";

/** Pages search engines should skip: they're personal or empty without an account. */
export const NO_INDEX: Metadata["robots"] = { index: false, follow: true };

/**
 * A public page's title and description, also as its link preview (Messenger, Facebook, X) and
 * canonical URL. A page's openGraph replaces the root layout's whole object, the share picture
 * (src/app/opengraph-image.tsx) included, so the shared fields and the picture are repeated here.
 */
const SHARE_IMAGE = {
  url: "/opengraph-image",
  width: 1200,
  height: 630,
  type: "image/png",
  alt: "Flick n' Dink: book Luyang's pickleball court by the hour and pay with GCash",
};

export function pageMetadata({ title, description, path }: { title: string; description: string; path: string }): Metadata {
  const shareTitle = `${title} · ${SITE_NAME}`;
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: { type: "website", siteName: SITE_NAME, locale: "en_PH", title: shareTitle, description, url: path, images: [SHARE_IMAGE] },
    twitter: { card: "summary_large_image", title: shareTitle, description, images: [SHARE_IMAGE] },
  };
}
