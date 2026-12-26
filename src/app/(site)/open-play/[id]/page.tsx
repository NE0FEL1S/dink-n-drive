import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { ArrowLeft, CheckCircle2, Clock3, Hourglass, Info, Share2, Trophy, Wallet } from "lucide-react";
import { Highlight, Highlights, PageHeader } from "@/components/page-header";
import { ButtonLink } from "@/components/ui/button";
import { getProfile, isProfileComplete } from "@/lib/auth";
import { dayLabel, nowMs, rangeLabel } from "@/lib/booking-time";
import { initials, peso } from "@/lib/format";
import { payQrs, type PayQrs } from "@/lib/pay-qr";
import { LEVEL_LABELS } from "@/lib/open-play";
import { fetchOpenPlay, fetchOpenPlayPlayers, type PublicSession } from "@/lib/open-play-feed";
import { openPlayShare } from "@/lib/open-play-public";
import { NO_INDEX, pageMetadata } from "@/lib/site";
import { getPublicSettings } from "@/lib/settings";
import { LevelChip, SpotsMeter } from "../session-bits";
import { CancelSpotButton, JoinButton, PayNowButton } from "../join-sheet";
import { ShareButton } from "../share-button";
import { PageTransition } from "@/components/motion";

type Params = Promise<{ id: string }>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** A shared link previews as the session itself: day, hours, level, fee and spots. */
export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { id } = await params;
  const share = UUID.test(id) ? await openPlayShare(id) : null;
  if (!share) return { title: "Open play", robots: NO_INDEX };
  return pageMetadata({ ...share, path: `/open-play/${id}` });
}

/**
 * One open-play session (SPEC §13): the details, the viewer's way in (log in, complete the
 * profile, join) or their own spot, and who's going. Shareable, so a link to a session that's
 * over or cancelled still explains itself.
 */
export default function OpenPlaySessionPage({ params }: { params: Params }) {
  return (
    <PageTransition>
      <main className="mx-auto w-full max-w-xl px-4 pt-8 pb-12 min-[390px]:px-5 sm:pt-12 lg:max-w-7xl">
        <Suspense fallback={<SessionSkeleton />}>
          <SessionData params={params} />
        </Suspense>
      </main>
    </PageTransition>
  );
}

