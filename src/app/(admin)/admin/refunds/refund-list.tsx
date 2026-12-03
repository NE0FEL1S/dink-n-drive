"use client";

import Form from "next/form";
import Link from "next/link";
import { useCallback, useEffect, useId, useState, useTransition, type ReactNode } from "react";
import { Check, CheckCircle2, Copy, ImageIcon, ImageOff, ImageUp, Phone, Search } from "lucide-react";
import { Button, buttonClass, Spinner } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { FormMessage } from "@/components/ui/field";
import { ImageViewer } from "@/components/ui/image-viewer";
import { Sheet } from "@/components/ui/sheet";
import { Toast } from "@/components/ui/toast";
import { dayLabel, rangeLabel } from "@/lib/booking-time";
import { peso } from "@/lib/format";
import { createClient } from "@/lib/supabase/client";
import type { Database } from "@/types/database";
import { approveCancellation, completeRefund, declineCancellation, startRefundUpload } from "./actions";

export type RefundView = "requests" | "send" | "done";

export type RefundItem = {
  /** A booking's refund, or an open-play registration's (Phase 8: the owner cancelled the session). */
  kind: "booking" | "open_play";
  id: string;
  ref: string;
  day: string;
  startHour: number;
  endHour: number;
  hours: number;
  paddles: boolean;
  total: number;
  name: string;
  email: string;
  /** 09XXXXXXXXX */
  phone: string;
  isGuest: boolean;
  /** Who cancelled, once the booking is cancelled. */
  cancelledBy: Database["public"]["Enums"]["booking_actor"] | null;
  /** False while the booking's payment still waits in Payments (the request can't be approved yet). */
  paymentChecked: boolean;
  status: Database["public"]["Enums"]["refund_status"];
  fee: number;
  refund: number;
  gcashName: string;
  /** 09XXXXXXXXX, empty once the refund is completed or declined (erased). */
  gcashNumber: string;
  requested: string;
  decided: string | null;
  completed: string | null;
  declineReason: string | null;
  /** Object path in refund-proofs (signed into proofUrl for the cards on screen). */
  proofPath: string | null;
  /** Signed link to the refund screenshot in the private refund-proofs bucket. */
  proofUrl: string | null;
  /** Open play only: "Intermediate". */
  levelLabel?: string;
};

const dangerButton = "border-danger/30! text-danger! hover:bg-danger-bg! active:bg-danger-bg!";
const articleClass = "grid gap-4 rounded-[var(--radius-card)] border border-line bg-white p-4 shadow-[var(--shadow-soft)] min-[390px]:p-5";

/**
 * The three Refunds lists (DESIGN §5 "Admin"): Requests (with the latest declined ones under
 * them), To refund, and Refunded. Cards on phones and smaller laptops, tables from 1280 px; the
 * refund screenshot opens in the image viewer, and a To refund row opens its send form in a sheet. Every action refreshes the page from the server, so the
 * lists and the Refunds badge always match the database.
 */
