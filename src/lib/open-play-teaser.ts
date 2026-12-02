import "server-only";

import { cacheLife, cacheTag } from "next/cache";
import { createClient } from "@supabase/supabase-js";
import { dayLabel, dayParts } from "@/lib/booking-time";
import { hourLabel } from "@/lib/format";
import { sessionTime } from "@/lib/open-play";
import type { Database } from "@/types/database";
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "./supabase/env";

/**
 * Cache tag of the teaser. Actions don't invalidate it (updateTag/revalidateTag re-rendered the
 * page an action came from and closed its sheets); the one-minute cache life keeps it fresh.
 */
export const OPEN_PLAY_TAG = "open-play";

export type OpenPlayTeaser = {
  href: string;
  /** "Sat, Dec 6 · 6 PM" */
  when: string;
  /** "4 spots left" · "Full" · "8 going" · "Join in" */
  spots: string;
  /** Phones: "Dec 22, 8 PM" and "4 left" so the pill fits on one line. */
  whenShort: string;
  spotsShort: string;
};

/**
 * The next open play that hasn't started, for the landing page's teaser pill (SPEC §13), or
 * null when none is coming up. Public data, read with an anonymous client and cached for about
 * a minute (cacheLife "minutes").
 */
export async function getNextOpenPlay(): Promise<OpenPlayTeaser | null> {
  "use cache";
  cacheTag(OPEN_PLAY_TAG);
  cacheLife("minutes");

  const supabase = createClient<Database>(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await supabase.rpc("open_play_feed", {});
  if (error) {
    console.error("[open-play] teaser failed:", error.message);
    return null;
  }
  const next = data.find((s) => Date.parse(s.start_at) > Date.now());
  if (!next) return null;

  const t = sessionTime(next.start_at, next.hours);
  const left = next.max_players === null ? null : next.max_players - next.taken;
  const p = dayParts(t.day);
  return {
    href: `/open-play/${next.id}`,
    when: `${dayLabel(t.day)} · ${hourLabel(t.startHour)}`,
    spots: left === null ? (next.taken > 0 ? `${next.taken} going` : "Join in") : left <= 0 ? "Full" : left === 1 ? "1 spot left" : `${left} spots left`,
    whenShort: `${p.month} ${p.date}, ${hourLabel(t.startHour)}`,
    spotsShort: left === null ? (next.taken > 0 ? `${next.taken} going` : "Join in") : left <= 0 ? "Full" : `${left} left`,
  };
}
