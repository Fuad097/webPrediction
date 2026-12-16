import { Link } from "react-router-dom";
import { kickoffTime, MODEL_LABEL } from "../lib/format";
import { LockIcon, ArrowRightIcon } from "./icons";
import ProbBar from "./ProbBar";

// One fixture. Everyone sees the predicted score(s); the 1X2 teaser and full report are
// shown only when the payload is unlocked (full access) — the server already withheld
// the gated fields for guests, so `prob_home_win == null` is the signal.
export default function MatchCard({ match }) {
  const preds = match.predictions ?? [];
  const full = preds.some((p) => p.prob_home_win !== null && p.prob_home_win !== undefined);
  const lead = preds.find((p) => p.model === "math") ?? preds[0];

  return (
    <Link
      to={`/match/${match.id}`}
      className="card group flex flex-col p-4 transition-colors duration-150 hover:border-faint"
    >
      <div className="flex items-center justify-between text-xs text-muted">
        <span className="truncate pr-2">{match.league}</span>
        <span className="tnum shrink-0 font-mono">{kickoffTime(match.kickoff_utc) ?? "TBD"}</span>
      </div>

      <div className="mt-3 flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <TeamRow name={match.home_team} />
          <TeamRow name={match.away_team} className="mt-1.5" />
        </div>
        <ScoreColumn preds={preds} lead={lead} />
      </div>

      <div className="mt-4 border-t border-line pt-3">
        {full && lead ? (
          <ProbBar home={lead.prob_home_win} draw={lead.prob_draw} away={lead.prob_away_win} />
        ) : (
          <span className="flex items-center gap-1.5 text-xs text-faint">
            <LockIcon size={14} />
            Full report: winner, goals, BTTS, corners, cards
          </span>
        )}
        <span className="mt-2 flex items-center gap-1 text-xs font-medium text-accent">
          {full ? "View report" : "Unlock report"}
          <ArrowRightIcon size={13} />
        </span>
      </div>
    </Link>
  );
}

function TeamRow({ name, className = "" }) {
  return (
    <div className={`truncate text-[15px] font-semibold text-ink ${className}`}>{name}</div>
  );
}

function ScoreColumn({ preds, lead }) {
  if (!lead?.most_likely_score) {
    return <span className="tnum font-mono text-2xl font-bold text-faint">–</span>;
  }
  // If both models predict the same scoreline, show it once; else show each.
  const scores = preds.map((p) => p.most_likely_score).filter(Boolean);
  const allSame = scores.length > 0 && scores.every((s) => s === scores[0]);

  if (allSame) {
    return (
      <div className="text-right">
        <div className="tnum font-mono text-2xl font-bold tabular-nums text-ink">
          {scores[0]}
        </div>
        <div className="text-[11px] text-faint">most likely</div>
      </div>
    );
  }
  return (
    <div className="flex flex-col items-end gap-1">
      {preds.map((p) => (
        <div key={p.model} className="flex items-baseline gap-2">
          <span className="text-[11px] text-faint">{MODEL_LABEL[p.model] ?? p.model}</span>
          <span className="tnum font-mono text-lg font-bold text-ink">
            {p.most_likely_score ?? "–"}
          </span>
        </div>
      ))}
    </div>
  );
}
