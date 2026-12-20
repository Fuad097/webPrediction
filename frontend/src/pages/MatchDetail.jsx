import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api, ApiError } from "../lib/api";
import { kickoffTime, longDate, num, pct, MODEL_LABEL } from "../lib/format";
import ProbBar from "../components/ProbBar";
import UpsellCard from "../components/UpsellCard";
import { ArrowLeftIcon } from "../components/icons";

export default function MatchDetail() {
  const { id } = useParams();
  const [match, setMatch] = useState(null);
  const [status, setStatus] = useState("loading");
  const [model, setModel] = useState("math");

  useEffect(() => {
    let active = true;
    setStatus("loading");
    api
      .match(id)
      .then((res) => {
        if (!active) return;
        setMatch(res);
        if (res.predictions?.length && !res.predictions.some((p) => p.model === "math")) {
          setModel(res.predictions[0].model);
        }
        setStatus("ready");
      })
      .catch((e) => active && setStatus(e instanceof ApiError && e.status === 404 ? "missing" : "error"));
    return () => {
      active = false;
    };
  }, [id]);

  if (status === "loading") return <Centered>Loading…</Centered>;
  if (status === "missing") return <Centered>That match wasn't found. <Link to="/" className="link">Back to fixtures</Link></Centered>;
  if (status === "error") return <Centered>Couldn't load this match.</Centered>;

  const preds = match.predictions ?? [];
  const current = preds.find((p) => p.model === model) ?? preds[0];
  const full = Boolean(current && current.locked === false);

  return (
    <div className="shell py-10">
      <Link to="/" className="mb-6 inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink">
        <ArrowLeftIcon size={16} /> All fixtures
      </Link>

      <Header match={match} />

      {preds.length > 1 && (
        <div className="mt-8 inline-flex rounded-lg border border-line bg-surface p-1">
          {preds.map((p) => (
            <button
              key={p.model}
              onClick={() => setModel(p.model)}
              className={[
                "rounded-md px-3.5 py-1.5 text-sm font-medium transition-colors duration-150",
                p.model === model ? "bg-surface-2 text-ink" : "text-muted hover:text-ink",
              ].join(" ")}
            >
              {MODEL_LABEL[p.model] ?? p.model}
            </button>
          ))}
        </div>
      )}

      {current ? (
        <div className="mt-6 grid gap-5 lg:grid-cols-3">
          <div className="lg:col-span-1">
            <ScorePanel match={match} pred={current} />
          </div>
          <div className="lg:col-span-2">
            {full ? <FullMarkets match={match} pred={current} /> : <UpsellCard />}
          </div>
        </div>
      ) : (
        <Centered>No prediction is available for this match.</Centered>
      )}
    </div>
  );
}

function Header({ match }) {
  const finished = match.status === "finished";
  const live = match.status === "live";
  const hasScore = match.home_score !== null && match.home_score !== undefined;
  return (
    <div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
        <span>{match.league}</span>
        {match.country && <span className="text-faint">· {match.country}</span>}
        <span className="text-faint">· {longDate(match.match_date)}</span>
        {kickoffTime(match.kickoff_utc) && (
          <span className="tnum font-mono text-faint">· {kickoffTime(match.kickoff_utc)}</span>
        )}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2">
        <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">
          {match.home_team} <span className="text-faint">v</span> {match.away_team}
        </h1>
        {finished && hasScore && (
          <span className="tnum rounded-md bg-surface-2 px-3 py-1 font-mono text-lg font-bold text-ink">
            {match.home_score}–{match.away_score}
            <span className="ml-2 align-middle text-[10px] uppercase tracking-wide text-faint">FT</span>
          </span>
        )}
        {finished && !hasScore && (
          <span className="rounded-md bg-surface-2 px-2.5 py-1 text-xs font-semibold uppercase tracking-wide text-faint">
            Finished
          </span>
        )}
        {live && (
          <span className="flex items-center gap-1.5 rounded-md bg-surface-2 px-2.5 py-1 text-xs font-semibold text-loss">
            <span className="h-1.5 w-1.5 rounded-full bg-loss" />
            Live
          </span>
        )}
      </div>
    </div>
  );
}

