"use client";

import { ExternalLink, X } from "lucide-react";
import { useEffect, useId, useRef, type ReactNode } from "react";

/**
 * A photo in the middle of the screen (DESIGN §4 "Image viewer"): receipts and refund
 * screenshots in the admin tables. A dark backdrop, the image as large as fits, an ✕ button
 * top-right; Esc or a click on the backdrop closes it too. `aside` puts details and actions
 * beside the photo on laptops (under it on phones), e.g. Approve / Reject for a payment.
 */
export function ImageViewer({
  src,
  alt,
  title,
  onClose,
  aside,
}: {
  /** null = closed */
  src: string | null;
  alt: string;
  title: string;
  onClose: () => void;
  aside?: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const open = src !== null;

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    else if (!open && dialog.open) dialog.close();
  }, [open]);
  useEffect(() => {
    const dialog = ref.current;
    return () => dialog?.close(); // also when the page hides it (cacheComponents keeps routes mounted)
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      className="image-viewer"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        // the backdrop and the empty area around the panel close it; the panel itself doesn't
        if (e.target === e.currentTarget) onClose();
      }}
    >
      {open && (
        <div
          className="relative grid max-h-full w-full max-w-[1100px] grid-rows-[auto_minmax(0,1fr)] gap-3 overflow-y-auto rounded-[20px] bg-white p-4 shadow-[0_24px_60px_rgb(4_24_48/0.4)] sm:p-5 lg:grid-cols-[minmax(0,1fr)_320px] lg:grid-rows-[auto_minmax(0,1fr)] lg:gap-x-6"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center gap-3 pr-12 lg:col-span-2">
            <h2 id={titleId} className="font-display text-[20px] leading-7 font-semibold text-navy-900">
              {title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="absolute top-2.5 right-2.5 grid size-11 place-items-center rounded-full bg-ice-50 text-navy-900 hover:bg-ice-100 active:bg-ice-100"
          >
            <X className="size-6" aria-hidden="true" />
          </button>

          <div className="grid min-h-0 content-start gap-2">
            {/* eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL from a private bucket */}
            <img
              src={src}
              alt={alt}
              className="max-h-[min(72dvh,760px)] w-full rounded-[var(--radius-control)] border border-line bg-ice-100 object-contain"
            />
            <a
              href={src}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 w-fit items-center gap-1.5 text-sm font-semibold text-glacier-700 hover:underline"
            >
              <ExternalLink className="size-4" aria-hidden="true" />
              Open full size
            </a>
          </div>

          {aside && <div className="grid content-start gap-3">{aside}</div>}
        </div>
      )}
    </dialog>
  );
}
