import { Suspense, ViewTransition, type ReactNode } from "react";

/**
 * Page changes (DESIGN §4 "Motion"), with the browser's View Transitions through React's
 * <ViewTransition>: the page's content fades and lifts in when you arrive, and fades out
 * when you leave. Only on arriving and leaving (enter / exit), so server actions,
 * refreshes and filter changes on the same page don't animate the whole page. The header,
 * the admin sidebar and the admin title bar are pinned in globals.css so they stay put.
 * Browsers without View Transitions simply switch pages as before; "reduce motion" turns it off.
 */
export function PageTransition({ children }: { children: ReactNode }) {
  return (
    <ViewTransition enter="page-in" exit="page-out" default="none">
      {children}
    </ViewTransition>
  );
}

/**
 * <Suspense> whose skeleton fades out and whose content fades in with a small lift, instead
 * of popping in. Use it where the fallback is a skeleton (not for `fallback={null}`).
 */
export function SmoothSuspense({ fallback, children }: { fallback: ReactNode; children: ReactNode }) {
  return (
    <Suspense
      fallback={
        <ViewTransition exit="reveal-out" default="none">
          {fallback}
        </ViewTransition>
      }
    >
      <ViewTransition enter="reveal-in" default="none">
        {children}
      </ViewTransition>
    </Suspense>
  );
}
