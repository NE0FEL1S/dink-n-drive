import { manilaDay } from "@/lib/booking-time";
import { manilaHour } from "@/lib/format";
import type { Database } from "@/types/database";

/** Open Play (SPEC §13): sessions the owner posts, players join and pay a fee by GCash. */

export type OpenPlayLevel = Database["public"]["Enums"]["open_play_level"];
export type RegistrationStatus = Database["public"]["Enums"]["registration_status"];

export const LEVELS: { key: OpenPlayLevel; label: string }[] = [
  { key: "all", label: "All levels" },
  { key: "beginner", label: "Beginner" },
  { key: "intermediate", label: "Intermediate" },
  { key: "advanced", label: "Advanced" },
];

export const LEVEL_LABELS = Object.fromEntries(LEVELS.map((l) => [l.key, l.label])) as Record<OpenPlayLevel, string>;

export const NOTE_MAX = 300;
export const LIMIT_MIN = 2;
export const LIMIT_MAX = 100;

/** A session's date and hours in Manila time, from its timestamps. */
export function sessionTime(startAt: string, hours: number): { day: string; startHour: number; endHour: number } {
  const start = Date.parse(startAt);
  const startHour = manilaHour(new Date(start));
  return { day: manilaDay(start), startHour, endHour: startHour + hours };
}

/**
 * The same rule as the database (private.open_play_taken): confirmed, waiting for review,
 * or unpaid with a hold that hasn't run out.
 */
export function holdsSpot(status: RegistrationStatus, holdExpiresAt: string | null, now: number): boolean {
  return status === "confirmed" || status === "pending_review" || (status === "pending_payment" && !!holdExpiresAt && Date.parse(holdExpiresAt) > now);
}

/** "8 of 12 spots taken" · "Full · 12 of 12" · "8 players going" · "No one yet". */
export function spotsText(taken: number, maxPlayers: number | null): string {
  if (maxPlayers === null) return taken === 0 ? "No one yet" : taken === 1 ? "1 player going" : `${taken} players going`;
  if (taken >= maxPlayers) return `Full · ${maxPlayers} of ${maxPlayers}`;
  return `${taken} of ${maxPlayers} spots taken`;
}

/** What the database error keys of the open-play functions mean to the owner. */
export function openPlayAdminError(key: string | undefined, detail?: string): string {
  switch (key) {
    case "not_owner":
      return "Only the court owner can do this. Please log in again.";
    case "not_found":
      return "We couldn't find this open play. It may have been removed.";
    case "slot_taken":
      return "Some of those hours are already booked or blocked. Pick other hours, or move the bookings first.";
    case "outside_opening_hours":
      return "Those hours are outside opening hours.";
    case "in_the_past":
      return "Those hours have already passed.";
    case "not_on_the_hour":
    case "invalid_hours":
      return "Pick a start and an end hour.";
    case "invalid_level":
      return "Pick a skill level.";
    case "invalid_note":
      return `Keep the note under ${NOTE_MAX} characters.`;
    case "invalid_fee":
      return "Use a fee between ₱0 and ₱100,000.";
    case "invalid_limit":
      return `Use a limit between ${LIMIT_MIN} and ${LIMIT_MAX} players.`;
    case "limit_below_taken":
      return `${detail ?? "Some"} players already hold a spot, so the limit can't go lower than that.`;
    case "has_registrations":
      return "People have joined, so the date and time can't change. Cancel this open play and post a new one instead.";
    case "open_play_cancelled":
      return "This open play was already cancelled (maybe in another tab). The list has been updated.";
    case "open_play_over":
      return "This open play has already ended.";
    case "not_pending_review":
      return "This payment was already reviewed (maybe in another tab). The list has been updated.";
    case "invalid_reason":
      return "Write a short reason (up to 500 characters). The player will see it.";
    default:
      return "Something went wrong. Please try again.";
  }
}