function ScorePanel({ match, pred }) {
  const alts = pred.alt_scores ?? [];
  return (
    <div className="card p-6">
      <PanelTitle>Most likely score</PanelTitle>
      <div className="mt-2 flex items-end gap-3">
        <span className="tnum font-mono text-5xl font-bold leading-none text-ink">
          {pred.most_likely_score ?? "–"}
        </span>
        {pred.most_likely_score_prob != null && (
          <span className="tnum mb-1 font-mono text-sm text-muted">{pct(pred.most_likely_score_prob)}</span>
        )}
      </div>
      <div className="mt-4 grid grid-cols-2 gap-3">
        <Stat label={`${match.home_team} goals`} value={num(pred.pred_home_goals)} />
        <Stat label={`${match.away_team} goals`} value={num(pred.pred_away_goals)} />
      </div>
      {alts.length > 0 && (
        <div className="mt-5">
          <PanelTitle>Other scorelines</PanelTitle>
          <ul className="mt-2 space-y-1.5">
            {alts.map((a, i) => (
              <li key={i} className="flex items-center justify-between text-sm">
                <span className="tnum font-mono text-ink">{a.score}</span>
                <span className="tnum font-mono text-muted">{pct(a.prob)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {pred.confidence != null && (
        <p className="mt-5 text-xs text-faint">Model confidence {pct(pred.confidence)}</p>
      )}
    </div>
  );
}

function FullMarkets({ match, pred }) {
  return (
    <div className="grid gap-5 sm:grid-cols-2">
      <Panel title="Match winner" className="sm:col-span-2">
        <ProbBar
          home={pred.prob_home_win}
          draw={pred.prob_draw}
          away={pred.prob_away_win}
          labelled
          teams={{ home: match.home_team, away: match.away_team }}
        />
        {pred.pred_1x2 && (
          <p className="mt-3 text-sm text-muted">
            Pick: <span className="font-semibold text-ink">{pickLabel(pred.pred_1x2, match)}</span>
          </p>
        )}
      </Panel>

      <Panel title="Both teams to score">
        <TwoWay yes={pred.prob_btts_yes} no={pred.prob_btts_no} yesLabel="Yes" noLabel="No" />
      </Panel>

      <Panel title="Red-card risk">
        <div className="tnum font-mono text-3xl font-bold text-ink">{pct(pred.prob_red_card)}</div>
        <p className="mt-1 text-sm text-muted">Chance of at least one red card.</p>
      </Panel>

      {pred.over_under && (
        <Panel title="Goals over / under" className="sm:col-span-2">
          <LineTable
            data={pred.over_under}
            columns={["over", "under"]}
            headers={["Over", "Under"]}
            unit="goals"
          />
        </Panel>
      )}

      {pred.corners_over && (
        <Panel title="Corners">
          <p className="tnum mb-3 font-mono text-sm text-muted">
            Expected <span className="font-bold text-ink">{num(pred.pred_corners)}</span>
          </p>
          <SingleLineTable data={pred.corners_over} label="Over" unit="corners" />
        </Panel>
      )}

      {pred.cards_over && (
        <Panel title="Cards">
          <p className="tnum mb-3 font-mono text-sm text-muted">
            Expected <span className="font-bold text-ink">{num(pred.pred_cards)}</span>
          </p>
          <SingleLineTable data={pred.cards_over} label="Over" unit="cards" />
        </Panel>
      )}
    </div>
  );
}

// --- small building blocks ---
function PanelTitle({ children }) {
  return <h3 className="text-sm font-semibold text-muted">{children}</h3>;
}

function Panel({ title, children, className = "" }) {
  return (
    <div className={`card p-5 ${className}`}>
      <PanelTitle>{title}</PanelTitle>
      <div className="mt-3">{children}</div>
    </div>
  );
}

function Stat({ label, value }) {
  return (
    <div className="rounded-lg bg-surface-2 p-3">
      <div className="tnum font-mono text-2xl font-bold text-ink">{value}</div>
      <div className="mt-0.5 text-xs text-muted">{label}</div>
    </div>
  );
}

function TwoWay({ yes, no, yesLabel, noLabel }) {
  return (
    <div className="grid grid-cols-2 gap-3">
      <div className="rounded-lg bg-surface-2 p-3 text-center">
        <div className="tnum font-mono text-2xl font-bold text-ink">{pct(yes)}</div>
        <div className="text-xs text-muted">{yesLabel}</div>
      </div>
      <div className="rounded-lg bg-surface-2 p-3 text-center">
        <div className="tnum font-mono text-2xl font-bold text-ink">{pct(no)}</div>
        <div className="text-xs text-muted">{noLabel}</div>
      </div>
    </div>
  );
}

function sortedLines(data) {
  return Object.keys(data).sort((a, b) => parseFloat(a) - parseFloat(b));
}

function LineTable({ data, columns, headers, unit }) {
  const lines = sortedLines(data);
  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="text-left text-xs text-faint">
          <th className="pb-2 font-medium">Line ({unit})</th>
          {headers.map((h) => (
            <th key={h} className="pb-2 text-right font-medium">{h}</th>
          ))}
        </tr>
      </thead>
      <tbody className="tnum font-mono">
        {lines.map((line) => (
          <tr key={line} className="border-t border-line">
            <td className="py-2 text-muted">{line}</td>
            {columns.map((c) => (
              <td key={c} className="py-2 text-right font-bold text-ink">
                {pct(data[line]?.[c])}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function SingleLineTable({ data, label, unit }) {
  const lines = sortedLines(data);
  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="text-left text-xs text-faint">
          <th className="pb-2 font-medium">Line ({unit})</th>
          <th className="pb-2 text-right font-medium">{label}</th>
        </tr>
      </thead>
      <tbody className="tnum font-mono">
        {lines.map((line) => (
          <tr key={line} className="border-t border-line">
            <td className="py-2 text-muted">{line}</td>
            <td className="py-2 text-right font-bold text-ink">{pct(data[line])}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function pickLabel(pick, match) {
  if (pick === "1") return match.home_team;
  if (pick === "2") return match.away_team;
  if (pick.toUpperCase() === "X") return "Draw";
  return pick;
}

function Centered({ children }) {
  return (
    <div className="shell py-24 text-center text-muted">{children}</div>
  );
}
