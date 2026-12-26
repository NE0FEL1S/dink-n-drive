"use client";

import { Trash2 } from "lucide-react";
import { useState, useTransition } from "react";
import { cancelUnpaidBooking } from "@/app/(site)/my-bookings/actions";
import { Button, Spinner } from "@/components/ui/button";
import { FormMessage } from "@/components/ui/field";

export const deleteButtonClass = "text-danger! hover:bg-danger-bg! active:bg-danger-bg!";

/**
 * The question before an unpaid booking is deleted (SPEC §6: free and instant). It warns about
 * money already sent, because a deleted booking can't take a receipt anymore.
 */
export function ConfirmDeleteUnpaid({ bookingId, onDeleted, onKeep }: { bookingId: string; onDeleted: () => void; onKeep: () => void }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="grid gap-3">
      <p className="text-[15px] leading-6 text-navy-700">
        It&apos;s free, and the hours open up right away. <b>Already sent the payment?</b> Keep the booking and upload your receipt instead.
      </p>
      {error && <FormMessage tone="error">{error}</FormMessage>}
      <div className="grid grid-cols-[1fr_auto] gap-2">
        <Button variant="secondary" className="px-3!" onClick={onKeep} disabled={pending}>
          Keep it
        </Button>
        <Button
          variant="secondary"
          className={`border-danger/30! px-4! whitespace-nowrap ${deleteButtonClass}`}
          disabled={pending}
          onClick={() =>
            start(async () => {
              const r = await cancelUnpaidBooking(bookingId);
              if (r.ok) onDeleted();
              else setError(r.error.message);
            })
          }
        >
          {pending ? <Spinner /> : <Trash2 className="size-5" aria-hidden="true" />}
          Yes, delete
        </Button>
      </div>
    </div>
  );
}

/** The payment step's "Delete this booking": a quiet bin button that asks first, in place. */
export function DeleteUnpaid({ bookingId, onDeleted }: { bookingId: string; onDeleted: () => void }) {
  const [asking, setAsking] = useState(false);
  if (!asking) {
    return (
      <Button variant="ghost" className={`w-full ${deleteButtonClass}`} onClick={() => setAsking(true)}>
        <Trash2 className="size-5" aria-hidden="true" />
        Delete this booking
      </Button>
    );
  }
  return (
    <div role="group" aria-label="Delete this booking?" className="grid gap-1 rounded-[var(--radius-card)] border border-line p-4">
      <p className="font-semibold text-navy-900">Delete this booking?</p>
      <ConfirmDeleteUnpaid bookingId={bookingId} onDeleted={onDeleted} onKeep={() => setAsking(false)} />
    </div>
  );
}
