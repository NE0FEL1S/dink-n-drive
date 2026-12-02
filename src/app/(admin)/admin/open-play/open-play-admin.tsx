"use client";

import Link from "next/link";
import { useCallback, useId, useState, useTransition } from "react";
import { CalendarPlus, CheckCircle2, Phone, Users } from "lucide-react";
import { Button, buttonClass, Spinner } from "@/components/ui/button";
import { FormMessage } from "@/components/ui/field";
import { Sheet } from "@/components/ui/sheet";
import { StatusBadge } from "@/components/ui/status-badge";
import { Toast } from "@/components/ui/toast";
import { dayLabel, rangeLabel, timeLabel } from "@/lib/booking-time";
import { peso } from "@/lib/format";
import {
  LEVEL_LABELS,
  LEVELS,
  LIMIT_MAX,
  LIMIT_MIN,
  NOTE_MAX,
  spotsText,
  type OpenPlayLevel,
  type RegistrationStatus,
} from "@/lib/open-play";
import { toLocalPhMobile } from "@/lib/phone";
import { cancelOpenPlay, saveOpenPlay } from "./actions";

export type OpenPlayView = "upcoming" | "past";

export type AdminSession = {
  id: string;
  day: string;
  startHour: number;
  endHour: number;
  level: OpenPlayLevel;
  note: string | null;
  fee: number;
  maxPlayers: number | null;
  cancelled: boolean;
  /** Spots held right now (confirmed, waiting for review, unpaid with a live hold). */
  taken: number;
  /** The players holding those spots, in the order they joined. */
  players: { id: string; ref: string; name: string; phone: string; fee: number; status: RegistrationStatus }[];
  /** Sign-ups that no longer hold a spot (expired, cancelled, rejected). */
  earlier: number;
};

type Props = {
  view: OpenPlayView;
  counts: Record<OpenPlayView, number>;
  sessions: AdminSession[];
  today: string;
  openHour: number;
  closeHour: number;
  defaultFee: number;
};

const inputClass =
  "h-12 w-full min-w-0 rounded-[var(--radius-control)] border bg-white px-4 text-base text-navy-900 tabular-nums " +
  "outline-none transition-[border-color,box-shadow] duration-150 focus:border-orange-600 focus:ring-2 focus:ring-orange-500/40 " +
  "disabled:bg-ice-50 disabled:text-slate-500";
const selectArrow = `appearance-none bg-[url("data:image/svg+xml,%3Csvg%20xmlns='http://www.w3.org/2000/svg'%20width='20'%20height='20'%20fill='none'%20stroke='%231F3453'%20stroke-width='2'%20stroke-linecap='round'%20stroke-linejoin='round'%3E%3Cpath%20d='m5%208%205%205%205-5'/%3E%3C/svg%3E")] bg-[right_12px_center] bg-no-repeat pr-10`;

/**
 * Admin → Open Play: the Upcoming / Past switch, "New open play", and one card per session
 * with its players, Edit and Cancel. Saving or cancelling refreshes the page from the server.
 */
