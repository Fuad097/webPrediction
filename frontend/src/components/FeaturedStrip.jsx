import { Link } from "react-router-dom";
import { kickoffTime, teamShort } from "../lib/format";

// Sofascore-style featured strip: a horizontal, scrollable rail of match chips sitting
// above the scores layout. Each chip shows the two team short codes with the REAL score
// when the result is known (live / finished), otherwise just the kickoff time. The
// prediction is never shown here — it lives on the match detail. Tokens only.
export default function FeaturedStrip({ matches }) {
  if (!matches || matches.length === 0) return null;

  return (
    <div className="border-b border-line bg-surface">
      <div className="shell py-3">
        <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
          {matches.map((m) => (
            <Chip key={m.id} match={m} />
          ))}
        </div>
      </div>
    </div>
  );
}

function Chip({ match }) {
  const live = match.status === "live";
  const finished = match.status === "finished";
  const hasScore = match.home_score != null && match.away_score != null;
  const showScore = (live || finished) && hasScore;

  return (
    <Link
      to={`/match/${match.id}`}
      className="flex w-40 shrink-0 flex-col gap-1.5 rounded-card border border-line bg-surface-2 px-3 py-2 transition-colors duration-150 hover:border-faint"
    >
      <div className="flex items-center justify-between text-[11px]">
        <span className="truncate pr-1 text-faint">{match.league}</span>
        {live ? (
          <span className="flex items-center gap-1 font-semibold text-loss">
            <span className="h-1.5 w-1.5 rounded-full bg-loss" />
            Live
          </span>
        ) : finished ? (
          <span className="font-semibold text-faint">FT</span>
        ) : (
          <span className="tnum font-mono text-faint">{kickoffTime(match.kickoff_utc) ?? ""}</span>
        )}
      </div>
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="truncate text-[13px] font-semibold text-ink">{teamShort(match.home_team)}</div>
          <div className="truncate text-[13px] font-semibold text-ink">{teamShort(match.away_team)}</div>
        </div>
        {showScore && (
          <div
            className={[
              "shrink-0 text-right font-mono text-sm font-bold",
              live ? "text-loss" : "text-ink",
            ].join(" ")}
          >
            <div className="tnum">{match.home_score}</div>
            <div className="tnum">{match.away_score}</div>
          </div>
        )}
      </div>
    </Link>
  );
}
