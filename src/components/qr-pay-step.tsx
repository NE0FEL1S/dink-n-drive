"use client";

import { Download, ImageUp, Timer } from "lucide-react";
import Image from "next/image";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { useCloseGuard } from "@/components/close-guard";
import { Button, buttonClass, Spinner } from "@/components/ui/button";
import { FormMessage } from "@/components/ui/field";
import { PAY_LABELS, PAY_METHODS, type PayMethod, type PayQrs } from "@/lib/pay-qr";
import { peso } from "@/lib/format";
import { createClient } from "@/lib/supabase/client";

type UploadPhase = "idle" | "compressing" | "uploading" | "saving";

export type UploadSlot = { ok: true; path: string; token: string } | { ok: false; message: string };
export type Saved = { ok: true } | { ok: false; message: string };

type Props = {
  /** Shown on the timer row ("DND-7K3Q9"); left out when it isn't known. */
  refCode?: string;
  amount: number;
  holdExpiresAt: string;
  /** server clock − client clock, so the countdown matches the database */
  skewMs: number;
  /** The court's QR for each way to pay; one without a QR isn't offered. */
  qrs: PayQrs;
  /** Asked before closing while the hold runs. */
  closeGuard: string;
  expiredText: string;
  expiredAction: string;
  onExpired: () => void;
  onDone: () => void;
  /** Checks the caller may upload and returns a one-time signed upload slot in payment-proofs. */
  startUpload: () => Promise<UploadSlot>;
  /** Records the uploaded screenshot (→ waiting for review). */
  submit: (path: string, method: PayMethod) => Promise<Saved>;
  footnote: string;
  /** Below the footnote, hidden while the receipt uploads (e.g. "Delete this booking"). */
  extra?: ReactNode;
};

/**
 * Payment step (SPEC §5, §13): countdown, the amount, GCash or GoTyme, the court's QR with "Save
 * QR to Photos", and the receipt upload (compressed in the browser, sent to a signed URL, then
 * recorded). Used by booking checkout, My bookings and Open play.
 */
