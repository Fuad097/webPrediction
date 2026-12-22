import { Link } from "react-router-dom";
import { kickoffTime } from "../lib/format";
import { TrendingIcon } from "./icons";
import TeamCrest from "./TeamCrest";

// "Trending" highlighted banner shown above the match list — the day's main fixture.
// Reads only the bot's fields; a score appears only when the real result is known.
export default function TrendingBanner({ match }) {
  if (!match) return null;

  const live = match.status === "live";
  const finished = match.status === "finished";
  const hasScore = match.home_score != null && match.away_score != null;
  const showScore = (live || finished) && hasScore;

  return (
    <Link
      to={`/match/${match.id}`}
      className="block rounded-card border border-accent/40 bg-accent/5 p-4 transition-colors duration-150 hover:border-accent"
    >
      <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-accent">
        <TrendingIcon size={14} />
        Trending · Match of the day
      </div>

      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0 flex-1 space-y-1.5">
          <TeamRow name={match.home_team} score={showScore ? match.home_score : null} live={live} />
          <TeamRow name={match.away_team} score={showScore ? match.away_score : null} live={live} />
        </div>

        <div className="shrink-0 text-right">
          <div className="truncate text-xs text-muted">{match.league}</div>
          <div className="tnum mt-0.5 font-mono text-sm font-semibold">
            {live ? (
              <span className="text-loss">LIVE</span>
            ) : finished ? (
              <span className="text-faint">FT</span>
            ) : (
              <span className="text-muted">{kickoffTime(match.kickoff_utc) ?? "TBD"}</span>
            )}
          </div>
        </div>
      </div>
    </Link>
  );
}

function TeamRow({ name, score, live }) {
  return (
    <div className="flex items-center gap-2">
      <TeamCrest name={name} size={22} />
      <span className="min-w-0 flex-1 truncate text-[15px] font-semibold text-ink">{name}</span>
      {score !== null && score !== undefined && (
        <span
          className={[
            "tnum shrink-0 font-mono text-base font-bold",
            live ? "text-loss" : "text-ink",
          ].join(" ")}
        >
          {score}
        </span>
      )}
    </div>
  );
}