export function RefundList({ view, items, declined, searched }: { view: RefundView; items: RefundItem[]; declined: RefundItem[]; searched: boolean }) {
  const [notice, setNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  // hidden per view ("requests:<id>"): a refund hidden after "Approve" shows again under To refund
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const [approving, setApproving] = useState<RefundItem | null>(null);
  const [declining, setDeclining] = useState<RefundItem | null>(null);
  const [viewing, setViewing] = useState<RefundItem | null>(null);
  const [sending, setSending] = useState<RefundItem | null>(null);
  const shown = items.filter((i) => !hidden.has(`${view}:${i.id}`));

  const hide = (id: string) => setHidden((h) => new Set(h).add(`${view}:${id}`));
  const dismiss = useCallback(() => setNotice(null), []);
  const fail = (item: RefundItem, text: string, stale?: boolean) => {
    if (stale) hide(item.id);
    setNotice({ tone: "error", text });
  };

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      {notice && (
        <Toast key={notice.text} tone={notice.tone} onDismiss={dismiss}>
          {notice.text}
        </Toast>
      )}

      {shown.length === 0 ? (
        <EmptyState view={view} searched={searched} />
      ) : (
        <>
          {/* phones and smaller laptops: cards */}
          <ul className={`grid grid-cols-[minmax(0,1fr)] items-start gap-4 xl:hidden ${view === "done" ? "lg:grid-cols-2" : ""}`}>
            {shown.map((item) => (
              <li key={item.id} className="@container">
                {view === "requests" ? (
                  <RequestCard item={item} onApprove={() => setApproving(item)} onDecline={() => setDeclining(item)} />
                ) : view === "send" ? (
                  <SendCard
                    item={item}
                    onDone={() => {
                      hide(item.id);
                      setNotice({ tone: "success", text: `${item.ref} marked refunded. The customer can see the screenshot in My bookings.` });
                    }}
                    onError={(text, stale) => fail(item, text, stale)}
                  />
                ) : (
                  <DoneCard item={item} onView={() => setViewing(item)} />
                )}
              </li>
            ))}
          </ul>
          {/* from 1280 px: a table */}
          {view === "requests" ? (
            <RequestsTable items={shown} onApprove={setApproving} onDecline={setDeclining} />
          ) : view === "send" ? (
            <SendTable items={shown} onSend={setSending} />
          ) : (
            <DoneTable items={shown} onView={setViewing} />
          )}
        </>
      )}

      {view === "requests" && declined.length > 0 && (
        <section aria-labelledby="declined-title" className="mt-2 grid gap-3">
          <h2 id="declined-title" className="px-1 text-[17px] font-bold text-navy-900">
            Declined requests <span className="text-sm font-semibold text-slate-500">(latest {declined.length})</span>
          </h2>
          <ul className="grid grid-cols-[minmax(0,1fr)] items-start gap-3 lg:grid-cols-2 xl:hidden">
            {declined.map((item) => (
              <li key={item.id}>
                <DeclinedCard item={item} />
              </li>
            ))}
          </ul>
          <DeclinedTable items={declined} />
        </section>
      )}

      <ImageViewer
        src={viewing?.proofUrl ?? null}
        alt={viewing ? `GCash refund screenshot for ${viewing.ref}` : ""}
        title={viewing ? `Refund · ${viewing.ref}` : "Refund"}
        onClose={() => setViewing(null)}
        aside={viewing && <RefundDetails item={viewing} />}
      />

      <Sheet open={sending !== null} title={`Send the refund for ${sending?.ref ?? ""}`} onClose={() => setSending(null)}>
        {sending && (
          <div className="@container">
            <SendCard
              item={sending}
              onDone={() => {
                hide(sending.id);
                setNotice({ tone: "success", text: `${sending.ref} marked refunded. The customer can see the screenshot in My bookings.` });
                setSending(null);
              }}
              onError={(text, stale) => {
                fail(sending, text, stale);
                setSending(null);
              }}
            />
          </div>
        )}
      </Sheet>

      <Sheet open={approving !== null} title={`Approve cancelling ${approving?.ref ?? ""}?`} onClose={() => setApproving(null)}>
        {approving && (
          <ApproveForm
            item={approving}
            onDone={() => {
              hide(approving.id);
              setNotice({
                tone: "success",
                text:
                  approving.refund > 0
                    ? `${approving.ref} cancelled. Send ${peso(approving.refund)} to ${approving.gcashName}'s GCash, then mark it refunded in To send.`
                    : `${approving.ref} cancelled. Nothing to refund, so it's done.`,
              });
              setApproving(null);
            }}
            onError={(text, stale) => {
              fail(approving, text, stale);
              setApproving(null);
            }}
            onBack={() => setApproving(null)}
          />
        )}
      </Sheet>

      <Sheet open={declining !== null} title={`Decline ${declining?.ref ?? ""}?`} onClose={() => setDeclining(null)}>
        {declining && (
          <DeclineForm
            item={declining}
            onDone={() => {
              hide(declining.id);
              setNotice({ tone: "success", text: `${declining.ref} request declined. The booking stays, and the customer sees your reason.` });
              setDeclining(null);
            }}
            onStale={(text) => {
              fail(declining, text, true);
              setDeclining(null);
            }}
            onBack={() => setDeclining(null)}
          />
        )}
      </Sheet>
    </div>
  );
}

function EmptyState({ view, searched }: { view: RefundView; searched: boolean }) {
  const text = {
    requests: ["No cancellation requests", "When a customer asks to cancel a paid booking, it shows up here."],
    send: ["Nothing to refund", "Refunds you approve (or from bookings and open plays you cancel) show up here until you send them."],
    done: searched
      ? ["No refunds match your search", "Try a name, a mobile number like 0917…, or a reference like DND-7K3Q9."]
      : ["No refunds sent yet", "Each refund you send shows up here with its GCash screenshot."],
  }[view];
  return (
    <Card className="flex items-start gap-4">
      <span className="grid size-11 shrink-0 place-items-center rounded-full bg-success-bg">
        <CheckCircle2 className="size-5 text-success" aria-hidden="true" />
      </span>
      <div className="grid gap-1">
        <h2 className="text-[17px] leading-6 font-semibold text-navy-900">{text[0]}</h2>
        <p className="text-[15px] leading-6 text-navy-700">{text[1]}</p>
      </div>
    </Card>
  );
}

/* ---------------------------------------------------------------------------------------------- */
/* pieces shared by the cards                                                                       */
/* ---------------------------------------------------------------------------------------------- */

function BookingLines({ item, aside }: { item: RefundItem; aside?: ReactNode }) {
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <p className="text-[15px] font-bold tracking-[0.02em] text-navy-900">{item.ref}</p>
        {aside}
      </div>
      <div className="grid gap-0.5">
        <p className="text-sm font-semibold text-slate-500">
          {item.kind === "open_play" && <span className="text-orange-600">Open play · </span>}
          {dayLabel(item.day)}
        </p>
        <p className="text-[20px] leading-7 font-bold text-navy-900">{rangeLabel(item.startHour, item.endHour)}</p>
        <p className="text-sm text-slate-500">
          {item.kind === "open_play" ? (
            <>{item.levelLabel} · registration fee</>
          ) : (
            <>
              {item.hours} {item.hours === 1 ? "hour" : "hours"}
              {item.paddles ? " · paddles rented" : ""}
            </>
          )}
        </p>
      </div>
    </>
  );
}

