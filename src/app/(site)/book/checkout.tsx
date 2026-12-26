"use client";

import { CheckCircle2, ChevronLeft } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { DeleteUnpaid } from "@/components/delete-unpaid";
import { QrPayStep } from "@/components/qr-pay-step";
import type { PayQrs } from "@/lib/pay-qr";
import { Button, buttonClass, Spinner } from "@/components/ui/button";
import { Field, FormMessage } from "@/components/ui/field";
import type { BookingErrorInfo } from "@/lib/booking-errors";
import { dayLabel, rangeLabel } from "@/lib/booking-time";
import { peso } from "@/lib/format";
import { createBooking, startProofUpload, submitProof, type CreatedBooking } from "./actions";

export type Account = { name: string | null; email: string | null; phone: string | null } | null;
type Sel = { start: number; end: number };

/* ---------------------------------------------------------------------------------------------- */
/* booking summary                                                                                 */
/* ---------------------------------------------------------------------------------------------- */

export function BookingSummary(props: { day: string; sel: Sel; paddles: boolean; hourlyRate: number; paddleFee: number; total: number }) {
  const { day, sel, paddles, hourlyRate, paddleFee, total } = props;
  const hours = sel.end - sel.start;
  return (
    <div className="rounded-[var(--radius-card)] border border-line p-4">
      <p className="text-sm text-slate-500">{dayLabel(day)}</p>
      <p className="tabular mt-0.5 text-xl font-bold text-navy-900">{rangeLabel(sel.start, sel.end)}</p>
      <dl className="mt-3 grid gap-1.5 text-[15px]">
        <div className="flex justify-between gap-3">
          <dt className="text-slate-500">
            Court · {hours} {hours === 1 ? "hour" : "hours"} × {peso(hourlyRate)}
          </dt>
          <dd className="tabular font-semibold text-navy-900">{peso(hours * hourlyRate)}</dd>
        </div>
        {paddles && (
          <div className="flex justify-between gap-3">
            <dt className="text-slate-500">Paddle rental</dt>
            <dd className="tabular font-semibold text-navy-900">{peso(paddleFee)}</dd>
          </div>
        )}
        <div className="mt-1 flex justify-between gap-3 border-t border-line pt-2">
          <dt className="font-semibold text-navy-900">Total</dt>
          <dd className="tabular text-lg font-bold text-navy-900">{peso(total)}</dd>
        </div>
      </dl>
    </div>
  );
}

function BackLink({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="-ml-2 inline-flex min-h-12 w-fit items-center gap-1 rounded-full px-2 text-sm font-semibold text-glacier-700 hover:bg-glacier-50 active:bg-glacier-50"
    >
      <ChevronLeft className="size-5" aria-hidden="true" />
      {children}
    </button>
  );
}

/* ---------------------------------------------------------------------------------------------- */
/* step 2: contact details → create the booking                                                    */
/* ---------------------------------------------------------------------------------------------- */

type FieldKey = "name" | "email" | "phone";

export function DetailsStep(props: {
  day: string;
  sel: Sel;
  startAt: string;
  paddles: boolean;
  total: number;
  hourlyRate: number;
  paddleFee: number;
  holdMinutes: number;
  account: Account;
  onBack: () => void;
  onRepick: (message: string) => void;
  onCreated: (booking: CreatedBooking, serverNow: number) => void;
}) {
  const { account } = props;
  const [values, setValues] = useState({ name: "", email: "", phone: "" });
  const [fields, setFields] = useState<Partial<Record<FieldKey, string>>>({});
  const [error, setError] = useState<BookingErrorInfo | null>(null);
  const [pending, start] = useTransition();
  const needName = !account || !account.name;
  const needPhone = !account || !account.phone;

  const set = (k: FieldKey) => (e: React.ChangeEvent<HTMLInputElement>) => {
    setValues((v) => ({ ...v, [k]: e.target.value }));
    if (fields[k]) setFields((f) => ({ ...f, [k]: undefined }));
  };

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    start(async () => {
      const r = await createBooking({
        startAt: props.startAt,
        hours: props.sel.end - props.sel.start,
        paddles: props.paddles,
        name: needName ? values.name : undefined,
        email: account ? undefined : values.email,
        phone: needPhone ? values.phone : undefined,
      });
      if (r.ok) return props.onCreated(r.booking, r.serverNow);
      if (r.error.repick) return props.onRepick(r.error.message);
      setFields(r.fields ?? {});
      setError(r.error);
    });
  }

  return (
    <form onSubmit={submit} noValidate className="grid gap-4 pt-1">
      <BackLink onClick={props.onBack}>Change hours</BackLink>
      <BookingSummary day={props.day} sel={props.sel} paddles={props.paddles} hourlyRate={props.hourlyRate} paddleFee={props.paddleFee} total={props.total} />

      <section aria-labelledby="details-title" className="grid gap-4">
        <div>
          <h3 id="details-title" className="text-[17px] font-semibold text-navy-900">
            Your details
          </h3>
          <p className="mt-0.5 text-sm text-slate-500">
            {account
              ? "We'll use the details on your account."
              : "No account needed. This booking will be saved on this browser."}
          </p>
        </div>

        {error && !error.field && <FormMessage tone="error">{error.message}</FormMessage>}

        {account && (
          <div className="rounded-[var(--radius-control)] bg-ice-50 px-4 py-3 text-[15px]">
            <p className="font-semibold text-navy-900">{account.name ?? "Your account"}</p>
            <p className="text-slate-500">{account.email}</p>
            {account.phone && <p className="tabular text-slate-500">{account.phone}</p>}
            <Link href="/profile" className="mt-1 inline-flex min-h-10 items-center text-sm font-semibold text-glacier-700 underline-offset-4 hover:underline">
              Edit in your profile
            </Link>
          </div>
        )}

        {needName && (
          <Field label="Full name" name="name" autoComplete="name" enterKeyHint="next" value={values.name} onChange={set("name")} error={fields.name} required />
        )}
        {!account && (
          <Field
            label="Email"
            name="email"
            type="email"
            inputMode="email"
            autoComplete="email"
            enterKeyHint="next"
            value={values.email}
            onChange={set("email")}
            error={fields.email}
            required
          />
        )}
        {needPhone && (
          <Field
            label="Mobile number"
            name="phone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            enterKeyHint="done"
            placeholder="09XXXXXXXXX"
            maxLength={16}
            hint={account ? "PH mobile, 11 digits. We'll save it to your profile." : "PH mobile, 11 digits. Only the court owner sees it."}
            value={values.phone}
            onChange={set("phone")}
            error={fields.phone}
            required
          />
        )}

        {!account && (
          <p className="text-sm text-slate-500">
            Have an account?{" "}
            <Link href="/login?next=%2Fbook" className="-mx-1 rounded-md px-1 py-3.5 font-semibold text-glacier-700 underline-offset-4 hover:underline">
              Log in
            </Link>{" "}
            to use your saved details.
          </p>
        )}
      </section>

      <div className="grid gap-2">
        <Button type="submit" variant="cta" className="w-full text-[17px]" disabled={pending}>
          {pending ? <Spinner /> : null}
          {pending ? "Holding your hours…" : `Book and pay ${peso(props.total)}`}
        </Button>
        <p className="text-center text-sm text-slate-500">We hold your hours for {props.holdMinutes} minutes while you pay with GCash or GoTyme.</p>
      </div>
    </form>
  );
}

