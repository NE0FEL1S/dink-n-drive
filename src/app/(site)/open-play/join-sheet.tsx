"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { CheckCircle2, Clock3, Trash2 } from "lucide-react";
import { QrPayStep } from "@/components/qr-pay-step";
import { Button, buttonClass, Spinner } from "@/components/ui/button";
import { FormMessage } from "@/components/ui/field";
import { Sheet } from "@/components/ui/sheet";
import type { PayQrs } from "@/lib/pay-qr";
import { peso } from "@/lib/format";
import { cancelRegistration, joinOpenPlay, startRegistrationUpload, submitRegistrationProof } from "./actions";

type Spot = { id: string; ref?: string; fee: number; holdExpiresAt: string; skewMs: number };

type Common = {
  /** "Sat, Dec 6 · 6:00 – 9:00 PM · Intermediate" */
  summary: string;
  qrs: PayQrs;
  holdMinutes: number;
};

/**
 * "Join · ₱150" on a session's page (SPEC §13): confirm → payment (the spot is held for
 * the hold time) → sent for review. Closing at any point refreshes the page so the spots and
 * the player's own status are current.
 */
export function JoinButton({ openPlayId, fee, ...common }: Common & { openPlayId: string; fee: number }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="cta" className="min-h-14 w-full text-[17px] tabular-nums" onClick={() => setOpen(true)}>
        Join · {peso(fee)}
      </Button>
      <JoinFlow open={open} onClose={() => setOpen(false)} start={{ kind: "confirm", openPlayId, fee }} {...common} />
    </>
  );
}

/** For a spot already held: back to the payment step. */
export function PayNowButton({ spot, ...common }: Common & { spot: Omit<Spot, "skewMs"> & { serverNow: number } }) {
  const [open, setOpen] = useState(false);
  const [skewMs] = useState(() => spot.serverNow - Date.now());
  return (
    <>
      <Button variant="cta" className="min-h-14 w-full text-[17px]" onClick={() => setOpen(true)}>
        Pay now
      </Button>
      <JoinFlow open={open} onClose={() => setOpen(false)} start={{ kind: "pay", spot: { ...spot, skewMs } }} {...common} />
    </>
  );
}

type Start = { kind: "confirm"; openPlayId: string; fee: number } | { kind: "pay"; spot: Spot };

