import type { Metadata } from "next";
import { pageMetadata } from "@/lib/site";
import { connection } from "next/server";
import { Suspense } from "react";
import { Camera, MessageCircleHeart, Users } from "lucide-react";
import { Highlight, Highlights, PageHeader } from "@/components/page-header";
import { getProfile, isProfileComplete } from "@/lib/auth";
import { nowMs } from "@/lib/booking-time";
import type { Viewer } from "@/lib/community";
import { fetchFeedPage } from "@/lib/community-feed";
import { FeedList } from "./feed-list";
import { SideColumn } from "./side-column";
import { PageTransition } from "@/components/motion";

export const metadata: Metadata = pageMetadata({
  title: "Community",
  description: "Photos, game invites and news from the players at Dink n' Drive, Luyang's pickleball court.",
  path: "/community",
});

/**
 * Community feed (SPEC §7): anyone can browse; posting, reacting and commenting need an
 * account with a complete profile. Newest posts first, 10 at a time.
 */
export default function CommunityPage() {
  // Extra bottom padding so the floating + Post button never covers the last card.
  // Laptops: the feed with a side column beside it; from 1280 px the feed shows two posts per row.
  return (
    <PageTransition>
      <main className="mx-auto w-full max-w-xl px-4 pt-8 pb-[calc(6.5rem+env(safe-area-inset-bottom))] min-[390px]:px-5 sm:pt-12 lg:max-w-[1040px] xl:max-w-7xl">
        <PageHeader
          eyebrow="Players' corner"
          title="Community"
          tagline="Every rally has a story."
          highlights={
            <Highlights>
              <Highlight icon={Camera} title="Share your photos" hint="Snaps from games at the court" />
              <Highlight icon={MessageCircleHeart} title="Cheer each other on" hint="React and comment on posts" />
              <Highlight icon={Users} title="Meet the regulars" hint="Find your next doubles partner" />
            </Highlights>
          }
        >
          Photos and stories from games at the court. Share your best rally, your new paddle or your squad.
        </PageHeader>
        <div className="mt-6 lg:grid lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start lg:gap-8 xl:grid-cols-[minmax(0,1fr)_340px]">
          <div className="min-w-0">
            <Suspense fallback={<FeedSkeleton />}>
              <FeedData />
            </Suspense>
          </div>
          <div className="hidden lg:block">
            <Suspense fallback={null}>
              <SideColumn rules={COMMUNITY_RULES} />
            </Suspense>
          </div>
        </div>
      </main>
    </PageTransition>
  );
}

const COMMUNITY_RULES = [
  "Photos and stories from games at the court.",
  "Be kind in comments. Tease, don't trash.",
  "The owner removes posts that break these.",
];

async function FeedData() {
  await connection();
  const [profile, page] = await Promise.all([getProfile(), fetchFeedPage()]);

  if (!page) {
    return (
      <p role="alert" className="rounded-[var(--radius-card)] bg-danger-bg px-4 py-3 text-[15px] font-medium text-danger">
        We couldn&apos;t load the community feed. Please refresh the page.
      </p>
    );
  }

  const viewer: Viewer = !profile ? "guest" : isProfileComplete(profile) ? "member" : "incomplete";
  const me = profile && viewer === "member" ? { id: profile.id, name: profile.full_name ?? "Member" } : null;
  return <FeedList initialPosts={page.posts} initialHasMore={page.hasMore} serverNow={nowMs()} viewer={viewer} me={me} />;
}

function FeedSkeleton() {
  return (
    <div className="grid gap-4 xl:grid-cols-2" aria-busy="true" aria-label="Loading posts">
      {Array.from({ length: 2 }, (_, i) => (
        <div key={i} className="grid gap-3 rounded-[var(--radius-card)] bg-white/70 p-4">
          <div className="flex items-center gap-3">
            <div className="size-10 animate-pulse rounded-full bg-ice-100" />
            <div className="h-4 w-32 animate-pulse rounded-full bg-ice-100" />
          </div>
          <div className="aspect-[4/5] animate-pulse rounded-[var(--radius-card)] bg-ice-100" />
        </div>
      ))}
    </div>
  );
}