/* ---------------------------------------------------------------------------------------------- */
/* step 3: payment QR + proof upload                                                               */
/* ---------------------------------------------------------------------------------------------- */

export function PayStep(props: {
  booking: CreatedBooking;
  /** server clock − client clock, so the countdown matches the database */
  skewMs: number;
  qrs: PayQrs;
  holdMinutes: number;
  onExpired: () => void;
  onDone: () => void;
  /** The customer deleted the booking instead of paying. */
  onDeleted: () => void;
}) {
  const { booking } = props;
  return (
    <QrPayStep
      refCode={booking.ref}
      amount={booking.total}
      holdExpiresAt={booking.holdExpiresAt}
      skewMs={props.skewMs}
      qrs={props.qrs}
      closeGuard="Your hours are held while you pay. You can still upload your payment screenshot from My bookings until the timer runs out. Close anyway?"
      expiredText={`No payment proof arrived within ${props.holdMinutes} minutes, so booking ${booking.ref} was released. If you already paid, message the court owner with your receipt.`}
      expiredAction="Pick hours again"
      onExpired={props.onExpired}
      onDone={props.onDone}
      startUpload={async () => {
        const slot = await startProofUpload(booking.id);
        return slot.ok ? { ok: true, path: slot.path, token: slot.uploadToken } : { ok: false, message: slot.error.message };
      }}
      submit={async (path, method) => {
        const saved = await submitProof(booking.id, path, method);
        return saved.ok ? { ok: true } : { ok: false, message: saved.error.message };
      }}
      footnote="Closed this by accident? Upload from My bookings while the timer runs."
      extra={<DeleteUnpaid bookingId={booking.id} onDeleted={props.onDeleted} />}
    />
  );
}

/* ---------------------------------------------------------------------------------------------- */
/* step 4: done                                                                                    */
/* ---------------------------------------------------------------------------------------------- */

export function DoneStep({ booking, isGuest, showMyBookingsLink = true }: { booking: CreatedBooking; isGuest: boolean; showMyBookingsLink?: boolean }) {
  return (
    <div className="grid gap-4 pt-2 text-center">
      <CheckCircle2 className="mx-auto size-12 text-success" aria-hidden="true" />
      <div>
        <p className="text-xl font-semibold text-navy-900">Payment sent for review</p>
        <p className="mt-1 text-[15px] text-slate-500">
          The court owner checks the payment and confirms your booking. Your hours stay held meanwhile.
        </p>
      </div>
      <div className="mx-auto rounded-[var(--radius-control)] bg-info-bg px-4 py-2 text-info">
        <p className="text-sm font-semibold">Pending review</p>
        <p className="tabular text-lg font-bold">{booking.ref}</p>
      </div>
      {isGuest && <p className="text-sm text-slate-500">This booking is saved in My bookings on this browser.</p>}
      {showMyBookingsLink && (
        <Link href="/my-bookings" className={buttonClass("secondary", "w-full")}>
          Go to My bookings
        </Link>
      )}
    </div>
  );
}
