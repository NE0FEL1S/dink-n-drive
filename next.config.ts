import type { NextConfig } from "next";

/**
 * Security headers on every response. No page is meant to be framed (clickjacking on admin
 * actions), file types aren't guessed, and links to other sites send only our origin.
 * A full script CSP would need per-request nonces; only frame-ancestors is set here.
 */
const SECURITY_HEADERS = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "microphone=(), geolocation=(), payment=()" },
];

/**
 * Community and feedback photos go through the image optimizer (src/components/feed/feed-image.tsx).
 * The Hobby plan includes 5,000 transformations a month, counted on each cache miss, so:
 * - only those two public buckets are allowed (not the GCash QR, which must stay the exact file);
 * - resized copies are kept 31 days: Supabase sends a 1-hour max-age, which would redo them every
 *   hour, and an uploaded photo never changes (each upload gets a new file name);
 * - a short list of widths, so each photo has few copies.
 */
const SUPABASE_HOST = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "https://invalid.supabase.co").hostname;

const nextConfig: NextConfig = {
  poweredByHeader: false,
  images: {
    remotePatterns: ["community-photos", "feedback-photos"].map((bucket) => ({
      protocol: "https" as const,
      hostname: SUPABASE_HOST,
      pathname: `/storage/v1/object/public/${bucket}/**`,
      search: "",
    })),
    minimumCacheTTL: 2_678_400, // 31 days
    deviceSizes: [640, 828, 1080, 1200, 1920],
    imageSizes: [256, 384],
  },
  cacheComponents: true,
  partialPrefetching: true,
  async headers() {
    return [{ source: "/:path*", headers: SECURITY_HEADERS }];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
