import Link from "next/link";
import { CalendarClock, ChevronRight, Handshake, ShieldCheck } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { hourWords, peso } from "@/lib/format";
import { getNextOpenPlay } from "@/lib/open-play-teaser";
import { getPublicSettings } from "@/lib/settings";

/**
 * Laptop side column next to a feed (Community, Feedback): the next open play, booking the
 * court, and a few house rules. Keeps the feed at a readable width while using the space
 * beside it (DESIGN §5 "Wide screens"). Hidden below 1024 px.
 */
export async function SideColumn({ rules }: { rules: string[] }) {
  const [next, s] = await Promise.all([getNextOpenPlay(), getPublicSettings()]);
  const card = "grid gap-3 rounded-[var(--radius-card)] border border-line bg-white p-5 shadow-[var(--shadow-soft)]";

  return (
    <aside aria-label="More from the court" className="grid content-start gap-4 lg:sticky lg:top-[calc(72px+env(safe-area-inset-top)+24px)]">
      {next && (
        <Link href={next.href} className={`${card} group transition-colors duration-150 hover:bg-ice-50`}>
          <span className="flex items-center gap-2 text-xs font-semibold tracking-[0.06em] text-orange-600 uppercase">
            <Handshake className="size-4" aria-hidden="true" />
            Next open play
          </span>
          <span className="grid gap-0.5">
            <span className="text-[17px] leading-6 font-bold text-navy-900">{next.when}</span>
            <span className="text-[15px] text-slate-500">{next.spots}</span>
          </span>
          <span className="inline-flex items-center gap-1 text-sm font-semibold text-glacier-700 group-hover:underline">
            See who&apos;s going <ChevronRight className="size-4" aria-hidden="true" />
          </span>
        </Link>
      )}

      <div className={card}>
        <span className="flex items-center gap-2 text-xs font-semibold tracking-[0.06em] text-orange-600 uppercase">
          <CalendarClock className="size-4" aria-hidden="true" />
          Book the court
        </span>
        <p className="text-[15px] leading-6 text-navy-700">
          <b className="text-navy-900">{peso(s.hourly_rate)}</b> per hour · open {hourWords(s.open_hour)} to {hourWords(s.close_hour)}. Pay by GCash or GoTyme, then just show up.
        </p>
        <ButtonLink href="/book" variant="cta" className="w-full">
          Book now
        </ButtonLink>
      </div>

      <div className={card}>
        <span className="flex items-center gap-2 text-xs font-semibold tracking-[0.06em] text-orange-600 uppercase">
          <ShieldCheck className="size-4" aria-hidden="true" />
          House rules
        </span>
        <ul className="grid gap-2 text-[15px] leading-6 text-navy-700">
          {rules.map((r) => (
            <li key={r} className="flex gap-2">
              <span className="mt-2.5 size-1.5 shrink-0 rounded-full bg-orange-500" aria-hidden="true" />
              {r}
            </li>
          ))}
        </ul>
      </div>
    </aside>
  );
}
