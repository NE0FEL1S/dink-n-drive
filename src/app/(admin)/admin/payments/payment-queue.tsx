"use client";

import Link from "next/link";
import { useCallback, useState, useTransition } from "react";
import { CheckCircle2, ImageIcon, ImageOff, Maximize2, Phone } from "lucide-react";
import { Button, buttonClass, Spinner } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { FormMessage } from "@/components/ui/field";
import { ImageViewer } from "@/components/ui/image-viewer";
import { Sheet } from "@/components/ui/sheet";
import { Toast } from "@/components/ui/toast";
import { dayLabel, rangeLabel } from "@/lib/booking-time";
import { peso } from "@/lib/format";
import { PAY_LABELS, type PayMethod } from "@/lib/pay-qr";
import { approvePayment, rejectPayment } from "./actions";

export type PaymentItem = {
  /** A court booking, or an open-play registration (Phase 8). */
  kind: "booking" | "open_play";
  id: string;
  ref: string;
  day: string;
  startHour: number;
  endHour: number;
  hours: number;
  paddles: boolean;
  total: number;
  /** Which app the customer said they paid with: where the owner looks for the money. */
  method: PayMethod;
  name: string;
  email: string;
  /** 09XXXXXXXXX */
  phone: string;
  isGuest: boolean;
  /** "today, 3:42 PM" */
  sent: string | null;
  /** When the receipt was sent (ISO), for ordering the queue. */
  sentAt: string | null;
  /** Signed link to the screenshot in the private payment-proofs bucket. */
  proofUrl: string | null;
  /** The customer asked to cancel before the payment was checked. */
  cancelRequested: boolean;
  /** Open play only: "Intermediate". */
  levelLabel?: string;
};

const dangerButton = "border-danger/30! text-danger! hover:bg-danger-bg! active:bg-danger-bg!";

/**
 * The payment queue (DESIGN §5 "Admin"): cards with a large receipt preview on phones and
 * smaller laptops, a table from 1280 px; the receipt opens in the image viewer with the details
 * and Approve / Reject beside it, and every row can be approved or rejected directly. Every action refreshes the page from the server, so the list and the Payments
 * badge always match the database.
 */