function Customer({ item }: { item: RefundItem }) {
  return (
    <div className="grid gap-1">
      <p className="flex flex-wrap items-center gap-2 text-[15px] font-semibold text-navy-900">
        {item.name}
        <span className="inline-flex h-6 items-center rounded-full bg-neutral-bg px-2.5 text-xs font-semibold text-neutral">
          {item.kind === "open_play" ? "Player" : item.isGuest ? "Guest" : "Account"}
        </span>
      </p>
      {item.phone && (
        <a
          href={`tel:${item.phone}`}
          className="flex min-h-11 w-fit items-center gap-2 text-[15px] font-semibold text-glacier-700 tabular-nums hover:underline"
        >
          <Phone className="size-4" aria-hidden="true" />
          {item.phone}
        </a>
      )}
      {item.email && <p className="truncate text-sm text-slate-500">{item.email}</p>}
    </div>
  );
}

function MoneyRow({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={"flex justify-between gap-3 " + (strong ? "border-t border-line pt-1.5 font-semibold text-navy-900" : "")}>
      <dt className={strong ? "" : "text-slate-500"}>{label}</dt>
      <dd className="tabular-nums text-navy-900">{value}</dd>
    </div>
  );
}

/* ---------------------------------------------------------------------------------------------- */
/* Requests                                                                                         */
/* ---------------------------------------------------------------------------------------------- */

function RequestCard({ item, onApprove, onDecline }: { item: RefundItem; onApprove: () => void; onDecline: () => void }) {
  return (
    <article aria-label={`Request ${item.ref}`} className={`${articleClass} @2xl:grid-cols-2 @2xl:gap-x-6`}>
      <div className="grid content-start gap-4">
        <BookingLines item={item} aside={<p className="text-sm text-slate-500">Asked {item.requested}</p>} />
        <Customer item={item} />
      </div>

      <div className="grid content-start gap-4">
        <dl className="grid gap-1.5 rounded-[var(--radius-control)] bg-ice-50 px-4 py-3 text-[15px]">
          <MoneyRow label="Paid" value={peso(item.total)} />
          <MoneyRow label="Cancellation fee (kept)" value={peso(item.fee)} />
          <MoneyRow label="Refund if approved" value={peso(item.refund)} strong />
        </dl>
        <div className="grid gap-0.5">
          <p className="text-sm font-semibold text-slate-500">Refund to GCash</p>
          <p className="text-[15px] font-semibold text-navy-900">{item.gcashName}</p>
          <p className="text-[15px] text-navy-900 tabular-nums">{item.gcashNumber}</p>
        </div>

        {!item.paymentChecked && (
          <p className="rounded-[var(--radius-control)] bg-warning-bg px-3 py-2 text-sm text-warning">
            <b>Payment not checked yet.</b> Approve or reject its GCash receipt in{" "}
            <Link href="/admin/payments" className="font-semibold underline underline-offset-2">
              Payments
            </Link>{" "}
            first.
          </p>
        )}

        <div className="grid grid-cols-2 gap-3 @2xl:mt-auto">
          <Button variant="secondary" className={dangerButton} onClick={onDecline}>
            Decline
          </Button>
          <Button onClick={onApprove} disabled={!item.paymentChecked}>
            Approve
          </Button>
        </div>
      </div>
    </article>
  );
}

function ApproveForm(props: { item: RefundItem; onDone: () => void; onError: (text: string, stale?: boolean) => void; onBack: () => void }) {
  const { item } = props;
  const [pending, start] = useTransition();
  return (
    <div className="grid gap-4">
      <p className="text-[15px] leading-6 text-navy-700">
        {dayLabel(item.day)} · {rangeLabel(item.startHour, item.endHour)} · {item.name}
      </p>
      <p className="text-[15px] leading-6 text-navy-700">
        The booking is cancelled and the hours open up for other players.{" "}
        {item.refund > 0 ? (
          <>
            You keep the {peso(item.fee)} fee and send <b className="tabular-nums">{peso(item.refund)}</b> to {item.gcashName}&apos;s GCash.
          </>
        ) : (
          <>The fee covers the whole booking, so there&apos;s nothing to send.</>
        )}
      </p>
      <div className="grid gap-3">
        <Button
          className="relative w-full"
          disabled={pending}
          aria-busy={pending || undefined}
          onClick={() =>
            start(async () => {
              const r = await approveCancellation(item.id);
              if (r.ok) props.onDone();
              else props.onError(r.error, r.stale);
            })
          }
        >
          <span className={pending ? "invisible" : undefined}>Approve cancellation</span>
          {pending && (
            <span className="absolute inset-0 grid place-items-center">
              <Spinner />
            </span>
          )}
        </Button>
        <Button variant="ghost" className="w-full" onClick={props.onBack} disabled={pending}>
          Back
        </Button>
      </div>
    </div>
  );
}

