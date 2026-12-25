import { useEffect, useState } from "react";
import { Link, useLocation, useParams, useSearchParams } from "react-router-dom";
import { api, ApiError } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import { clock, kickoffLong, num, pct } from "../lib/format";
import { isExperimental, leagueLong } from "../lib/leagues";
import { hasScore, leadPrediction, modelPrediction, pick1x2, pickCorrect } from "../lib/predict";
import { LeagueMark, TeamCrest } from "../components/Crest";
import PickBar, { Verdict } from "../components/PickBar";
import { LockIcon } from "../components/icons";
import { useFeed, withLive } from "../context/FeedContext";

const TABS = [
  { id: "details", label: "Details" },
  { id: "statistics", label: "Statistics" },
  { id: "lineups", label: "Lineups" },
  { id: "standings", label: "Standings" },
  { id: "prediction", label: "Prediction" },
];

export default function MatchDetail() {
  const { id } = useParams();
  const [params, setParams] = useSearchParams();
  const [raw, setMatch] = useState(null);
  const [status, setStatus] = useState("loading");
  const { live } = useFeed();
  const match = withLive(raw, live);

  useEffect(() => {
    let alive = true;
    setStatus("loading");
    api
      .match(id)
      .then((res) => {
        if (!alive) return;
        setMatch(res);
        setStatus("ready");
      })
      .catch((e) => alive && setStatus(e instanceof ApiError && e.status === 404 ? "missing" : "error"));
    return () => {
      alive = false;
    };
  }, [id]);

  if (status === "loading") return <Centered>Loading…</Centered>;
  if (status === "missing")
    return (
      <Centered>
        That match was not found. <Link to="/" className="link">Back to matches</Link>
      </Centered>
    );
  if (status === "error") return <Centered>Could not load this match.</Centered>;

  // Spec: a match without a prediction has no Prediction tab at all.
  const hasPrediction = (match.predictions ?? []).length > 0;
  const tabs = TABS.filter((t) => t.id !== "prediction" || hasPrediction);
  const tab = tabs.some((t) => t.id === params.get("tab"))
    ? params.get("tab")
    : hasPrediction
      ? "prediction"
      : "details";

  return (
    <div className="shell py-6">
      <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-sm text-mid">
        <Link to="/" className="font-semibold text-ink underline underline-offset-4">
          Matches
        </Link>
        <span className="text-dim">/</span>
        <LeagueMark slug={match.league} size={18} />
        <span className="truncate">{leagueLong(match.league)}</span>
        {isExperimental(match.league) && <span className="chip">Experimental</span>}
      </nav>

      <div className="card mt-4 overflow-hidden">
        <Scoreboard match={match} />
        <div role="tablist" className="no-scrollbar flex gap-1 overflow-x-auto border-t border-line px-2">
          {tabs.map((t) => (
            <button
              key={t.id}
              role="tab"
              type="button"
              aria-selected={tab === t.id}
              onClick={() => setParams({ tab: t.id }, { replace: true })}
              className={`relative shrink-0 px-4 py-3.5 text-[15px] font-semibold transition-colors duration-150 ${
                tab === t.id
                  ? "text-ink after:absolute after:inset-x-1 after:bottom-0 after:h-0.5 after:bg-accent"
                  : "text-mid hover:text-ink"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-4">
        {tab === "details" && <DetailsTab match={match} />}
        {tab === "statistics" && (
          <Notice title="Statistics">
            {match.status === "scheduled"
              ? "No statistics yet."
              : "Statistics for this match are not available yet."}
          </Notice>
        )}
        {tab === "lineups" && <Notice title="Lineups">Lineups for this match are not available yet.</Notice>}
        {tab === "standings" && (
          <Notice title="Standings">The table for this competition is not available yet.</Notice>
        )}
        {tab === "prediction" && <PredictionTab match={match} />}
      </div>
    </div>
  );
}

function Scoreboard({ match }) {
  const scored = hasScore(match);
  const live = match.status === "live";
  const finished = match.status === "finished";
  const ko = clock(match.kickoff_utc);

  // Big centre: the score when we have one. Never the kick-off time in a score's place —
  // a finished match without a score in the feed says so instead.
  let big;
  let sub;
  if (scored) {
    big = (
      <div className={`tnum text-4xl font-extrabold m:text-6xl ${live ? "text-live" : "text-ink"}`}>
        {match.home_score}
        <span className="mx-2 text-dim m:mx-3">–</span>
        {match.away_score}
      </div>
    );
    sub = live
      ? match.status_short === "HT"
        ? "Half time"
        : match.minute != null
          ? `Live, ${match.minute}′`
          : "Live"
      : finished
        ? "Full time"
        : null;
  } else if (finished) {
    big = <div className="text-3xl font-extrabold text-ink m:text-5xl">FT</div>;
    sub = `Final score not available yet${ko ? `. Kicked off at ${ko}` : ""}`;
  } else if (live) {
    big = <div className="text-3xl font-extrabold text-live m:text-5xl">Live</div>;
    sub = "Score not available yet";
  } else if (match.status === "started") {
    big = <div className="text-3xl font-extrabold text-ink m:text-5xl">Started</div>;
    sub = `Kicked off at ${ko ?? "an unknown time"}. No live score in the feed`;
  } else {
    big = (
      <>
        <div className="text-xs font-semibold text-mid">Kick-off</div>
        <div className="tnum mt-1 text-3xl font-extrabold text-ink m:text-5xl">{ko ?? "TBD"}</div>
      </>
    );
    sub = kickoffLong(match.kickoff_utc) ?? "Kick-off to be confirmed";
  }

  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-4 px-4 py-6 m:py-8">
      <Side name={match.home_team} logo={match.home_logo} />
      <div className="text-center">
        {big}
        {sub && (
          <div className={`mx-auto mt-2 max-w-[220px] text-sm font-semibold ${live ? "text-live" : "text-mid"}`}>
            {sub}
          </div>
        )}
      </div>
      <Side name={match.away_team} logo={match.away_logo} />
    </div>
  );
}

function Side({ name, logo }) {
  return (
    <div className="flex min-w-0 flex-col items-center gap-3 text-center">
      <TeamCrest name={name} logo={logo} size={56} />
      <span className="text-lg font-bold [overflow-wrap:break-word] min-w-0 m:text-xl">{name}</span>
    </div>
  );
}

function DetailsTab({ match }) {
  const rows = [
    ["Kick-off", kickoffLong(match.kickoff_utc) ?? "To be confirmed"],
    ["Competition", leagueLong(match.league)],
    ["Round", match.round],
    ["Season", match.season],
    ["Status", match.status === "finished" ? "Full time" : match.status === "live" ? "Live" : match.status === "started" ? "Started" : "Not started"],
    hasScore(match) ? ["Score", `${match.home_score} – ${match.away_score}`] : null,
  ].filter((r) => r && r[1]);
  return (
    <div className="grid gap-4 l:grid-cols-[minmax(0,1fr)_340px]">
      <Notice title="Match events">
        {match.status === "scheduled"
          ? "Goals, cards and substitutions appear here once the match starts."
          : "Goals, cards and substitutions for this match are not available yet."}
      </Notice>
      <div className="card p-4">
        <h2 className="text-lg font-bold">Match info</h2>
        <dl className="mt-2">
          {rows.map(([k, v]) => (
            <div key={k} className="flex justify-between gap-4 border-t border-line py-2.5 text-sm first:border-t-0">
              <dt className="text-mid">{k}</dt>
              <dd className="tnum text-right font-semibold">{v}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- Prediction
function PredictionTab({ match }) {
  const { tier } = useAuth();
  const location = useLocation();
  const lead = leadPrediction(match);
  const pick = pick1x2(lead);
  const correct = pickCorrect(match, lead);
  const visible = new Set(lead?.visible_markets ?? []);
  const isPro = visible.has("score");
  const modelName = lead?.model === "math" ? "Math" : "ML";
  const over25 = lead?.over_under?.["2.5"];

  return (
    <div className="grid gap-4 l:grid-cols-[minmax(0,1fr)_340px]">
      <div className="space-y-4">
        <div className="card p-4">
          <h2 className="text-lg font-bold">{modelName} prediction</h2>
          <h3 className="mt-3 text-sm font-semibold">Match result (1X2)</h3>
          {pick ? (
            <>
              <div className="tnum mt-2 grid grid-cols-3 gap-2">
                <Outcome label={match.home_team} value={lead.prob_home_win} on={pick.key === "1"} />
                <Outcome label="Draw" value={lead.prob_draw} on={pick.key === "X"} center />
                <Outcome label={match.away_team} value={lead.prob_away_win} on={pick.key === "2"} right />
              </div>
              <PickBar
                className="mt-3 !h-2.5"
                home={lead.prob_home_win}
                draw={lead.prob_draw}
                away={lead.prob_away_win}
                pick={pick.key}
                correct={correct}
              />
              {correct !== null && (
                <p className="mt-2 flex items-center gap-1.5 text-sm text-mid">
                  <Verdict correct={correct} /> {correct ? "The pick was correct." : "The pick was wrong."}
                </p>
              )}
            </>
          ) : (
            <p className="mt-2 text-sm text-mid">No match-result prediction for this match.</p>
          )}

          <div className="mt-4">
            <MarketRow
              label="Both teams to score"
              value={lead?.prob_btts_yes != null ? `Yes ${pct(lead.prob_btts_yes)}` : null}
              locked={!visible.has("btts")}
              need="Free account"
            />
            <MarketRow
              label="Over/under 2.5 goals"
              value={over25 ? `Over ${pct(over25.over)}` : null}
              locked={!visible.has("over_under")}
              need="Free account"
            />
            {!isPro && (
              <>
                <MarketRow label="Exact score" locked need="Pro" />
                <MarketRow label="Corners and cards" locked need="Pro" />
                <MarketRow label="ML and Math side by side" locked need="Pro" />
              </>
            )}
          </div>
          <p className="mt-4 text-xs text-dim">Last update before kick-off counts. Probabilities, not guarantees.</p>
        </div>

        {isPro && <FullPrediction match={match} />}
      </div>

      <div className="space-y-4">
        {tier === "guest" && (
          <Upsell
            title="See two more markets free"
            body="Create an account to open both teams to score and over/under 2.5 for every predicted match."
            to="/register"
            action="Create free account"
            from={location}
          />
        )}
        {tier === "free" && (
          <Upsell
            title="The full prediction is in Pro"
            body="Pro adds the exact score, corners, cards, red-card risk and the ML and Math models side by side."
            to="/plans"
            action="Get Pro"
          />
        )}
      </div>
    </div>
  );
}

function Outcome({ label, value, on, center, right }) {
  return (
    <div className={`min-w-0 ${center ? "text-center" : right ? "text-right" : ""}`}>
      <div className="truncate text-xs text-mid">{label}</div>
      <div className={`text-3xl font-extrabold ${on ? "text-ink" : "text-dim"}`}>{pct(value)}</div>
    </div>
  );
}

function MarketRow({ label, value, need, locked = false }) {
  return (
    <div className="flex items-center justify-between gap-3 border-t border-line py-3 text-sm">
      <span className="flex items-center gap-2 font-semibold">
        {locked && (
          <span className="text-dim">
            <LockIcon size={15} />
          </span>
        )}
        {label}
      </span>
      {locked ? (
        <span className="chip">{need}</span>
      ) : (
        <span className="tnum font-semibold">{value ?? "—"}</span>
      )}
    </div>
  );
}

function Upsell({ title, body, to, action, from }) {
  return (
    <div className="card p-4">
      <h2 className="text-lg font-bold">{title}</h2>
      <p className="mt-2 text-sm text-mid">{body}</p>
      <Link to={to} state={from ? { from } : undefined} className="btn-primary mt-4 w-full">
        {action}
      </Link>
      <Link to="/plans" className="link mt-4 inline-block text-sm">
        What is in each plan?
      </Link>
    </div>
  );
}

// Pro: every market, ML and Math in separate columns. Two different models — never averaged.
function FullPrediction({ match }) {
  const ml = modelPrediction(match, "ml");
  const math = modelPrediction(match, "math");
  const lines = [...new Set([...Object.keys(ml?.over_under ?? {}), ...Object.keys(math?.over_under ?? {})])].sort(
    (a, b) => parseFloat(a) - parseFloat(b),
  );
  const rows = [
    ["Home win", (p) => pct(p?.prob_home_win)],
    ["Draw", (p) => pct(p?.prob_draw)],
    ["Away win", (p) => pct(p?.prob_away_win)],
    ["Both teams to score", (p) => pct(p?.prob_btts_yes)],
    ...lines.map((l) => [`Over ${l} goals`, (p) => pct(p?.over_under?.[l]?.over)]),
    ["Most likely score", (p) => (p?.most_likely_score ? `${p.most_likely_score} (${pct(p.most_likely_score_prob)})` : "—")],
    ["Expected goals", (p) => (p?.pred_home_goals != null ? `${num(p.pred_home_goals)} : ${num(p.pred_away_goals)}` : "—")],
    ["Expected corners", (p) => num(p?.pred_corners)],
    ["Expected cards", (p) => num(p?.pred_cards)],
    ["Red card", (p) => pct(p?.prob_red_card)],
  ];
  const scores = (ml?.alt_scores ?? math?.alt_scores ?? []).slice(0, 6);
  return (
    <div className="card p-4">
      <h2 className="text-lg font-bold">Full prediction</h2>
      <p className="mt-1 text-sm text-mid">Two separate models. Their numbers are shown side by side, never averaged.</p>
      <table className="tnum mt-3 w-full text-sm">
        <thead>
          <tr className="text-left text-xs text-mid">
            <th className="py-2 font-normal">Market</th>
            <th className="py-2 text-right font-normal">ML</th>
            <th className="py-2 text-right font-normal">Math</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([label, get]) => (
            <tr key={label} className="border-t border-line">
              <td className="py-2.5">{label}</td>
              <td className="py-2.5 text-right font-semibold">{ml ? get(ml) : "—"}</td>
              <td className="py-2.5 text-right font-semibold">{math ? get(math) : "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {scores.length > 0 && (
        <>
          <h3 className="mt-5 text-sm font-semibold">Other likely scores</h3>
          <div className="mt-2 flex flex-wrap gap-2">
            {scores.map((s) => (
              <span key={s.score} className="chip tnum text-ink">
                {s.score} <span className="ml-1 text-mid">{pct(s.prob)}</span>
              </span>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function Notice({ title, children }) {
  return (
    <div className="card p-4">
      <h2 className="text-lg font-bold">{title}</h2>
      <p className="mt-2 text-sm text-mid">{children}</p>
    </div>
  );
}

function Centered({ children }) {
  return <div className="shell py-24 text-center text-mid">{children}</div>;
}