export function PaymentQueue({ items }: { items: PaymentItem[] }) {
  const [notice, setNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const [rejecting, setRejecting] = useState<PaymentItem | null>(null);
  const [viewing, setViewing] = useState<PaymentItem | null>(null);
  const shown = items.filter((i) => !hidden.has(i.id));

  const hide = (id: string) => setHidden((h) => new Set(h).add(id));
  const dismiss = useCallback(() => setNotice(null), []);
  const approved = (item: PaymentItem) => {
    hide(item.id);
    setViewing(null);
    setNotice({
      tone: "success",
      text:
        item.kind === "open_play"
          ? `${item.ref} approved. ${item.name} is on the open play list.`
          : item.cancelRequested
            ? `${item.ref} payment approved. Its cancellation request is waiting in Refunds.`
            : `${item.ref} approved. The customer now sees it as confirmed.`,
    });
  };
  const failed = (item: PaymentItem, text: string, stale?: boolean) => {
    if (stale) hide(item.id);
    setViewing(null);
    setNotice({ tone: "error", text });
  };
  const reject = (item: PaymentItem) => {
    setViewing(null);
    setRejecting(item);
  };

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      {notice && (
        <Toast key={notice.text} tone={notice.tone} onDismiss={dismiss}>
          {notice.text}
        </Toast>
      )}

      {shown.length === 0 ? (
        <Card className="flex items-start gap-4">
          <span className="grid size-11 shrink-0 place-items-center rounded-full bg-success-bg">
            <CheckCircle2 className="size-5 text-success" aria-hidden="true" />
          </span>
          <div className="grid gap-1">
            <h2 className="text-[17px] leading-6 font-semibold text-navy-900">All caught up</h2>
            <p className="text-[15px] leading-6 text-navy-700">
              No payments are waiting for review. New receipts show up here as customers send them.
            </p>
            <Link href="/admin/bookings" className="-ml-3 inline-flex min-h-11 w-fit items-center rounded-full px-3 text-[15px] font-semibold text-glacier-700 hover:bg-glacier-50 active:bg-glacier-50">
              See all bookings →
            </Link>
          </div>
        </Card>
      ) : (
        <>
          <p className="sr-only" role="status">
            {shown.length} {shown.length === 1 ? "payment" : "payments"} waiting for review
          </p>
          {/* phones and smaller laptops: one card per receipt */}
          <div className="grid gap-4 lg:grid-cols-2 xl:hidden">
            {shown.map((item) => (
              <PaymentCard
                key={item.id}
                item={item}
                onView={() => setViewing(item)}
                onApproved={() => approved(item)}
                onError={(text, stale) => failed(item, text, stale)}
                onReject={() => reject(item)}
              />
            ))}
          </div>
          {/* from 1280 px: a table, the receipt one click away */}
          <PaymentTable
            items={shown}
            onView={setViewing}
            onApproved={approved}
            onError={failed}
            onReject={reject}
          />
        </>
      )}

      <ImageViewer
        src={viewing?.proofUrl ?? null}
        alt={viewing ? `${PAY_LABELS[viewing.method]} receipt for ${viewing.ref}` : ""}
        title={viewing ? `Receipt · ${viewing.ref}` : "Receipt"}
        onClose={() => setViewing(null)}
        aside={
          viewing && (
            <>
              <PaymentDetails item={viewing} />
              <div className="grid grid-cols-2 gap-3">
                <Button variant="secondary" className={dangerButton} onClick={() => reject(viewing)}>
                  Reject
                </Button>
                <ApproveButton item={viewing} onApproved={() => approved(viewing)} onError={(text, stale) => failed(viewing, text, stale)} />
              </div>
            </>
          )
        }
      />

      <Sheet open={rejecting !== null} title={`Reject ${rejecting?.ref ?? ""}?`} onClose={() => setRejecting(null)}>
        {rejecting && (
          <RejectForm
            item={rejecting}
            onDone={() => {
              hide(rejecting.id);
              setNotice({
                tone: "success",
                text:
                  rejecting.kind === "open_play"
                    ? `${rejecting.ref} rejected. That open play spot is free again.`
                    : rejecting.cancelRequested
                      ? `${rejecting.ref} rejected and its cancellation request closed. Those hours are open again.`
                      : `${rejecting.ref} rejected. Those hours are open again.`,
              });
              setRejecting(null);
            }}
            onStale={(text) => {
              hide(rejecting.id);
              setNotice({ tone: "error", text });
              setRejecting(null);
            }}
            onBack={() => setRejecting(null)}
          />
        )}
      </Sheet>
    </div>
  );
}

type RowProps = {
  onApproved: () => void;
  onError: (text: string, stale?: boolean) => void;
  onReject: () => void;
  onView: () => void;
};

/** Approve right away (the owner may already have seen the money in GCash or GoTyme). */
function ApproveButton({ item, onApproved, onError, className = "" }: { item: PaymentItem; onApproved: () => void; onError: (text: string, stale?: boolean) => void; className?: string }) {
  const [pending, start] = useTransition();
  return (
    <Button
      className={`relative ${className}`}
      disabled={pending}
      aria-busy={pending || undefined}
      onClick={() =>
        start(async () => {
          const r = await approvePayment(item.id, item.kind);
          if (r.ok) onApproved();
          else onError(r.error, r.stale);
        })
      }
    >
      <span className={pending ? "invisible" : undefined}>Approve</span>
      {pending && (
        <span className="absolute inset-0 grid place-items-center">
          <Spinner />
        </span>
      )}
    </Button>
  );
}

function CancelNote() {
  return (
    <p className="rounded-[var(--radius-control)] bg-warning-bg px-3 py-2 text-sm text-warning">
      <b>The customer asked to cancel.</b> Check the payment first. If you approve it, decide the request in{" "}
      <Link href="/admin/refunds" className="font-semibold underline underline-offset-2">
        Refunds
      </Link>
      ; if you reject it, the request closes with no refund.
    </p>
  );
}

function BookingLines({ item }: { item: PaymentItem }) {
  return (
    <div className="grid gap-0.5">
      <p className="text-sm font-semibold text-slate-500">
        {item.kind === "open_play" && <span className="text-orange-600">Open play · </span>}
        {dayLabel(item.day)}
      </p>
      <p className="text-[20px] leading-7 font-bold text-navy-900">{rangeLabel(item.startHour, item.endHour)}</p>
      <p className="text-sm text-slate-500">{bookingWhat(item)}</p>
    </div>
  );
}

