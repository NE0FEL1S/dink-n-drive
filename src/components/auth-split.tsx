import Image from "next/image";
import type { ReactNode } from "react";
import { Check } from "lucide-react";
import { Card } from "@/components/ui/card";

/**
 * Account pages (Log in, Profile; DESIGN §5 "Wide screens"). Phones: the form in one white
 * card, as before. Laptops (≥1024 px): one wide card split in two, the court photo under a
 * navy wash with a catchy headline and three short benefits on the left, the form on the right.
 */
export function AuthSplit({
  eyebrow,
  title,
  tagline,
  points,
  children,
}: {
  eyebrow: string;
  title: string;
  tagline: string;
  points: string[];
  children: ReactNode;
}) {
  return (
    <main className="mx-auto w-full max-w-md px-4 pt-8 pb-[calc(2rem+env(safe-area-inset-bottom))] min-[390px]:px-5 sm:pt-14 lg:max-w-[1080px] lg:pt-12">
      <div className="lg:grid lg:min-h-[580px] lg:grid-cols-[minmax(0,1fr)_minmax(0,480px)] lg:overflow-hidden lg:rounded-[28px] lg:bg-white lg:shadow-[0_18px_44px_rgb(4_24_48/0.18)] lg:ring-1 lg:ring-white/80">
        <aside aria-label="About Dink n' Drive" className="relative hidden overflow-hidden lg:block">
          <Image src="/landing/court.webp" alt="" fill sizes="600px" className="object-cover" priority />
          <div className="absolute inset-0 bg-[linear-gradient(180deg,rgb(15_27_51/0.25)_0%,rgb(15_27_51/0.55)_45%,rgb(15_27_51/0.92)_100%)]" aria-hidden="true" />
          <div className="relative flex h-full flex-col justify-end gap-4 p-10 text-white">
            <span className="inline-flex w-fit items-center rounded-full bg-white/15 px-3 py-1 text-xs font-semibold tracking-[0.08em] uppercase ring-1 ring-white/30 backdrop-blur-sm">
              {eyebrow}
            </span>
            <div className="grid gap-1">
              <p className="font-display text-[40px] leading-[46px] font-bold tracking-[-0.02em]">{title}</p>
              <p className="font-display text-[26px] leading-[32px] font-semibold text-[#FB8C47] italic">{tagline}</p>
            </div>
            <ul className="mt-2 grid gap-2.5">
              {points.map((p) => (
                <li key={p} className="flex items-center gap-3 text-[15px] font-medium text-white/90">
                  <span className="btn-grad grid size-6 shrink-0 place-items-center rounded-full" aria-hidden="true">
                    <Check className="size-3.5" strokeWidth={3} />
                  </span>
                  {p}
                </li>
              ))}
            </ul>
          </div>
        </aside>
        <Card className="p-5 sm:p-7 lg:self-center lg:rounded-none lg:border-0 lg:p-12 lg:shadow-none">{children}</Card>
      </div>
    </main>
  );
}
