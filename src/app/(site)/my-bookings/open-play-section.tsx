import Link from "next/link";
import { CheckCircle2, ChevronRight, Clock3, ExternalLink, Hourglass, Info, XCircle } from "lucide-react";
import { dayLabel, rangeLabel } from "@/lib/booking-time";
import { peso } from "@/lib/format";
import type { PayQrs } from "@/lib/pay-qr";
import { LEVEL_LABELS, sessionTime } from "@/lib/open-play";
import { createClient } from "@/lib/supabase/server";
import { CancelSpotButton, PayNowButton } from "../open-play/join-sheet";

type Row = {
  id: string;
  ref_code: string;
  status: "pending_payment" | "pending_review" | "confirmed" | "rejected" | "expired" | "cancelled";
  fee: number;
  hold_expires_at: string | null;
  reject_reason: string | null;
  open_play_id: string;
  start_at: string;
  end_at: string;
  hours: number;
  level: "all" | "beginner" | "intermediate" | "advanced";
  session_status: "scheduled" | "cancelled";
  refund_status: "requested" | "approved" | "declined" | "completed" | null;
  refund_amount: number | null;
  has_refund_proof: boolean | null;
};

/**
 * My bookings → Open play (SPEC §13): the signed-in player's sign-ups, upcoming first, with
 * Pay now / Give up my spot for a held spot and the refund of a session the owner cancelled.
 */
export async function OpenPlaySection({ now, qrs, holdMinutes }: { now: number; qrs: PayQrs; holdMinutes: number }) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("my_open_play_registrations");
  if (error) {
    console.error("[my-bookings] open play failed:", error.message);
    return null;
  }
  const rows = data as Row[];
  if (rows.length === 0) return null;

  // refund screenshots of cancelled sessions: a short-lived link signed with the player's own session (RLS)
  const proofIds = rows.filter((r) => r.refund_status === "completed" && r.has_refund_proof).map((r) => r.id);
  const proofUrls = new Map<string, string>();
  if (proofIds.length) {
    const { data: refunds } = await supabase.from("refunds").select("registration_id, refund_proof_path").in("registration_id", proofIds).eq("status", "completed");
    const paths = (refunds ?? []).map((r) => r.refund_proof_path).filter((p): p is string => !!p);
    if (paths.length) {
      const { data: signed } = await supabase.storage.from("refund-proofs").createSignedUrls(paths, 60 * 30);
      for (const r of refunds ?? []) {
        const url = signed?.find((s) => s.path === r.refund_proof_path)?.signedUrl;
        if (url && r.registration_id) proofUrls.set(r.registration_id, url);
      }
    }
  }

  const live = (r: Row) => r.session_status === "scheduled" && Date.parse(r.end_at) > now && ["pending_payment", "pending_review", "confirmed"].includes(r.status);
  const upcoming = rows.filter(live).sort((a, b) => Date.parse(a.start_at) - Date.parse(b.start_at));
  const earlier = rows.filter((r) => !live(r)).slice(0, 10);

  return (
    <section aria-labelledby="my-open-play" className="mt-8 grid gap-3">
      <div className="flex items-baseline justify-between gap-3 px-1 lg:justify-start lg:gap-5">
        <h2 id="my-open-play" className="text-[20px] font-bold text-navy-900">
          Open play
        </h2>
        <Link href="/open-play" className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-glacier-700">
          All sessions <ChevronRight className="size-4" aria-hidden="true" />
        </Link>
      </div>
      {upcoming.length === 0 && <p className="px-1 text-[15px] text-slate-500">No open play coming up.</p>}
      <ul className="grid grid-cols-[minmax(0,1fr)] items-start gap-3 lg:grid-cols-2 lg:gap-4">
        {[...upcoming, ...earlier].map((r) => (
          <li key={r.id}>
            <RegistrationCard row={r} now={now} qrs={qrs} holdMinutes={holdMinutes} proofUrl={proofUrls.get(r.id) ?? null} />
          </li>
        ))}
      </ul>
    </section>
  );
}

/** "6:42 PM" in Manila time. */
function manilaClock(iso: string): string {
  return new Date(iso).toLocaleTimeString("en-PH", { timeZone: "Asia/Manila", hour: "numeric", minute: "2-digit" });
}

