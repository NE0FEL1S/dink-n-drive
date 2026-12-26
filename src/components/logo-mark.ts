/**
 * The small Flick n' Dink mark, for places too small for the full logo: the browser tab, the
 * home-screen icon and the installed app. `src/app/icon.svg` is a static copy of
 * logoMarkupString("t"); regenerate it if this file changes.
 *
 * Concept: the logo's lime paddle flicking its pickleball, navy outlines with a white edge,
 * on the logo's sky blue. The full artwork is in `src/assets/logo.webp` (see logo.tsx).
 * 40×40 grid.
 */
const TILE_TOP = "#22B4FA";
const TILE_BOTTOM = "#0090DD";
const NAVY = "#071A45";
const LIME = "#D6FA05";

/** The paddle, drawn upright around 0,0 and then tilted like the one in the logo. */
const HEAD = `<rect x="-7.6" y="-13" width="15.2" height="17.5" rx="5"`;
const HANDLE = `<rect x="-2.1" y="3.5" width="4.2" height="10.5" rx="1.6"`;
const BALL = { cx: 31.2, cy: 10.2, r: 4.9 };
const HOLES = [[0, -2.7], [2.5, -0.5], [1.4, 2.4], [-1.6, 2.2], [-2.5, -0.8], [0, 0]];

/** Inner SVG markup (no <svg> wrapper). `gid` = gradient id; `rounded=false` for full-bleed icons. */
export function logoMarkupString(gid: string, { rounded = true }: { rounded?: boolean } = {}) {
  const outline = (stroke: string, width: number) => ` fill="${stroke}" stroke="${stroke}" stroke-width="${width}"/>`;
  return [
    `<defs><linearGradient id="${gid}" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="40"><stop offset="0" stop-color="${TILE_TOP}"/><stop offset="1" stop-color="${TILE_BOTTOM}"/></linearGradient></defs>`,
    `<rect width="40" height="40" rx="${rounded ? 10 : 0}" fill="url(#${gid})"/>`,
    `<g transform="translate(16.5 22.5) rotate(42)">`,
    HEAD + outline("#fff", 5.2), HANDLE + outline("#fff", 5.2),
    HEAD + outline(NAVY, 3), HANDLE + outline(NAVY, 3),
    `${HEAD} fill="${LIME}"/>`,
    `<path d="M-4.8 -5.5V-8a2.2 2.2 0 0 1 2.2-2.2H.5" fill="none" stroke="#fff" stroke-width="1.3" stroke-linecap="round"/>`,
    `</g>`,
    `<circle cx="${BALL.cx}" cy="${BALL.cy}" r="${BALL.r + 2.3}" fill="#fff"/>`,
    `<circle cx="${BALL.cx}" cy="${BALL.cy}" r="${BALL.r + 1.4}" fill="${NAVY}"/>`,
    `<circle cx="${BALL.cx}" cy="${BALL.cy}" r="${BALL.r}" fill="${LIME}"/>`,
    ...HOLES.map(([x, y]) => `<circle cx="${(BALL.cx + x).toFixed(1)}" cy="${(BALL.cy + y).toFixed(1)}" r="0.8" fill="${NAVY}"/>`),
  ].join("");
}
