import Image from "next/image";
import Link from "next/link";
import logo from "@/assets/logo.webp";
import { SITE_NAME } from "@/lib/site";

/**
 * The Flick n' Dink logo with its background cut out (scripts/cut-logo.mjs), next to
 * "Pickleball / Luyang". Used by the site header, the landing nav and the admin sidebar.
 * The file is already small, so it skips the image optimizer.
 * `tone="light"`: white text for dark backgrounds (the admin sidebar).
 */
export function Logo({ tone = "dark" }: { tone?: "dark" | "light" }) {
  const light = tone === "light";
  return (
    <Link href="/" aria-label={`${SITE_NAME} home`} className="flex min-h-12 flex-none items-center gap-2.5 no-underline">
      <Image src={logo} alt="" unoptimized loading="eager" draggable={false} className="h-[50px] w-auto min-[380px]:h-[54px] min-[700px]:h-[60px]" />
      <span
        className={`grid gap-1 border-l pl-2.5 text-[9.5px] leading-none font-extrabold tracking-[0.16em] whitespace-nowrap uppercase min-[700px]:text-[10.5px] ${light ? "border-white/20 text-white" : "border-navy-900/15 text-navy-900"}`}
      >
        Pickleball
        <small className={`text-[length:inherit] ${light ? "text-white/65" : "text-navy-700/80"}`}>Luyang</small>
      </span>
    </Link>
  );
}
