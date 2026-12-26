import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { AWAITING_PAYMENT_REVIEW } from "@/lib/admin";
import { requireOwner } from "@/lib/auth";
import { sentLabel } from "@/lib/admin-time";
import { manilaDay, nowMs } from "@/lib/booking-time";
import { manilaHour } from "@/lib/format";
import { payMethod } from "@/lib/pay-qr";
import { LEVEL_LABELS, sessionTime } from "@/lib/open-play";
import { toLocalPhMobile } from "@/lib/phone";
import { createClient } from "@/lib/supabase/server";
import { PaymentQueue, type PaymentItem } from "./payment-queue";
import { PageTransition } from "@/components/motion";

export const metadata: Metadata = { title: "Payments · Admin" };

/** How long the screenshot links work. The page refreshes after every review, so this is plenty. */
const PROOF_URL_SECONDS = 60 * 60;

/**
 * Payments (SPEC §4, §5 step 7): bookings with a payment screenshot waiting for the owner,
 * oldest first. Approve → confirmed; Reject (with a reason) → rejected, hours reopen.
 * Includes bookings whose customer asked to cancel before the payment was checked: the
 * owner checks the payment here first, then decides the request in Refunds.
 */
export default function AdminPaymentsPage() {
  return (
    <PageTransition>
      <div className="grid gap-6">
        <Suspense fallback={<QueueSkeleton />}>
          <PaymentsData />
        </Suspense>
      </div>
    </PageTransition>
  );
}

async function PaymentsData() {
  await requireOwner();
  await connection();
  const now = nowMs();
  const supabase = await createClient();

  const [{ data, error }, regs] = await Promise.all([
    supabase
    .from("bookings")
    .select(
      "id, ref_code, user_id, contact_name, contact_email, contact_phone, start_at, hours, paddle_rented, total, payment_method, payment_proof_path, payment_submitted_at, status",
    )
    .eq("kind", "customer")
    .or(AWAITING_PAYMENT_REVIEW)
    .order("payment_submitted_at", { ascending: true, nullsFirst: true }),
    // open-play registrations waiting for review (Phase 8), with their session
    supabase
      .from("open_play_registrations")
      .select("id, ref_code, player_name, contact_email, contact_phone, fee, payment_method, payment_proof_path, payment_submitted_at, session:open_plays!open_play_registrations_open_play_id_fkey(start_at, hours, level)")
      .eq("status", "pending_review")
      .order("payment_submitted_at", { ascending: true }),
  ]);

  if (error || regs.error) {
    return (
      <p role="alert" className="rounded-[var(--radius-card)] bg-danger-bg px-4 py-3 text-[15px] font-medium text-danger">
        We couldn&apos;t load the payments. Please refresh the page.
      </p>
    );
  }

  // Private bucket: short-lived signed links, made with the owner's session (storage RLS).
  const paths = [...data, ...(regs.data ?? [])].map((b) => b.payment_proof_path).filter((p): p is string => !!p);
  const urls = new Map<string, string>();
  if (paths.length) {
    const { data: signed } = await supabase.storage.from("payment-proofs").createSignedUrls(paths, PROOF_URL_SECONDS);
    for (const s of signed ?? []) if (s.path && s.signedUrl) urls.set(s.path, s.signedUrl);
  }

  const items: PaymentItem[] = data.map((b) => {
    const start = Date.parse(b.start_at);
    const startHour = manilaHour(new Date(start));
    return {
      kind: "booking" as const,
      sentAt: b.payment_submitted_at,
      id: b.id,
      ref: b.ref_code,
      day: manilaDay(start),
      startHour,
      endHour: startHour + b.hours,
      hours: b.hours,
      paddles: b.paddle_rented,
      total: b.total,
      method: payMethod(b.payment_method),
      name: b.contact_name ?? "",
      email: b.contact_email ?? "",
      phone: toLocalPhMobile(b.contact_phone),
      isGuest: b.user_id === null,
      sent: b.payment_submitted_at ? sentLabel(Date.parse(b.payment_submitted_at), now) : null,
      proofUrl: b.payment_proof_path ? (urls.get(b.payment_proof_path) ?? null) : null,
      cancelRequested: b.status === "cancel_requested",
    };
  });

  const openPlay: PaymentItem[] = (regs.data ?? []).flatMap((g) => {
    if (!g.session) return [];
    const t = sessionTime(g.session.start_at, g.session.hours);
    return [
      {
        kind: "open_play" as const,
        sentAt: g.payment_submitted_at,
        id: g.id,
        ref: g.ref_code,
        day: t.day,
        startHour: t.startHour,
        endHour: t.endHour,
        hours: g.session.hours,
        paddles: false,
        total: g.fee,
        method: payMethod(g.payment_method),
        name: g.player_name,
        email: g.contact_email ?? "",
        phone: toLocalPhMobile(g.contact_phone),
        isGuest: false,
        sent: g.payment_submitted_at ? sentLabel(Date.parse(g.payment_submitted_at), now) : null,
        proofUrl: g.payment_proof_path ? (urls.get(g.payment_proof_path) ?? null) : null,
        cancelRequested: false,
        levelLabel: LEVEL_LABELS[g.session.level],
      },
    ];
  });

  // one queue, oldest receipt first
  const queue = [...items, ...openPlay]
    .sort((a, b) => (a.sentAt ? Date.parse(a.sentAt) : 0) - (b.sentAt ? Date.parse(b.sentAt) : 0));

  return <PaymentQueue items={queue} />;
}

function QueueSkeleton() {
  return (
    <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3 3xl:grid-cols-4" aria-busy="true" aria-label="Loading payments">
      {Array.from({ length: 3 }, (_, i) => (
        <div key={i} className="h-[600px] animate-pulse rounded-[var(--radius-card)] bg-white/70" />
      ))}
    </div>
  );
}
