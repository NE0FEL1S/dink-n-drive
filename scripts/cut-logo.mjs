/**
 * Cuts the blue background out of the court's logo and writes the sizes the site uses.
 * Run after changing the artwork: `node scripts/cut-logo.mjs`
 * - src/assets/logo.webp: header, landing nav, admin sidebar
 * - src/assets/og/logo.png: the link-preview card (ImageResponse can't read WebP)
 */
import sharp from "sharp";
const SRC = "docs/reference/UI reference/Flick n Dink Sporty Pickleball Logo.png";
const EDGE = 4; // px around the background where edges are blended

(async () => {
  const { data, info } = await sharp(SRC).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;
  const bg = [0, 1, 2].map((c) => data[(12 * w + 12) * 3 + c]);
  // How opaque each pixel must be to give its colour over the background blue ("color to alpha").
  const need = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    for (let c = 0; c < 3; c++) {
      const d = data[i * 3 + c] - bg[c];
      need[i] = Math.max(need[i], d > 0 ? d / (255 - bg[c] || 1) : -d / (bg[c] || 1));
    }
  }
  const isBg = (i) => need[i] < 0.14;
  const near = new Uint8Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (isBg(y * w + x))
        for (let dy = -EDGE; dy <= EDGE; dy++)
          for (let dx = -EDGE; dx <= EDGE; dx++) {
            const X = x + dx, Y = y + dy;
            if (X >= 0 && Y >= 0 && X < w && Y < h) near[Y * w + X] = 1;
          }
  const out = Buffer.alloc(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    // Pure tints of the background (the white swooshes and glows): white, as see-through as they are pale.
    const t = [0, 1, 2].map((c) => (data[i * 3 + c] - bg[c]) / (255 - bg[c]));
    const tint = t[0] > 0.02 && Math.abs(t[0] - t[1]) < 0.25 && t[2] > -0.3;
    if (tint) {
      out.fill(255, i * 4, i * 4 + 3);
      out[i * 4 + 3] = Math.round(255 * Math.min(1, Math.max(0, (t[0] - 0.08) / 0.8)));
      continue;
    }
    const a = !near[i] && need[i] > 0.35 ? 1 : Math.min(1, Math.max(0, (need[i] - 0.14) / 0.66));
    for (let c = 0; c < 3; c++) out[i * 4 + c] = a ? Math.min(255, Math.max(0, Math.round((data[i * 3 + c] - (1 - a) * bg[c]) / a))) : 255;
    out[i * 4 + 3] = Math.round(a * 255);
  }
  const cut = await sharp(out, { raw: { width: w, height: h, channels: 4 } }).trim({ threshold: 1 }).png().toBuffer();
  console.log("background", bg);
  console.log("webp", await sharp(cut).resize({ height: 200 }).webp({ quality: 90 }).toFile("src/assets/logo.webp"));
  console.log("og", await sharp(cut).resize({ height: 400 }).png({ palette: true, quality: 90 }).toFile("src/assets/og/logo.png"));
})();
