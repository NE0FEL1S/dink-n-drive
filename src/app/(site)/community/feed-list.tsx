"use client";

import { useCallback, useState, useTransition } from "react";
import { Camera } from "lucide-react";
import { CommentThread } from "@/components/feed/comment-thread";
import { useCommentToggles } from "@/components/feed/comments-section";
import { ComposeButton } from "@/components/feed/compose-button";
import { PostCard } from "@/components/feed/post-card";
import { Button, ButtonLink, Spinner } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { Toast } from "@/components/ui/toast";
import { applyReaction, type FeedPost, type ReactionType, type Viewer } from "@/lib/community";
import { addComment, deleteComment, loadComments, loadMorePosts, reactToPost } from "./actions";
import { PostComposer } from "./composer";
import { OwnPostMenu } from "./own-post-menu";

type Props = {
  initialPosts: FeedPost[];
  initialHasMore: boolean;
  serverNow: number;
  viewer: Viewer;
  /** The signed-in member (null for guests and incomplete profiles). */
  me: { id: string; name: string } | null;
};

const LOGIN = "/login?next=%2Fcommunity";
const COMPLETE_PROFILE = "/profile?welcome=1&next=%2Fcommunity";

/** The feed: posts newest first, "Load more" for older ones, and the + Post button. */
export function FeedList({ initialPosts, initialHasMore, serverNow, viewer, me }: Props) {
  const [posts, setPosts] = useState(initialPosts);
  const [hasMore, setHasMore] = useState(initialHasMore);
  const [now, setNow] = useState(serverNow);
  const [failed, setFailed] = useState(false);
  const [pending, startTransition] = useTransition();
  const [composing, setComposing] = useState(false);
  const [toast, setToast] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const toggles = useCommentToggles();
  const dismissToast = useCallback(() => setToast(null), []);

  const loadMore = () => {
    const last = posts.at(-1);
    if (!last) return;
    setFailed(false);
    startTransition(async () => {
      const result = await loadMorePosts({ createdAt: last.created_at, id: last.id });
      if (!result.ok) {
        setFailed(true);
        return;
      }
      setNow(result.now);
      setHasMore(result.hasMore);
      setPosts((current) => {
        const seen = new Set(current.map((p) => p.id));
        return [...current, ...result.posts.filter((p) => !seen.has(p.id))];
      });
    });
  };

  const update = (id: string, change: Partial<FeedPost>) =>
    setPosts((current) => current.map((p) => (p.id === id ? { ...p, ...change } : p)));

  /** Shows the new counts at once, then the server's; puts them back if it fails. */
  const react = async (post: FeedPost, type: ReactionType | null) => {
    const before = { like_count: post.like_count, haha_count: post.haha_count, my_reaction: post.my_reaction };
    update(post.id, applyReaction(before, type));
    const result = await reactToPost({ postId: post.id, type });
    if (result.ok) {
      update(post.id, { like_count: result.likeCount, haha_count: result.hahaCount, my_reaction: result.myReaction });
    } else {
      update(post.id, before);
      setToast({ tone: "error", text: result.error });
    }
  };

  const posted = (post: FeedPost) => {
    setComposing(false);
    setNow(Date.now());
    setPosts((current) => [post, ...current]);
    setToast({ tone: "success", text: "Posted! Your photos are on the community feed." });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <>
      {toast && (
        <Toast tone={toast.tone} onDismiss={dismissToast}>
          {toast.text}
        </Toast>
      )}

      {posts.length === 0 ? (
        <EmptyFeed viewer={viewer} onPost={() => setComposing(true)} />
      ) : (
        // laptops (≥1280 px): two posts side by side, so two whole posts fit on one screen
        <div className="grid items-start gap-4 xl:grid-cols-2 xl:items-stretch">
          {posts.map((post, i) => (
            <PostCard
              key={post.id}
              post={post}
              nowMs={now}
              viewer={viewer}
              eager={i === 0}
              menu={
                post.is_mine ? (
                  <OwnPostMenu
                    post={post}
                    onEdited={(caption, editedAt) => {
                      update(post.id, { caption, edited_at: editedAt });
                      setToast({ tone: "success", text: "Caption saved." });
                    }}
                    onDeleted={() => {
                      setPosts((current) => current.filter((p) => p.id !== post.id));
                      setToast({ tone: "success", text: "Post deleted." });
                    }}
                  />
                ) : undefined
              }
              onReact={viewer === "member" ? (type) => react(post, type) : undefined}
              // side by side on laptops: an open thread doesn't stretch the card next to it
              className={toggles.isOpen(posts[i % 2 ? i - 1 : i + 1]?.id) || toggles.isOpen(posts[i].id) ? "xl:self-start" : undefined}
              comments={toggles.forCard(post.id, (hide) => (
                <CommentThread
                  viewer={viewer}
                  returnPath="/community"
                  load={() => loadComments(post.id)}
                  add={(body) => addComment({ postId: post.id, body })}
                  remove={deleteComment}
                  onCountChange={(count) => update(post.id, { comment_count: count })}
                  onHide={hide}
                />
              ))}
            />
          ))}

          {failed && (
            <p role="alert" className="rounded-[var(--radius-card)] bg-danger-bg px-4 py-3 text-[15px] font-medium text-danger xl:col-span-2">
              We couldn&apos;t load more posts. Please try again.
            </p>
          )}
          {hasMore ? (
            <Button variant="secondary" className="w-full xl:col-span-2" onClick={loadMore} disabled={pending}>
              {pending && <Spinner />}
              {pending ? "Loading…" : "Load more posts"}
            </Button>
          ) : (
            <p className="py-2 text-center text-sm font-medium text-slate-500 xl:col-span-2">You&apos;re all caught up.</p>
          )}
        </div>
      )}

      <ComposeButton viewer={viewer} label="Post" action="post" returnPath="/community" onCompose={() => setComposing(true)} />

      {me && (
        <Sheet open={composing} onClose={() => setComposing(false)} title="New post">
          <PostComposer me={me} onPosted={posted} />
        </Sheet>
      )}
    </>
  );
}

function EmptyFeed({ viewer, onPost }: { viewer: Viewer; onPost: () => void }) {
  return (
    <div className="grid justify-items-center gap-3 rounded-[var(--radius-card)] border border-line bg-white px-5 py-10 text-center shadow-[var(--shadow-soft)]">
      <span className="grid size-12 place-items-center rounded-full bg-orange-50" aria-hidden="true">
        <Camera className="size-6 text-orange-500" />
      </span>
      <p className="text-[17px] leading-6 font-semibold text-navy-900">No posts yet.</p>
      <p className="max-w-xs text-[15px] leading-6 text-slate-500">Played a good game? Be the first to share a photo from the court.</p>
      {viewer === "member" ? (
        <Button variant="secondary" className="mt-1 w-full max-w-xs" onClick={onPost}>
          Share a photo
        </Button>
      ) : (
        <ButtonLink href={viewer === "guest" ? LOGIN : COMPLETE_PROFILE} variant="secondary" className="mt-1 w-full max-w-xs">
          {viewer === "guest" ? "Log in to post" : "Complete your profile"}
        </ButtonLink>
      )}
    </div>
  );
}
