import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { logoMarkupString } from "@/components/logo-mark";

/**
 * The link-preview card (Facebook, Messenger, LinkedIn, X, portfolio links), 1200×630.
 * The landing page's look: the deep-blue sky, the logo, "Book your hour. / Own the
 * kitchen." in Fraunces, and the court photo in a tilted white frame like the landing's
 * "The real court" card. Built once at build time. No prices or hours here, so it never
 * goes stale when the owner changes Settings.
 */

export const alt = "Dink n' Drive: book Luyang's pickleball court by the hour and pay with GCash";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

// Literal paths, read once at module load, so Next.js traces the files into the server bundle.
const fraunces = await readFile(join(process.cwd(), "src/assets/og/fraunces-700.woff"));
const frauncesItalic = await readFile(join(process.cwd(), "src/assets/og/fraunces-600-italic.woff"));
const jakarta = await readFile(join(process.cwd(), "src/assets/og/jakarta-600.woff"));
const jakartaBold = await readFile(join(process.cwd(), "src/assets/og/jakarta-800.woff"));
const court = await readFile(join(process.cwd(), "src/assets/og/court.jpg"));

export default async function OpengraphImage() {
  const logo = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40" width="72" height="72">${logoMarkupString("og")}</svg>`;
  const chip = (text: string) => (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 10,
        padding: "10px 20px",
        borderRadius: 999,
        background: "rgba(255,255,255,0.16)",
        border: "1px solid rgba(255,255,255,0.35)",
        color: "#fff",
        fontSize: 22,
        fontFamily: "Jakarta",
        fontWeight: 600,
      }}
    >
      <div style={{ width: 10, height: 10, borderRadius: 999, background: "#FB8C47" }} />
      {text}
    </div>
  );

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          position: "relative",
          background: "linear-gradient(180deg, #123E6B 0%, #1E5F98 38%, #3F82BD 68%, #8DBBE0 100%)",
          fontFamily: "Jakarta",
        }}
      >
        {/* a warm horizon glow, like the landing sky */}
        <div
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            bottom: 0,
            height: 220,
            background: "linear-gradient(180deg, rgba(244,230,218,0) 0%, rgba(244,214,190,0.55) 100%)",
          }}
        />

        {/* left: brand and headline */}
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", width: 690, padding: "0 0 0 72px", gap: 26 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
            {/* eslint-disable-next-line @next/next/no-img-element -- ImageResponse needs a plain img */}
            <img src={`data:image/svg+xml;base64,${Buffer.from(logo).toString("base64")}`} width={72} height={72} alt="" />
            <div style={{ display: "flex", flexDirection: "column" }}>
              <div style={{ display: "flex", fontFamily: "Fraunces", fontSize: 40, color: "#fff", letterSpacing: -0.5 }}>
                Dink&nbsp;<span style={{ fontFamily: "FrauncesItalic", color: "#FB8C47" }}>n&apos;</span>&nbsp;Drive
              </div>
              <div style={{ fontSize: 16, fontWeight: 800, letterSpacing: 4, color: "rgba(255,255,255,0.8)" }}>PICKLEBALL · LUYANG, CEBU</div>
            </div>
          </div>

          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ fontFamily: "Fraunces", fontSize: 86, lineHeight: 1.02, color: "#fff", letterSpacing: -2 }}>Book your hour.</div>
            <div style={{ fontFamily: "FrauncesItalic", fontSize: 80, lineHeight: 1.1, color: "#FB8C47", letterSpacing: -1.5 }}>Own the kitchen.</div>
          </div>

          <div style={{ display: "flex", gap: 12 }}>
            {chip("Book by the hour")}
            {chip("Pay with GCash")}
            {chip("Open play")}
          </div>
        </div>

        {/* right: the court photo in a tilted white frame */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "center", flex: 1, paddingRight: 40 }}>
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              padding: 14,
              paddingBottom: 18,
              background: "#fff",
              borderRadius: 26,
              transform: "rotate(-4deg)",
              boxShadow: "0 24px 60px rgba(4,24,48,0.35)",
            }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- ImageResponse needs a plain img */}
            <img src={`data:image/jpeg;base64,${court.toString("base64")}`} width={400} height={300} alt="" style={{ borderRadius: 16, objectFit: "cover" }} />
            <div style={{ display: "flex", flexDirection: "column", padding: "14px 6px 0" }}>
              <div style={{ fontFamily: "Fraunces", fontSize: 30, color: "#0F1B33" }}>The real court</div>
              <div style={{ fontSize: 18, fontWeight: 600, color: "#5B6B82" }}>Luyang, Cebu</div>
            </div>
          </div>
        </div>
      </div>
    ),
    {
      ...size,
      fonts: [
        { name: "Fraunces", data: fraunces, weight: 700, style: "normal" },
        { name: "FrauncesItalic", data: frauncesItalic, weight: 600, style: "italic" },
        { name: "Jakarta", data: jakarta, weight: 600, style: "normal" },
        { name: "Jakarta", data: jakartaBold, weight: 800, style: "normal" },
      ],
    },
  );
}
