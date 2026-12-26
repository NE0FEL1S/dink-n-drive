import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { one } from "@/lib/admin-period";
import { sentLabel } from "@/lib/admin-time";
import { requireOwner } from "@/lib/auth";
import { manilaDay, nowMs } from "@/lib/booking-time";
import { manilaDateTime, manilaHour } from "@/lib/format";
import { LEVEL_LABELS, sessionTime } from "@/lib/open-play";
import { toLocalPhMobile } from "@/lib/phone";
import { createClient } from "@/lib/supabase/server";
import { RefundList, RefundSearch, type RefundItem, type RefundView } from "./refund-list";
import { PageTransition } from "@/components/motion";

export const metadata: Metadata = { title: "Refunds · Admin" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

/** Refunded: cards per page, and how far back the search looks. */
const DONE_PAGE = 20;
const DONE_LOOKBACK = 2000;
/** Declined requests listed under Requests. */
const DECLINED_LIMIT = 20;

const VIEWS: { key: RefundView; label: string }[] = [
  { key: "requests", label: "Requests" },
  { key: "send", label: "To refund" },
  { key: "done", label: "Refunded" },
];

/**
 * Refunds (SPEC §4, §6, §13): cancellation requests to decide, refunds to send by GCash
 * (then attach the screenshot), and every refund already sent — searchable, with its
 * screenshot, to show a customer who says they weren't paid. Booking and open-play refunds.
 */
export default function AdminRefundsPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <PageTransition>
      <div className="grid gap-6">
        <Suspense fallback={<RefundsSkeleton />}>
          <RefundsData searchParams={searchParams} />
        </Suspense>
      </div>
    </PageTransition>
  );
}

const SELECT = `id, booking_id, registration_id, status, requested_at, cancel_fee, refund_amount, gcash_name, gcash_number, decline_reason, decided_at, completed_at, refund_proof_path,
  booking:bookings!refunds_booking_id_fkey(ref_code, user_id, contact_name, contact_email, contact_phone, start_at, hours, paddle_rented, total, status, status_before_request, cancelled_by),
  registration:open_play_registrations!refunds_registration_id_fkey(ref_code, player_name, contact_email, contact_phone, fee, session:open_plays!open_play_registrations_open_play_id_fkey(start_at, hours, level))`;

