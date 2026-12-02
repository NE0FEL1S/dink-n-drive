"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { requireOwner } from "@/lib/auth";
import { slotStartIso } from "@/lib/booking-time";
import { LIMIT_MAX, LIMIT_MIN, NOTE_MAX, openPlayAdminError } from "@/lib/open-play";
import { createClient } from "@/lib/supabase/server";

type Field = "day" | "hours" | "fee" | "maxPlayers" | "note";
export type SaveResult = { ok: true; id: string } | { ok: false; error: string; field?: Field };

const KNOWN = new Set([
  "not_owner", "not_found", "slot_taken", "outside_opening_hours", "in_the_past", "not_on_the_hour", "invalid_hours",
  "invalid_level", "invalid_note", "invalid_fee", "invalid_limit", "limit_below_taken", "has_registrations",
  "open_play_cancelled", "open_play_over",
]);

/** Which field an error belongs to, so the sheet can show it there. */
const FIELD_OF: Record<string, Field> = {
  slot_taken: "hours",
  outside_opening_hours: "hours",
  in_the_past: "hours",
  not_on_the_hour: "hours",
  invalid_hours: "hours",
  has_registrations: "hours",
  invalid_fee: "fee",
  invalid_limit: "maxPlayers",
  limit_below_taken: "maxPlayers",
  invalid_note: "note",
};

function rpcError(fn: string, error: { message: string; code?: string; details?: string | null }) {
  if (!KNOWN.has(error.message)) console.error(`[admin] ${fn} failed:`, error.code ?? "", error.message);
  return { error: openPlayAdminError(error.message, error.details ?? undefined), field: FIELD_OF[error.message] };
}

const saveSchema = z
  .object({
    id: z.uuid().optional(),
    day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    startHour: z.number().int().min(0).max(23),
    endHour: z.number().int().min(1).max(24),
    level: z.enum(["all", "beginner", "intermediate", "advanced"]),
    fee: z.number().int().min(0).max(100_000),
    limited: z.boolean(),
    maxPlayers: z.number().int().min(LIMIT_MIN).max(LIMIT_MAX).nullable(),
    note: z.string().trim().max(NOTE_MAX),
  })
  .refine((v) => v.endHour > v.startHour, { path: ["endHour"] })
  .refine((v) => !v.limited || v.maxPlayers !== null, { path: ["maxPlayers"] });

/**
 * Posts a new open play or saves changes to one (SPEC §13). The database checks the hours
 * (court free, inside opening hours), the limit against the spots taken, and that the date
 * and time only move while nobody has joined.
 */
export async function saveOpenPlay(input: z.input<typeof saveSchema>): Promise<SaveResult> {
  await requireOwner();
  const parsed = saveSchema.safeParse(input);
  if (!parsed.success) {
    const path = String(parsed.error.issues[0]?.path[0] ?? "");
    if (path === "fee") return { ok: false, error: openPlayAdminError("invalid_fee"), field: "fee" };
    if (path === "maxPlayers") return { ok: false, error: openPlayAdminError("invalid_limit"), field: "maxPlayers" };
    if (path === "note") return { ok: false, error: openPlayAdminError("invalid_note"), field: "note" };
    if (path === "day") return { ok: false, error: "Pick a day.", field: "day" };
    return { ok: false, error: openPlayAdminError("invalid_hours"), field: "hours" };
  }
  const v = parsed.data;
  const startAt = slotStartIso(v.day, v.startHour);
  const hours = v.endHour - v.startHour;
  const maxPlayers = v.limited ? v.maxPlayers : null;
  const supabase = await createClient();

  if (!v.id) {
    const { data, error } = await supabase.rpc("admin_create_open_play", {
      p_start_at: startAt,
      p_hours: hours,
      p_level: v.level,
      p_note: v.note || undefined,
      p_fee: v.fee,
      p_max_players: maxPlayers ?? undefined,
    });
    if (error) return { ok: false, ...rpcError("admin_create_open_play", error) };
    refresh();
    return { ok: true, id: data };
  }

  const { error } = await supabase.rpc("admin_update_open_play", {
    p_open_play_id: v.id,
    p_level: v.level,
    p_note: v.note || (null as unknown as string),
    p_fee: v.fee,
    p_max_players: maxPlayers as unknown as number,
    p_start_at: startAt,
    p_hours: hours,
  });
  if (error) return { ok: false, ...rpcError("admin_update_open_play", error) };
  refresh();
  return { ok: true, id: v.id };
}

export type CancelResult = { ok: true; refunds: number } | { ok: false; error: string };

/** Cancels a session: the court opens up, unpaid sign-ups are cancelled, paid players get full refunds. */
export async function cancelOpenPlay(id: string): Promise<CancelResult> {
  await requireOwner();
  if (!z.uuid().safeParse(id).success) return { ok: false, error: openPlayAdminError("not_found") };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_cancel_open_play", { p_open_play_id: id });
  if (error) return { ok: false, error: rpcError("admin_cancel_open_play", error).error };
  refresh();
  return { ok: true, refunds: data };
}