async function SessionData({ params }: { params: Params }) {
  await connection();
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const now = nowMs();
  const [session, players, profile, settings] = await Promise.all([fetchOpenPlay(id, now), fetchOpenPlayPlayers(id), getProfile(), getPublicSettings()]);
  if (session === null) notFound();
  if (session === "error") {
    return (
      <p role="alert" className="rounded-[var(--radius-card)] bg-danger-bg px-4 py-3 text-[15px] font-medium text-danger">
        We couldn&apos;t load this open play. Please refresh the page.
      </p>
    );
  }

  const viewer = !profile ? "guest" : isProfileComplete(profile) ? "member" : "incomplete";
  const title = `Open play · ${dayLabel(session.day)}, ${rangeLabel(session.startHour, session.endHour)}`;

  return (
    <div className="grid gap-6">
      <PageHeader
        eyebrow="Open play"
        title={dayLabel(session.day)}
        tagline={`${rangeLabel(session.startHour, session.endHour)} · ${LEVEL_LABELS[session.level]}`}
        highlights={
          <Highlights>
            <Highlight icon={Wallet} title={`${peso(session.fee)} per player`} hint="Pay by GCash or GoTyme" />
            <Highlight icon={Trophy} title={LEVEL_LABELS[session.level]} hint="Skill level for this session" />
            <Highlight icon={Share2} title="Bring a friend" hint="Share this page with them" />
          </Highlights>
        }
      >
        Doubles with whoever shows up, partners rotated through. Join below and see who&apos;s going.
      </PageHeader>

      {/* laptops: the session beside who's going */}
      <div className="grid gap-6 lg:grid-cols-2 lg:items-start">

      <section
        aria-label="Session"
        className="grid grid-cols-[minmax(0,1fr)] gap-4 rounded-[var(--radius-card)] border border-line bg-white p-4 shadow-[var(--shadow-soft)] min-[390px]:p-5"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="grid min-w-0 gap-0.5">
            <p className="text-[22px] leading-7 font-bold text-navy-900 tabular-nums">{rangeLabel(session.startHour, session.endHour)}</p>
            <p className="text-[15px] text-navy-700 tabular-nums">
              <b className="font-bold text-navy-900">{peso(session.fee)}</b> per player · pay by GCash or GoTyme
            </p>
          </div>
          <LevelChip level={session.level} />
        </div>
        {!session.cancelled && !session.over && <SpotsMeter session={session} />}
        {session.note && (
          <p className="rounded-[12px] bg-ice-50 px-4 py-3 text-[15px] leading-6 whitespace-pre-line [overflow-wrap:anywhere] text-navy-700">
            {session.note}
          </p>
        )}
        <JoinArea session={session} viewer={viewer} now={now} pay={{ qrs: payQrs(settings), holdMinutes: settings.hold_minutes }} />
        <div className="flex items-center justify-between gap-3 border-t border-line pt-3">
          <Link href="/open-play" className="-ml-3 inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-glacier-700 hover:bg-glacier-50">
            <ArrowLeft className="size-4" aria-hidden="true" /> All sessions
          </Link>
          <ShareButton title={title} />
        </div>
      </section>

      {!session.cancelled && (
        <section aria-labelledby="players-title" className="grid gap-3 rounded-[var(--radius-card)] border border-line bg-white p-4 shadow-[var(--shadow-soft)] min-[390px]:p-5">
          <div className="flex items-baseline justify-between gap-3">
            <h2 id="players-title" className="text-[17px] font-bold text-navy-900">
              Who&apos;s going
            </h2>
            <span className="text-sm font-semibold text-slate-500 tabular-nums">{players.length}</span>
          </div>
          {players.length === 0 ? (
            <p className="text-[15px] leading-6 text-navy-700">No confirmed players yet. {session.isOpen ? "Be the first!" : ""}</p>
          ) : (
            <ol className="grid grid-cols-[minmax(0,1fr)] gap-2 sm:grid-cols-2">
              {players.map((p, i) => (
                <li key={i} className="flex min-w-0 items-center gap-3 rounded-[12px] bg-ice-50 px-3 py-2">
                  <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-full bg-orange-50 text-xs font-bold text-orange-600">
                    {initials(p.name)}
                  </span>
                  <span className="min-w-0 truncate text-[15px] font-semibold text-navy-900">{p.name}</span>
                  {p.isMe && <span className="ml-auto shrink-0 rounded-full bg-success-bg px-2 py-0.5 text-xs font-bold text-success">You</span>}
                </li>
              ))}
            </ol>
          )}
          <p className="text-sm text-slate-500">Players show here once the owner confirms their payment. Only first names and initials are shown.</p>
        </section>
      )}
      </div>
    </div>
  );
}

