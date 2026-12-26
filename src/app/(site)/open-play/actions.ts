"use server";

import { randomBytes } from "node:crypto";
import { refresh } from "next/cache";
import { z } from "zod";
import { nowMs } from "@/lib/booking-time";
import { PAY_METHODS, type PayMethod } from "@/lib/pay-qr";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

/**
 * Joining an open play (SPEC §13). Players are signed in; the database functions check who
 * the caller is (auth.uid()), the spots and the hold, so these actions only pass things on.
 */

const KNOWN = new Set([
  "not_signed_in", "profile_incomplete", "not_found", "open_play_cancelled", "registration_closed", "already_registered",
  "full", "not_awaiting_payment", "hold_expired", "invalid_path", "proof_missing",
]);

function messageFor(key: string | undefined): string {
  switch (key) {
    case "not_signed_in":
      return "Please log in again to join.";
    case "profile_incomplete":
      return "Add your name and mobile number in your profile first.";
    case "not_found":
      return "We couldn't find this open play. It may have been removed.";
    case "open_play_cancelled":
      return "This open play was cancelled.";
    case "registration_closed":
      return "Registration is closed: this session has started.";
    case "already_registered":
      return "You already have a spot in this open play.";
    case "full":
      return "Sorry, the last spot was just taken.";
    case "not_awaiting_payment":
      return "This spot isn't waiting for a payment anymore. Refresh the page to see where it stands.";
    case "hold_expired":
      return "Time ran out and your spot was released. You can join again if there's still room.";
    case "invalid_path":
    case "proof_missing":
      return "The screenshot upload didn't finish. Please try again.";
    default:
      return "Something went wrong. Please try again.";
  }
}

function rpcMessage(fn: string, error: { message: string; code?: string }): string {
  if (!KNOWN.has(error.message)) console.error(`[open-play] ${fn} failed:`, error.code ?? "", error.message);
  return messageFor(error.message);
}

const idSchema = z.uuid();

export type Joined = {
  ok: true;
  registration: { id: string; ref: string; fee: number; holdExpiresAt: string };
  /** server clock, so the countdown matches the database */
  serverNow: number;
};

/** Takes a spot (held for the hold time while the player pays). */
export async function joinOpenPlay(openPlayId: string): Promise<Joined | { ok: false; error: string; code?: string }> {
  if (!idSchema.safeParse(openPlayId).success) return { ok: false, error: messageFor("not_found") };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("register_open_play", { p_open_play_id: openPlayId }).single();
  if (error) return { ok: false, error: rpcMessage("register_open_play", error), code: error.message };
  // No refresh here: it would re-render the session page and close the Join sheet mid-payment.
  // The sheet refreshes the page when it closes; the landing teaser catches up within a minute.
  return {
    ok: true,
    registration: { id: data.registration_id, ref: data.ref_code, fee: data.fee, holdExpiresAt: data.hold_expires_at },
    serverNow: nowMs(),
  };
}

export type UploadSlot = { ok: true; path: string; token: string } | { ok: false; message: string };

/** One-time signed upload URL for the receipt, at payment-proofs/<registration id>/… */
export async function startRegistrationUpload(registrationId: string): Promise<UploadSlot> {
  if (!idSchema.safeParse(registrationId).success) return { ok: false, message: messageFor("not_found") };
  const supabase = await createClient();
  const { error } = await supabase.rpc("check_registration_upload", { p_registration_id: registrationId });
  if (error) return { ok: false, message: rpcMessage("check_registration_upload", error) };
  const path = `${registrationId}/${Date.now()}-${randomBytes(6).toString("hex")}.jpg`;
  const { data, error: urlError } = await createAdminClient().storage.from("payment-proofs").createSignedUploadUrl(path);
  if (urlError || !data) return { ok: false, message: messageFor(undefined) };
  return { ok: true, path: data.path, token: data.token };
}

/** Records the uploaded receipt (→ waiting for the owner's review). */
export async function submitRegistrationProof(registrationId: string, path: string, method: PayMethod): Promise<{ ok: true } | { ok: false; message: string }> {
  if (!idSchema.safeParse(registrationId).success || !PAY_METHODS.includes(method)) return { ok: false, message: messageFor("not_found") };
  const supabase = await createClient();
  const { error } = await supabase.rpc("submit_registration_proof", { p_registration_id: registrationId, p_path: path, p_method: method });
  if (error) return { ok: false, message: rpcMessage("submit_registration_proof", error) };
  return { ok: true };
}

/** Gives back an unpaid spot (free, at once). */
export async function cancelRegistration(registrationId: string): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!idSchema.safeParse(registrationId).success) return { ok: false, error: messageFor("not_found") };
  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_registration", { p_registration_id: registrationId });
  if (error) return { ok: false, error: rpcMessage("cancel_registration", error) };
  refresh();
  return { ok: true };
}
