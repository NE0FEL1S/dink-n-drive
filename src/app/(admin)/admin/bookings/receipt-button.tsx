"use client";

import { useState } from "react";
import { ImageIcon } from "lucide-react";
import { PAY_LABELS, type PayMethod } from "@/lib/pay-qr";
import { ImageViewer } from "@/components/ui/image-viewer";

/** "View receipt": opens the booking's receipt in the image viewer (DESIGN §4). */
export function ReceiptButton({ url, code, method }: { url: string | undefined; code: string; method: PayMethod }) {
  const [open, setOpen] = useState(false);
  if (!url) return null;
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`Open the ${PAY_LABELS[method]} receipt for ${code}`}
        className="-ml-2 inline-flex min-h-11 items-center gap-1.5 rounded-full px-2 font-semibold whitespace-nowrap text-glacier-700 hover:bg-glacier-50 hover:underline"
      >
        <ImageIcon className="size-4" aria-hidden="true" />
        View receipt
      </button>
      <ImageViewer src={open ? url : null} alt={`${PAY_LABELS[method]} receipt for ${code}`} title={`${PAY_LABELS[method]} receipt · ${code}`} onClose={() => setOpen(false)} />
    </>
  );
}
