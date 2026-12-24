import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api } from "../lib/api";
import { dayMonth, localToday, longDate, pct, weekDays, weekdayShort, dayOfMonth } from "../lib/format";
import { isExperimental, leagueCode, leagueShort, leagueTitle } from "../lib/leagues";
import { leadPrediction, pick1x2, pickCorrect, pickLabel } from "../lib/predict";
import { useFavourites } from "../lib/favourites";
import { useLiveMatches } from "../context/FeedContext";
import { LeagueMark, TeamCrest } from "../components/Crest";
import MatchLine from "../components/MatchLine";
import PickBar from "../components/PickBar";
import MatchStatus from "../components/MatchStatus";

const FILTERS = [
  { id: "all", label: "All" },
  { id: "live", label: "Live" },
  { id: "finished", label: "Finished" },
  { id: "scheduled", label: "Upcoming" },
  { id: "fav", label: "Favourites" },
];

// Land on today when it has fixtures, else the nearest day that does.
function pickDefaultDay(dates, today) {
  if (!dates.length || dates.includes(today)) return today;
  const upcoming = dates.find((d) => d >= today);
  return upcoming ?? dates[dates.length - 1];
}

export default function Home() {
  const [params, setParams] = useSearchParams();
  const today = localToday();
  const [dates, setDates] = useState(null);
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [track, setTrack] = useState(null);
  const { isFav, toggle, favs } = useFavourites();

  const day = params.get("d") ?? (dates ? pickDefaultDay(dates, today) : null);
  const filter = params.get("f") ?? "all";
  const league = params.get("league");
  const q = (params.get("q") ?? "").trim().toLowerCase();

  function setParam(key, value) {
    const next = new URLSearchParams(params);
    if (value == null || value === "" || (key === "f" && value === "all")) next.delete(key);
    else next.set(key, value);
    setParams(next, { replace: true });
  }

  useEffect(() => {
    api.predictionDates().then(setDates).catch(() => setDates([]));
    api.trackRecord().then(setTrack).catch(() => setTrack([]));
  }, []);

  useEffect(() => {
    if (!day) return;
    let alive = true;
    setData(null);
    setError(null);
    api
      .predictions(day)
      .then((d) => alive && setData(d))
      .catch((e) => alive && setError(e.message || "Could not load matches."));
    return () => {
      alive = false;
    };
  }, [day]);

  const matches = useLiveMatches(data?.date === day ? data.matches : data ? [] : null);

  // Search and league narrow the day first; the status filters count what is left.
  const scoped = useMemo(() => {
    if (!matches) return [];
    return matches.filter((m) => {
      if (league && m.league !== league) return false;
      if (!q) return true;
      return [m.home_team, m.away_team, leagueTitle(m.league)].some((s) => s.toLowerCase().includes(q));
    });
  }, [matches, league, q]);

  const counts = useMemo(() => {
    const c = { all: scoped.length, live: 0, finished: 0, scheduled: 0, fav: 0 };
    for (const m of scoped) {
      if (c[m.status] !== undefined) c[m.status] += 1;
      if (favs.has(m.fixture_id)) c.fav += 1;
    }
    return c;
  }, [scoped, favs]);

  const shown = scoped.filter((m) =>
    filter === "all" ? true : filter === "fav" ? favs.has(m.fixture_id) : m.status === filter,
  );

  const groups = useMemo(() => {
    const map = new Map();
    for (const m of shown) {
      if (!map.has(m.league)) map.set(m.league, []);
      map.get(m.league).push(m);
    }
    return [...map.entries()].sort((a, b) => leagueTitle(a[0]).localeCompare(leagueTitle(b[0])));
  }, [shown]);

  const leagues = useMemo(() => {
    const map = new Map();
    for (const m of matches ?? []) map.set(m.league, (map.get(m.league) ?? 0) + 1);
    return [...map.entries()].sort((a, b) => leagueShort(a[0]).localeCompare(leagueShort(b[0])));
  }, [matches]);

  const graded = (matches ?? []).map((m) => pickCorrect(m)).filter((v) => v !== null);
  const strongest = (matches ?? [])
    .filter((m) => m.status !== "finished")
    .map((m) => ({ m, lead: leadPrediction(m), pick: pick1x2(leadPrediction(m)) }))
    .filter((x) => x.pick)
    .sort((a, b) => b.pick.prob - a.pick.prob)
    .slice(0, 4);

  const week = day ? weekDays(day) : [];
  const dateSet = new Set(dates ?? []);

  return (
    <div className="shell grid gap-6 py-6 l:grid-cols-[230px_minmax(0,1fr)_300px]">
      {/* Competitions */}
      <aside className="hidden l:block">
        <div className="card sticky top-20 p-3">
          <h2 className="px-1 pb-2 text-[15px] font-bold">Competitions</h2>
          <button
            type="button"
            onClick={() => setParam("league", null)}
            className={`flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left text-sm ${
              !league ? "bg-up text-ink" : "text-mid hover:text-ink"
            }`}
          >
            All competitions
            <span className="tnum text-xs text-dim">{matches?.length ?? ""}</span>
          </button>
          {leagues.map(([slug, n]) => (
            <button
              key={slug}
              type="button"
              onClick={() => setParam("league", slug === league ? null : slug)}
              className={`mt-0.5 flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm ${
                slug === league ? "bg-up text-ink" : "text-mid hover:text-ink"
              }`}
            >
              <LeagueMark slug={slug} size={18} />
              <span className="min-w-0 flex-1 truncate" title={leagueShort(slug)}>
                {leagueShort(slug)}
              </span>
              <span className="text-[11px] font-semibold text-dim">{leagueCode(slug)}</span>
              <span className="tnum w-4 text-right text-xs text-dim">{n}</span>
            </button>
          ))}
        </div>
      </aside>

      {/* Day */}
      <section className="min-w-0">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <h1 className="text-3xl font-extrabold tracking-tight [overflow-wrap:break-word] min-w-0">
            {day ? (day === today ? `Today, ${dayMonth(day)}` : longDate(day)) : "Matches"}
          </h1>
          <span className="pb-1 text-xs text-dim">Times in your time zone</span>
        </div>

        <div className="no-scrollbar mt-4 grid grid-cols-7 gap-1.5 overflow-x-auto">
          {week.map((d) => {
            const on = d === day;
            const hasData = dateSet.has(d);
            return (
              <button
                key={d}
                type="button"
                onClick={() => setParam("d", d)}
                aria-pressed={on}
                className={`min-w-0 rounded-lg py-2 text-center transition-colors duration-150 ${
                  on ? "bg-accent text-accent-ink" : hasData ? "bg-surf text-ink hover:bg-up" : "bg-surf text-dim hover:bg-up"
                }`}
              >
                <div className={`text-xs ${on ? "" : "text-mid"}`}>{weekdayShort(d)}</div>
                <div className="tnum text-lg font-bold leading-tight">{dayOfMonth(d)}</div>
              </button>
            );
          })}
        </div>

        <div className="no-scrollbar mt-3 flex gap-1.5 overflow-x-auto">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setParam("f", f.id)}
              aria-pressed={filter === f.id}
              className={`pill shrink-0 ${filter === f.id ? "pill-on" : ""}`}
            >
              {f.id === "live" && <span className="h-1.5 w-1.5 rounded-full bg-live" aria-hidden="true" />}
              {f.label}
              <span className={`tnum font-normal ${filter === f.id ? "opacity-70" : "text-dim"}`}>{counts[f.id]}</span>
            </button>
          ))}
        </div>

        {(league || q) && (
          <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-mid">
            {league && <span className="chip">{leagueTitle(league)}</span>}
            {q && <span className="chip">Search: {params.get("q")}</span>}
            <button
              type="button"
              className="link text-sm"
              onClick={() => {
                const next = new URLSearchParams(params);
                next.delete("league");
                next.delete("q");
                setParams(next, { replace: true });
              }}
            >
              Clear
            </button>
          </div>
        )}

        {graded.length > 0 && (
          <p className="mt-3 text-sm text-mid">
            {graded.filter(Boolean).length} of {graded.length} finished result picks were correct.{" "}
            <Link to="/track-record" className="link font-normal">
              See the track record
            </Link>
          </p>
        )}

        <div className="mt-4 space-y-3">
          {error && <Empty>{error}</Empty>}
          {!error && !matches && <Empty>Loading matches…</Empty>}
          {!error && matches && matches.length === 0 && <Empty>No matches on this day.</Empty>}
          {!error && matches && matches.length > 0 && groups.length === 0 && (
            <Empty>{filter === "fav" ? "No favourites on this day. Tap a star to add one." : "Nothing matches this filter."}</Empty>
          )}
          {groups.map(([slug, list]) => {
            const scoresOnly = list.every((m) => !m.predictions?.length);
            return (
              <div key={slug} className="card overflow-hidden">
                <div className="flex items-center gap-2.5 border-b border-line px-3 py-2.5">
                  <LeagueMark slug={slug} size={20} />
                  <h2 className="min-w-0 flex-1 truncate text-[15px] font-bold">{leagueTitle(slug)}</h2>
                  {isExperimental(slug) && <span className="chip">Experimental</span>}
                  {scoresOnly && <span className="chip">Scores only</span>}
                </div>
                {list.map((m) => (
                  <MatchLine key={m.id} match={m} fav={isFav(m.fixture_id)} onToggleFav={toggle} />
                ))}
              </div>
            );
          })}
        </div>

        {groups.length > 0 && (
          <p className="mt-4 text-xs leading-relaxed text-dim">
            The bar shows our ML model's home, draw and away chances. The strong part is its pick.
            Finished matches turn green (correct) or red (wrong).
          </p>
        )}
      </section>

      {/* Right rail */}
      <aside className="space-y-4">
        {strongest.length > 0 && (
          <div className="card p-4">
            <h2 className="text-lg font-bold">Strongest calls {day === today ? "today" : "this day"}</h2>
            <ul className="mt-2">
              {strongest.map(({ m, lead, pick }) => (
                <li key={m.id} className="border-t border-line py-3 first:border-t-0">
                  <Link to={`/match/${m.id}`} className="block">
                    <div className="flex items-center gap-2 text-sm font-semibold">
                      <TeamCrest name={m.home_team} logo={m.home_logo} size={16} />
                      <span className="min-w-0 flex-1 truncate">
                        {m.home_team} v {m.away_team}
                      </span>
                      <MatchStatus match={m} className="text-xs font-normal" />
                    </div>
                    <div className="tnum mt-1 flex justify-between text-sm">
                      <span className="text-mid">{pickLabel(pick.key)}</span>
                      <span className="font-semibold">{pct(pick.prob)}</span>
                    </div>
                    <PickBar
                      className="mt-1.5"
                      home={lead.prob_home_win}
                      draw={lead.prob_draw}
                      away={lead.prob_away_win}
                      pick={pick.key}
                    />
                  </Link>
                </li>
              ))}
            </ul>
            <Link to="/predictions" className="link mt-1 inline-block text-sm">
              All predictions this week
            </Link>
          </div>
        )}

        <div className="card p-4">
          <h2 className="text-lg font-bold">Weekly Picks</h2>
          <p className="mt-1 text-sm text-mid">
            Two coupons a week written by the PreSport Team, plus coupons built by the PreSport Model.
          </p>
          <Link to="/weekly-picks" className="btn-quiet mt-3 w-full">
            See Weekly Picks
          </Link>
        </div>

        <TrackCard rows={track} />
      </aside>
    </div>
  );
}

function TrackCard({ rows }) {
  const ml = rows?.find((r) => r.model === "ml" && r.market === "outcome");
  if (!ml || !ml.graded_count) return null;
  return (
    <div className="card p-4">
      <h2 className="text-lg font-bold">Track record</h2>
      <p className="mt-1 text-sm text-mid">
        <span className="tnum font-semibold text-ink">{pct(ml.accuracy, 1)}</span> of{" "}
        <span className="tnum">{ml.graded_count}</span> match-result picks by the ML model were correct.
        Wrong picks stay in the record.
      </p>
      <Link to="/track-record" className="link mt-3 inline-block text-sm">
        See every graded prediction
      </Link>
    </div>
  );
}

function Empty({ children }) {
  return <div className="card px-4 py-10 text-center text-sm text-mid">{children}</div>;
}