export function OpenPlayAdmin({ view, counts, sessions, today, openHour, closeHour, defaultFee }: Props) {
  const [editing, setEditing] = useState<AdminSession | "new" | null>(null);
  const [cancelling, setCancelling] = useState<AdminSession | null>(null);
  const [toast, setToast] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const dismiss = useCallback(() => setToast(null), []);

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      {toast && (
        <Toast tone={toast.tone} onDismiss={dismiss}>
          {toast.text}
        </Toast>
      )}

      <div className="grid gap-3 sm:flex sm:items-center sm:justify-between">
        <nav aria-label="Open plays" className="grid grid-cols-2 gap-1 rounded-full bg-white p-1 shadow-[var(--shadow-soft)] sm:w-fit sm:min-w-[320px]">
          {(["upcoming", "past"] as const).map((key) => {
            const active = key === view;
            return (
              <Link
                key={key}
                href={key === "upcoming" ? "/admin/open-play" : "/admin/open-play?view=past"}
                aria-current={active ? "page" : undefined}
                className={
                  "flex min-h-11 touch-manipulation items-center justify-center gap-1.5 rounded-full px-2 text-[15px] font-semibold whitespace-nowrap transition-colors duration-150 " +
                  (active ? "bg-navy-900 text-white" : "text-slate-500 hover:bg-ice-50 active:bg-ice-100")
                }
              >
                {key === "upcoming" ? "Upcoming" : "Past"}
                <span className="tabular-nums">({counts[key]})</span>
              </Link>
            );
          })}
        </nav>
        <Button variant="primary" className="w-full sm:w-auto" onClick={() => setEditing("new")}>
          <CalendarPlus className="size-5" aria-hidden="true" />
          New open play
        </Button>
      </div>

      {sessions.length === 0 ? (
        <div className="flex items-start gap-4 rounded-[var(--radius-card)] border border-line bg-white p-5 shadow-[var(--shadow-soft)]">
          <span className="grid size-11 shrink-0 place-items-center rounded-full bg-orange-50">
            <Users className="size-5 text-orange-600" aria-hidden="true" />
          </span>
          <div className="grid gap-1">
            <h2 className="text-[17px] leading-6 font-semibold text-navy-900">
              {view === "upcoming" ? "No open plays coming up." : "No past open plays yet."}
            </h2>
            <p className="text-[15px] leading-6 text-navy-700">
              {view === "upcoming"
                ? "Post one, and players can join and pay from the Open play page."
                : "Sessions show up here once they're over or cancelled."}
            </p>
          </div>
        </div>
      ) : (
        <ul className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 lg:grid-cols-2 3xl:grid-cols-3">
          {sessions.map((s) => (
            <li key={s.id}>
              <SessionCard session={s} past={view === "past"} onEdit={() => setEditing(s)} onCancel={() => setCancelling(s)} />
            </li>
          ))}
        </ul>
      )}

      <Sheet open={editing !== null} title={editing === "new" ? "New open play" : "Edit open play"} onClose={() => setEditing(null)}>
        {editing !== null && (
          <SessionForm
            key={editing === "new" ? "new" : editing.id}
            session={editing === "new" ? null : editing}
            today={today}
            openHour={openHour}
            closeHour={closeHour}
            defaultFee={defaultFee}
            onDone={(text) => {
              setEditing(null);
              setToast({ tone: "success", text });
            }}
            onBack={() => setEditing(null)}
          />
        )}
      </Sheet>

      <CancelSheet session={cancelling} onClose={() => setCancelling(null)} />
    </div>
  );
}

function LevelChip({ level }: { level: OpenPlayLevel }) {
  return (
    <span className="inline-flex h-7 shrink-0 items-center rounded-full bg-glacier-50 px-3 text-xs font-semibold whitespace-nowrap text-glacier-700">
      {LEVEL_LABELS[level]}
    </span>
  );
}

function SpotsBar({ taken, max }: { taken: number; max: number }) {
  const pct = Math.min(100, Math.round((taken / max) * 100));
  return (
    <span className="block h-2 overflow-hidden rounded-full bg-ice-100" aria-hidden="true">
      <span className={`block h-full rounded-full ${taken >= max ? "bg-success" : "bg-orange-500"}`} style={{ width: `${pct}%` }} />
    </span>
  );
}

