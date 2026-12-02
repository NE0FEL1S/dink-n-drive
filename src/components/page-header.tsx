import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

/**
 * Page title (DESIGN §5 "Inner pages").
 * - Phones: on the sky band: white serif H1 with a soft shadow, eyebrow pill, orange bar,
 *   and the description (white on the sky's upper blues is ≥ 4:1, AA for large text).
 * - Laptops (≥1024 px): a frosted panel across the page, in the landing hero's style: the
 *   page name in navy serif, a catchy `tagline` in orange italic serif (like "Own the
 *   kitchen."), the description, and up to three `highlights` chips on the right.
 */
export function PageHeader({
  eyebrow,
  title,
  tagline,
  highlights,
  children,
}: {
  eyebrow?: string;
  title: string;
  /** One short, catchy line under the title (laptops only). */
  tagline?: string;
  /** Chips on the right of the laptop panel: <Highlights><Highlight … /></Highlights>. */
  highlights?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="grid gap-2 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center lg:gap-x-12 lg:rounded-[28px] lg:bg-white/75 lg:px-10 lg:py-9 lg:shadow-[inset_0_0_0_1px_rgb(255_255_255/0.85),0_18px_44px_rgb(4_24_48/0.16)] lg:backdrop-blur-[14px] lg:backdrop-saturate-[1.4]">
      <div className="grid gap-2 lg:gap-0">
        {eyebrow && (
          <span className="inline-flex w-fit items-center rounded-full bg-white/90 px-3 py-1 text-xs font-semibold tracking-[0.06em] text-orange-600 uppercase shadow-[0_4px_12px_rgb(4_24_48/0.12)] lg:mb-3 lg:bg-orange-50 lg:shadow-none">
            {eyebrow}
          </span>
        )}
        <h1 className="font-display text-[28px] leading-[34px] font-semibold text-white [text-shadow:0_1px_2px_rgb(4_24_48/0.35),0_6px_18px_rgb(4_24_48/0.25)] sm:text-[34px] sm:leading-[40px] lg:text-[46px] lg:leading-[52px] lg:font-bold lg:tracking-[-0.02em] lg:text-navy-900 lg:[text-shadow:none]">
          {title}
        </h1>
        {tagline && (
          <p className="hidden font-display text-[30px] leading-[38px] font-semibold tracking-[-0.01em] text-orange-600 italic lg:block">{tagline}</p>
        )}
        <span className="h-[3px] w-6 rounded-full bg-orange-500 lg:hidden" aria-hidden="true" />
        {children && (
          <div className="text-[15px] leading-6 text-white/90 [text-shadow:0_1px_2px_rgb(4_24_48/0.35)] lg:mt-4 lg:max-w-[56ch] lg:text-[17px] lg:leading-7 lg:text-slate-500 lg:[text-shadow:none]">
            {children}
          </div>
        )}
      </div>
      {highlights && <div className="hidden lg:block">{highlights}</div>}
    </div>
  );
}

/** The chip column on the right of a laptop PageHeader. */
export function Highlights({ children }: { children: ReactNode }) {
  return <ul className="grid w-[300px] gap-3">{children}</ul>;
}

/** One chip: an orange icon tile, a bold line and a quiet hint (like the landing's chips). */
export function Highlight({ icon: Icon, title, hint }: { icon: LucideIcon; title: string; hint: string }) {
  return (
    <li className="flex items-center gap-3 rounded-[16px] bg-white px-4 py-3 shadow-[0_6px_18px_rgb(4_24_48/0.08)] ring-1 ring-line">
      <span className="btn-grad grid size-10 shrink-0 place-items-center rounded-full" aria-hidden="true">
        <Icon className="size-[18px]" strokeWidth={2.4} />
      </span>
      <span className="grid leading-tight">
        <b className="text-[15px] font-bold text-navy-900">{title}</b>
        <span className="text-[13px] text-slate-500">{hint}</span>
      </span>
    </li>
  );
}
