import { Link } from "react-router-dom";
import { TeamCrest } from "./Crest";
import MatchStatus from "./MatchStatus";
import PickBar, { Verdict } from "./PickBar";
import { StarIcon } from "./icons";
import { hasScore, leadPrediction, pick1x2, pickCorrect } from "../lib/predict";
import { pct } from "../lib/format";

// One row on the Matches page (spec "Matches"): star, minute or time, the two teams,
// the score, and the model's 1X2 pick with its chance. A match without a prediction
// shows only the score — no empty prediction slot.
export default function MatchLine({ match, fav, onToggleFav }) {
  const lead = leadPrediction(match);
  const pick = pick1x2(lead);
  const scored = hasScore(match);
  const correct = pickCorrect(match, lead);
  const finished = match.status === "finished";
  const live = match.status === "live";
  const homeWon = scored && match.home_score > match.away_score;
  const awayWon = scored && match.away_score > match.home_score;

  return (
    <div className="grid grid-cols-[28px_44px_minmax(0,1fr)] items-center gap-x-2 border-t border-line px-3 py-2.5 first:border-t-0 transition-colors duration-150 hover:bg-up/40">
      <button
        type="button"
        onClick={() => onToggleFav(match.fixture_id)}
        aria-pressed={fav}
        aria-label={fav ? "Remove from favourites" : "Add to favourites"}
        className={`flex h-7 w-7 items-center justify-center rounded-md transition-colors duration-150 ${
          fav ? "text-ink" : "text-dim hover:text-mid"
        }`}
      >
        <StarIcon size={15} filled={fav} />
      </button>

      <MatchStatus match={match} className="text-center text-[13px]" />

      <Link
        to={`/match/${match.id}`}
        className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 s:grid-cols-[minmax(0,1fr)_auto_150px]"
      >
        <div className="min-w-0 space-y-1">
          <Team name={match.home_team} logo={match.home_logo} strong={finished && homeWon} dim={finished && awayWon} />
          <Team name={match.away_team} logo={match.away_logo} strong={finished && awayWon} dim={finished && homeWon} />
        </div>

        <div className="tnum w-5 space-y-1 text-right text-[15px] font-semibold">
          {scored ? (
            <>
              <div className={live ? "text-live" : "text-ink"}>{match.home_score}</div>
              <div className={live ? "text-live" : "text-ink"}>{match.away_score}</div>
            </>
          ) : null}
        </div>

        {pick ? (
          <div className="col-span-2 mt-2 s:col-span-1 s:mt-0">
            <div className="tnum flex items-baseline justify-between text-[13px]">
              <span className="text-mid">{pick.key}</span>
              <span className="flex items-center gap-1 font-semibold text-ink">
                {pct(pick.prob)}
                <Verdict correct={correct} />
              </span>
            </div>
            <PickBar
              className="mt-1.5"
              home={lead.prob_home_win}
              draw={lead.prob_draw}
              away={lead.prob_away_win}
              pick={pick.key}
              correct={correct}
            />
          </div>
        ) : (
          <div className="hidden s:block" />
        )}
      </Link>
    </div>
  );
}

function Team({ name, logo, strong, dim }) {
  return (
    <div className="flex min-w-0 items-center gap-2">
      <TeamCrest name={name} logo={logo} size={18} />
      <span
        className={`truncate text-[15px] ${dim ? "text-dim" : "text-ink"} ${
          strong && !dim ? "font-semibold" : ""
        }`}
      >
        {name}
      </span>
    </div>
  );
}
