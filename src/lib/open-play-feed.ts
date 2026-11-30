import "server-only";

import { createClient } from "@/lib/supabase/server";
import { sessionTime, type OpenPlayLevel, type RegistrationStatus } from "@/lib/open-play";

/** A session as anyone may see it (SPEC §13), plus the signed-in viewer's own spot. */
export type PublicSession = {
  id: string;
  day: string;
  startHour: number;
  endHour: number;
  startAt: string;
  level: OpenPlayLevel;
  note: string | null;
  fee: number;
  maxPlayers: number | null;
  taken: number;
  confirmed: number;
  cancelled: boolean;
  over: boolean;
  /** Registration is open: scheduled, not started, not full. */
  isOpen: boolean;
  mine: { id: string; status: RegistrationStatus; holdExpiresAt: string | null } | null;
};

type FeedRow = {
  id: string;
  start_at: string;
  end_at: string;
  hours: number;
  level: OpenPlayLevel;
  note: string | null;
  fee: number;
  max_players: number | null;
  taken: number;
  confirmed: number;
  status: "scheduled" | "cancelled";
  is_open: boolean;
  my_registration: string | null;
  my_status: RegistrationStatus | null;
  my_hold_expires: string | null;
};

function toSession(r: FeedRow, now: number): PublicSession {
  const t = sessionTime(r.start_at, r.hours);
  return {
    id: r.id,
    ...t,
    startAt: r.start_at,
    level: r.level,
    note: r.note,
    fee: r.fee,
    maxPlayers: r.max_players,
    taken: r.taken,
    confirmed: r.confirmed,
    cancelled: r.status === "cancelled",
    over: Date.parse(r.end_at) <= now,
    isOpen: r.is_open,
    mine: r.my_registration && r.my_status ? { id: r.my_registration, status: r.my_status, holdExpiresAt: r.my_hold_expires } : null,
  };
}

/** Upcoming sessions (scheduled, not over), soonest first. Uses the caller's session so `mine` is filled in. */
export async function fetchOpenPlays(now: number): Promise<PublicSession[] | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("open_play_feed", {});
  if (error) {
    console.error("[open-play] feed failed:", error.message);
    return null;
  }
  return (data as FeedRow[]).map((r) => toSession(r, now));
}

/** One session (also when it's over or cancelled, so a shared link explains itself), or null. */
export async function fetchOpenPlay(id: string, now: number): Promise<PublicSession | null | "error"> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("open_play_feed", { p_open_play_id: id });
  if (error) {
    console.error("[open-play] session failed:", error.message);
    return "error";
  }
  const row = (data as FeedRow[])[0];
  return row ? toSession(row, now) : null;
}

/** Confirmed players as "Maria S.", in the order they joined. */
export async function fetchOpenPlayPlayers(id: string): Promise<{ name: string; isMe: boolean }[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("open_play_players", { p_open_play_id: id });
  if (error) {
    console.error("[open-play] players failed:", error.message);
    return [];
  }
  return data.map((p) => ({ name: p.player, isMe: p.is_me }));
}
