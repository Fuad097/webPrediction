import { Link } from "react-router-dom";
import { kickoffTime } from "../lib/format";
import { useAuth } from "../context/AuthContext";
import { LockIcon, ChartIcon } from "./icons";
import TeamCrest from "./TeamCrest";

// Sofascore-style scores row: kickoff time + status on the left, the two teams stacked
// in the middle with their REAL score on the right of each team line, and a small marker
// that a full prediction report sits behind the row.
//
// The prediction is deliberately NOT shown here — it lives on the match detail / full
// report. A row only shows a score when the real result is known (live or finished);
// an upcoming row shows the kickoff time and no score. On feeds that don't carry scores
// the live/finished badge still shows, just without numbers — never the prediction.
export default function MatchRow({ match }) {
  const { isFullAccess } = useAuth();

  const finished = match.status === "finished";
  const live = match.status === "live";
  const hasScore =
    match.home_score !== null &&
    match.home_score !== undefined &&
    match.away_score !== null &&
    match.away_score !== undefined;
  const showScore = (finished || live) && hasScore;

  // Sofascore-style emphasis of the leading / winning side.
  const homeLead = showScore && match.home_score > match.away_score;
  const awayLead = showScore && match.away_score > match.home_score;

  return (
    <Link
      to={`/match/${match.id}`}
      className="card block px-3 py-2.5 transition-colors duration-150 hover:border-faint"
    >
      <div className="flex items-center gap-3">
        <TimeStatus match={match} live={live} finished={finished} />

        <div className="min-w-0 flex-1">
          <TeamLine
            name={match.home_team}
            score={showScore ? match.home_score : null}
            live={live}
            lead={homeLead}
          />
          <TeamLine
            name={match.away_team}
            score={showScore ? match.away_score : null}
            live={live}
            lead={awayLead}
            className="mt-1.5"
          />
        </div>

        {/* Subtle cue that a prediction report sits behind the row — lock for gated
            viewers, a chart glyph once unlocked. The prediction itself stays off the list. */}
        <span
          className="shrink-0 text-faint"
          title={isFullAccess ? "Open prediction" : "Prediction in the full report"}
          aria-label={isFullAccess ? "Open prediction" : "Prediction locked"}
        >
          {isFullAccess ? <ChartIcon size={15} /> : <LockIcon size={14} />}
        </span>
      </div>
    </Link>
  );
}

function TimeStatus({ match, live, finished }) {
  const t = kickoffTime(match.kickoff_utc);
  return (
    <div className="flex w-14 shrink-0 flex-col items-center gap-0.5 text-center">
      <span className="tnum font-mono text-xs text-muted">{t ?? "TBD"}</span>
      {live ? (
        <span className="flex items-center gap-1 text-[11px] font-semibold text-loss">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-loss" />
          LIVE
        </span>
      ) : finished ? (
        <span className="text-[11px] font-semibold text-faint">FT</span>
      ) : null}
    </div>
  );
}

function TeamLine({ name, score, live, lead, className = "" }) {
  return (
    <div className={`flex items-center gap-2 ${className}`}>
      <TeamCrest name={name} size={20} />
      <span
        className={[
          "min-w-0 flex-1 truncate text-[15px] text-ink",
          lead ? "font-bold" : "font-semibold",
        ].join(" ")}
      >
        {name}
      </span>
      {score !== null && score !== undefined && (
        <span
          className={[
            "tnum shrink-0 font-mono text-sm font-bold",
            live ? "text-loss" : "text-ink",
          ].join(" ")}
        >
          {score}
        </span>
      )}
    </div>
  );
}
