import type { Metadata } from "next";
import { Suspense } from "react";
import { AccountArea } from "@/components/account-area";
import { hourLabel, hourWords, peso } from "@/lib/format";
import { getNextOpenPlay } from "@/lib/open-play-teaser";
import { getPublicSettings } from "@/lib/settings";
import { LandingScene, type LandingCopy } from "./_landing/landing-scene";
import "./landing.css";

// The title, description and share card come from the root layout.
export const metadata: Metadata = { alternates: { canonical: "/" } };

// Landing page: one screen, no scrolling (DESIGN.md §5). Prices and hours come from `settings`.
export default async function Home() {
  const [s, teaser] = await Promise.all([getPublicSettings(), getNextOpenPlay()]);

  const copy: LandingCopy = {
    openHour: s.open_hour,
    closeHour: s.close_hour,
    hoursText: `${hourWords(s.open_hour)} to ${hourWords(s.close_hour)}`,
    hoursRange: `${hourLabel(s.open_hour)} – ${hourLabel(s.close_hour)}`,
    rateText: peso(s.hourly_rate),
    paddleFeeText: peso(s.paddle_fee),
    holdMinutes: s.hold_minutes,
    maxAdvanceDays: s.max_advance_days,
    closeWords: hourWords(s.close_hour),
    paddleCount: s.paddle_count,
  };

  return (
    <LandingScene
      copy={copy}
      teaser={teaser}
      account={
        <Suspense fallback={<div className="h-[42px] w-[84px] rounded-[12px] bg-white/50" />}>
          <AccountArea loginClassName="l-login" />
        </Suspense>
      }
    />
  );
}
