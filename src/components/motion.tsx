import { ViewTransition, type ReactNode } from "react";

/**
 * Page changes (DESIGN §4 "Motion"), with the browser's View Transitions through React's
 * <ViewTransition>: the page's content fades and lifts in when you arrive, and fades out
 * when you leave. Only on arriving and leaving (enter / exit), so server actions,
 * refreshes and filter changes on the same page don't animate the whole page. The header,
 * the admin sidebar and the admin title bar are left out (the root snapshot doesn't animate),
 * so they stay put and stay tappable.
 * Browsers without View Transitions simply switch pages as before; "reduce motion" turns it off.
 *
 * No fade for content streaming in during a page's first load (a Suspense reveal): starting a
 * View Transition while the page is still loading crashed WebKit (the iPhone engine) in
 * testing. Skeletons shaped like their content keep that step from jumping instead.
 */
export function PageTransition({ children }: { children: ReactNode }) {
  return (
    <ViewTransition enter="page-in" exit="page-out" default="none">
      {children}
    </ViewTransition>
  );
}
