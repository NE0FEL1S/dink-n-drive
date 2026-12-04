import type { Metadata } from "next";
import { NO_INDEX } from "@/lib/site";
import { connection } from "next/server";
import { Suspense } from "react";
import { CalendarDays, RotateCcw, Timer } from "lucide-react";
import { Highlight, Highlights, PageHeader } from "@/components/page-header";
import { getProfile } from "@/lib/auth";
import { nowMs } from "@/lib/booking-time";
import { readDeviceToken } from "@/lib/device-token";
import { gcashQr } from "@/lib/gcash";
import { getPublicSettings } from "@/lib/settings";
import { createClient } from "@/lib/supabase/server";
import { BookingList } from "./booking-list";
import { OpenPlaySection } from "./open-play-section";
import { PageTransition } from "@/components/motion";

export const metadata: Metadata = { title: "My bookings", robots: NO_INDEX };

/**
 * My Bookings (SPEC §4): signed-in customers see their account's bookings (plus any guest
 * bookings still unclaimed in this browser); guests see the bookings made in this browser,
 * found through the device-token cookie. Unpaid ones can be paid or cancelled here; paid
 * ones can be cancelled by request (SPEC §6), and refunds are followed here. Signed-in players
 * also see their open-play sign-ups below (SPEC §13).
 */
export default function MyBookingsPage() {
  return (
    <PageTransition>
      <main className="mx-auto w-full max-w-xl px-4 pt-8 pb-[calc(2rem+env(safe-area-inset-bottom))] min-[390px]:px-5 sm:pt-12 lg:max-w-7xl">
        <PageHeader
          eyebrow="Your games"
          title="My bookings"
          tagline="Your court time, all in one place."
          highlights={
            <Suspense fallback={null}>
              <BookingHighlights />
            </Suspense>
          }
        >
          Upcoming games, payments to finish and past bookings. Pay, cancel or ask for a refund right here.
        </PageHeader>
        <div className="mt-6">
          <Suspense fallback={<ListSkeleton />}>
            <MyBookingsData />
          </Suspense>
        </div>
      </main>
    </PageTransition>
  );
}

/** The rules that matter here, from Settings (never hardcoded). */
async function BookingHighlights() {
  const s = await getPublicSettings();
  return (
    <Highlights>
      <Highlight icon={Timer} title={`${s.hold_minutes} minutes to pay`} hint="Your hours are held while you pay" />
      <Highlight icon={RotateCcw} title={`Cancel up to ${s.cancel_cutoff_hours} h before`} hint="Unpaid ones cancel any time" />
      <Highlight icon={CalendarDays} title={`Book ${s.max_advance_days} days ahead`} hint="Any free hour, any day" />
    </Highlights>
  );
}

async function MyBookingsData() {
  await connection();
  const [profile, token, settings, supabase] = await Promise.all([getProfile(), readDeviceToken(), getPublicSettings(), createClient()]);
  const { data, error } = await supabase.rpc("my_bookings", { p_guest_token: token ?? undefined });

  if (error) {
    return (
      <p role="alert" className="rounded-[var(--radius-card)] bg-danger-bg px-4 py-3 text-[15px] font-medium text-danger">
        We couldn&apos;t load your bookings. Please refresh the page.
      </p>
    );
  }

  const now = nowMs();
  const qr = gcashQr(settings.gcash_qr_path);
  return (
    <>
      <BookingList
        bookings={data ?? []}
        serverNow={now}
        isGuest={!profile}
        qr={qr}
        holdMinutes={settings.hold_minutes}
        cutoffHours={settings.cancel_cutoff_hours}
      />
      {/* open play needs an account (SPEC §13) */}
      {profile && <OpenPlaySection now={now} qr={qr} holdMinutes={settings.hold_minutes} />}
    </>
  );
}

function ListSkeleton() {
  return (
    <div className="grid gap-4 lg:grid-cols-2" aria-busy="true" aria-label="Loading your bookings">
      <div className="h-[52px] animate-pulse rounded-full bg-white/70 lg:col-span-2 lg:w-[360px]" />
      {Array.from({ length: 4 }, (_, i) => (
        <div key={i} className="h-36 animate-pulse rounded-[var(--radius-card)] bg-white/70" />
      ))}
    </div>
  );
}
