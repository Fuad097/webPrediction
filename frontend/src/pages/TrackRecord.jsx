import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../lib/api";
import { pct } from "../lib/format";
import { isExperimental, leagueTitle } from "../lib/leagues";
import { leadPrediction, pick1x2, pickCorrect, hasScore } from "../lib/predict";
import { TeamCrest } from "../components/Crest";
import { Verdict } from "../components/PickBar";
import { useFeed } from "../context/FeedContext";

// Markets as the grading feed names them.
const MARKETS = [
  { id: "outcome", label: "Match result", what: "match-result picks" },
  { id: "btts", label: "BTTS", what: "both-teams-to-score calls" },
  { id: "over_1_5", label: "O/U 1.5", what: "over/under 1.5 calls" },
  { id: "over_2_5", label: "O/U 2.5", what: "over/under 2.5 calls" },
  { id: "over_3_5", label: "O/U 3.5", what: "over/under 3.5 calls" },
  { id: "score_top1", label: "Exact score", what: "exact-score calls" },
  { id: "corners", label: "Corners", what: "corners calls" },
  { id: "cards", label: "Cards", what: "cards calls" },
];

// Spec "Track Record": public, wrong predictions stay in. Only figures the grading
// feed publishes are shown. No claim of beating the market.
export default function TrackRecord() {
  useFeed(); // re-render once league names arrive
  const [rows, setRows] = useState(null);
  const [chosen, setChosen] = useState("outcome");
  const [recent, setRecent] = useState(null);

  useEffect(() => {
    api.trackRecord().then(setRows).catch(() => setRows([]));
    // Matches on this site that have a final score, graded against the ML 1X2 pick.
    api
      .predictionDates()
      .then((dates) => Promise.all(dates.slice(-14).map((d) => api.predictions(d).catch(() => null))))
      .then((days) => {
        const out = [];
        for (const d of days) for (const m of d?.matches ?? []) if (pickCorrect(m) !== null) out.push(m);
        out.sort((a, b) => (b.kickoff_utc ?? b.match_date).localeCompare(a.kickoff_utc ?? a.match_date));
        setRecent(out);
      })
      .catch(() => setRecent([]));
  }, []);

  const pickRow = (model, id) => rows?.find((r) => r.model === model && r.market === id);
  const available = useMemo(() => MARKETS.filter((x) => rows?.some((r) => r.market === x.id)), [rows]);
  // Fall back to the first market the feed actually grades.
  const market = available.some((x) => x.id === chosen) ? chosen : available[0]?.id ?? chosen;
  const setMarket = setChosen;
  const m = MARKETS.find((x) => x.id === market);
  const ml = pickRow("ml", market);
  const math = pickRow("math", market);
  const top3ml = market === "score_top1" ? pickRow("ml", "score_top3") : null;
  const top3math = market === "score_top1" ? pickRow("math", "score_top3") : null;

  return (
    <div className="shell py-6">
      <h1 className="text-3xl font-extrabold tracking-tight">Track record</h1>
      <p className="mt-1 max-w-2xl text-sm text-mid">
        Every prediction is graded after the match, wrong ones too. We grade the last version published
        before kick-off.
      </p>

      {rows === null && <div className="card mt-6 px-4 py-10 text-center text-sm text-mid">Loading…</div>}
      {rows && rows.length === 0 && (
        <div className="card mt-6 px-4 py-10 text-center text-sm text-mid">No graded predictions yet.</div>
      )}

      {rows && rows.length > 0 && (
        <>
          <div className="no-scrollbar mt-4 flex gap-1.5 overflow-x-auto">
            {available.map((x) => (
              <button
                key={x.id}
                type="button"
                onClick={() => setMarket(x.id)}
                aria-pressed={market === x.id}
                className={`pill shrink-0 ${market === x.id ? "pill-on" : ""}`}
              >
                {x.label}
              </button>
            ))}
          </div>

          <div className="mt-4 grid gap-4 l:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <div className="card p-4">
              <div className="text-sm text-mid">Correct ML {m.what}</div>
              <div className="tnum mt-1 text-6xl font-extrabold tracking-tight">{ml ? pct(ml.accuracy, 1) : "—"}</div>
              {ml && (
                <div className="tnum mt-1 text-sm text-mid">
                  {ml.correct_count.toLocaleString("en-GB")} of {ml.graded_count.toLocaleString("en-GB")} graded predictions
                </div>
              )}
              <div className="mt-5 space-y-3">
                <Bar label="PreSport ML" row={ml} strong />
                <Bar label="PreSport Math" row={math} />
                {top3ml && <Bar label="ML, score in its top 3" row={top3ml} />}
                {top3math && <Bar label="Math, score in its top 3" row={top3math} />}
              </div>
            </div>

            <div className="card p-4">
              <h2 className="text-lg font-bold">What is graded</h2>
              <ul className="mt-2 space-y-2 text-sm text-mid">
                <li>Each figure counts every graded match since grading began. Nothing is removed after the fact.</li>
                <li>ML and Math are two separate models and are graded separately.</li>
                <li>
                  Comparison with the bookmaker favourite, figures by competition and the “when we say 60%”
                  chart appear here once the grading feed publishes them.
                </li>
              </ul>
            </div>
          </div>
        </>
      )}

      <div className="card mt-4 p-4">
        <h2 className="text-lg font-bold">Latest graded matches</h2>
        <p className="mt-1 text-sm text-mid">Finished matches on this site with a final score, against the ML match-result pick.</p>
        {recent === null && <p className="mt-3 text-sm text-mid">Loading…</p>}
        {recent && recent.length === 0 && <p className="mt-3 text-sm text-mid">No finished matches with a score yet.</p>}
        {recent && recent.length > 0 && (
          <table className="tnum mt-3 w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-dim">
                <th className="py-2 font-normal">Match</th>
                <th className="py-2 text-center font-normal">Score</th>
                <th className="py-2 text-right font-normal">ML pick</th>
              </tr>
            </thead>
            <tbody>
              {recent.slice(0, 15).map((x) => {
                const p = pick1x2(leadPrediction(x));
                return (
                  <tr key={x.id} className="border-t border-line">
                    <td className="py-2.5">
                      <Link to={`/match/${x.id}`} className="flex min-w-0 items-center gap-2">
                        <TeamCrest name={x.home_team} size={16} />
                        <span className="truncate">
                          {x.home_team} v {x.away_team}
                        </span>
                        {isExperimental(x.league) && <span className="chip hidden m:inline-flex">Experimental</span>}
                      </Link>
                      <div className="mt-0.5 truncate pl-6 text-xs text-dim">{leagueTitle(x.league)}</div>
                    </td>
                    <td className="py-2.5 text-center">
                      {hasScore(x) ? `${x.home_score} – ${x.away_score}` : "—"}
                    </td>
                    <td className="py-2.5 text-right">
                      <span className="inline-flex items-center gap-1.5">
                        <Verdict correct={pickCorrect(x)} />
                        {p.key}, {pct(p.prob)}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

function Bar({ label, row, strong }) {
  if (!row) return null;
  return (
    <div className="grid grid-cols-[150px_minmax(0,1fr)_56px] items-center gap-3 text-sm">
      <span className={strong ? "font-semibold" : "text-mid"}>{label}</span>
      <span className="h-2.5 rounded-full bg-up">
        <span
          className={`block h-full rounded-full ${strong ? "bg-ink" : "bg-dim"}`}
          style={{ width: `${Math.round((row.accuracy ?? 0) * 100)}%` }}
        />
      </span>
      <span className={`tnum text-right ${strong ? "font-semibold" : "text-mid"}`}>{pct(row.accuracy, 1)}</span>
    </div>
  );
}
