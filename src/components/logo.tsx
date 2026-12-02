import Link from "next/link";
import { logoMarkupString } from "./logo-mark";

/**
 * The Dink n' Drive mark: a forward-slanted white "D" holding a lime pickleball,
 * on the orange tile, with a frost sparkle. Markup comes from logo-mark.ts (a trusted
 * static string), the single source shared with the app icons.
 */
export function LogoMark({ className = "size-9", gradientId = "dnd-logo-tile" }: { className?: string; gradientId?: string }) {
  return (
    <svg
      viewBox="0 0 40 40"
      aria-hidden="true"
      className={`${className} flex-none drop-shadow-[0_4px_8px_rgb(236_102_32/0.35)]`}
      dangerouslySetInnerHTML={{ __html: logoMarkupString(gradientId) }}
    />
  );
}

/** `tone="light"`: white text for dark backgrounds (the admin sidebar). */
export function Logo({ tone = "dark" }: { tone?: "dark" | "light" }) {
  const light = tone === "light";
  return (
    <Link href="/" aria-label="Dink n' Drive home" className={`flex min-h-12 items-center gap-2 min-[380px]:gap-2.5 ${light ? "text-white" : "text-navy-900"}`}>
      <LogoMark className="size-[30px] min-[380px]:size-[34px] min-[700px]:size-[38px]" />
      <span className="grid leading-none">
        <b className="font-display text-[17px] font-bold tracking-[-0.02em] whitespace-nowrap min-[380px]:text-[19px] min-[700px]:text-[21px]">
          Dink <em className={`px-px font-semibold ${light ? "text-orange-500" : "text-orange-600"}`}>n&apos;</em> Drive
        </b>
        <small
          className={`mt-1 text-[8.5px] font-extrabold tracking-[0.14em] whitespace-nowrap uppercase min-[380px]:text-[9.5px] min-[380px]:tracking-[0.2em] ${light ? "text-white/70" : "text-navy-700/85"}`}
        >
          Pickleball · Luyang
        </small>
      </span>
    </Link>
  );
}
