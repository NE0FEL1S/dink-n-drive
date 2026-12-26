"use client";

import { Timer, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { ConfirmDeleteUnpaid, deleteButtonClass } from "@/components/delete-unpaid";
import { Button } from "@/components/ui/button";
import { dayLabel, rangeLabel } from "@/lib/booking-time";
import type { HeldBooking } from "./actions";

/**
 * Above the hours (DESIGN §5): the customer's own bookings that still wait for payment, so they
 * can finish one or delete it instead of finding its hours "Booked" and waiting for the timer.
 */
export function HeldBookings({
  held,
  skewMs,
  onPay,
  onDeleted,
}: {
  held: HeldBooking[];
  /** server clock − client clock */
  skewMs: number;
  onPay: (b: HeldBooking) => void;
  onDeleted: (b: HeldBooking) => void;
}) {
  const [now, setNow] = useState(() => Date.now() + skewMs);
  const [asking, setAsking] = useState<string | null>(null);
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now() + skewMs), 1000);
    return () => window.clearInterval(id);
  }, [skewMs]);

  const live = held.filter((b) => Date.parse(b.holdExpiresAt) > now);
  if (live.length === 0) return null;
  return (
    <ul aria-label="Waiting for your payment" className="mb-4 grid gap-2">
      {live.map((b) => {
        const left = Date.parse(b.holdExpiresAt) - now;
        return (
          <li key={b.id} className="grid gap-3 rounded-[var(--radius-card)] bg-warning-bg p-3 pl-4">
            <div className="flex items-center gap-2">
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-1.5 text-sm font-semibold text-warning">
                  <Timer className="size-4 shrink-0" aria-hidden="true" />
                  <span>
                    Not paid yet · <span className="tabular">{Math.floor(left / 60000)}:{String(Math.floor((left % 60000) / 1000)).padStart(2, "0")}</span>
                  </span>
                </p>
                <p className="text-[15px] leading-5 font-semibold text-navy-900">
                  {dayLabel(b.day)} · <span className="whitespace-nowrap">{rangeLabel(b.startHour, b.endHour)}</span>
                </p>
              </div>
              {asking !== b.id && (
                <>
                  <Button variant="secondary" className="px-4!" onClick={() => onPay(b)}>
                    Pay
                  </Button>
                  <Button variant="secondary" className={`size-12 px-0! ${deleteButtonClass}`} aria-label={`Delete booking ${b.ref}`} title="Delete booking" onClick={() => setAsking(b.id)}>
                    <Trash2 className="size-5" aria-hidden="true" />
                  </Button>
                </>
              )}
            </div>
            {asking === b.id && (
              <ConfirmDeleteUnpaid
                bookingId={b.id}
                onKeep={() => setAsking(null)}
                onDeleted={() => {
                  setAsking(null);
                  onDeleted(b);
                }}
              />
            )}
          </li>
        );
      })}
    </ul>
  );
}