function SessionCard({ session: s, past, onEdit, onCancel }: { session: AdminSession; past: boolean; onEdit: () => void; onCancel: () => void }) {
  const confirmed = s.players.filter((p) => p.status === "confirmed").length;
  const reviewing = s.players.filter((p) => p.status === "pending_review").length;
  return (
    <article
      aria-label={`Open play ${dayLabel(s.day)}, ${rangeLabel(s.startHour, s.endHour)}`}
      className="grid grid-cols-[minmax(0,1fr)] content-start gap-4 rounded-[var(--radius-card)] border border-line bg-white p-4 shadow-[var(--shadow-soft)] min-[390px]:p-5"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="grid min-w-0 gap-0.5">
          <p className="text-sm font-semibold text-slate-500">{dayLabel(s.day)}</p>
          <p className="text-[20px] leading-7 font-bold text-navy-900 tabular-nums">{rangeLabel(s.startHour, s.endHour)}</p>
        </div>
        {s.cancelled ? (
          <span className="inline-flex h-7 shrink-0 items-center rounded-full bg-neutral-bg px-3 text-xs font-semibold text-neutral">Cancelled</span>
        ) : (
          <LevelChip level={s.level} />
        )}
      </div>

      <div className="grid gap-2 rounded-[12px] bg-ice-50 px-4 py-3">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <p className="text-[15px] font-semibold text-navy-900 tabular-nums">{spotsText(s.taken, s.maxPlayers)}</p>
          <p className="text-sm text-navy-700 tabular-nums">
            <b className="font-semibold text-navy-900">{peso(s.fee)}</b> per player
          </p>
        </div>
        {s.maxPlayers !== null && <SpotsBar taken={s.taken} max={s.maxPlayers} />}
        {(reviewing > 0 || s.taken > 0) && (
          <p className="text-sm text-slate-500">
            {confirmed} confirmed
            {reviewing > 0 && (
              <>
                {" · "}
                <Link href="/admin/payments" className="font-semibold text-glacier-700 hover:underline">
                  {reviewing} to review
                </Link>
              </>
            )}
            {s.taken - confirmed - reviewing > 0 && ` · ${s.taken - confirmed - reviewing} paying now`}
          </p>
        )}
      </div>

      {s.note && <p className="text-[15px] leading-6 [overflow-wrap:anywhere] text-navy-700">{s.note}</p>}

      {s.players.length > 0 && (
        <details className="group" open={s.players.length <= 6}>
          <summary className="-ml-3 inline-flex min-h-11 cursor-pointer list-none items-center rounded-full px-3 text-sm font-semibold text-glacier-700 hover:bg-glacier-50 [&::-webkit-details-marker]:hidden">
            <span className="group-open:hidden">Show players ({s.players.length})</span>
            <span className="hidden group-open:inline">Players ({s.players.length})</span>
          </summary>
          <ol className="mt-1 grid divide-y divide-line rounded-[12px] border border-line">
            {s.players.map((p, i) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-3 py-2">
                <span className="grid min-w-0 gap-0.5">
                  <span className="truncate text-[15px] font-semibold text-navy-900">
                    <span className="mr-1.5 text-slate-500 tabular-nums">{i + 1}.</span>
                    {p.name}
                  </span>
                  <a href={`tel:${p.phone}`} className="flex w-fit items-center gap-1.5 text-sm font-semibold text-glacier-700 tabular-nums hover:underline">
                    <Phone className="size-3.5" aria-hidden="true" />
                    {toLocalPhMobile(p.phone)}
                  </a>
                </span>
                <StatusBadge status={p.status} />
              </li>
            ))}
          </ol>
        </details>
      )}
      {s.earlier > 0 && (
        <p className="-mt-2 text-sm text-slate-500">
          {s.earlier === 1 ? "1 earlier sign-up" : `${s.earlier} earlier sign-ups`} (expired, cancelled or rejected) not shown.
        </p>
      )}

      {!past && !s.cancelled && (
        <div className="grid grid-cols-2 gap-3 border-t border-line pt-3 sm:flex sm:justify-end">
          <button
            type="button"
            onClick={onCancel}
            className={buttonClass("secondary", "min-h-11 px-4 text-[15px] border-danger/30! text-danger! hover:bg-danger-bg! active:bg-danger-bg!")}
          >
            Cancel session
          </button>
          <Button variant="secondary" className="min-h-11 px-5 text-[15px]" onClick={onEdit}>
            Edit
          </Button>
        </div>
      )}
    </article>
  );
}

/* ---------------------------------------------------------------------------------------------- */
/* New / Edit                                                                                      */
/* ---------------------------------------------------------------------------------------------- */

type FieldKey = "day" | "hours" | "fee" | "maxPlayers" | "note";