function JoinFlow({ open, onClose, start, summary, qrs, holdMinutes }: Common & { open: boolean; onClose: () => void; start: Start }) {
  const router = useRouter();
  const [spot, setSpot] = useState<Spot | null>(start.kind === "pay" ? start.spot : null);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, begin] = useTransition();

  const close = () => {
    onClose();
    setError(null);
    if (done) setDone(false);
    if (start.kind === "confirm") setSpot(null);
    router.refresh();
  };

  const title = done ? "Payment sent" : spot ? "Pay to keep your spot" : "Join this open play?";

  return (
    <Sheet open={open} title={title} onClose={close}>
      {done ? (
        <div className="grid gap-4 pt-2 text-center">
          <CheckCircle2 className="mx-auto size-12 text-success" aria-hidden="true" />
          <div>
            <p className="text-xl font-semibold text-navy-900">Payment sent for review</p>
            <p className="mt-1 text-[15px] text-slate-500">
              The court owner checks your payment. Once it&apos;s confirmed, you&apos;re on the list. Your spot stays held meanwhile.
            </p>
          </div>
          <Button variant="primary" className="w-full" onClick={close}>
            Done
          </Button>
        </div>
      ) : spot ? (
        <QrPayStep
          refCode={spot.ref}
          amount={spot.fee}
          holdExpiresAt={spot.holdExpiresAt}
          skewMs={spot.skewMs}
          qrs={qrs}
          closeGuard="Your spot is held while you pay. You can come back to pay from this page or My bookings until the timer runs out. Close anyway?"
          expiredText={`No payment arrived within ${holdMinutes} minutes, so your spot was released. If you already paid, message the court owner with your receipt.`}
          expiredAction="Close"
          onExpired={close}
          onDone={() => setDone(true)}
          startUpload={() => startRegistrationUpload(spot.id)}
          submit={(path, method) => submitRegistrationProof(spot.id, path, method)}
          footnote="Closed this by accident? Pay from this page or My bookings while the timer runs."
        />
      ) : (
        start.kind === "confirm" && (
          <div className="grid gap-4">
            <p className="text-[15px] leading-6 text-navy-700">{summary}</p>
            <div className="flex items-center justify-between gap-3 rounded-[var(--radius-control)] bg-ice-50 px-4 py-3">
              <p className="text-sm leading-5 font-semibold text-navy-700">
                Fee per player
                <br />
                by GCash or GoTyme
              </p>
              <p className="font-display text-[28px] leading-8 font-semibold text-navy-900 tabular-nums">{peso(start.fee)}</p>
            </div>
            <p className="flex items-start gap-3 text-[15px] leading-6 text-navy-700">
              <Clock3 className="mt-0.5 size-5 shrink-0 text-orange-600" aria-hidden="true" />
              <span>
                Your spot is held for <b className="font-semibold text-navy-900">{holdMinutes} minutes</b> while you pay and send the screenshot. The fee isn&apos;t
                refunded if you drop out later, only if the court owner cancels the session.
              </span>
            </p>
            {error && <FormMessage tone="error">{error}</FormMessage>}
            <div className="grid gap-3">
              <button
                type="button"
                disabled={pending}
                aria-busy={pending || undefined}
                className={buttonClass("cta", "relative w-full text-[17px]")}
                onClick={() =>
                  begin(async () => {
                    setError(null);
                    const r = await joinOpenPlay(start.openPlayId);
                    if (!r.ok) return setError(r.error);
                    setSpot({ ...r.registration, skewMs: r.serverNow - Date.now() });
                  })
                }
              >
                <span className={pending ? "invisible" : undefined}>Hold my spot and pay</span>
                {pending && (
                  <span className="absolute inset-0 grid place-items-center">
                    <Spinner />
                  </span>
                )}
              </button>
              <Button variant="ghost" className="w-full" onClick={close} disabled={pending}>
                Not now
              </Button>
            </div>
          </div>
        )
      )}
    </Sheet>
  );
}

/** Gives back an unpaid spot, after an inline "are you sure". */
export function CancelSpotButton({ registrationId }: { registrationId: string }) {
  const router = useRouter();
  const [asking, setAsking] = useState(false);
  const [pending, begin] = useTransition();
  const [error, setError] = useState<string | null>(null);

  if (!asking) {
    return (
      <button
        type="button"
        onClick={() => setAsking(true)}
        className="mx-auto inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-danger hover:bg-danger-bg active:bg-danger-bg"
      >
        <Trash2 className="size-4" aria-hidden="true" />
        Give up my spot
      </button>
    );
  }
  return (
    <div className="grid gap-2 rounded-[12px] border border-line p-3">
      <p className="text-[15px] text-navy-700">Give up your spot? Nothing was paid, so nothing is lost. Someone else can take it.</p>
      {error && <FormMessage tone="error">{error}</FormMessage>}
      <div className="grid grid-cols-2 gap-2">
        <Button variant="secondary" className="min-h-11" onClick={() => setAsking(false)} disabled={pending}>
          Keep it
        </Button>
        <button
          type="button"
          disabled={pending}
          onClick={() =>
            begin(async () => {
              const r = await cancelRegistration(registrationId);
              if (!r.ok) return setError(r.error);
              router.refresh();
            })
          }
          className={buttonClass("secondary", "min-h-11 border-danger/30! text-danger! hover:bg-danger-bg! active:bg-danger-bg!")}
        >
          {pending ? <Spinner /> : "Yes, give it up"}
        </button>
      </div>
    </div>
  );
}
