import type { Metadata, Viewport } from "next";
import { Fraunces, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";

const fraunces = Fraunces({
  variable: "--font-fraunces",
  subsets: ["latin"],
  axes: ["opsz"],
  style: ["normal", "italic"],
});

const jakarta = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
});

const DESCRIPTION = "Book Luyang's own pickleball court by the hour. Pick your hours, pay with GCash, then just show up and play.";

// Link previews need absolute URLs: the production domain on Vercel (VERCEL_PROJECT_PRODUCTION_URL
// is set there at build time), localhost when building on a laptop.
const SITE_URL = process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "Dink n' Drive · Pickleball court in Luyang",
    template: "%s · Dink n' Drive",
  },
  description: DESCRIPTION,
  // The share card (src/app/opengraph-image.tsx) is picked up automatically for every page.
  openGraph: {
    type: "website",
    siteName: "Dink n' Drive",
    title: "Dink n' Drive · Pickleball court in Luyang",
    description: DESCRIPTION,
    locale: "en_PH",
    url: "/",
  },
  twitter: {
    card: "summary_large_image",
    title: "Dink n' Drive · Pickleball court in Luyang",
    description: DESCRIPTION,
  },
  applicationName: "Dink n' Drive",
  appleWebApp: { title: "Dink n' Drive", capable: true, statusBarStyle: "default" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#FFFFFF",
  colorScheme: "light",
};

// The landing page (/) draws its own nav inside the ice panel; every other page
// gets the sticky header from src/app/(site)/layout.tsx. `modal` is the @modal slot:
// popups opened over the current page (the "Book now" booking sheet).
export default function RootLayout({ children, modal }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${fraunces.variable} ${jakarta.variable} antialiased`}>
      <body className="flex min-h-dvh flex-col">
        {children}
        {modal}
      </body>
    </html>
  );
}