function SessionForm({
  session,
  today,
  openHour,
  closeHour,
  defaultFee,
  onDone,
  onBack,
}: {
  session: AdminSession | null;
  today: string;
  openHour: number;
  closeHour: number;
  defaultFee: number;
  onDone: (toast: string) => void;
  onBack: () => void;
}) {
  const id = useId();
  const editing = session !== null;
  const locked = editing && session.taken > 0; // date/time can't move once people joined
  const firstStart = Math.min(Math.max(18, openHour), closeHour - 2 >= openHour ? closeHour - 2 : openHour);
  const [day, setDay] = useState(session?.day ?? today);
  const [startHour, setStartHour] = useState(session?.startHour ?? firstStart);
  const [endHour, setEndHour] = useState(session?.endHour ?? Math.min(firstStart + 2, closeHour));
  const [level, setLevel] = useState<OpenPlayLevel>(session?.level ?? "all");
  const [fee, setFee] = useState(String(session?.fee ?? defaultFee));
  const [limited, setLimited] = useState(session ? session.maxPlayers !== null : false);
  const [maxPlayers, setMaxPlayers] = useState(String(session?.maxPlayers ?? 12));
  const [note, setNote] = useState(session?.note ?? "");
  const [pending, start] = useTransition();
  const [error, setError] = useState<{ text: string; field?: FieldKey } | null>(null);

  const starts = Array.from({ length: closeHour - openHour }, (_, i) => openHour + i);
  const ends = Array.from({ length: closeHour - startHour }, (_, i) => startHour + 1 + i);
  const minLimit = Math.max(LIMIT_MIN, session?.taken ?? 0);
  const fieldError = (f: FieldKey) => (error?.field === f ? error.text : null);

  return (
    <form
      className="grid gap-5"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        start(async () => {
          const r = await saveOpenPlay({
            id: session?.id,
            day,
            startHour,
            endHour,
            level,
            fee: /^\d+$/.test(fee.trim()) ? Number(fee) : -1,
            limited,
            maxPlayers: limited ? (/^\d+$/.test(maxPlayers.trim()) ? Number(maxPlayers) : 0) : null,
            note,
          });
          if (r.ok) return onDone(editing ? "Changes saved." : `Open play posted for ${dayLabel(day)}, ${rangeLabel(startHour, endHour)}.`);
          setError({ text: r.error, field: r.field });
        });
      }}
    >
      {locked && (
        <FormMessage tone="info">
          {session.taken === 1 ? "1 player has" : `${session.taken} players have`} joined, so the date and time can&apos;t change. To move it,
          cancel this open play (paid players get a full refund) and post a new one.
        </FormMessage>
      )}

      <div className="grid gap-3">
        <div className="grid gap-1.5">
          <label htmlFor={`${id}-day`} className="text-sm font-semibold text-navy-900">
            Day
          </label>
          <input
            id={`${id}-day`}
            type="date"
            min={today}
            value={day}
            disabled={locked}
            onChange={(e) => setDay(e.target.value)}
            className={`${inputClass} ${fieldError("day") ? "border-danger" : "border-line"}`}
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="grid gap-1.5">
            <label htmlFor={`${id}-start`} className="text-sm font-semibold text-navy-900">
              Starts
            </label>
            <select
              id={`${id}-start`}
              value={startHour}
              disabled={locked}
              onChange={(e) => {
                const h = Number(e.target.value);
                setStartHour(h);
                if (endHour <= h) setEndHour(Math.min(h + 2, closeHour));
              }}
              className={`${inputClass} ${selectArrow} ${fieldError("hours") ? "border-danger" : "border-line"}`}
            >
              {starts.map((h) => (
                <option key={h} value={h}>
                  {timeLabel(h)}
                </option>
              ))}
            </select>
          </div>
          <div className="grid gap-1.5">
            <label htmlFor={`${id}-end`} className="text-sm font-semibold text-navy-900">
              Ends
            </label>
            <select
              id={`${id}-end`}
              value={endHour}
              disabled={locked}
              onChange={(e) => setEndHour(Number(e.target.value))}
              className={`${inputClass} ${selectArrow} ${fieldError("hours") ? "border-danger" : "border-line"}`}
            >
              {ends.map((h) => (
                <option key={h} value={h}>
                  {h === 24 ? "12:00 AM (midnight)" : timeLabel(h)}
                </option>
              ))}
            </select>
          </div>
        </div>
        {fieldError("hours") ? (
          <p className="text-sm font-medium text-danger">{fieldError("hours")}</p>
        ) : (
          !locked && <p className="text-sm text-slate-500">The court is reserved for these hours, so nobody can book them.</p>
        )}
      </div>

      <fieldset className="grid gap-1.5">
        <legend className="mb-1.5 text-sm font-semibold text-navy-900">Skill level</legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {LEVELS.map((l) => {
            const on = level === l.key;
            return (
              <label
                key={l.key}
                className={
                  "flex min-h-11 cursor-pointer touch-manipulation items-center justify-center rounded-full border px-3 text-sm font-semibold transition-colors duration-150 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-orange-500/60 " +
                  (on ? "border-navy-900 bg-navy-900 text-white" : "border-line bg-white text-navy-900 hover:bg-ice-50")
                }
              >
                <input type="radio" name="level" value={l.key} checked={on} onChange={() => setLevel(l.key)} className="sr-only" />
                {l.label}
              </label>
            );
          })}
        </div>
      </fieldset>

      <div className="grid gap-1.5">
        <label htmlFor={`${id}-fee`} className="text-sm font-semibold text-navy-900">
          Fee per player
        </label>
        <span className="relative">
          <span className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 font-semibold text-slate-500" aria-hidden="true">
            ₱
          </span>
          <input
            id={`${id}-fee`}
            inputMode="numeric"
            enterKeyHint="next"
            autoComplete="off"
            value={fee}
            onChange={(e) => setFee(e.target.value)}
            aria-invalid={fieldError("fee") ? true : undefined}
            className={`${inputClass} pl-9 ${fieldError("fee") ? "border-danger" : "border-line"}`}
          />
        </span>
        {fieldError("fee") ? (
          <p className="text-sm font-medium text-danger">{fieldError("fee")}</p>
        ) : (
          <p className="text-sm text-slate-500">{editing ? "Players who already joined keep the fee they joined with." : "Paid by GCash when they join."}</p>
        )}
      </div>

      <fieldset className="grid gap-2">
        <legend className="mb-1.5 text-sm font-semibold text-navy-900">Player limit</legend>
        <div className="grid grid-cols-2 gap-1 rounded-full bg-ice-50 p-1">
          {[
            { on: false, label: "No limit" },
            { on: true, label: "Limit spots" },
          ].map((o) => {
            const active = limited === o.on;
            return (
              <label
                key={o.label}
                className={
                  "flex min-h-11 cursor-pointer touch-manipulation items-center justify-center rounded-full px-3 text-[15px] font-semibold transition-colors duration-150 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-orange-500/60 " +
                  (active ? "bg-navy-900 text-white" : "text-slate-500 hover:bg-white")
                }
              >
                <input type="radio" name="limited" checked={active} onChange={() => setLimited(o.on)} className="sr-only" />
                {o.label}
              </label>
            );
          })}
        </div>
        {limited ? (
          <div className="grid gap-1.5">
            <label htmlFor={`${id}-max`} className="text-sm font-semibold text-navy-900">
              Spots
            </label>
            <span className="relative block max-w-48">
              <input
                id={`${id}-max`}
                inputMode="numeric"
                enterKeyHint="next"
                autoComplete="off"
                value={maxPlayers}
                onChange={(e) => setMaxPlayers(e.target.value)}
                aria-invalid={fieldError("maxPlayers") ? true : undefined}
                className={`${inputClass} pr-20 ${fieldError("maxPlayers") ? "border-danger" : "border-line"}`}
              />
              <span className="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2 text-sm text-slate-500" aria-hidden="true">
                players
              </span>
            </span>
            {fieldError("maxPlayers") ? (
              <p className="text-sm font-medium text-danger">{fieldError("maxPlayers")}</p>
            ) : (
              <p className="text-sm text-slate-500">
                {minLimit > LIMIT_MIN
                  ? `At least ${minLimit}: that many players already hold a spot.`
                  : `${LIMIT_MIN} to ${LIMIT_MAX}. It shows "Full" when every spot is taken.`}
              </p>
            )}
          </div>
        ) : (
          <p className="text-sm text-slate-500">Anyone can join; the page shows how many players are going.</p>
        )}
      </fieldset>

      <div className="grid gap-1.5">
        <label htmlFor={`${id}-note`} className="text-sm font-semibold text-navy-900">
          Note <span className="font-normal text-slate-500">(optional)</span>
        </label>
        <textarea
          id={`${id}-note`}
          rows={3}
          maxLength={NOTE_MAX}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Round robin, bring your own paddle, …"
          className={`min-h-24 w-full rounded-[var(--radius-control)] border bg-white px-4 py-3 text-base text-navy-900 outline-none placeholder:text-slate-300 focus:border-orange-600 focus:ring-2 focus:ring-orange-500/40 ${fieldError("note") ? "border-danger" : "border-line"}`}
        />
        <p className="text-right text-xs text-slate-500 tabular-nums">
          {note.length}/{NOTE_MAX}
        </p>
      </div>

      {error && !error.field && <FormMessage tone="error">{error.text}</FormMessage>}

      <div className="grid gap-3">
        <button type="submit" disabled={pending} aria-busy={pending || undefined} className={buttonClass("primary", "relative w-full")}>
          <span className={pending ? "invisible" : undefined}>{editing ? "Save changes" : "Post open play"}</span>
          {pending && (
            <span className="absolute inset-0 grid place-items-center">
              <Spinner />
            </span>
          )}
        </button>
        <Button variant="ghost" className="w-full" onClick={onBack} disabled={pending}>
          {editing ? "Keep as it was" : "Cancel"}
        </Button>
      </div>
    </form>
  );
}

