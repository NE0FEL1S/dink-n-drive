"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu } from "lucide-react";
import { Dropdown, menuItemClass } from "./dropdown";

export const NAV_LINKS = [
  { href: "/", label: "Home" },
  { href: "/open-play", label: "Open play" },
  { href: "/community", label: "Community" },
  { href: "/feedback", label: "Feedback" },
  { href: "/my-bookings", label: "My bookings" },
] as const;

function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

/**
 * Laptop: links in a frosted pill group; the active one is the orange-gradient pill, exactly
 * like the landing page's nav (DESIGN §6), so every page has the same header.
 */
export function DesktopNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Main" className="flex items-center gap-2 rounded-[14px] bg-white/[0.36] p-1 shadow-[inset_0_0_0_1px_rgb(255_255_255/0.6)]">
      {NAV_LINKS.map((link) => {
        const active = isActive(pathname, link.href);
        return (
          <Link
            key={link.href}
            href={link.href}
            aria-current={active ? "page" : undefined}
            className={`flex h-[38px] items-center rounded-[10px] px-[18px] text-[14.5px] font-bold whitespace-nowrap transition-colors ${
              active ? "btn-grad" : "text-navy-900 hover:bg-white/55 active:bg-white/70"
            }`}
          >
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}

/** Phone: orange-gradient menu button opening the links as 48px rows. */
export function MobileNav({ className = "md:hidden" }: { className?: string }) {
  const pathname = usePathname();
  return (
    <div className={className}>
      <Dropdown
        trigger={(props) => (
          <button
            type="button"
            aria-label="Menu"
            className="btn-grad grid size-12 place-items-center rounded-[var(--radius-control)] active:scale-[0.98]"
            {...props}
          >
            <Menu className="size-[22px]" strokeWidth={2.4} aria-hidden="true" />
          </button>
        )}
      >
        {(close) =>
          NAV_LINKS.map((link) => {
            const active = isActive(pathname, link.href);
            return (
              <Link
                key={link.href}
                href={link.href}
                role="menuitem"
                onClick={close}
                aria-current={active ? "page" : undefined}
                className={`${menuItemClass} ${active ? "bg-orange-50 text-orange-600" : ""}`}
              >
                {link.label}
              </Link>
            );
          })
        }
      </Dropdown>
    </div>
  );
}
