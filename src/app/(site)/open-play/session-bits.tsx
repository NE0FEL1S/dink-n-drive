import { CheckCircle2, Clock3, Hourglass } from "lucide-react";
import { LEVEL_LABELS, spotsText, type OpenPlayLevel } from "@/lib/open-play";
import type { PublicSession } from "@/lib/open-play-feed";

/** Small pieces shared by the Open play list and a session's page (DESIGN §5, Phase 8C). */

export function LevelChip({ level }: { level: OpenPlayLevel }) {
  return (
    <span className="inline-flex h-7 shrink-0 items-center rounded-full bg-glacier-50 px-3 text-xs font-semibold whitespace-nowrap text-glacier-700">
      {LEVEL_LABELS[level]}
    </span>
  );
}

/** "4 of 12 spots taken" with a bar, "Full", or "8 players going" when there's no limit. */
export function SpotsMeter({ session: s }: { session: Pick<PublicSession, "taken" | "maxPlayers"> }) {
  const full = s.maxPlayers !== null && s.taken >= s.maxPlayers;
  return (
    <div className="grid gap-2">
      <p className="flex items-center gap-2 text-[15px] font-semibold text-navy-900 tabular-nums">
        {full && <span className="inline-flex h-6 items-center rounded-full bg-danger-bg px-2.5 text-xs font-bold text-danger">Full</span>}
        {full ? `${s.maxPlayers} of ${s.maxPlayers} spots taken` : spotsText(s.taken, s.maxPlayers)}
        {!full && s.maxPlayers !== null && (
          <span className="font-medium text-slate-500">
            · {s.maxPlayers - s.taken === 1 ? "1 spot left" : `${s.maxPlayers - s.taken} spots left`}
          </span>
        )}
      </p>
      {s.maxPlayers !== null && (
        <span className="block h-2 overflow-hidden rounded-full bg-ice-100" aria-hidden="true">
          <span
            className={`block h-full rounded-full ${full ? "bg-danger" : "bg-orange-500"}`}
            style={{ width: `${Math.min(100, Math.round((s.taken / s.maxPlayers) * 100))}%` }}
          />
        </span>
      )}
    </div>
  );
}

/** The viewer's own registration, when they have one. */
export function MyStatusChip({ mine }: { mine: PublicSession["mine"] }) {
  if (!mine) return null;
  if (mine.status === "confirmed") {
    return (
      <span className="inline-flex h-7 items-center gap-1.5 rounded-full bg-success-bg px-3 text-xs font-bold whitespace-nowrap text-success">
        <CheckCircle2 className="size-3.5" aria-hidden="true" /> You&apos;re in
      </span>
    );
  }
  if (mine.status === "pending_review") {
    return (
      <span className="inline-flex h-7 items-center gap-1.5 rounded-full bg-info-bg px-3 text-xs font-bold whitespace-nowrap text-info">
        <Hourglass className="size-3.5" aria-hidden="true" /> Payment being checked
      </span>
    );
  }
  return (
    <span className="inline-flex h-7 items-center gap-1.5 rounded-full bg-warning-bg px-3 text-xs font-bold whitespace-nowrap text-warning">
      <Clock3 className="size-3.5" aria-hidden="true" /> Spot held · pay now
    </span>
  );
}
