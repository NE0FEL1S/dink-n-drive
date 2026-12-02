import sharp from "sharp";

/**
 * Images for the portfolio screenshots, drawn here so no real file is ever photographed:
 * a placeholder payment QR (the court's real GCash QR must never appear in a public
 * screenshot), plain transfer receipts with no wallet branding, and community photos cut
 * from the court photo already on the landing page.
 */

/** A small seeded random generator, so the images come out the same every run. */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

/** A QR-looking grid with the three corner markers and a "DEMO" label. It doesn't scan. */
export async function placeholderQr(): Promise<Buffer> {
  const n = 29;
  const cell = 20;
  const pad = 40;
  const size = n * cell + pad * 2;
  const rand = rng(7);
  const finder = (x: number, y: number) =>
    x < 8 && y < 8 ? [x, y] : x >= n - 8 && y < 8 ? [x - (n - 7), y] : x < 8 && y >= n - 8 ? [x, y - (n - 7)] : null;
  const rects: string[] = [];
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const f = finder(x, y);
      let on: boolean;
      if (f) {
        const [fx, fy] = f;
        if (fx > 6 || fy > 6 || fx < 0 || fy < 0) on = false;
        else on = fx === 0 || fx === 6 || fy === 0 || fy === 6 || (fx >= 2 && fx <= 4 && fy >= 2 && fy <= 4);
      } else {
        const inLabel = x >= 9 && x <= 19 && y >= 12 && y <= 16;
        on = !inLabel && rand() > 0.52;
      }
      if (on) rects.push(`<rect x="${pad + x * cell}" y="${pad + y * cell}" width="${cell}" height="${cell}"/>`);
    }
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">
    <rect width="100%" height="100%" fill="#fff"/>
    <g fill="#0b2545">${rects.join("")}</g>
    <rect x="${pad + 9 * cell}" y="${pad + 12 * cell}" width="${11 * cell}" height="${5 * cell}" rx="14" fill="#fff"/>
    <text x="50%" y="${pad + 14.5 * cell}" dominant-baseline="middle" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="46" font-weight="800" fill="#ec6620" letter-spacing="4">DEMO</text>
  </svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}

/** A plain "transfer sent" phone screenshot: what a customer or the owner would upload. */
export async function receiptPng(opts: { amount: number; to: string; ref: string; when: string; title?: string }): Promise<Buffer> {
  const w = 720;
  const h = 1280;
  const amount = `₱${opts.amount.toLocaleString("en-PH")}.00`;
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  const row = (y: number, label: string, value: string) => `
    <text x="60" y="${y}" font-size="26" fill="#64748b">${esc(label)}</text>
    <text x="${w - 60}" y="${y}" font-size="26" font-weight="600" fill="#0b2545" text-anchor="end">${esc(value)}</text>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" font-family="Segoe UI, Arial, sans-serif">
    <rect width="100%" height="100%" fill="#eef3f8"/>
    <rect width="100%" height="300" fill="#1d4f91"/>
    <circle cx="${w / 2}" cy="170" r="62" fill="#fff"/>
    <path d="M${w / 2 - 28} 170 l20 20 l38 -40" stroke="#1d9a5b" stroke-width="12" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
    <rect x="40" y="260" width="${w - 80}" height="760" rx="28" fill="#fff"/>
    <text x="${w / 2}" y="350" font-size="32" font-weight="700" fill="#0b2545" text-anchor="middle">${esc(opts.title ?? "Transfer sent")}</text>
    <text x="${w / 2}" y="450" font-size="72" font-weight="800" fill="#0b2545" text-anchor="middle">${amount}</text>
    <line x1="60" y1="520" x2="${w - 60}" y2="520" stroke="#e2e8f0" stroke-width="2"/>
    ${row(590, "Sent to", opts.to)}
    ${row(660, "Amount", amount)}
    ${row(730, "Fee", "₱0.00")}
    ${row(800, "Reference no.", opts.ref)}
    ${row(870, "Date", opts.when)}
    <text x="${w / 2}" y="960" font-size="22" fill="#94a3b8" text-anchor="middle">Sample receipt for demo data</text>
  </svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}

/**
 * Community photos cut from the court photo, with no people in them (the photo's players are
 * real, the demo posters are made up): the tree and sky, the floodlight and fence on the left,
 * the palm and house on the right. The size is in the file name, like real uploads.
 */
export async function communityPhotos(courtPath: string) {
  const src = sharp(courtPath); // 2048 × 1536
  const cut = (left: number, top: number, width: number, height: number, w: number, h: number) =>
    src.clone().extract({ left, top, width, height }).resize(w, h).jpeg({ quality: 84 }).toBuffer();
  return [
    { name: "1200x800.jpg", body: await cut(400, 0, 900, 600, 1200, 800) },
    { name: "600x1200.jpg", body: await cut(0, 360, 410, 820, 600, 1200) },
    { name: "601x1200.jpg", body: await cut(1690, 150, 358, 715, 601, 1200) },
  ];
}
