import type { Metadata } from "next";
import { pageMetadata } from "@/lib/site";
import { Suspense } from "react";
import { CalendarDays, Clock3, Timer } from "lucide-react";
import { Highlight, Highlights, PageHeader } from "@/components/page-header";
import { Card } from "@/components/ui/card";
import { hourWords, peso } from "@/lib/format";
import { getPublicSettings } from "@/lib/settings";
import { BookingData, BookingSkeleton, BookingSubtitle } from "./booking-data";
import { PageTransition } from "@/components/motion";

export const metadata: Metadata = pageMetadata({
  title: "Book the court",
  description: "See which hours are free on Luyang's pickleball court, pick yours and pay with GCash or GoTyme. No account needed.",
  path: "/book",
});

/**
 * /book as a full page (direct links, refresh). "Book now" on the landing page opens the
 * same UI as a popup instead (src/app/@modal/(.)book). Laptops add the page header panel
 * and a side column (how it works, good to know); phones keep the single card.
 */
export default function BookPage() {
  return (
    <PageTransition>
      <main className="mx-auto w-full max-w-xl px-4 pt-6 min-[390px]:px-5 sm:pt-12 lg:max-w-7xl">
        <div className="mb-6 hidden lg:block">
          <PageHeader
            eyebrow="Reserve the court"
            title="Book the court"
            tagline="Pick your hours. We'll hold them."
            highlights={
              <Suspense fallback={null}>
                <BookHighlights />
              </Suspense>
            }
          >
            Choose a day, tap your start hour and add more. Pay by GCash or GoTyme, upload the receipt, then just show up and play. No account needed.
          </PageHeader>
        </div>

        <div className="lg:grid lg:grid-cols-[minmax(0,620px)_minmax(0,1fr)] lg:items-start lg:gap-8">
          <Card className="p-5 sm:p-7">
            <h1 className="font-display text-[28px] leading-[34px] font-semibold text-navy-900 lg:hidden">Book the court</h1>
            <p className="mt-1 text-[15px] text-slate-500 lg:hidden">
              <Suspense fallback={null}>
                <BookingSubtitle />
              </Suspense>
            </p>
            <div className="mt-5 lg:mt-0">
              {/* The popup's title is an h2 over the same sections (h3); keep that order here too. */}
              <h2 className="sr-only">Pick a day and your hours</h2>
              <Suspense fallback={<BookingSkeleton />}>
                <BookingData variant="page" />
              </Suspense>
            </div>
          </Card>

          <div className="hidden lg:block">
            <Suspense fallback={null}>
              <BookSideColumn />
            </Suspense>
          </div>
        </div>
        <div className="h-[calc(2rem+env(safe-area-inset-bottom))]" />
      </main>
    </PageTransition>
  );
}

/** Header chips, from Settings (never hardcoded). */
async function BookHighlights() {
  const s = await getPublicSettings();
  return (
    <Highlights>
      <Highlight icon={Clock3} title={`${peso(s.hourly_rate)} per hour`} hint={`Whole hours, ${hourWords(s.open_hour)} to ${hourWords(s.close_hour)}`} />
      <Highlight icon={Timer} title={`${s.hold_minutes}-minute hold`} hint="Your hours are yours while you pay" />
      <Highlight icon={CalendarDays} title={`Up to ${s.max_advance_days} days ahead`} hint="Any free hour, any day" />
    </Highlights>
  );
}

/** Laptop side column: the three steps and the rules worth knowing before paying. */
async function BookSideColumn() {
  const s = await getPublicSettings();
  const card = "grid gap-4 rounded-[var(--radius-card)] border border-line bg-white p-6 shadow-[var(--shadow-soft)]";
  const steps = [
    ["Pick your hours", "Tap a start hour, then tap later hours to add more."],
    ["Pay with GCash or GoTyme", `Scan the QR and upload the receipt within ${s.hold_minutes} minutes.`],
    ["Show up and play", "The owner checks the payment and confirms your booking."],
  ];
  const facts = [
    ["Court", `${peso(s.hourly_rate)} per hour`],
    ["Paddles", `${peso(s.paddle_fee)} per booking · ${s.paddle_count} paddles`],
    ["Cancelling a paid booking", `Up to ${s.cancel_cutoff_hours} hours before · ${peso(s.cancel_fee)} fee`],
    ["Unpaid bookings", "Cancel any time, free"],
  ];
  return (
    <aside aria-label="How booking works" className="grid content-start gap-4 lg:sticky lg:top-[calc(72px+env(safe-area-inset-top)+24px)]">
      <div className={card}>
        <h2 className="text-xs font-semibold tracking-[0.06em] text-orange-600 uppercase">How it works</h2>
        <ol className="grid gap-4">
          {steps.map(([title, text], i) => (
            <li key={title} className="flex gap-3.5">
              <span className="btn-grad grid size-9 shrink-0 place-items-center rounded-full text-sm" aria-hidden="true">
                {String(i + 1).padStart(2, "0")}
              </span>
              <span className="grid gap-0.5">
                <b className="text-[16px] text-navy-900">{title}</b>
                <span className="text-[15px] leading-6 text-slate-500">{text}</span>
              </span>
            </li>
          ))}
        </ol>
      </div>
      <div className={card}>
        <h2 className="text-xs font-semibold tracking-[0.06em] text-orange-600 uppercase">Good to know</h2>
        <dl className="grid gap-3">
          {facts.map(([label, value]) => (
            <div key={label} className="flex items-baseline justify-between gap-4 border-b border-line pb-3 last:border-0 last:pb-0">
              <dt className="text-[15px] text-slate-500">{label}</dt>
              <dd className="text-right text-[15px] font-semibold text-navy-900">{value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </aside>
  );
}