const QUICK_REASONS = [
  { label: "Too close to game time", text: "It's too close to game time to cancel, so your booking stays. Message us if you can't make it." },
  {
    label: "GCash details unclear",
    text: "The GCash name or number doesn't look right. Please send a new request with the correct details.",
  },
];

function DeclineForm(props: { item: RefundItem; onDone: () => void; onStale: (text: string) => void; onBack: () => void }) {
  const { item } = props;
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!reason.trim()) {
          setError("Write a short reason. The customer will see it.");
          return;
        }
        setError(null);
        start(async () => {
          const r = await declineCancellation(item.id, reason);
          if (r.ok) props.onDone();
          else if (r.stale) props.onStale(r.error);
          else setError(r.error);
        });
      }}
    >
      <p className="text-[15px] leading-6 text-navy-700">
        {dayLabel(item.day)} · {rangeLabel(item.startHour, item.endHour)} · {peso(item.total)} · {item.name}
      </p>
      <p className="text-[15px] leading-6 text-navy-700">The booking stays as it is. The customer sees your reason in My bookings and can ask again.</p>

      <div className="grid gap-2">
        <p id="decline-quick" className="text-sm font-semibold text-navy-900">
          Quick reasons
        </p>
        <div role="group" aria-labelledby="decline-quick" className="flex flex-wrap gap-2">
          {QUICK_REASONS.map((r) => (
            <button
              key={r.label}
              type="button"
              aria-pressed={reason === r.text}
              onClick={() => {
                setReason(r.text);
                setError(null);
              }}
              className={
                "min-h-11 touch-manipulation rounded-full border px-4 text-sm font-semibold transition-colors duration-150 " +
                (reason === r.text
                  ? "border-navy-900 bg-navy-900 text-white"
                  : "border-line bg-white text-navy-900 hover:bg-ice-50 active:bg-ice-100")
              }
            >
              {r.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-1.5">
        <label htmlFor="decline-reason" className="text-sm font-semibold text-navy-900">
          Reason for the customer
        </label>
        <textarea
          id="decline-reason"
          value={reason}
          onChange={(e) => {
            setReason(e.target.value);
            setError(null);
          }}
          rows={3}
          maxLength={500}
          enterKeyHint="done"
          aria-invalid={error ? true : undefined}
          aria-describedby="decline-reason-count"
          className={
            "w-full resize-none rounded-[var(--radius-control)] border bg-white px-4 py-3 text-base leading-6 text-navy-900 " +
            "outline-none transition-[border-color,box-shadow] duration-150 focus:border-orange-600 focus:ring-2 focus:ring-orange-500/40 " +
            (error ? "border-danger" : "border-line")
          }
        />
        <p id="decline-reason-count" className="text-right text-sm text-slate-500 tabular-nums">
          {reason.length}/500
        </p>
      </div>

      {error && <FormMessage tone="error">{error}</FormMessage>}

      <div className="grid gap-3">
        <button type="submit" disabled={pending} aria-busy={pending || undefined} className={buttonClass("secondary", `relative w-full ${dangerButton}`)}>
          <span className={pending ? "invisible" : undefined}>Decline request</span>
          {pending && (
            <span className="absolute inset-0 grid place-items-center">
              <Spinner />
            </span>
          )}
        </button>
        <Button variant="ghost" className="w-full" onClick={props.onBack} disabled={pending}>
          Back
        </Button>
      </div>
    </form>
  );
}

/* ---------------------------------------------------------------------------------------------- */
/* To send                                                                                          */
/* ---------------------------------------------------------------------------------------------- */

type Phase = "idle" | "compressing" | "uploading" | "saving";

function SendCard({ item, onDone, onError }: { item: RefundItem; onDone: () => void; onError: (text: string, stale?: boolean) => void }) {
  const [picked, setPicked] = useState<{ file: File; url: string } | null>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [error, setError] = useState<string | null>(null);
  const inputId = `refund-file-${item.id}`;
  const busy = phase !== "idle";
  const byOwner = item.cancelledBy === "owner";

  function setFile(next: File | null) {
    if (picked) URL.revokeObjectURL(picked.url);
    setPicked(next ? { file: next, url: URL.createObjectURL(next) } : null);
  }
  useEffect(() => () => {
    if (picked) URL.revokeObjectURL(picked.url);
  }, [picked]);

  async function markRefunded() {
    if (!picked) {
      setError("Add the GCash screenshot of the refund first.");
      return;
    }
    setError(null);
    try {
      setPhase("compressing");
      const { default: compress } = await import("browser-image-compression");
      const small = await compress(picked.file, { maxSizeMB: 0.8, maxWidthOrHeight: 1800, fileType: "image/jpeg", initialQuality: 0.85, useWebWorker: true });

      setPhase("uploading");
      const slot = await startRefundUpload(item.id);
      if (!slot.ok) {
        if (slot.stale) return onError(slot.error, true);
        throw new Error(slot.error);
      }
      const { error: upErr } = await createClient().storage.from("refund-proofs").uploadToSignedUrl(slot.path, slot.token, small, { contentType: "image/jpeg" });
      if (upErr) throw new Error("The upload didn't go through. Check your connection and try again.");

      setPhase("saving");
      const r = await completeRefund(item.id, slot.path);
      if (!r.ok) {
        if (r.stale) return onError(r.error, true);
        throw new Error(r.error);
      }
      setFile(null);
      onDone();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong. Please try again.");
    } finally {
      setPhase("idle");
    }
  }

  return (
    <article aria-label={`Refund ${item.ref}`} className={`${articleClass} @2xl:grid-cols-2 @2xl:gap-x-6`}>
      <div className="grid content-start gap-4">
        <BookingLines
          item={item}
          aside={
            <p className="text-sm text-slate-500">
              {item.kind === "open_play" ? "You cancelled the session" : byOwner ? "You cancelled it" : `Approved ${item.decided ?? ""}`}
            </p>
          }
        />
        <div className="grid gap-1 rounded-[var(--radius-control)] bg-ice-50 px-4 py-3">
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm leading-5 font-semibold text-navy-700">Send by GCash</p>
            <p className="font-display text-[28px] leading-8 font-semibold text-navy-900 tabular-nums">{peso(item.refund)}</p>
          </div>
          <p className="text-sm text-slate-500">
            {item.kind === "open_play"
              ? "Full refund: you cancelled this open play."
              : byOwner
                ? "Full refund: you cancelled this booking."
                : `${peso(item.total)} paid − ${peso(item.fee)} fee you keep.`}
          </p>
        </div>
        <div className="grid gap-1">
          <p className="text-sm font-semibold text-slate-500">To</p>
          <p className="text-[17px] font-semibold text-navy-900">{item.gcashName}</p>
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-[20px] leading-7 font-bold text-navy-900 tabular-nums">{item.gcashNumber}</p>
            <CopyNumber number={item.gcashNumber} />
          </div>
        </div>
        <Customer item={item} />
      </div>

      <div className="grid content-start gap-3">
        <p className="text-sm font-semibold text-navy-900">After sending, add the GCash screenshot</p>
        {picked ? (
          <figure className="grid gap-2">
            {/* eslint-disable-next-line @next/next/no-img-element -- local preview of the chosen file (blob: URL) */}
            <img
              src={picked.url}
              alt={`Refund screenshot for ${item.ref}`}
              className="h-[320px] w-full rounded-[var(--radius-control)] border border-line bg-ice-100 object-contain"
            />
            <label htmlFor={inputId} className="flex min-h-11 w-fit cursor-pointer items-center text-sm font-semibold text-glacier-700 hover:underline">
              Choose a different screenshot
            </label>
          </figure>
        ) : (
          <label
            htmlFor={inputId}
            className="grid min-h-40 cursor-pointer place-items-center gap-1 rounded-[var(--radius-control)] border-2 border-dashed border-line bg-ice-50 p-4 text-center hover:border-orange-500/50 active:bg-ice-100"
          >
            <ImageUp className="size-6 text-orange-500" aria-hidden="true" />
            <span className="text-[15px] font-semibold text-navy-900">Add refund screenshot</span>
            <span className="text-sm text-slate-500">The customer can see it in My bookings</span>
          </label>
        )}
        <input
          id={inputId}
          type="file"
          accept="image/*"
          className="sr-only"
          disabled={busy}
          onChange={(e) => {
            setError(null);
            setFile(e.target.files?.[0] ?? null);
            e.target.value = "";
          }}
        />
        {error && <FormMessage tone="error">{error}</FormMessage>}
        <Button className="relative w-full" disabled={busy} aria-busy={busy || undefined} onClick={markRefunded}>
          <span className={busy ? "invisible" : undefined}>Mark refunded</span>
          {busy && (
            <span className="absolute inset-0 flex items-center justify-center gap-2">
              <Spinner />
              {phase === "compressing" ? "Preparing…" : phase === "uploading" ? "Uploading…" : "Saving…"}
            </span>
          )}
        </Button>
      </div>
    </article>
  );
}

/* ---------------------------------------------------------------------------------------------- */
/* Refunded and declined                                                                            */
/* ---------------------------------------------------------------------------------------------- */

function what(item: RefundItem): string {
  return `${item.kind === "open_play" ? "Open play · " : ""}${dayLabel(item.day)} · ${rangeLabel(item.startHour, item.endHour)}`;
}

/** A refund that was sent: who got how much and when, with the GCash screenshot one tap away. */
function DoneCard({ item, onView }: { item: RefundItem; onView: () => void }) {
  const byOwner = item.cancelledBy === "owner";
  return (
    <article aria-label={`Refund ${item.ref}`} className={`${articleClass} grid-cols-[88px_minmax(0,1fr)] gap-x-4 min-[390px]:grid-cols-[104px_minmax(0,1fr)]`}>
      {item.proofUrl ? (
        <button
          type="button"
          onClick={onView}
          aria-label={`Show the refund screenshot for ${item.ref}`}
          className="relative row-span-2 h-[120px] overflow-hidden rounded-[12px] border border-line bg-ice-100 min-[390px]:h-[136px]"
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL from a private bucket */}
          <img src={item.proofUrl} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover object-top" />
          <span className="absolute inset-x-0 bottom-0 bg-navy-900/70 py-1 text-center text-xs font-semibold text-white">View</span>
        </button>
      ) : (
        <div className="row-span-2 grid h-[120px] place-items-center rounded-[12px] border border-dashed border-line bg-ice-50 p-2 text-center min-[390px]:h-[136px]">
          <ImageOff className="size-5 text-slate-500" aria-hidden="true" />
          <span className="text-xs text-slate-500">{item.refund === 0 ? "Nothing to send" : "No screenshot"}</span>
        </div>
      )}
      <div className="grid min-w-0 content-start gap-1">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <span className="inline-flex h-7 items-center rounded-full bg-success-bg px-3 text-xs font-semibold whitespace-nowrap text-success">Refunded</span>
          <p className="text-[15px] font-bold tracking-[0.02em] text-navy-900">{item.ref}</p>
        </div>
        <p className="text-[15px] text-navy-700">
          <b className="font-display text-[22px] font-semibold text-navy-900 tabular-nums">{peso(item.refund)}</b> to {item.gcashName || item.name}
        </p>
        {item.completed && <p className="text-sm text-slate-500">Sent {item.completed}</p>}
      </div>
      <div className="col-span-2 grid gap-1 border-t border-line pt-3 min-[390px]:col-span-1 min-[390px]:border-0 min-[390px]:pt-0">
        <p className="text-sm text-navy-700">{what(item)}</p>
        <p className="flex flex-wrap items-center gap-x-2 text-sm">
          <span className="font-semibold text-navy-900">{item.name}</span>
          {item.phone && (
            <a href={`tel:${item.phone}`} className="inline-flex min-h-11 items-center font-semibold text-glacier-700 tabular-nums hover:underline">
              {item.phone}
            </a>
          )}
        </p>
        <p className="text-sm text-slate-500">
          {item.kind === "open_play"
            ? "You cancelled the open play: full refund."
            : byOwner
              ? "You cancelled: full refund."
              : item.fee > 0
                ? `${peso(item.fee)} fee kept.`
                : "No fee."}
        </p>
      </div>
    </article>
  );
}

function DeclinedCard({ item }: { item: RefundItem }) {
  return (
    <article aria-label={`Refund ${item.ref}`} className={articleClass}>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <span className="inline-flex h-7 items-center rounded-full bg-neutral-bg px-3 text-xs font-semibold whitespace-nowrap text-neutral">Declined</span>
        <p className="text-[15px] font-bold tracking-[0.02em] text-navy-900">{item.ref}</p>
      </div>
      <p className="text-[15px] text-navy-900">
        {what(item)} · {item.name}
      </p>
      <p className="text-[15px] text-navy-700">
        {item.decided && <span className="text-sm text-slate-500">Declined {item.decided}. </span>}
        {item.declineReason}
      </p>
    </article>
  );
}

/** Beside the refund screenshot in the viewer: who got how much and when (to show a customer). */
function RefundDetails({ item }: { item: RefundItem }) {
  return (
    <div className="grid gap-2 text-[15px] leading-6 text-navy-700">
      <p>
        <b className="font-display text-[24px] font-semibold text-navy-900 tabular-nums">{peso(item.refund)}</b> sent to {item.gcashName || item.name}
      </p>
      {item.completed && <p className="text-slate-500">on {item.completed}</p>}
      <p>{what(item)}</p>
      <p>
        <span className="font-semibold text-navy-900">{item.name}</span>{" "}
        {item.phone && (
          <a href={`tel:${item.phone}`} className="font-semibold text-glacier-700 tabular-nums hover:underline">
            {item.phone}
          </a>
        )}
      </p>
      <p className="text-sm text-slate-500">{doneNote(item)}</p>
    </div>
  );
}

/** Refunded: search by name, number, reference or GCash name (a GET form, so it's in the URL). */
export function RefundSearch({ q, total, all }: { q: string; total: number; all: number }) {
  const id = useId();
  return (
    <div className="grid gap-2">
      <Form key={q} action="/admin/refunds" scroll={false} className="flex gap-2">
        <input type="hidden" name="view" value="done" />
        <label htmlFor={`${id}-q`} className="sr-only">
          Search refunds
        </label>
        <span className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-slate-500" aria-hidden="true" />
          <input
            id={`${id}-q`}
            type="search"
            name="q"
            defaultValue={q}
            maxLength={60}
            enterKeyHint="search"
            autoComplete="off"
            placeholder="Name, mobile, reference or GCash name"
            className="h-12 w-full min-w-0 rounded-[var(--radius-control)] border border-line bg-white pr-4 pl-12 text-base text-navy-900 outline-none placeholder:text-slate-300 focus:border-orange-600 focus:ring-2 focus:ring-orange-500/40"
          />
        </span>
        <button type="submit" className={buttonClass("secondary", "shrink-0 px-5")}>
          Search
        </button>
      </Form>
      <p className="px-1 text-sm font-semibold text-slate-500" role="status">
        {q
          ? `${total} of ${all} ${all === 1 ? "refund" : "refunds"} ${total === 1 ? "matches" : "match"} “${q}”`
          : all === 1
            ? "1 refund sent"
            : `${all} refunds sent`}
        {q && (
          <>
            {" · "}
            <Link href="/admin/refunds?view=done" className="text-glacier-700 hover:underline">
              Show all
            </Link>
          </>
        )}
      </p>
    </div>
  );
}

/* ---------------------------------------------------------------------------------------------- */
/* Tables (from 1280 px)                                                                            */
/* ---------------------------------------------------------------------------------------------- */

const th = "px-4 py-3";
const td = "px-4 py-3 align-top";

function Table({ caption, head, children }: { caption: string; head: string[]; children: ReactNode }) {
  return (
    <div className="hidden overflow-x-auto rounded-[var(--radius-card)] border border-line bg-white shadow-[var(--shadow-soft)] xl:block">
      <table className="w-full border-collapse text-left text-sm text-navy-700">
        <caption className="sr-only">{caption}</caption>
        <thead className="bg-ice-50 text-xs font-semibold tracking-[0.04em] text-slate-500 uppercase">
          <tr>
            {head.map((h, i) => (
              <th key={i} scope="col" className={`${th} ${h.startsWith(">") ? "text-right" : ""}`}>
                {h.startsWith(">") ? h.slice(1) : h || <span className="sr-only">Actions</span>}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

function BookingCell({ item, when }: { item: RefundItem; when?: string }) {
  return (
    <td className={td}>
      <span className="block font-bold text-navy-900">{item.ref}</span>
      {when && <span className="block text-xs whitespace-nowrap text-slate-500">{when}</span>}
      <span className="block font-semibold text-navy-900">
        {item.kind === "open_play" && <span className="text-orange-600">Open play · </span>}
        {dayLabel(item.day)}
      </span>
      <span className="block whitespace-nowrap">{rangeLabel(item.startHour, item.endHour)}</span>
    </td>
  );
}

function CustomerCell({ item }: { item: RefundItem }) {
  return (
    <td className={`${td} max-w-[200px]`}>
      <span className="flex items-center gap-2 font-semibold text-navy-900">
        <span className="truncate">{item.name}</span>
        <span className="inline-flex h-6 items-center rounded-full bg-neutral-bg px-2.5 text-xs font-semibold whitespace-nowrap text-neutral">
          {item.kind === "open_play" ? "Player" : item.isGuest ? "Guest" : "Account"}
        </span>
      </span>
      {item.phone && (
        <a href={`tel:${item.phone}`} className="block text-glacier-700 tabular-nums hover:underline">
          {item.phone}
        </a>
      )}
      {item.email && <span className="block truncate text-slate-500">{item.email}</span>}
    </td>
  );
}

/** The same words as the To refund card. */
function sendNote(item: RefundItem) {
  return item.kind === "open_play"
    ? "Full refund: you cancelled this open play."
    : item.cancelledBy === "owner"
      ? "Full refund: you cancelled this booking."
      : `${peso(item.total)} paid − ${peso(item.fee)} fee you keep.`;
}

/** The same words as the Refunded card. */
function doneNote(item: RefundItem) {
  return item.kind === "open_play"
    ? "You cancelled the open play: full refund."
    : item.cancelledBy === "owner"
      ? "You cancelled: full refund."
      : item.fee > 0
        ? `${peso(item.fee)} fee kept.`
        : "No fee.";
}

const rowButton = "min-h-11 px-4! text-[15px] whitespace-nowrap";

function RequestsTable({ items, onApprove, onDecline }: { items: RefundItem[]; onApprove: (i: RefundItem) => void; onDecline: (i: RefundItem) => void }) {
  return (
    <Table caption="Cancellation requests" head={["Booking", "Customer", ">Refund", "Refund to GCash", ""]}>
      {items.map((item) => (
        <tr key={item.id} aria-label={`Request ${item.ref}`} className="border-t border-line">
          <BookingCell item={item} when={`Asked ${item.requested}`} />
          <CustomerCell item={item} />
          <td className={`${td} text-right whitespace-nowrap tabular-nums`}>
            <span className="block font-display text-[20px] leading-7 font-semibold text-navy-900">{peso(item.refund)}</span>
            <span className="block text-slate-500">
              {peso(item.total)} paid − {peso(item.fee)} fee
            </span>
          </td>
          <td className={`${td} max-w-[160px]`}>
            <span className="block font-semibold text-navy-900">{item.gcashName}</span>
            <span className="block tabular-nums">{item.gcashNumber}</span>
          </td>
          <td className={td}>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" className={`${rowButton} ${dangerButton}`} onClick={() => onDecline(item)}>
                Decline
              </Button>
              <Button className={rowButton} onClick={() => onApprove(item)} disabled={!item.paymentChecked}>
                Approve
              </Button>
            </div>
            {!item.paymentChecked && (
              <p className="mt-1 text-right text-xs text-warning">
                <b>Payment not checked yet.</b> Check its receipt in{" "}
                <Link href="/admin/payments" className="font-semibold underline underline-offset-2">
                  Payments
                </Link>{" "}
                first.
              </p>
            )}
          </td>
        </tr>
      ))}
    </Table>
  );
}

function SendTable({ items, onSend }: { items: RefundItem[]; onSend: (i: RefundItem) => void }) {
  return (
    <Table caption="Refunds to send" head={["Booking", "Customer", ">Send by GCash", "To", ""]}>
      {items.map((item) => (
        <tr key={item.id} aria-label={`Refund ${item.ref}`} className="border-t border-line">
          <BookingCell
            item={item}
            when={item.kind === "open_play" ? "You cancelled the session" : item.cancelledBy === "owner" ? "You cancelled it" : `Approved ${item.decided ?? ""}`}
          />
          <CustomerCell item={item} />
          <td className={`${td} text-right tabular-nums`}>
            <span className="block font-display text-[20px] leading-7 font-semibold whitespace-nowrap text-navy-900">{peso(item.refund)}</span>
            <span className="ml-auto block max-w-[180px] text-balance text-slate-500">{sendNote(item)}</span>
          </td>
          <td className={td}>
            <span className="block font-semibold text-navy-900">{item.gcashName}</span>
            <span className="flex items-center gap-1.5">
              <span className="tabular-nums">{item.gcashNumber}</span>
              <CopyNumber number={item.gcashNumber} compact />
            </span>
          </td>
          <td className={`${td} text-right`}>
            <Button className={rowButton} onClick={() => onSend(item)}>
              Send refund…
            </Button>
          </td>
        </tr>
      ))}
    </Table>
  );
}

function DoneTable({ items, onView }: { items: RefundItem[]; onView: (i: RefundItem) => void }) {
  return (
    <Table caption="Refunds sent" head={["Booking", "Customer", ">Refunded", "Screenshot"]}>
      {items.map((item) => (
        <tr key={item.id} aria-label={`Refund ${item.ref}`} className="border-t border-line">
          <BookingCell item={item} when={item.completed ? `Sent ${item.completed}` : undefined} />
          <CustomerCell item={item} />
          <td className={`${td} text-right tabular-nums`}>
            <span className="block">
              <b className="font-display text-[20px] leading-7 font-semibold whitespace-nowrap text-navy-900">{peso(item.refund)}</b> to {item.gcashName || item.name}
            </span>
            <span className="block text-slate-500">{doneNote(item)}</span>
          </td>
          <td className={td}>
            {item.proofUrl ? (
              <button
                type="button"
                onClick={() => onView(item)}
                aria-label={`Show the refund screenshot for ${item.ref}`}
                className="-ml-2 inline-flex min-h-11 items-center gap-1.5 rounded-full px-2 font-semibold whitespace-nowrap text-glacier-700 hover:bg-glacier-50 hover:underline"
              >
                <ImageIcon className="size-4" aria-hidden="true" />
                View screenshot
              </button>
            ) : (
              <span className="text-slate-500">{item.refund === 0 ? "Nothing to send" : "No screenshot"}</span>
            )}
          </td>
        </tr>
      ))}
    </Table>
  );
}

function DeclinedTable({ items }: { items: RefundItem[] }) {
  return (
    <Table caption="Declined requests" head={["Declined", "Booking", "Customer", "Reason"]}>
      {items.map((item) => (
        <tr key={item.id} aria-label={`Refund ${item.ref}`} className="border-t border-line">
          <td className={`${td} whitespace-nowrap text-slate-500`}>
            <span className="block font-semibold text-neutral">Declined</span>
            {item.decided ?? "—"}
          </td>
          <BookingCell item={item} />
          <td className={td}>
            <span className="font-semibold text-navy-900">{item.name}</span>
          </td>
          <td className={`${td} max-w-[420px]`}>{item.declineReason}</td>
        </tr>
      ))}
    </Table>
  );
}

/** The GCash number to send to, one tap to copy. */
function CopyNumber({ number, compact = false }: { number: string; compact?: boolean }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(number);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }
  return (
    <button
      type="button"
      onClick={copy}
      aria-label={copied ? "GCash number copied" : "Copy GCash number"}
      className={
        "inline-flex touch-manipulation items-center gap-1.5 rounded-full border border-line bg-white font-semibold text-navy-900 hover:bg-ice-50 active:bg-ice-100 " +
        (compact ? "min-h-9 px-2.5 text-xs" : "min-h-11 px-3.5 text-sm")
      }
    >
      {copied ? <Check className="size-4 text-success" aria-hidden="true" /> : <Copy className="size-4" aria-hidden="true" />}
      {copied ? "Copied" : "Copy"}
    </button>
  );
}
