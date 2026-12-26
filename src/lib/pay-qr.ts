import { SUPABASE_URL } from "@/lib/supabase/env";

/** The two ways to pay. The same values are checked in the database (payment_method). */
export const PAY_METHODS = ["gcash", "gotyme"] as const;
export type PayMethod = (typeof PAY_METHODS)[number];
export const PAY_LABELS: Record<PayMethod, string> = { gcash: "GCash", gotyme: "GoTyme" };

/** A stored payment_method; receipts from before the choice existed (null) were paid by GCash. */
export const payMethod = (stored: string | null | undefined): PayMethod => (stored === "gotyme" ? "gotyme" : "gcash");

export type PayQr = { url: string; downloadUrl: string };
export type PayQrs = Record<PayMethod, PayQr | null>;

/** Public URLs of a payment QR in the site-assets bucket (plain + a "download" variant for Save QR). */
export function payQr(method: PayMethod, path: string | null | undefined): PayQr | null {
  if (!path) return null;
  const url = `${SUPABASE_URL}/storage/v1/object/public/site-assets/${path.split("/").map(encodeURIComponent).join("/")}`;
  return { url, downloadUrl: `${url}?download=flick-n-dink-${method}-qr.jpg` };
}

export function payQrs(s: { gcash_qr_path: string | null; gotyme_qr_path: string | null }): PayQrs {
  return { gcash: payQr("gcash", s.gcash_qr_path), gotyme: payQr("gotyme", s.gotyme_qr_path) };
}
