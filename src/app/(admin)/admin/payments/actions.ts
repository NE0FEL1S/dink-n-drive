"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { adminError, adminRpcError } from "@/lib/admin-errors";
import { requireOwner } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export type ReviewResult = { ok: true } | { ok: false; error: string; stale?: boolean };

const rejectSchema = z.object({
  bookingId: z.uuid(),
  reason: z.string().trim().min(1).max(500),
});

type Kind = "booking" | "open_play";

/**
 * Pending review → confirmed, for a booking or an open-play registration (Phase 8). The
 * database checks the owner role and the status again.
 */
export async function approvePayment(id: string, kind: Kind = "booking"): Promise<ReviewResult> {
  await requireOwner();
  if (!z.uuid().safeParse(id).success) return { ok: false, error: adminError("not_found") };

  const supabase = await createClient();
  const { error } =
    kind === "open_play"
      ? await supabase.rpc("admin_approve_registration", { p_registration_id: id })
      : await supabase.rpc("admin_approve_payment", { p_booking_id: id });
  if (error) {
    if (error.message === "not_pending_review") refresh();
    const fn = kind === "open_play" ? "admin_approve_registration" : "admin_approve_payment";
    return { ok: false, error: adminRpcError(fn, error), stale: error.message === "not_pending_review" };
  }
  refresh(); // the queue, the Payments badge and the Overview count
  return { ok: true };
}

/** Pending review → rejected with a reason the customer sees in My bookings. The hours (or the open-play spot) reopen. */
export async function rejectPayment(bookingId: string, reason: string, kind: Kind = "booking"): Promise<ReviewResult> {
  await requireOwner();
  const parsed = rejectSchema.safeParse({ bookingId, reason });
  if (!parsed.success) {
    const badId = parsed.error.issues.some((i) => i.path[0] === "bookingId");
    return { ok: false, error: adminError(badId ? "not_found" : "invalid_reason") };
  }

  const supabase = await createClient();
  const { error } =
    kind === "open_play"
      ? await supabase.rpc("admin_reject_registration", { p_registration_id: parsed.data.bookingId, p_reason: parsed.data.reason })
      : await supabase.rpc("admin_reject_payment", { p_booking_id: parsed.data.bookingId, p_reason: parsed.data.reason });
  if (error) {
    if (error.message === "not_pending_review") refresh();
    const fn = kind === "open_play" ? "admin_reject_registration" : "admin_reject_payment";
    return { ok: false, error: adminRpcError(fn, error), stale: error.message === "not_pending_review" };
  }
  refresh();
  return { ok: true };
}
