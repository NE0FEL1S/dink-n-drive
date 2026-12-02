import { Suspense } from "react";
import { AccountArea } from "./account-area";
import { CebuClock } from "./cebu-clock";
import { Logo } from "./logo";
import { DesktopNav, MobileNav } from "./nav-links";

/**
 * Sticky frosted header (DESIGN §6), the same bar as the landing page's nav: edge to edge
 * (logo far left, account far right), the links centered in a pill group from 960 px, and the
 * Cebu time chip from 1140 px. The account area streams in, so the rest stays in the static shell.
 */
export function SiteHeader() {
  return (
    <header style={{ viewTransitionName: "site-header" }} className="glass sticky top-0 z-40 border-b border-white/60 pt-[env(safe-area-inset-top)] shadow-[0_1px_0_rgb(15_27_51/0.05),0_8px_24px_rgb(4_24_48/0.12)]">
      <div className="flex h-16 items-center gap-2.5 pr-[max(16px,env(safe-area-inset-right))] pl-[max(16px,env(safe-area-inset-left))] max-[379px]:gap-1.5 min-[700px]:h-[72px] min-[700px]:pr-[max(24px,env(safe-area-inset-right))] min-[700px]:pl-[max(24px,env(safe-area-inset-left))] min-[960px]:grid min-[960px]:grid-cols-[minmax(max-content,1fr)_auto_minmax(max-content,1fr)] min-[960px]:gap-4">
        <Logo />
        <div className="hidden min-[960px]:block">
          <Suspense>
            <DesktopNav />
          </Suspense>
        </div>
        <div className="ml-auto flex items-center gap-2.5 min-[960px]:justify-self-end">
          <CebuClock className="hidden min-[1140px]:inline-flex" />
          <Suspense fallback={<div className="h-11 w-[84px] animate-pulse rounded-[var(--radius-control)] bg-ice-100" />}>
            <AccountArea />
          </Suspense>
          <Suspense>
            <MobileNav className="min-[960px]:hidden" />
          </Suspense>
        </div>
      </div>
    </header>
  );
}