function bookingWhat(item: PaymentItem) {
  return item.kind === "open_play"
    ? `${item.levelLabel} · registration fee`
    : `${item.hours} ${item.hours === 1 ? "hour" : "hours"}${item.paddles ? " · paddles rented" : ""}`;
}

function TypeChip({ item }: { item: PaymentItem }) {
  return (
    <span className="inline-flex h-6 items-center rounded-full bg-neutral-bg px-2.5 text-xs font-semibold whitespace-nowrap text-neutral">
      {item.kind === "open_play" ? "Player" : item.isGuest ? "Guest" : "Account"}
    </span>
  );
}

function AmountBox({ item }: { item: PaymentItem }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-[var(--radius-control)] bg-ice-50 px-4 py-3 lg:py-2">
      <p className="text-sm leading-5 font-semibold text-navy-700">
        The {PAY_LABELS[item.method]} receipt
        <br />
        should show
      </p>
      <p className="font-display text-[28px] leading-8 font-semibold text-navy-900 tabular-nums lg:text-[24px]">{peso(item.total)}</p>
    </div>
  );
}

function CustomerLines({ item }: { item: PaymentItem }) {
  return (
    <div className="grid gap-1">
      <p className="flex flex-wrap items-center gap-2 text-[15px] font-semibold text-navy-900">
        {item.name}
        <TypeChip item={item} />
      </p>
      {item.phone && (
        <a href={`tel:${item.phone}`} className="flex min-h-11 w-fit items-center gap-2 text-[15px] font-semibold text-glacier-700 tabular-nums hover:underline">
          <Phone className="size-4" aria-hidden="true" />
          {item.phone}
        </a>
      )}
      {item.email && <p className="truncate text-sm text-slate-500">{item.email}</p>}
    </div>
  );
}

/** What to check the receipt against, beside the photo in the viewer. */
function PaymentDetails({ item }: { item: PaymentItem }) {
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <p className="text-[15px] font-bold tracking-[0.02em] text-navy-900">{item.ref}</p>
        {item.sent && <p className="text-sm text-slate-500">Sent {item.sent}</p>}
      </div>
      {item.cancelRequested && <CancelNote />}
      <BookingLines item={item} />
      <AmountBox item={item} />
      <CustomerLines item={item} />
    </>
  );
}

function PaymentCard({ item, onApproved, onError, onReject, onView }: { item: PaymentItem } & RowProps) {
  return (
    // laid out by the card's own width (@container): wide on tablets, stacked in the laptop grid
    <div className="@container h-full">
      <article
        aria-label={`Payment ${item.ref}`}
        className="grid h-full gap-4 rounded-[var(--radius-card)] border border-line bg-white p-4 shadow-[var(--shadow-soft)] min-[390px]:p-5 lg:grid-rows-[auto_auto_1fr] lg:gap-3 lg:p-4 @2xl:grid-cols-[240px_minmax(0,1fr)] @2xl:gap-x-6 @4xl:grid-cols-[240px_minmax(0,1fr)_220px]"
      >
        {/* details (first on phones, right column on wider screens) */}
        <div className="grid content-start gap-4 lg:gap-3 @2xl:col-start-2 @2xl:row-start-1 @4xl:row-span-2">
          <PaymentDetails item={item} />
        </div>

        {/* screenshot (middle on phones, left column on wider screens); a tap opens it big */}
        <div className="@2xl:col-start-1 @2xl:row-span-2 @2xl:row-start-1">
          {item.proofUrl ? (
            <button
              type="button"
              onClick={onView}
              aria-label={`Open the ${PAY_LABELS[item.method]} receipt for ${item.ref}`}
              className="group relative block w-full overflow-hidden rounded-[var(--radius-control)] border border-line bg-ice-100"
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL from a private bucket */}
              <img
                src={item.proofUrl}
                alt={`${PAY_LABELS[item.method]} receipt for ${item.ref}`}
                loading="lazy"
                decoding="async"
                className="h-[420px] w-full object-contain lg:h-[230px] @2xl:h-[400px]"
              />
              <span className="absolute right-2 bottom-2 inline-flex h-9 items-center gap-1.5 rounded-full bg-white/95 px-3 text-sm font-semibold text-navy-900 shadow-[var(--shadow-soft)] group-active:scale-[0.98]">
                <Maximize2 className="size-4" aria-hidden="true" />
                View
              </span>
            </button>
          ) : (
            <NoReceipt />
          )}
        </div>

        {/* actions */}
        <div className="grid grid-cols-2 gap-3 self-end @2xl:col-start-2 @2xl:row-start-2 @4xl:col-start-3 @4xl:row-span-2 @4xl:row-start-1 @4xl:grid-cols-1">
          <Button variant="secondary" className={dangerButton} onClick={onReject}>
            Reject
          </Button>
          <ApproveButton item={item} onApproved={onApproved} onError={onError} />
        </div>
      </article>
    </div>
  );
}

