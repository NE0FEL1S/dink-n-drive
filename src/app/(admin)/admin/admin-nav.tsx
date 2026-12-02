"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, type ReactNode } from "react";
import {
  CalendarDays,
  Handshake,
  House,
  LayoutDashboard,
  MessageSquareText,
  RotateCcw,
  Settings,
  ShieldCheck,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { Logo } from "@/components/logo";

type Section = { href: string; label: string; icon: LucideIcon; badge?: "payments" | "refunds" | "feedback" };

/** Owner sections, in the order of SPEC §4. */
const SECTIONS: Section[] = [
  { href: "/admin", label: "Overview", icon: LayoutDashboard },
  { href: "/admin/bookings", label: "Bookings", icon: CalendarDays },
  { href: "/admin/payments", label: "Payments", icon: Wallet, badge: "payments" },
  { href: "/admin/refunds", label: "Refunds", icon: RotateCcw, badge: "refunds" },
  { href: "/admin/customers", label: "Customers", icon: Users },
  { href: "/admin/feedback", label: "Feedback", icon: MessageSquareText, badge: "feedback" },
  { href: "/admin/open-play", label: "Open Play", icon: Handshake },
  { href: "/admin/moderation", label: "Moderation", icon: ShieldCheck },
  { href: "/admin/settings", label: "Settings", icon: Settings },
];

function isActive(pathname: string, href: string) {
  return href === "/admin" ? pathname === "/admin" : pathname === href || pathname.startsWith(`${href}/`);
}

export type Badges = {
  /** Streams in (Suspense) with the count of payments waiting for review. */
  payments: ReactNode;
  /** Streams in with the count of cancellation requests to decide + refunds to send. */
  refunds: ReactNode;
  /** Streams in with the count of feedback still Open. */
  feedback: ReactNode;
};

/**
 * Laptops (≥1024 px): a navy sidebar fixed to the left edge, full height (DESIGN §5 "Admin").
 * Logo, the sections with their badges, then "Back to the site" and the owner's account at
 * the bottom. Hidden on phones and tablets, which use the tab row in AdminTopBar.
 */
export function AdminSidebar({ badges, account }: { badges: Badges; account: ReactNode }) {
  const pathname = usePathname();
  return (
    <aside style={{ viewTransitionName: "admin-sidebar" }} className="fixed inset-y-0 left-0 z-30 hidden w-[248px] flex-col bg-navy-900 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] text-white lg:flex">
      <div className="flex h-[72px] shrink-0 items-center border-b border-white/10 px-5">
        <Logo tone="light" />
      </div>
      <nav aria-label="Admin" className="grid flex-1 content-start gap-1 overflow-y-auto px-3 py-4 [scrollbar-width:thin]">
        <p className="px-3 pb-2 text-xs font-semibold tracking-[0.08em] text-white/55 uppercase">Admin</p>
        {SECTIONS.map((s) => {
          const active = isActive(pathname, s.href);
          const Icon = s.icon;
          return (
            <Link
              key={s.href}
              href={s.href}
              aria-current={active ? "page" : undefined}
              className={
                "relative flex min-h-[46px] items-center gap-3 rounded-[var(--radius-control)] px-3 text-[15.5px] font-semibold transition-colors duration-150 " +
                (active ? "bg-white/[0.09] text-white" : "text-white/75 hover:bg-white/[0.05] hover:text-white active:bg-white/[0.08]")
              }
            >
              {active && <span className="absolute inset-y-2 left-0 w-[3px] rounded-full bg-orange-500" aria-hidden="true" />}
              <Icon className={`size-5 ${active ? "text-orange-500" : "text-white/60"}`} aria-hidden="true" />
              {s.label}
              {s.badge && <span className="ml-auto">{badges[s.badge]}</span>}
            </Link>
          );
        })}
      </nav>
      <div className="grid shrink-0 gap-1 border-t border-white/10 px-3 py-3">
        <Link
          href="/"
          className="flex min-h-[46px] items-center gap-3 rounded-[var(--radius-control)] px-3 text-[15.5px] font-semibold text-white/75 transition-colors duration-150 hover:bg-white/[0.05] hover:text-white"
        >
          <House className="size-5 text-white/60" aria-hidden="true" />
          Back to the site
        </Link>
        {account}
      </div>
    </aside>
  );
}

/**
 * The page title for every admin section, from the address: a slim white bar across the
 * top of the content on laptops. Phones and tablets get the site header above it (from the
 * layout), the title, and a row of pill tabs that scrolls sideways.
 */
export function AdminTopBar({ badges }: { badges: Badges }) {
  const pathname = usePathname();
  const current = SECTIONS.find((s) => isActive(pathname, s.href)) ?? SECTIONS[0];
  const scroller = useRef<HTMLDivElement>(null);

  // Keep the current tab in view on narrow phones (e.g. Settings at 360 px). The tabs can
  // change width after the first paint (badges stream in, fonts load), so check again
  // whenever one of them resizes.
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const reveal = () => {
      const active = el.querySelector<HTMLElement>('[aria-current="page"]');
      if (!active) return;
      const left = active.offsetLeft - 4;
      const right = active.offsetLeft + active.offsetWidth + 4;
      if (left < el.scrollLeft) el.scrollLeft = left;
      else if (right > el.scrollLeft + el.clientWidth) el.scrollLeft = right - el.clientWidth;
    };
    reveal();
    const observer = new ResizeObserver(reveal);
    for (const tab of el.children) observer.observe(tab);
    return () => observer.disconnect();
  }, [pathname]);

  return (
    <div style={{ viewTransitionName: "admin-topbar" }} className="px-4 pt-6 min-[390px]:px-5 sm:pt-8 lg:sticky lg:top-0 lg:z-20 lg:flex lg:h-[72px] lg:items-center lg:border-b lg:border-line lg:bg-white/90 lg:px-8 lg:pt-0 lg:backdrop-blur-md">
      <h1 className="font-display text-[28px] leading-[34px] font-semibold text-navy-900 lg:text-[24px] lg:leading-8">{current.label}</h1>

      <nav aria-label="Admin" className="mt-4 lg:hidden">
        <div
          ref={scroller}
          className="relative flex w-fit max-w-full gap-0.5 overflow-x-auto overscroll-x-contain rounded-full bg-white p-1 shadow-[var(--shadow-soft)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {SECTIONS.map((s) => {
            const active = isActive(pathname, s.href);
            return (
              <Link
                key={s.href}
                href={s.href}
                aria-current={active ? "page" : undefined}
                className={
                  "flex min-h-11 shrink-0 touch-manipulation items-center gap-1.5 rounded-full px-3.5 text-[15px] font-semibold whitespace-nowrap transition-colors duration-150 " +
                  (active ? "bg-navy-900 text-white" : "text-slate-500 hover:bg-ice-50 active:bg-ice-100")
                }
              >
                {s.label}
                {s.badge && badges[s.badge]}
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
