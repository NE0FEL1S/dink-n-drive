"use client";

import { useState, type ReactNode } from "react";
import { commentsToggleId } from "./reaction-bar";

export type CommentsToggle = {
  id: string;
  open: boolean;
  toggle: () => void;
  /** Null until the comments are first opened, so nothing loads before that. */
  thread: ReactNode;
};

/**
 * Which cards in a feed show their comments. Several can be open at once. Hiding keeps the
 * thread mounted, so a half-written comment is still there when it's shown again.
 */
export function useCommentToggles() {
  const [opened, setOpened] = useState<Record<string, boolean>>({});

  return {
    isOpen: (id: string | undefined) => id !== undefined && opened[id] === true,
    /** `thread` gets the "Hide comments" handler. */
    forCard: (id: string, thread: (hide: () => void) => ReactNode): CommentsToggle => {
      const sectionId = `comments-${id}`;
      const set = (open: boolean) => setOpened((current) => ({ ...current, [id]: open }));
      const hide = () => {
        set(false);
        // The button that was tapped goes away: move to the card's comments button, and bring
        // it back on screen after a long thread folds up.
        requestAnimationFrame(() => {
          const button = document.getElementById(commentsToggleId(sectionId));
          button?.focus({ preventScroll: true });
          button?.scrollIntoView({ block: "nearest" });
        });
      };
      return {
        id: sectionId,
        open: opened[id] === true,
        toggle: () => set(!opened[id]),
        thread: id in opened ? thread(hide) : null,
      };
    },
  };
}

/** The comments, under a card's reaction bar. */
export function CommentsSection({ comments }: { comments: CommentsToggle }) {
  if (!comments.thread) return null;
  return (
    <section id={comments.id} aria-label="Comments" hidden={!comments.open}>
      {comments.thread}
    </section>
  );
}
