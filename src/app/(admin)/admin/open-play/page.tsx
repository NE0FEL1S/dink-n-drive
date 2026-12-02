import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { one } from "@/lib/admin-period";
import { requireOwner } from "@/lib/auth";
import { manilaDay, nowMs } from "@/lib/booking-time";
import { holdsSpot, sessionTime } from "@/lib/open-play";
import { getPublicSettings } from "@/lib/settings";
import { createClient } from "@/lib/supabase/server";
import { OpenPlayAdmin, type AdminSession, type OpenPlayView } from "./open-play-admin";
import { PageTransition } from "@/components/motion";

export const metadata: Metadata = { title: "Open Play · Admin" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const PAST_PAGE = 20;

/**
 * Admin → Open Play (SPEC §13): post, edit and cancel sessions, and see who joined each one.
 * Upcoming = scheduled and not over yet, soonest first; Past = over or cancelled, newest first.
 */
export default function AdminOpenPlayPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <PageTransition>
      <div className="grid gap-6">
        <Suspense fallback={<OpenPlaySkeleton />}>
          <OpenPlayData searchParams={searchParams} />
        </Suspense>
      </div>
    </PageTransition>
  );
}

const SELECT =
  "id, start_at, hours, level, note, fee, max_players, status, cancelled_at, registrations:open_play_registrations(id, ref_code, player_name, contact_phone, fee, status, hold_expires_at, created_at)";

async function OpenPlayData({ searchParams }: { searchParams: SearchParams }) {
  await requireOwner();
  await connection();
  const sp = await searchParams;
  const view: OpenPlayView = one(sp.view) === "past" ? "past" : "upcoming";
  const page = Math.max(1, Math.min(200, Number.parseInt(one(sp.page) ?? "1", 10) || 1));
  const now = nowMs();
  const nowIso = new Date(now).toISOString();
  const supabase = await createClient();

  const pastFilter = `status.eq.cancelled,end_at.lte.${nowIso}`;
  const [settings, feeRow, upcoming, past, pastCount] = await Promise.all([
    getPublicSettings(),
    supabase.from("settings").select("open_play_fee").single(),
    supabase.from("open_plays").select(SELECT).eq("status", "scheduled").gt("end_at", nowIso).order("start_at"),
    view === "past"
      ? supabase
          .from("open_plays")
          .select(SELECT)
          .or(pastFilter)
          .order("start_at", { ascending: false })
          .range((page - 1) * PAST_PAGE, page * PAST_PAGE - 1)
      : null,
    supabase.from("open_plays").select("id", { count: "exact", head: true }).or(pastFilter),
  ]);

  const error = feeRow.error ?? upcoming.error ?? past?.error ?? pastCount.error;
  if (error) {
    console.error("[admin] open play load failed:", error.message);
    return (
      <p role="alert" className="rounded-[var(--radius-card)] bg-danger-bg px-4 py-3 text-[15px] font-medium text-danger">
        We couldn&apos;t load the open plays. Please refresh the page.
      </p>
    );
  }

  const upcomingRows = upcoming.data ?? [];
  const rows = view === "past" ? (past?.data ?? []) : upcomingRows;
  const sessions: AdminSession[] = rows.map((s) => {
    const t = sessionTime(s.start_at, s.hours);
    const regs = [...s.registrations].sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at));
    return {
      id: s.id,
      day: t.day,
      startHour: t.startHour,
      endHour: t.endHour,
      level: s.level,
      note: s.note,
      fee: s.fee,
      maxPlayers: s.max_players,
      cancelled: s.status === "cancelled",
      taken: regs.filter((g) => holdsSpot(g.status, g.hold_expires_at, now)).length,
      players: regs
        .filter((g) => holdsSpot(g.status, g.hold_expires_at, now))
        .map((g) => ({ id: g.id, ref: g.ref_code, name: g.player_name, phone: g.contact_phone, fee: g.fee, status: g.status })),
      earlier: regs.filter((g) => !holdsSpot(g.status, g.hold_expires_at, now)).length,
    };
  });

  const counts = { upcoming: upcomingRows.length, past: pastCount.count ?? 0 };
  const pages = Math.max(1, Math.ceil(counts.past / PAST_PAGE));

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <OpenPlayAdmin
        key={`${view}-${page}`}
        view={view}
        counts={counts}
        sessions={sessions}
        today={manilaDay(now)}
        openHour={settings.open_hour}
        closeHour={settings.close_hour}
        defaultFee={feeRow.data!.open_play_fee}
      />
      {view === "past" && pages > 1 && (
        <nav aria-label="Pages" className="flex items-center justify-between gap-3">
          <PageLink href={page > 1 ? `/admin/open-play?view=past&page=${page - 1}` : null}>← Newer</PageLink>
          <span className="text-sm font-medium text-slate-500 tabular-nums">
            Page {page} of {pages}
          </span>
          <PageLink href={page < pages ? `/admin/open-play?view=past&page=${page + 1}` : null}>Older →</PageLink>
        </nav>
      )}
    </div>
  );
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

function OpenPlaySkeleton() {
  return (
    <div className="grid items-start gap-4 lg:grid-cols-2 3xl:grid-cols-3" aria-busy="true" aria-label="Loading open plays">
      <div className="col-span-full h-[52px] animate-pulse rounded-full bg-white/70 sm:w-[320px]" />
      {Array.from({ length: 2 }, (_, i) => (
        <div key={i} className="h-56 animate-pulse rounded-[var(--radius-card)] bg-white/70" />
      ))}
    </div>
  );
}
