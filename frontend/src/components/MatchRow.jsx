import { Link } from "react-router-dom";
import { kickoffTime } from "../lib/format";
import { LockIcon } from "./icons";
import ProbBar from "./ProbBar";
import TeamCrest from "./TeamCrest";

// One fixture as a horizontal "scores table" row (Sofascore-style): kickoff/status on
// the left, the two teams stacked in the middle, the predicted score, then the 1X2 bar.
// Layout only — every colour is an existing token, and the gated-field rule is unchanged
// (`prob_home_win == null` => still locked, show the lock hint instead of the bar).
export default function MatchRow({ match }) {
  const preds = match.predictions ?? [];
  const lead = preds.find((p) => p.model === "math") ?? preds[0];
  const full = preds.some((p) => p.prob_home_win !== null && p.prob_home_win !== undefined);
  // Status is the server-derived single source of truth; the real final score may or may
  // not be known yet (it arrives separately via the graded feed).
  const finished = match.status === "finished";
  const live = match.status === "live";
  const hasScore = match.home_score !== null && match.home_score !== undefined;

  const bar =
    full && lead ? (
      <ProbBar home={lead.prob_home_win} draw={lead.prob_draw} away={lead.prob_away_win} />
    ) : (
      <span className="flex items-center gap-1.5 text-xs text-faint">
        <LockIcon size={13} />
        Full report locked
      </span>
    );

  return (
    <Link
      to={`/match/${match.id}`}
      className="card block px-3 py-2.5 transition-colors duration-150 hover:border-faint"
    >
      <div className="flex items-center gap-3">
        <TimeStatus match={match} live={live} finished={finished} />

        <div className="min-w-0 flex-1">
          <TeamLine name={match.home_team} score={finished && hasScore ? match.home_score : null} />
          <TeamLine
            name={match.away_team}
            score={finished && hasScore ? match.away_score : null}
            className="mt-1.5"
          />
        </div>

        <ScoreCell lead={lead} />

        <div className="hidden w-36 shrink-0 md:block">{bar}</div>
      </div>

      {/* On narrow screens the 1X2 bar drops to its own line below the row. */}
      <div className="mt-2.5 border-t border-line pt-2.5 md:hidden">{bar}</div>
    </Link>
  );
}

function TimeStatus({ match, live, finished }) {
  return (
    <div className="flex w-12 shrink-0 flex-col items-center text-center">
      {live ? (
        <span className="flex items-center gap-1 text-[11px] font-semibold text-loss">
          <span className="h-1.5 w-1.5 rounded-full bg-loss" />
          Live
        </span>
      ) : finished ? (
        <span className="text-[11px] font-semibold text-faint">FT</span>
      ) : (
        <span className="tnum font-mono text-xs text-muted">
          {kickoffTime(match.kickoff_utc) ?? "TBD"}
        </span>
      )}
    </div>
  );
}

function TeamLine({ name, score, className = "" }) {
  return (
    <div className={`flex items-center gap-2 ${className}`}>
      <TeamCrest name={name} size={20} />
      <span className="min-w-0 flex-1 truncate text-[15px] font-semibold text-ink">{name}</span>
      {score !== null && score !== undefined && (
        <span className="tnum shrink-0 font-mono text-sm font-bold text-ink">{score}</span>
      )}
    </div>
  );
}

// Always the model's predicted score. For a finished match the real result (when known)
// sits in the team lines; this cell stays clearly labelled "pred" so the two never blur.
function ScoreCell({ lead }) {
  const score = lead?.most_likely_score;
  return (
    <div className="shrink-0 pr-1 text-right">
      <div className="tnum font-mono text-lg font-bold text-ink">{score ?? "–"}</div>
      <div className="text-[10px] uppercase tracking-wide text-faint">pred</div>
    </div>
  );
}