/** What the viewer can do here: their own spot, a way in, or why joining is closed. */
function JoinArea({
  session: s,
  viewer,
  now,
  pay,
}: {
  session: PublicSession;
  viewer: "guest" | "incomplete" | "member";
  now: number;
  pay: { qrs: PayQrs; holdMinutes: number };
}) {
  const back = encodeURIComponent(`/open-play/${s.id}`);
  const summary = `${dayLabel(s.day)} · ${rangeLabel(s.startHour, s.endHour)} · ${LEVEL_LABELS[s.level]}`;
  const box = "flex items-start gap-3 rounded-[12px] px-4 py-3 text-[15px] leading-6";

  if (s.cancelled) {
    return (
      <p className={`${box} bg-neutral-bg text-neutral`}>
        <Info className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
        This open play was cancelled. Players who paid get a full refund by GCash.
      </p>
    );
  }
  if (s.over) {
    return (
      <p className={`${box} bg-neutral-bg text-neutral`}>
        <Info className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
        This open play is over.
      </p>
    );
  }

  if (s.mine?.status === "confirmed") {
    return (
      <p className={`${box} bg-success-bg text-success`}>
        <CheckCircle2 className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
        <span>
          <b className="font-bold">You&apos;re in!</b> See you on the court.
        </span>
      </p>
    );
  }
  if (s.mine?.status === "pending_review") {
    return (
      <p className={`${box} bg-info-bg text-info`}>
        <Hourglass className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
        <span>Your payment screenshot is with the owner. You&apos;ll be on the list once it&apos;s confirmed.</span>
      </p>
    );
  }
  if (s.mine?.status === "pending_payment" && s.mine.holdExpiresAt && Date.parse(s.mine.holdExpiresAt) > now) {
    return (
      <div className="grid gap-3">
        <p className={`${box} bg-warning-bg text-warning`}>
          <Clock3 className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
          <span>
            Your spot is held until <b className="font-bold">{manilaClock(s.mine.holdExpiresAt)}</b>. Pay by GCash or GoTyme and send the screenshot to keep it.
          </span>
        </p>
        <PayNowButton spot={{ id: s.mine.id, fee: s.fee, holdExpiresAt: s.mine.holdExpiresAt, serverNow: now }} summary={summary} {...pay} />
        <CancelSpotButton registrationId={s.mine.id} />
      </div>
    );
  }

  if (Date.parse(s.startAt) <= now) {
    return <p className={`${box} bg-neutral-bg text-neutral`}>Registration is closed: this session has started.</p>;
  }
  if (!s.isOpen) {
    return (
      <div className="grid gap-2">
        <span aria-disabled="true" className="flex min-h-14 items-center justify-center rounded-full bg-ice-100 text-[17px] font-bold text-slate-500">
          Full
        </span>
        <p className="text-center text-sm text-slate-500">Every spot is taken. Check back in case someone drops out.</p>
      </div>
    );
  }

  if (viewer === "guest") {
    return (
      <div className="grid gap-2">
        <ButtonLink href={`/login?next=${back}`} variant="cta" className="min-h-14 w-full text-[17px]">
          Log in to join
        </ButtonLink>
        <p className="text-center text-sm text-slate-500">Joining needs an account, so your name can show on the list.</p>
      </div>
    );
  }
  if (viewer === "incomplete") {
    return (
      <div className="grid gap-2">
        <ButtonLink href={`/profile?next=${back}`} variant="cta" className="min-h-14 w-full text-[17px]">
          Complete your profile to join
        </ButtonLink>
        <p className="text-center text-sm text-slate-500">Add your name and mobile number first.</p>
      </div>
    );
  }
  return (
    <div className="grid gap-2">
      <JoinButton openPlayId={s.id} fee={s.fee} summary={summary} {...pay} />
      <p className="text-center text-sm text-slate-500">Pay by GCash or GoTyme right after; your spot is held for {pay.holdMinutes} minutes.</p>
    </div>
  );
}

/** "6:42 PM" in Manila time. */
function manilaClock(iso: string): string {
  return new Date(iso).toLocaleTimeString("en-PH", { timeZone: "Asia/Manila", hour: "numeric", minute: "2-digit" });
}

function SessionSkeleton() {
  return (
    <div className="grid gap-6" aria-busy="true" aria-label="Loading open play">
      <div className="h-20 w-48 animate-pulse rounded-2xl bg-white/40 lg:h-[288px] lg:w-full lg:rounded-[28px] lg:bg-white/60" />
      <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
        <div className="h-72 animate-pulse rounded-[var(--radius-card)] bg-white/70 lg:h-[350px]" />
        <div className="h-40 animate-pulse rounded-[var(--radius-card)] bg-white/70 lg:h-[350px]" />
      </div>
    </div>
  );
}
