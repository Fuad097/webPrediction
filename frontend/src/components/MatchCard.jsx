import { Link } from "react-router-dom";
import { kickoffTime, MODEL_LABEL, pct } from "../lib/format";
import { LockIcon, ArrowRightIcon } from "./icons";
import ProbBar from "./ProbBar";

// One fixture. Everyone sees the 1X2 pick; the exact score and the rest of the report
// are Pro-only. The server withholds what the tier can't see, so `most_likely_score`
// present signals Pro and `prob_home_win` present signals the fixture has a prediction.
export default function MatchCard({ match }) {
  const preds = match.predictions ?? [];
  const lead = preds.find((p) => p.model === "math") ?? preds[0];
  const hasWinner = preds.some((p) => p.prob_home_win !== null && p.prob_home_win !== undefined);
  const isPro = preds.some((p) => p.most_likely_score !== null && p.most_likely_score !== undefined);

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
        <ScoreColumn preds={preds} lead={lead} isPro={isPro} />
      </div>

      <div className="mt-4 border-t border-line pt-3">
        {hasWinner && lead ? (
          <ProbBar home={lead.prob_home_win} draw={lead.prob_draw} away={lead.prob_away_win} />
        ) : (
          <span className="flex items-center gap-1.5 text-xs text-faint">
            <LockIcon size={14} />
            No prediction for this fixture
          </span>
        )}
        <span className="mt-2 flex items-center gap-1 text-xs font-medium text-accent">
          {isPro ? "View full report" : "Unlock full report"}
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

function ScoreColumn({ preds, lead, isPro }) {
  // Guest/free: headline the 1X2 pick (the exact score is Pro-only and withheld).
  if (!isPro) {
    if (lead && lead.prob_home_win != null) {
      const picks = [
        { k: "1", v: lead.prob_home_win },
        { k: "X", v: lead.prob_draw },
        { k: "2", v: lead.prob_away_win },
      ];
      const top = picks.reduce((a, b) => (b.v > a.v ? b : a));
      return (
        <div className="text-right">
          <div className="tnum font-mono text-2xl font-bold text-ink">{top.k}</div>
          <div className="text-[11px] text-faint">{pct(top.v)} pick</div>
        </div>
      );
    }
    return <span className="tnum font-mono text-2xl font-bold text-faint">–</span>;
  }
  // Pro: headline the exact score. Same scoreline from both models -> show once.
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
