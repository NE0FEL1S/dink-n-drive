import type { Metadata, Viewport } from "next";
import { Fraunces, Plus_Jakarta_Sans } from "next/font/google";
import { SITE_DESCRIPTION, SITE_NAME, SITE_TITLE, SITE_URL } from "@/lib/site";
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


export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: SITE_TITLE,
    template: "%s · Dink n' Drive",
  },
  description: SITE_DESCRIPTION,
  // The share card (src/app/opengraph-image.tsx) is picked up automatically for every page.
  openGraph: {
    type: "website",
    siteName: SITE_NAME,
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    locale: "en_PH",
    url: "/",
  },
  twitter: {
    card: "summary_large_image",
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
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
/**
 * Page fades (src/components/motion.tsx) use View Transitions. In WebKit (every iPhone and iPad
 * browser, and Safari) they made about 1 in 8 taps on a link right after a page loaded do
 * nothing, so there we hide the API (undefined on `document`) before React starts: React then switches pages instantly,
 * as before the fades. Chrome, Edge and Android keep them.
 */
const NO_VIEW_TRANSITIONS_ON_WEBKIT = `(function(){var u=navigator.userAgent;var webkit=/iPhone|iPad|iPod/.test(u)||(/AppleWebKit/.test(u)&&!/(Chrome|Chromium|Edg|OPR)[/]/.test(u));if(webkit&&typeof document.startViewTransition==="function"){try{Object.defineProperty(document,"startViewTransition",{value:undefined,configurable:true,writable:true})}catch(e){}}})();`;

export default function RootLayout({ children, modal }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${fraunces.variable} ${jakarta.variable} antialiased`}>
      <head>
        {/* must run before React hydrates (see NO_VIEW_TRANSITIONS_ON_WEBKIT) */}
        <script dangerouslySetInnerHTML={{ __html: NO_VIEW_TRANSITIONS_ON_WEBKIT }} />
      </head>
      <body className="flex min-h-dvh flex-col">
        {children}
        {modal}
      </body>
    </html>
  );
}
