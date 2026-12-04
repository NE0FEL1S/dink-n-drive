import "server-only";

import { cacheLife, cacheTag } from "next/cache";
import { createClient } from "@supabase/supabase-js";
import { dayLabel, rangeLabel } from "@/lib/booking-time";
import { peso } from "@/lib/format";
import { LEVEL_LABELS, sessionTime } from "@/lib/open-play";
import { OPEN_PLAY_TAG } from "@/lib/open-play-teaser";
import type { Database } from "@/types/database";
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "./supabase/env";

/**
 * Open play as anyone sees it, for link previews and the sitemap: read with an anonymous client
 * (no cookies, so it can be cached) for about a minute, like the landing teaser.
 */
function anonClient() {
  return createClient<Database>(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/** Ids of the sessions still coming up, for the sitemap. Empty when the read fails. */
export async function upcomingOpenPlayIds(): Promise<string[]> {
  "use cache";
  cacheTag(OPEN_PLAY_TAG);
  cacheLife("minutes");

  const { data, error } = await anonClient().rpc("open_play_feed", {});
  if (error) {
    console.error("[open-play] sitemap read failed:", error.message);
    return [];
  }
  return data.filter((s) => s.status === "scheduled").map((s) => s.id);
}

/**
 * What a shared link to one session previews as: "Open play · Tue, Dec 15, 8:00 AM – 4:00 PM"
 * and the level, fee and spots. Null when there's no such session (or the read failed).
 */
export async function openPlayShare(id: string): Promise<{ title: string; description: string } | null> {
  "use cache";
  cacheTag(OPEN_PLAY_TAG);
  cacheLife("minutes");

  const { data, error } = await anonClient().rpc("open_play_feed", { p_open_play_id: id });
  if (error) {
    console.error("[open-play] share read failed:", error.message);
    return null;
  }
  const s = data[0];
  if (!s) return null;

  const t = sessionTime(s.start_at, s.hours);
  const title = `Open play · ${dayLabel(t.day)}, ${rangeLabel(t.startHour, t.endHour)}`;
  const where = "at Dink n' Drive, Luyang's pickleball court.";
  if (s.status === "cancelled") return { title, description: `This session was cancelled. See what's coming up ${where}` };
  if (Date.parse(s.end_at) <= Date.now()) return { title, description: `This session is over. See what's coming up ${where}` };

  const left = s.max_players === null ? null : s.max_players - s.taken;
  const spots = left === null ? (s.taken > 0 ? `${s.taken} going` : "Be the first to join") : left <= 0 ? "Full" : left === 1 ? "1 spot left" : `${left} spots left`;
  return { title, description: `${LEVEL_LABELS[s.level]} · ${peso(s.fee)} per player · ${spots}. Join ${where}` };
}
