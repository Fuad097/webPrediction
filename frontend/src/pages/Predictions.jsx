import { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { api } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import { dayOfMonth, isoWeek, localToday, pct, weekDays, weekRange, weekdayShort } from "../lib/format";
import { isExperimental, leagueShort, leagueTitle } from "../lib/leagues";
import { hasScore, leadPrediction, overProb, pick1x2, pickCorrect } from "../lib/predict";
import { LeagueMark, TeamCrest } from "../components/Crest";
import MatchStatus from "../components/MatchStatus";
import PickBar, { Verdict } from "../components/PickBar";
import { useLiveMatches } from "../context/FeedContext";

function pickDefaultDay(dates, today) {
  if (!dates.length || dates.includes(today)) return today;
  return dates.find((d) => d >= today) ?? dates[dates.length - 1];
}

// Spec "Predictions": the Monday–Sunday week, filtered by day and league. Columns
// 1, X, 2, BTTS, Over 2.5, Pick; on phones only the pick and its chance remain.
export default function Predictions() {
  const [params, setParams] = useSearchParams();
  const { tier } = useAuth();
  const location = useLocation();
  const today = localToday();
  const [dates, setDates] = useState(null);
  const [data, setData] = useState(null);

  const day = params.get("d") ?? (dates ? pickDefaultDay(dates, today) : null);
  const league = params.get("league");

  useEffect(() => {
    api.predictionDates().then(setDates).catch(() => setDates([]));
  }, []);

  useEffect(() => {
    if (!day) return;
    let alive = true;
    setData(null);
    api
      .predictions(day)
      .then((d) => alive && setData(d))
      .catch(() => alive && setData({ date: day, matches: [] }));
    return () => {
      alive = false;
    };
  }, [day]);

  function set(key, value) {
    const next = new URLSearchParams(params);
    if (value == null) next.delete(key);
    else next.set(key, value);
    if (key === "d") next.delete("league");
    setParams(next, { replace: true });
  }

  const withLive = useLiveMatches(data?.matches ?? null);
  const matches = useMemo(
    () => (withLive ?? []).filter((m) => (m.predictions ?? []).length > 0),
    [withLive],
  );
  const leagues = [...new Set(matches.map((m) => m.league))].sort((a, b) =>
    leagueShort(a).localeCompare(leagueShort(b)),
  );
  const groups = useMemo(() => {
    const map = new Map();
    for (const m of matches) {
      if (league && m.league !== league) continue;
      if (!map.has(m.league)) map.set(m.league, []);
      map.get(m.league).push(m);
    }
    return [...map.entries()].sort((a, b) => leagueTitle(a[0]).localeCompare(leagueTitle(b[0])));
  }, [matches, league]);

  const week = day ? weekDays(day) : [];
  const dateSet = new Set(dates ?? []);

  return (
    <div className="shell py-6">
      <h1 className="text-3xl font-extrabold tracking-tight">
        Predictions{day ? `, week ${isoWeek(day)}` : ""}
      </h1>
      {day && (
        <p className="mt-1 text-sm text-mid">
          {weekRange(week)}. Matches that have not started are updated every day. Open a match for its
          prediction.
        </p>
      )}

      <div className="no-scrollbar mt-4 grid grid-cols-7 gap-1.5 overflow-x-auto">
        {week.map((d) => {
          const on = d === day;
          return (
            <button
              key={d}
              type="button"
              onClick={() => set("d", d)}
              aria-pressed={on}
              className={`min-w-0 rounded-lg py-2 text-center transition-colors duration-150 ${
                on ? "bg-accent text-accent-ink" : dateSet.has(d) ? "bg-surf hover:bg-up" : "bg-surf text-dim hover:bg-up"
              }`}
            >
              <div className={`text-xs ${on ? "" : "text-mid"}`}>{weekdayShort(d)}</div>
              <div className="tnum text-lg font-bold leading-tight">{dayOfMonth(d)}</div>
            </button>
          );
        })}
      </div>

      {leagues.length > 0 && (
        <div className="no-scrollbar mt-3 flex gap-1.5 overflow-x-auto">
          <button type="button" onClick={() => set("league", null)} className={`pill shrink-0 ${!league ? "pill-on" : ""}`}>
            All
          </button>
          {leagues.map((l) => (
            <button
              key={l}
              type="button"
              onClick={() => set("league", l)}
              className={`pill shrink-0 ${league === l ? "pill-on" : ""}`}
            >
              {leagueShort(l)}
            </button>
          ))}
        </div>
      )}

      {tier !== "pro" && (
        <div className="card mt-4 flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm text-mid">
          <span>
            {tier === "guest"
              ? "Match result is open to everyone. BTTS and over 2.5 need a free account."
              : "Exact score, corners, cards and the full analysis are in Pro."}
          </span>
          <Link
            to={tier === "guest" ? "/register" : "/plans"}
            state={tier === "guest" ? { from: location } : undefined}
            className="link"
          >
            {tier === "guest" ? "Create free account" : "Get Pro"}
          </Link>
        </div>
      )}

      <div className="mt-4 space-y-3">
        {!data && <Empty>Loading predictions…</Empty>}
        {data && groups.length === 0 && <Empty>No predictions on this day.</Empty>}
        {groups.map(([slug, list]) => (
          <div key={slug} className="card overflow-hidden">
            <div className="flex items-center gap-2.5 px-3 py-2.5">
              <LeagueMark slug={slug} size={20} />
              <h2 className="min-w-0 flex-1 truncate text-[15px] font-bold">{leagueTitle(slug)}</h2>
              {isExperimental(slug) && <span className="chip">Experimental</span>}
            </div>
            <div className="hidden grid-cols-[52px_minmax(0,1fr)_48px_48px_48px_120px_64px_72px_56px] gap-x-2 border-y border-line px-3 py-2 text-xs text-dim l:grid">
              <span />
              <span>Match</span>
              <span className="text-right">1</span>
              <span className="text-right">X</span>
              <span className="text-right">2</span>
              <span />
              <span className="text-right">BTTS</span>
              <span className="text-right">Over 2.5</span>
              <span className="text-right">Pick</span>
            </div>
            {list.map((m) => (
              <Row key={m.id} match={m} />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

function Row({ match }) {
  const lead = leadPrediction(match);
  const pick = pick1x2(lead);
  const correct = pickCorrect(match, lead);
  const scored = hasScore(match);
  const over = overProb(lead, "2.5");
  const prob = (v, on) => (
    <span className={`text-right ${on ? "font-semibold text-ink" : "text-mid"}`}>{pct(v)}</span>
  );
  return (
    <Link
      to={`/match/${match.id}?tab=prediction`}
      className="tnum grid grid-cols-[52px_minmax(0,1fr)_auto] items-center gap-x-2 border-t border-line px-3 py-2.5 text-sm first-of-type:border-t-0 transition-colors duration-150 hover:bg-up/40 l:grid-cols-[52px_minmax(0,1fr)_48px_48px_48px_120px_64px_72px_56px]"
    >
      <MatchStatus match={match} className="text-[13px]" />
      <div className="min-w-0 space-y-1">
        {[
          [match.home_team, match.home_score, match.home_logo],
          [match.away_team, match.away_score, match.away_logo],
        ].map(([name, score, logo]) => (
          <div key={name} className="flex min-w-0 items-center gap-2">
            <TeamCrest name={name} logo={logo} size={16} />
            <span className="truncate">{name}</span>
            {scored && <span className={`font-semibold ${match.status === "live" ? "text-live" : ""}`}>{score}</span>}
          </div>
        ))}
      </div>

      {/* Wide screens: every column. */}
      <span className="contents max-l:hidden">
        {prob(lead?.prob_home_win, pick?.key === "1")}
        {prob(lead?.prob_draw, pick?.key === "X")}
        {prob(lead?.prob_away_win, pick?.key === "2")}
        {pick ? (
          <PickBar home={lead.prob_home_win} draw={lead.prob_draw} away={lead.prob_away_win} pick={pick.key} correct={correct} />
        ) : (
          <span />
        )}
        <span className="text-right text-mid">{lead?.prob_btts_yes != null ? pct(lead.prob_btts_yes) : "–"}</span>
        <span className="text-right text-mid">{over != null ? pct(over) : "–"}</span>
      </span>

      <span className="flex items-center justify-end gap-1.5 font-semibold">
        <Verdict correct={correct} />
        {pick ? pick.key : "–"}
        <span className="font-normal text-mid l:hidden">{pick ? pct(pick.prob) : ""}</span>
      </span>
    </Link>
  );
}

function Empty({ children }) {
  return <div className="card px-4 py-10 text-center text-sm text-mid">{children}</div>;
}
