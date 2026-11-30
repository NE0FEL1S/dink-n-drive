"use client";

import { useState } from "react";
import { Check, Share2 } from "lucide-react";

/** Shares the session's link (the phone's share sheet), or copies it where sharing isn't available. */
export function ShareButton({ title }: { title: string }) {
  const [copied, setCopied] = useState(false);

  async function share() {
    const url = window.location.href;
    try {
      if (navigator.share) {
        await navigator.share({ title, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // the share sheet was closed, or copying isn't allowed: nothing to do
    }
  }

  return (
    <button
      type="button"
      onClick={share}
      className="inline-flex min-h-11 touch-manipulation items-center gap-1.5 rounded-full border border-line bg-white px-4 text-sm font-semibold text-navy-900 hover:bg-ice-50 active:bg-ice-100"
    >
      {copied ? <Check className="size-4 text-success" aria-hidden="true" /> : <Share2 className="size-4 text-navy-700" aria-hidden="true" />}
      {copied ? "Link copied" : "Share"}
    </button>
  );
}
