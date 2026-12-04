import type { Metadata } from "next";
import { NO_INDEX } from "@/lib/site";
import { Suspense } from "react";
import { AuthSplit } from "@/components/auth-split";
import { safeNextPath } from "@/lib/safe-next";
import { LoginForm } from "./login-form";
import { PageTransition } from "@/components/motion";

export const metadata: Metadata = { title: "Log in", robots: NO_INDEX };

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <PageTransition>
      <AuthSplit
        eyebrow="Dink n' Drive"
        title="Welcome to the court."
        tagline="Your next rally starts here."
        points={["Your bookings on every device", "Post photos and cheer on the regulars", "Join open play and meet new players"]}
      >
        <Suspense fallback={<LoginSkeleton />}>
          {searchParams.then((params) => {
            const next = safeNextPath(typeof params.next === "string" ? params.next : undefined);
            return <LoginForm next={next} />;
          })}
        </Suspense>
      </AuthSplit>
    </PageTransition>
  );
}

function LoginSkeleton() {
  return (
    <div className="grid gap-4" aria-hidden="true">
      <div className="h-9 w-2/3 rounded-lg bg-ice-100" />
      <div className="h-5 w-full rounded bg-ice-100" />
      <div className="h-12 rounded-[var(--radius-control)] bg-ice-100" />
      <div className="h-12 rounded-[var(--radius-control)] bg-ice-100" />
      <div className="h-12 rounded-full bg-ice-100" />
    </div>
  );
}
