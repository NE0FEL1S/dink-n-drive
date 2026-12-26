import type { Metadata } from "next";
import { pageMetadata } from "@/lib/site";
import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { ChevronRight, Users } from "lucide-react";
import { Handshake, Trophy, Wallet } from "lucide-react";
import { Highlight, Highlights, PageHeader } from "@/components/page-header";
import { buttonClass } from "@/components/ui/button";
import { dayLabel, nowMs, rangeLabel } from "@/lib/booking-time";
import { peso } from "@/lib/format";
import { fetchOpenPlays } from "@/lib/open-play-feed";
import { LevelChip, MyStatusChip, SpotsMeter } from "./session-bits";
import { PageTransition } from "@/components/motion";

export const metadata: Metadata = pageMetadata({
  title: "Open play",
  description: "Join an open-play session at Flick n' Dink in Luyang: see the level, the fee and who's going.",
  path: "/open-play",
});

/** Open play (SPEC §13): upcoming sessions, soonest first. Each card opens the session's page. */
export default function OpenPlayPage() {
  return (
    <PageTransition>
      <main className="mx-auto w-full max-w-xl px-4 pt-8 pb-12 min-[390px]:px-5 sm:pt-12 lg:max-w-7xl">
        <PageHeader
          eyebrow="Play together"
          title="Open play"
          tagline="Show up solo, leave with a squad."
          highlights={
            <Highlights>
              <Highlight icon={Handshake} title="Meet new players" hint="Partners rotate every game" />
              <Highlight icon={Trophy} title="A session for every level" hint="Beginner to advanced" />
              <Highlight icon={Wallet} title="GCash or GoTyme" hint="Your spot is held while you pay" />
            </Highlights>
          }
        >
          Join a session and meet other players. Pick one, pay the fee by GCash or GoTyme, and you&apos;re on the list.
        </PageHeader>
        <div className="mt-6">
          <Suspense fallback={<ListSkeleton />}>
            <OpenPlayList />
          </Suspense>
        </div>
      </main>
    </PageTransition>
  );
}

async function OpenPlayList() {
  await connection();
  const sessions = await fetchOpenPlays(nowMs());

  if (sessions === null) {
    return (
      <p role="alert" className="rounded-[var(--radius-card)] bg-danger-bg px-4 py-3 text-[15px] font-medium text-danger">
        We couldn&apos;t load the open play sessions. Please refresh the page.
      </p>
    );
  }

  if (sessions.length === 0) {
    return (
      <div className="grid justify-items-center gap-3 rounded-[var(--radius-card)] border border-line bg-white px-6 py-10 text-center shadow-[var(--shadow-soft)] lg:mx-auto lg:w-full lg:max-w-xl">
        <span className="grid size-14 place-items-center rounded-full bg-orange-50">
          <Users className="size-6 text-orange-600" aria-hidden="true" />
        </span>
        <h2 className="text-[17px] font-semibold text-navy-900">No open play scheduled yet.</h2>
        <p className="max-w-[34ch] text-[15px] leading-6 text-navy-700">Check back soon, or book the court for your own group.</p>
        <Link href="/book" className={buttonClass("secondary", "mt-1")}>
          Book the court
        </Link>
      </div>
    );
  }

  return (
    <ul className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-2 xl:grid-cols-3">
      {sessions.map((s) => (
        <li key={s.id} className="flex">
          <Link
            href={`/open-play/${s.id}`}
            aria-label={`Open play ${dayLabel(s.day)}, ${rangeLabel(s.startHour, s.endHour)}`}
            className="flex min-w-0 flex-1 flex-col gap-4 rounded-[var(--radius-card)] border border-line bg-white p-4 shadow-[var(--shadow-soft)] transition-colors duration-150 hover:bg-ice-50 active:bg-ice-100 min-[390px]:p-5"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="grid min-w-0 gap-0.5">
                <p className="text-sm font-semibold text-orange-600">{dayLabel(s.day)}</p>
                <p className="text-[20px] leading-7 font-bold text-navy-900 tabular-nums">{rangeLabel(s.startHour, s.endHour)}</p>
              </div>
              <LevelChip level={s.level} />
            </div>
            <SpotsMeter session={s} />
            {s.note && <p className="line-clamp-2 text-[15px] leading-6 [overflow-wrap:anywhere] text-navy-700">{s.note}</p>}
            <div className="mt-auto flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t border-line pt-3">
              <span className="flex flex-wrap items-center gap-2">
                <span className="text-[15px] text-navy-700 tabular-nums">
                  <b className="font-bold text-navy-900">{peso(s.fee)}</b> per player
                </span>
                <MyStatusChip mine={s.mine} />
              </span>
              <span className="-mr-1 inline-flex min-h-11 items-center gap-1 text-[15px] font-semibold text-glacier-700">
                {s.mine ? "View" : s.isOpen ? "See who's going" : "View"}
                <ChevronRight className="size-4" aria-hidden="true" />
              </span>
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function ListSkeleton() {
  return (
    <div className="grid items-start gap-4 lg:grid-cols-2 xl:grid-cols-3" aria-busy="true" aria-label="Loading open play">
      {Array.from({ length: 3 }, (_, i) => (
        <div key={i} className="h-60 animate-pulse rounded-[var(--radius-card)] bg-white/70" />
      ))}
    </div>
  );
}
