"use client";

import { useEffect, useState } from "react";

/** "4:26 PM" in Asia/Manila. */
function cebuTime(): string {
  return new Date().toLocaleTimeString("en-US", { timeZone: "Asia/Manila", hour: "numeric", minute: "2-digit" });
}

/**
 * Live Cebu time chip, as on the landing nav (DESIGN §6). The time is filled in after the
 * page loads (the server's clock and the visitor's would differ), then every 15 seconds.
 */
export function CebuClock({ className = "" }: { className?: string }) {
  const [time, setTime] = useState<string | null>(null);
  useEffect(() => {
    const tick = () => setTime(cebuTime());
    tick();
    const id = setInterval(tick, 15_000);
    return () => clearInterval(id);
  }, []);

  return (
    <span
      className={`h-10 items-center gap-2 rounded-[12px] bg-white/60 py-0 pr-3.5 pl-2.5 leading-[1.1] whitespace-nowrap text-navy-900 shadow-[inset_0_0_0_1px_rgb(15_27_51/0.07)] ${className}`}
    >
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="size-[18px] flex-none text-[#EC6620]">
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7.5V12l3 2" />
      </svg>
      <span className="sr-only">{time ? `Cebu time ${time}` : "Current time in Cebu"}</span>
      <span aria-hidden="true">
        <b className="block min-w-[58px] text-sm font-extrabold tabular-nums">{time ?? " "}</b>
        <small className="block text-[10.5px] font-bold tracking-[0.06em] text-slate-500 uppercase">Cebu time</small>
      </span>
    </span>
  );
}
