import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";
import { LogOut } from "lucide-react";
import { signOut } from "@/app/auth/actions";
import { SiteHeader } from "@/components/site-header";
import { getOpenFeedbackCount, getPendingReviewCount, getRefundsToDoCount } from "@/lib/admin";
import { requireOwner } from "@/lib/auth";
import { initials } from "@/lib/format";
import { AdminSidebar, AdminTopBar, type Badges } from "./admin-nav";

export const metadata: Metadata = { robots: { index: false, follow: false } };

/**
 * Owner area (SPEC §4) as a dashboard (DESIGN §5 "Admin"): from 1024 px a navy sidebar fixed
 * to the left edge and a slim title bar, with the content using the rest of the width.
 * Phones and tablets keep the site header and a row of tabs.
 * The proxy already sends non-owners away; every page and action checks again on the
 * server, and RLS checks again in the database.
 */
export default function AdminLayout({ children }: { children: ReactNode }) {
  const badges: Badges = {
    payments: (
      <Suspense fallback={null}>
        <PendingReviewBadge />
      </Suspense>
    ),
    refunds: (
      <Suspense fallback={null}>
        <RefundsBadge />
      </Suspense>
    ),
    feedback: (
      <Suspense fallback={null}>
        <FeedbackBadge />
      </Suspense>
    ),
  };

  return (
    <div className="flex flex-1 flex-col bg-ice-50 lg:pl-[248px]">
      <AdminSidebar
        badges={badges}
        account={
          <Suspense fallback={<div className="h-[60px]" />}>
            <SidebarAccount />
          </Suspense>
        }
      />
      <div className="lg:hidden">
        <SiteHeader />
      </div>
      <AdminTopBar badges={badges} />
      <main className="w-full max-w-[1760px] flex-1 px-4 pt-6 pb-[calc(2rem+env(safe-area-inset-bottom))] min-[390px]:px-5 lg:px-8 lg:pt-8">
        {children}
      </main>
    </div>
  );
}

/** The owner's name and email with Log out, at the bottom of the sidebar. */
async function SidebarAccount() {
  const me = await requireOwner();
  const name = me.full_name ?? "Owner";
  return (
    <div className="flex items-center gap-3 rounded-[var(--radius-control)] px-3 py-2">
      <span className="btn-grad grid size-9 shrink-0 place-items-center rounded-full text-[13px]">{initials(name)}</span>
      <span className="grid min-w-0 flex-1 leading-tight">
        <span className="truncate text-sm font-semibold text-white">{name}</span>
        <span className="truncate text-xs text-white/60">Owner</span>
      </span>
      <form action={signOut}>
        <button
          type="submit"
          aria-label="Log out"
          title="Log out"
          className="grid size-11 place-items-center rounded-full text-white/70 transition-colors duration-150 hover:bg-white/[0.08] hover:text-white"
        >
          <LogOut className="size-5" aria-hidden="true" />
        </button>
      </form>
    </div>
  );
}

async function PendingReviewBadge() {
  await requireOwner();
  return <CountBadge count={await getPendingReviewCount()} label="waiting for review" />;
}

async function RefundsBadge() {
  await requireOwner();
  return <CountBadge count={await getRefundsToDoCount()} label="to decide or send" />;
}

async function FeedbackBadge() {
  await requireOwner();
  return <CountBadge count={await getOpenFeedbackCount()} label="open" />;
}

function CountBadge({ count, label }: { count: number; label: string }) {
  if (count === 0) return null;
  return (
    <span className="grid h-5 min-w-5 place-items-center rounded-full bg-orange-600 px-1.5 text-xs leading-none font-bold text-white tabular-nums">
      {count > 99 ? "99+" : count}
      <span className="sr-only"> {label}</span>
    </span>
  );
}
