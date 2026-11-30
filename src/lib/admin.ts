import "server-only";

import { cache } from "react";
import { createClient } from "@/lib/supabase/server";

/**
 * PostgREST filter for bookings whose GCash screenshot waits for the owner: pending_review,
 * plus bookings whose customer asked to cancel before the payment was checked (the request
 * can't be decided until it is).
 */
export const AWAITING_PAYMENT_REVIEW = "status.eq.pending_review,and(status.eq.cancel_requested,status_before_request.eq.pending_review)";

/**
 * How many GCash screenshots wait for the owner (the Payments badge): bookings and open-play sign-ups.
 * RLS lets only the owner see other people's bookings. Deduplicated per request.
 */
export const getPendingReviewCount = cache(async (): Promise<number> => {
  const supabase = await createClient();
  const [bookings, openPlay] = await Promise.all([
    supabase.from("bookings").select("id", { count: "exact", head: true }).eq("kind", "customer").or(AWAITING_PAYMENT_REVIEW),
    // open-play receipts wait in the same queue (Phase 8)
    supabase.from("open_play_registrations").select("id", { count: "exact", head: true }).eq("status", "pending_review"),
  ]);
  const error = bookings.error ?? openPlay.error;
  if (error) throw new Error(`pending review count: ${error.message}`);
  return (bookings.count ?? 0) + (openPlay.count ?? 0);
});

/**
 * Refunds that need the owner (the Refunds badge): cancellation requests to decide, and
 * approved refunds still to send by GCash.
 */
export const getRefundsToDoCount = cache(async (): Promise<number> => {
  const supabase = await createClient();
  const { count, error } = await supabase
    .from("refunds")
    .select("id", { count: "exact", head: true })
    .not("booking_id", "is", null) // open-play refunds join the Refunds page in Phase 8 part E
    .in("status", ["requested", "approved"]);
  if (error) throw new Error(`refunds count: ${error.message}`);
  return count ?? 0;
});

/** Live feedback still marked Open (the Feedback badge). The owner's session reads every row. */
export const getOpenFeedbackCount = cache(async (): Promise<number> => {
  const supabase = await createClient();
  const { count, error } = await supabase
    .from("feedback")
    .select("id", { count: "exact", head: true })
    .eq("status", "open")
    .is("deleted_at", null);
  if (error) throw new Error(`open feedback count: ${error.message}`);
  return count ?? 0;
});