export function QrPayStep(props: Props) {
  const { qrs, amount } = props;
  const offered = PAY_METHODS.filter((m) => qrs[m]);
  const [method, setMethod] = useState<PayMethod>(offered[0] ?? "gcash");
  const qr = qrs[method];
  const app = PAY_LABELS[method];
  const id = useId();
  const deadline = Date.parse(props.holdExpiresAt);
  const [left, setLeft] = useState(() => Math.max(0, deadline - (Date.now() + props.skewMs)));
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [phase, setPhase] = useState<UploadPhase>("idle");
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const busy = phase !== "idle";
  const expired = left <= 0 && !busy;

  useCloseGuard(expired ? null : props.closeGuard);

  useEffect(() => {
    const t = window.setInterval(() => setLeft(Math.max(0, deadline - (Date.now() + props.skewMs))), 1000);
    return () => window.clearInterval(t);
  }, [deadline, props.skewMs]);

  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview]);

  function choose(f: File | undefined) {
    setError(null);
    if (!f) return;
    if (!f.type.startsWith("image/")) return setError("Please choose a photo or screenshot (JPG or PNG).");
    if (f.size > 25 * 1024 * 1024) return setError("That file is too big. Please choose a screenshot.");
    setFile(f);
    setPreview(URL.createObjectURL(f));
  }

  async function upload() {
    if (!file) return;
    setError(null);
    try {
      setPhase("compressing");
      const { default: compress } = await import("browser-image-compression");
      const small = await compress(file, { maxSizeMB: 0.8, maxWidthOrHeight: 1800, fileType: "image/jpeg", initialQuality: 0.85, useWebWorker: true });

      setPhase("uploading");
      const slot = await props.startUpload();
      if (!slot.ok) throw new Error(slot.message);
      const { error: upErr } = await createClient().storage.from("payment-proofs").uploadToSignedUrl(slot.path, slot.token, small, { contentType: "image/jpeg" });
      if (upErr) throw new Error("The upload didn't go through. Check your connection and try again.");

      setPhase("saving");
      const saved = await props.submit(slot.path, method);
      if (!saved.ok) throw new Error(saved.message);
      props.onDone();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong. Please try again.");
      setPhase("idle");
    }
  }

  if (expired) {
    return (
      <div className="grid gap-4 pt-2 text-center">
        <Timer className="mx-auto size-10 text-slate-500" aria-hidden="true" />
        <div>
          <p className="text-lg font-semibold text-navy-900">Time&apos;s up</p>
          <p className="mt-1 text-[15px] text-slate-500">{props.expiredText}</p>
        </div>
        <Button variant="secondary" className="w-full" onClick={props.onExpired}>
          {props.expiredAction}
        </Button>
      </div>
    );
  }

  const mm = Math.floor(left / 60000);
  const ss = Math.floor((left % 60000) / 1000);

  return (
    <div className="grid gap-4 pt-1">
      <div className="flex items-center gap-3 rounded-[var(--radius-control)] bg-warning-bg px-4 py-3 text-warning" role="timer" aria-live="off">
        <Timer className="size-5 shrink-0" aria-hidden="true" />
        <p className="text-[15px] font-semibold">
          Pay within <span className="tabular">{mm}:{String(ss).padStart(2, "0")}</span>
        </p>
        {props.refCode && <span className="ml-auto text-sm font-semibold tabular">{props.refCode}</span>}
      </div>

      <div className="text-center">
        <p className="text-sm font-semibold text-slate-500">Send exactly</p>
        <p className="tabular font-display text-[40px] leading-[44px] font-semibold text-navy-900">{peso(amount)}</p>
        <p className="text-sm text-slate-500">via {app}</p>
      </div>

      {offered.length > 1 && (
        <fieldset disabled={busy}>
          <legend className="mb-2 text-sm font-semibold text-navy-900">Pay with</legend>
          <div className="grid grid-cols-2 gap-1 rounded-[14px] bg-ice-100 p-1">
            {offered.map((m) => (
              <label
                key={m}
                className={
                  "flex min-h-12 cursor-pointer touch-manipulation items-center justify-center gap-2 rounded-[10px] px-3 text-[15px] font-bold transition-colors duration-150 " +
                  "has-focus-visible:ring-2 has-focus-visible:ring-orange-500 " +
                  (m === method ? "bg-white text-navy-900 shadow-[var(--shadow-soft)]" : "text-slate-500 hover:text-navy-900")
                }
              >
                <input type="radio" name={`${id}-method`} value={m} checked={m === method} onChange={() => setMethod(m)} className="sr-only" />
                <span className={"size-2.5 rounded-full " + (m === "gcash" ? "bg-[#005CE5]" : "bg-[#00D5DC]")} aria-hidden="true" />
                {PAY_LABELS[m]}
              </label>
            ))}
          </div>
        </fieldset>
      )}

      <div className="rounded-[var(--radius-card)] border border-line bg-white p-3">
        {qr ? (
          <>
            <Image
              key={method}
              src={qr.url}
              alt={`${app} QR code for paying Flick n' Dink`}
              width={1056}
              height={1701}
              unoptimized
              className="mx-auto h-auto w-full max-w-[240px] rounded-[var(--radius-control)]"
            />
            <a href={qr.downloadUrl} download className={buttonClass("secondary", "mt-3 w-full")}>
              <Download className="size-5" aria-hidden="true" />
              Save QR to Photos
            </a>
          </>
        ) : (
          <p className="px-2 py-6 text-center text-[15px] text-slate-500">The payment QR isn&apos;t set up yet. Please message the court owner to pay.</p>
        )}
        <ol className="mt-3 grid gap-1.5 text-[15px] text-navy-700">
          <li>
            <b className="text-orange-600">1</b> {method === "gcash" ? (
              <>
                Open GCash → <b>Scan QR</b> → <b>Upload QR</b>, and pick the saved QR.
              </>
            ) : (
              <>
                Open GoTyme, choose to <b>pay by QR</b>, and pick the saved QR from your photos.
              </>
            )}
          </li>
          <li>
            <b className="text-orange-600">2</b> Pay <b className="tabular">{peso(amount)}</b> and screenshot the receipt.
          </li>
          <li>
            <b className="text-orange-600">3</b> Upload the screenshot below.
          </li>
        </ol>
        <p className="mt-2 text-sm text-slate-500">On iPhone you can also long-press the QR and tap “Save to Photos”. Paying from a different bank or e-wallet may add a transfer fee.</p>
      </div>

      <section aria-labelledby={`${id}-proof`} className="grid gap-3">
        <h3 id={`${id}-proof`} className="text-[17px] font-semibold text-navy-900">
          Upload your {app} receipt
        </h3>
        {error && <FormMessage tone="error">{error}</FormMessage>}
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          className="sr-only"
          id={`${id}-file`}
          data-proof-file
          onChange={(e) => choose(e.target.files?.[0])}
          disabled={busy}
        />
        {preview ? (
          <div className="flex items-center gap-3 rounded-[var(--radius-control)] border border-line p-3">
            {/* eslint-disable-next-line @next/next/no-img-element -- local preview of the chosen file (blob: URL) */}
            <img src={preview} alt={`Your ${app} receipt`} className="h-20 w-16 rounded-lg object-cover" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[15px] font-semibold text-navy-900">{file?.name ?? "Screenshot"}</p>
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                disabled={busy}
                className="inline-flex min-h-10 items-center text-sm font-semibold text-glacier-700 underline-offset-4 hover:underline disabled:opacity-50"
              >
                Change
              </button>
            </div>
          </div>
        ) : (
          <label
            htmlFor={`${id}-file`}
            className="flex min-h-32 cursor-pointer flex-col items-center justify-center gap-2 rounded-[var(--radius-card)] border-2 border-dashed border-line bg-ice-50 px-4 py-6 text-center hover:border-orange-500/50 active:bg-ice-100"
          >
            <ImageUp className="size-8 text-orange-500" aria-hidden="true" />
            <span className="text-[15px] font-semibold text-navy-900">Choose screenshot</span>
            <span className="text-sm text-slate-500">From your photos or camera</span>
          </label>
        )}
        <Button variant="cta" className="w-full text-[17px]" onClick={upload} disabled={!file || busy}>
          {busy && <Spinner />}
          {phase === "compressing" ? "Preparing photo…" : phase === "uploading" ? "Uploading…" : phase === "saving" ? "Sending…" : "Send payment proof"}
        </Button>
        <p className="text-center text-sm text-slate-500">{props.footnote}</p>
        {!busy && props.extra}
      </section>
    </div>
  );
}