async function RefundsData({ searchParams }: { searchParams: SearchParams }) {
  await requireOwner();
  await connection();
  const sp = await searchParams;
  const now = nowMs();
  const supabase = await createClient();

  const [requests, toSend, declined, done] = await Promise.all([
    supabase.from("refunds").select(SELECT).eq("status", "requested").order("requested_at", { ascending: true }),
    supabase.from("refunds").select(SELECT).eq("status", "approved").order("decided_at", { ascending: true }),
    supabase.from("refunds").select(SELECT).eq("status", "declined").order("decided_at", { ascending: false }).limit(DECLINED_LIMIT),
    supabase.from("refunds").select(SELECT).eq("status", "completed").order("completed_at", { ascending: false }).limit(DONE_LOOKBACK),
  ]);

  const error = requests.error ?? toSend.error ?? declined.error ?? done.error;
  if (error) {
    console.error("[admin] refunds load failed:", error.message);
    return (
      <p role="alert" className="rounded-[var(--radius-card)] bg-danger-bg px-4 py-3 text-[15px] font-medium text-danger">
        We couldn&apos;t load the refunds. Please refresh the page.
      </p>
    );
  }

  type Row = NonNullable<typeof requests.data>[number];
  const toItem = (r: Row): RefundItem | null => {
    const base = {
      id: r.id,
      status: r.status,
      fee: r.cancel_fee,
      refund: r.refund_amount,
      gcashName: r.gcash_name ?? "",
      gcashNumber: toLocalPhMobile(r.gcash_number),
      requested: sentLabel(Date.parse(r.requested_at), now),
      decided: r.decided_at ? sentLabel(Date.parse(r.decided_at), now) : null,
      completed: r.completed_at ? manilaDateTime(r.completed_at) : null,
      declineReason: r.decline_reason,
      proofPath: r.refund_proof_path,
      proofUrl: null,
    };
    const b = r.booking;
    if (b && r.booking_id) {
      const start = Date.parse(b.start_at);
      const startHour = manilaHour(new Date(start));
      return {
        ...base,
        kind: "booking",
        ref: b.ref_code,
        day: manilaDay(start),
        startHour,
        endHour: startHour + b.hours,
        hours: b.hours,
        paddles: b.paddle_rented,
        total: b.total,
        name: b.contact_name ?? "",
        email: b.contact_email ?? "",
        phone: toLocalPhMobile(b.contact_phone),
        isGuest: b.user_id === null,
        cancelledBy: b.status === "cancelled" ? b.cancelled_by : null,
        paymentChecked: !(b.status === "cancel_requested" && b.status_before_request === "pending_review"),
      };
    }
    const g = r.registration;
    if (g?.session && r.registration_id) {
      const t = sessionTime(g.session.start_at, g.session.hours);
      return {
        ...base,
        kind: "open_play",
        ref: g.ref_code,
        ...t,
        hours: g.session.hours,
        paddles: false,
        total: g.fee,
        name: g.player_name,
        email: g.contact_email ?? "",
        phone: toLocalPhMobile(g.contact_phone),
        isGuest: false,
        cancelledBy: "owner",
        paymentChecked: true,
        levelLabel: LEVEL_LABELS[g.session.level],
      };
    }
    return null;
  };
  const map = (rows: Row[] | null) => (rows ?? []).map(toItem).filter((i): i is RefundItem => i !== null);

  const asked = one(sp.view);
  const requestItems = map(requests.data);
  const sendItems = map(toSend.data);
  const view: RefundView =
    asked === "requests" || asked === "send" || asked === "done"
      ? asked
      : asked === "history"
        ? "done" // the Phase 4 name
        : requestItems.length === 0 && sendItems.length > 0
          ? "send"
          : "requests";

  // Refunded: search across every completed refund, then one page
  const q = (one(sp.q) ?? "").trim().replace(/\s+/g, " ").slice(0, 60);
  const allDone = map(done.data);
  const matches = q ? allDone.filter((i) => matchesSearch(i, q)) : allDone;
  const pages = Math.max(1, Math.ceil(matches.length / DONE_PAGE));
  const page = Math.min(pages, Math.max(1, Number.parseInt(one(sp.page) ?? "1", 10) || 1));
  const doneItems = matches.slice((page - 1) * DONE_PAGE, page * DONE_PAGE);

  const items = view === "requests" ? requestItems : view === "send" ? sendItems : doneItems;
  const declinedItems = view === "requests" ? map(declined.data) : [];

  // Refund screenshots are in a private bucket: one-hour signed links with the owner's session.
  const paths = [...items, ...declinedItems].map((i) => i.proofPath).filter((p): p is string => !!p);
  if (paths.length) {
    const { data: signed } = await supabase.storage.from("refund-proofs").createSignedUrls(paths, 60 * 60);
    const urls = new Map((signed ?? []).filter((s) => s.path && s.signedUrl).map((s) => [s.path!, s.signedUrl]));
    for (const i of items) i.proofUrl = i.proofPath ? (urls.get(i.proofPath) ?? null) : null;
  }

  const counts: Record<RefundView, number> = { requests: requestItems.length, send: sendItems.length, done: allDone.length };
  const pageHref = (n: number) => {
    const params = new URLSearchParams({ view: "done" });
    if (q) params.set("q", q);
    if (n > 1) params.set("page", String(n));
    return `/admin/refunds?${params}`;
  };

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <nav aria-label="Refunds" className="grid grid-cols-3 gap-1 rounded-full bg-white p-1 shadow-[var(--shadow-soft)] sm:w-fit sm:min-w-[440px]">
        {VIEWS.map((v) => {
          const active = v.key === view;
          const n = counts[v.key];
          return (
            <Link
              key={v.key}
              href={`/admin/refunds?view=${v.key}`}
              aria-current={active ? "page" : undefined}
              className={
                "flex min-h-11 touch-manipulation items-center justify-center gap-1.5 rounded-full px-2 text-[15px] font-semibold whitespace-nowrap transition-colors duration-150 " +
                (active ? "bg-navy-900 text-white" : "text-slate-500 hover:bg-ice-50 active:bg-ice-100")
              }
            >
              {v.label}
              {v.key !== "done" && n > 0 && <span className="tabular-nums">({n})</span>}
            </Link>
          );
        })}
      </nav>

      {view === "done" && <RefundSearch q={q} total={matches.length} all={allDone.length} />}

      {/* not keyed by view: approving the last request switches this page to To refund, and the
          "Send ₱… to …" message must stay on screen (hidden cards are tracked per view) */}
      <RefundList key={`${q}-${page}`} view={view} items={items} declined={declinedItems} searched={!!q} />

      {view === "done" && pages > 1 && (
        <nav aria-label="Pages" className="flex items-center justify-between gap-3">
          <PageLink href={page > 1 ? pageHref(page - 1) : null}>← Newer</PageLink>
          <span className="text-sm font-medium text-slate-500 tabular-nums">
            Page {page} of {pages}
          </span>
          <PageLink href={page < pages ? pageHref(page + 1) : null}>Older →</PageLink>
        </nav>
      )}
    </div>
  );
}

/** Name, GCash name, email, reference, or a phone/GCash number typed as 0917… or +63917… */
function matchesSearch(i: RefundItem, q: string): boolean {
  const text = q.toLowerCase();
  const hay = [i.name, i.gcashName, i.email, i.ref].join(" ").toLowerCase();
  if (hay.includes(text)) return true;
  // Only something typed as a number is a phone search: "DND-95W9E" must not find 0979 595 7761.
  if (!/^[\d\s()+.-]+$/.test(text)) return false;
  let digits = text.replace(/\D/g, "");
  if (digits.startsWith("63")) digits = `0${digits.slice(2)}`;
  if (digits.length < 3) return false;
  return [i.phone, i.gcashNumber].some((p) => p.replace(/\D/g, "").includes(digits));
}

function PageLink({ href, children }: { href: string | null; children: React.ReactNode }) {
  const cls = "flex min-h-12 min-w-28 items-center justify-center rounded-full border border-line bg-white px-4 text-[15px] font-semibold";
  if (!href) {
    return (
      <span aria-disabled="true" className={`${cls} text-slate-300`}>
        {children}
      </span>
    );
  }
  return (
    <Link href={href} className={`${cls} text-navy-900 hover:bg-ice-50 active:bg-ice-100`}>
      {children}
    </Link>
  );
}

function RefundsSkeleton() {
  return (
    <div className="grid gap-4" aria-busy="true" aria-label="Loading refunds">
      <div className="h-[52px] animate-pulse rounded-full bg-white/70 sm:w-[440px]" />
      {Array.from({ length: 2 }, (_, i) => (
        <div key={i} className="h-72 animate-pulse rounded-[var(--radius-card)] bg-white/70" />
      ))}
    </div>
  );
}