function RegistrationCard({ row: r, now, qrs, holdMinutes, proofUrl }: { row: Row; now: number; qrs: PayQrs; holdMinutes: number; proofUrl: string | null }) {
  const t = sessionTime(r.start_at, r.hours);
  const summary = `${dayLabel(t.day)} · ${rangeLabel(t.startHour, t.endHour)} · ${LEVEL_LABELS[r.level]}`;
  const box = "flex items-start gap-3 rounded-[12px] px-4 py-3 text-[15px] leading-6";
  const held = r.status === "pending_payment" && r.hold_expires_at && Date.parse(r.hold_expires_at) > now;

  return (
    <article
      aria-label={`Open play ${dayLabel(t.day)}, ${rangeLabel(t.startHour, t.endHour)}`}
      className="grid grid-cols-[minmax(0,1fr)] gap-3 rounded-[var(--radius-card)] border border-line bg-white p-4 shadow-[var(--shadow-soft)] min-[390px]:p-5"
    >
      <div className="flex items-start justify-between gap-3">
        <Link href={`/open-play/${r.open_play_id}`} className="grid min-w-0 gap-0.5 hover:underline">
          <span className="text-sm font-semibold text-orange-600">Open play · {dayLabel(t.day)}</span>
          <span className="text-[18px] leading-6 font-bold text-navy-900 tabular-nums">{rangeLabel(t.startHour, t.endHour)}</span>
        </Link>
        <span className="shrink-0 text-sm font-bold tracking-[0.02em] text-navy-900">{r.ref_code}</span>
      </div>
      <p className="text-sm text-navy-700">
        {LEVEL_LABELS[r.level]} · <span className="tabular-nums">{peso(r.fee)}</span>
      </p>

      {r.session_status === "cancelled" ? (
        <div className={`${box} bg-neutral-bg text-neutral`}>
          <Info className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
          <span className="grid gap-1">
            <span>The court owner cancelled this session.</span>
            {r.refund_status === "approved" && (
              <span>
                Your <b className="font-semibold tabular-nums">{peso(r.refund_amount ?? r.fee)}</b> refund is on its way by GCash.
              </span>
            )}
            {r.refund_status === "completed" && (
              <span>
                Refunded <b className="font-semibold tabular-nums">{peso(r.refund_amount ?? r.fee)}</b> by GCash.
              </span>
            )}
            {proofUrl && (
              <a href={proofUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 w-fit items-center gap-1.5 font-semibold text-glacier-700 hover:underline">
                <ExternalLink className="size-4" aria-hidden="true" /> View refund screenshot
              </a>
            )}
          </span>
        </div>
      ) : held ? (
        <div className="grid gap-3">
          <p className={`${box} bg-warning-bg text-warning`}>
            <Clock3 className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
            <span>
              Your spot is held until <b className="font-bold">{manilaClock(r.hold_expires_at!)}</b>. Pay by GCash or GoTyme and send the screenshot to keep it.
            </span>
          </p>
          <PayNowButton
            spot={{ id: r.id, ref: r.ref_code, fee: r.fee, holdExpiresAt: r.hold_expires_at!, serverNow: now }}
            summary={summary}
            qrs={qrs}
            holdMinutes={holdMinutes}
          />
          <CancelSpotButton registrationId={r.id} />
        </div>
      ) : r.status === "pending_review" ? (
        <p className={`${box} bg-info-bg text-info`}>
          <Hourglass className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
          <span>Payment being checked. You&apos;re on the list once it&apos;s confirmed.</span>
        </p>
      ) : r.status === "confirmed" ? (
        <p className={`${box} bg-success-bg text-success`}>
          <CheckCircle2 className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
          <span>
            <b className="font-bold">You&apos;re in.</b> {Date.parse(r.end_at) > now ? "See you on the court!" : "Thanks for playing!"}
          </span>
        </p>
      ) : r.status === "rejected" ? (
        <p className={`${box} bg-danger-bg text-danger`}>
          <XCircle className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
          <span>
            Payment not accepted{r.reject_reason ? `: ${r.reject_reason}` : "."} You can join again if there&apos;s still room.
          </span>
        </p>
      ) : (
        <p className={`${box} bg-neutral-bg text-neutral`}>
          <Info className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
          <span>{r.status === "expired" ? "Spot released: it wasn't paid in time." : "You gave up this spot."}</span>
        </p>
      )}
    </article>
  );
}