function NoReceipt() {
  return (
    <div className="grid h-40 place-items-center gap-1 rounded-[var(--radius-control)] border border-dashed border-line bg-ice-50 p-4 text-center">
      <ImageOff className="size-6 text-slate-500" aria-hidden="true" />
      <p className="text-sm text-slate-500">The screenshot couldn&apos;t be loaded. Refresh the page to try again.</p>
    </div>
  );
}

/** From 1280 px: one row per receipt; the photo opens in the viewer; Approve / Reject on the row. */
function PaymentTable({
  items,
  onView,
  onApproved,
  onError,
  onReject,
}: {
  items: PaymentItem[];
  onView: (item: PaymentItem) => void;
  onApproved: (item: PaymentItem) => void;
  onError: (item: PaymentItem, text: string, stale?: boolean) => void;
  onReject: (item: PaymentItem) => void;
}) {
  return (
    <div className="hidden overflow-x-auto rounded-[var(--radius-card)] border border-line bg-white shadow-[var(--shadow-soft)] xl:block">
      <table className="w-full border-collapse text-left text-sm text-navy-700">
        <caption className="sr-only">Payments waiting for review</caption>
        <thead className="bg-ice-50 text-xs font-semibold tracking-[0.04em] text-slate-500 uppercase">
          <tr>
            <th scope="col" className="px-4 py-3">Booking</th>
            <th scope="col" className="px-4 py-3">Customer</th>
            <th scope="col" className="px-4 py-3 text-right">Should show</th>
            <th scope="col" className="px-4 py-3">Receipt</th>
            <th scope="col" className="px-4 py-3 text-right">
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <tr key={item.id} aria-label={`Payment ${item.ref}`} className="border-t border-line align-top">
              <td className="px-4 py-3">
                <span className="block font-bold text-navy-900">{item.ref}</span>
                {item.sent && <span className="block text-xs text-slate-500">Sent {item.sent}</span>}
                {item.cancelRequested && (
                  <span className="my-1 inline-flex h-6 items-center rounded-full bg-warning-bg px-2.5 text-xs font-semibold whitespace-nowrap text-warning" title="Check the payment first; then decide the request in Refunds.">
                    The customer asked to cancel.
                  </span>
                )}
                <span className="block font-semibold text-navy-900">
                  {item.kind === "open_play" && <span className="text-orange-600">Open play · </span>}
                  {dayLabel(item.day)}
                </span>
                <span className="block whitespace-nowrap">{rangeLabel(item.startHour, item.endHour)}</span>
                <span className="block text-slate-500">{bookingWhat(item)}</span>
              </td>
              <td className="max-w-[200px] px-4 py-3">
                <span className="flex items-center gap-2 font-semibold text-navy-900">
                  <span className="truncate">{item.name}</span> <TypeChip item={item} />
                </span>
                {item.phone && (
                  <a href={`tel:${item.phone}`} className="block text-glacier-700 tabular-nums hover:underline">
                    {item.phone}
                  </a>
                )}
                {item.email && <span className="block truncate text-slate-500">{item.email}</span>}
              </td>
              <td className="px-4 py-3 text-right font-display text-[20px] leading-7 font-semibold whitespace-nowrap text-navy-900 tabular-nums">
                {peso(item.total)}
                <span className="block font-sans text-xs leading-4 font-semibold text-slate-500">in {PAY_LABELS[item.method]}</span>
              </td>
              <td className="px-4 py-3">
                {item.proofUrl ? (
                  <button
                    type="button"
                    onClick={() => onView(item)}
                    aria-label={`View the ${PAY_LABELS[item.method]} receipt for ${item.ref}`}
                    className="-ml-2 inline-flex min-h-11 items-center gap-1.5 rounded-full px-2 font-semibold whitespace-nowrap text-glacier-700 hover:bg-glacier-50 hover:underline"
                  >
                    <ImageIcon className="size-4" aria-hidden="true" />
                    View receipt
                  </button>
                ) : (
                  <span className="text-slate-500">Couldn&apos;t load</span>
                )}
              </td>
              <td className="px-4 py-3">
                <div className="flex justify-end gap-2">
                  <Button variant="secondary" className={`min-h-11 px-4! text-[15px] whitespace-nowrap ${dangerButton}`} onClick={() => onReject(item)}>
                    Reject
                  </Button>
                  <ApproveButton
                    item={item}
                    className="min-h-11 px-4! text-[15px] whitespace-nowrap"
                    onApproved={() => onApproved(item)}
                    onError={(text, stale) => onError(item, text, stale)}
                  />
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function quickReasons(total: number, method: PayMethod) {
  return [
    { label: "Amount doesn't match", text: `The amount on the receipt doesn't match ${peso(total)}.` },
    { label: "Screenshot unclear", text: "The screenshot is unclear or cut off, so we couldn't check the payment." },
    { label: "Not received", text: `We didn't receive this payment in ${PAY_LABELS[method]}.` },
  ];
}

function RejectForm({
  item,
  onDone,
  onStale,
  onBack,
}: {
  item: PaymentItem;
  onDone: () => void;
  onStale: (text: string) => void;
  onBack: () => void;
}) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const reasons = quickReasons(item.total, item.method);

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
          const r = await rejectPayment(item.id, reason, item.kind);
          if (r.ok) onDone();
          else if (r.stale) onStale(r.error);
          else setError(r.error);
        });
      }}
    >
      <p className="text-[15px] leading-6 text-navy-700">
        {dayLabel(item.day)} · {rangeLabel(item.startHour, item.endHour)} · {peso(item.total)} · {item.name}
      </p>
      <p className="text-[15px] leading-6 text-navy-700">
        {item.kind === "open_play"
          ? "The player sees your reason in My bookings, and the spot opens up for someone else."
          : "The customer sees your reason in My bookings, and the hours open up for other players."}
      </p>

      <div className="grid gap-2">
        <p id="quick-reasons" className="text-sm font-semibold text-navy-900">
          Quick reasons
        </p>
        <div role="group" aria-labelledby="quick-reasons" className="flex flex-wrap gap-2">
          {reasons.map((r) => (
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
        <label htmlFor="reject-reason" className="text-sm font-semibold text-navy-900">
          Reason for the customer
        </label>
        <textarea
          id="reject-reason"
          value={reason}
          onChange={(e) => {
            setReason(e.target.value);
            setError(null);
          }}
          rows={3}
          maxLength={500}
          enterKeyHint="done"
          aria-invalid={error ? true : undefined}
          aria-describedby="reject-reason-count"
          className={
            "w-full resize-none rounded-[var(--radius-control)] border bg-white px-4 py-3 text-base leading-6 text-navy-900 " +
            "outline-none transition-[border-color,box-shadow] duration-150 focus:border-orange-600 focus:ring-2 focus:ring-orange-500/40 " +
            (error ? "border-danger" : "border-line")
          }
        />
        <p id="reject-reason-count" className="text-right text-sm text-slate-500 tabular-nums">
          {reason.length}/500
        </p>
      </div>

      {error && <FormMessage tone="error">{error}</FormMessage>}

      <div className="grid gap-3">
        <button type="submit" disabled={pending} aria-busy={pending || undefined} className={buttonClass("secondary", `relative w-full ${dangerButton}`)}>
          <span className={pending ? "invisible" : undefined}>Reject payment</span>
          {pending && (
            <span className="absolute inset-0 grid place-items-center">
              <Spinner />
            </span>
          )}
        </button>
        <Button variant="ghost" className="w-full" onClick={onBack} disabled={pending}>
          Back
        </Button>
      </div>
    </form>
  );
}
