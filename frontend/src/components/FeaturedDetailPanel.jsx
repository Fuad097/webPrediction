import { Link } from "react-router-dom";
import { kickoffTime, longDate, num, pct } from "../lib/format";
import { ArrowRightIcon, LockIcon } from "./icons";
import ProbBar from "./ProbBar";
import TeamCrest from "./TeamCrest";

// Right-rail featured match: a condensed read of one fixture, built from data already in
// the predictions payload (no extra fetch). Mirrors the match report's score panel at a
// smaller scale and links through to the full report. Tokens only; no restyle.
export default function FeaturedDetailPanel({ match }) {
  if (!match) return null;

  const preds = match.predictions ?? [];
  const lead = preds.find((p) => p.model === "math") ?? preds[0];
  // Tier signals from the trimmed payload: 1X2 is guest-visible, BTTS is free+,
  // the exact score is Pro-only. The server already withheld what the tier can't see.
  const hasWinner = Boolean(lead && lead.prob_home_win !== null && lead.prob_home_win !== undefined);
  const hasBtts = lead?.prob_btts_yes !== null && lead?.prob_btts_yes !== undefined;
  const isPro = lead?.most_likely_score !== null && lead?.most_likely_score !== undefined;
  const finished = match.status === "finished";
  const hasScore = match.home_score !== null && match.home_score !== undefined;

  return (
    <div className="card p-5">
      <div className="text-xs font-semibold uppercase tracking-wide text-faint">Featured match</div>

      <div className="mt-2 flex flex-wrap items-center gap-x-2 text-xs text-muted">
        <span className="truncate">{match.league}</span>
        <span className="text-faint">· {longDate(match.match_date)}</span>
        {kickoffTime(match.kickoff_utc) && (
          <span className="tnum font-mono text-faint">· {kickoffTime(match.kickoff_utc)}</span>
        )}
      </div>

      <div className="mt-4 space-y-2.5">
        <TeamLine name={match.home_team} score={finished && hasScore ? match.home_score : null} />
        <TeamLine name={match.away_team} score={finished && hasScore ? match.away_score : null} />
      </div>

      {hasWinner ? (
        <div className="mt-4">
          <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-faint">
            Match winner
          </div>
          <ProbBar
            home={lead.prob_home_win}
            draw={lead.prob_draw}
            away={lead.prob_away_win}
            labelled
            teams={{ home: match.home_team, away: match.away_team }}
          />
        </div>
      ) : (
        <div className="mt-4 text-xs text-faint">No prediction for this fixture.</div>
      )}

      {hasBtts && (
        <div className="mt-3 flex items-center justify-between text-sm">
          <span className="text-muted">Both teams to score</span>
          <span className="tnum font-mono font-bold text-ink">{pct(lead.prob_btts_yes)}</span>
        </div>
      )}

      {isPro ? (
        <div className="mt-4 rounded-lg bg-surface-2 p-3">
          <div className="text-xs text-muted">Most likely score</div>
          <div className="mt-1 flex items-end gap-2">
            <span className="tnum font-mono text-3xl font-bold leading-none text-ink">
              {lead.most_likely_score}
            </span>
            {lead.most_likely_score_prob != null && (
              <span className="tnum mb-0.5 font-mono text-xs text-muted">
                {pct(lead.most_likely_score_prob)}
              </span>
            )}
          </div>
          {lead.pred_home_goals != null && (
            <div className="mt-2 flex items-center justify-between text-sm">
              <span className="text-muted">Expected goals</span>
              <span className="tnum font-mono font-bold text-ink">
                {num(lead.pred_home_goals)}–{num(lead.pred_away_goals)}
              </span>
            </div>
          )}
        </div>
      ) : (
        <div className="mt-4 flex items-center gap-1.5 text-xs text-faint">
          <LockIcon size={14} />
          Exact score, corners and cards are in the full report.
        </div>
      )}

      <Link
        to={`/match/${match.id}`}
        className="mt-4 flex items-center gap-1 text-sm font-medium text-accent"
      >
        {isPro ? "Open full report" : "Unlock full report"}
        <ArrowRightIcon size={13} />
      </Link>
    </div>
  );
}

function TeamLine({ name, score }) {
  return (
    <div className="flex items-center gap-2">
      <TeamCrest name={name} size={22} />
      <span className="min-w-0 flex-1 truncate text-[15px] font-semibold text-ink">{name}</span>
      {score !== null && score !== undefined && (
        <span className="tnum shrink-0 font-mono text-base font-bold text-ink">{score}</span>
      )}
    </div>
  );
}