/* ---------------------------------------------------------------------------------------------- */
/* Cancel                                                                                          */
/* ---------------------------------------------------------------------------------------------- */

function CancelSheet({ session, onClose }: { session: AdminSession | null; onClose: () => void }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ refunds: number; total: number } | null>(null);
  const paid = session?.players.filter((p) => p.status === "confirmed" || p.status === "pending_review") ?? [];
  const unpaid = (session?.players.length ?? 0) - paid.length;
  const paidTotal = paid.reduce((sum, p) => sum + p.fee, 0);

  const close = () => {
    setError(null);
    setDone(null);
    onClose();
  };

  return (
    <Sheet open={session !== null} title={done ? "Open play cancelled" : "Cancel this open play?"} onClose={close}>
      {session &&
        (done ? (
          <div className="grid gap-4">
            <p className="flex items-start gap-3 text-[15px] leading-6 text-navy-700">
              <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-success" aria-hidden="true" />
              <span>
                The court is open for bookings again, and players see the session as cancelled.
                {done.refunds > 0 && (
                  <>
                    {" "}
                    Send <b className="tabular-nums">{peso(done.total)}</b> back by GCash to {done.refunds === 1 ? "1 player" : `${done.refunds} players`}, then
                    mark each one refunded in Refunds.
                  </>
                )}
              </span>
            </p>
            <div className="grid gap-3">
              {done.refunds > 0 && (
                <Link href="/admin/refunds?view=send" onClick={close} className={buttonClass("primary", "w-full")}>
                  Go to Refunds
                </Link>
              )}
              <Button variant={done.refunds > 0 ? "ghost" : "primary"} className="w-full" onClick={close}>
                Done
              </Button>
            </div>
          </div>
        ) : (
          <div className="grid gap-4">
            <p className="text-[15px] leading-6 text-navy-700">
              <b className="font-semibold text-navy-900">{dayLabel(session.day)}</b> · {rangeLabel(session.startHour, session.endHour)} · {LEVEL_LABELS[session.level]}
            </p>
            <ul className="grid gap-2 rounded-[12px] bg-ice-50 px-4 py-3 text-[15px] leading-6 text-navy-700">
              <li>The court opens up for bookings again.</li>
              {paid.length > 0 && (
                <li>
                  {paid.length === 1 ? "1 paid player gets" : `${paid.length} paid players get`} a <b className="font-semibold text-navy-900">full refund</b> (
                  <span className="tabular-nums">{peso(paidTotal)}</span> in all). You send it by GCash from Refunds.
                </li>
              )}
              {unpaid > 0 && <li>{unpaid === 1 ? "1 player who hasn't paid yet is" : `${unpaid} players who haven't paid yet are`} removed.</li>}
              {session.players.length === 0 && <li>Nobody has joined yet.</li>}
            </ul>
            {error && <FormMessage tone="error">{error}</FormMessage>}
            <div className="grid gap-3">
              <button
                type="button"
                disabled={pending}
                aria-busy={pending || undefined}
                onClick={() =>
                  start(async () => {
                    const r = await cancelOpenPlay(session.id);
                    if (r.ok) setDone({ refunds: r.refunds, total: paidTotal });
                    else setError(r.error);
                  })
                }
                className={buttonClass("secondary", "relative w-full border-danger/30! text-danger! hover:bg-danger-bg! active:bg-danger-bg!")}
              >
                <span className={pending ? "invisible" : undefined}>{paid.length > 0 ? "Cancel and refund everyone" : "Cancel open play"}</span>
                {pending && (
                  <span className="absolute inset-0 grid place-items-center">
                    <Spinner />
                  </span>
                )}
              </button>
              <Button variant="ghost" className="w-full" onClick={close} disabled={pending}>
                Keep it
              </Button>
            </div>
          </div>
        ))}
    </Sheet>
  );
}
