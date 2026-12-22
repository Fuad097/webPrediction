import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import { longDate, navDate, todayIso } from "../lib/format";
import MatchRow from "../components/MatchRow";
import FeaturedStrip from "../components/FeaturedStrip";
import FilterRail from "../components/FilterRail";
import FeaturedDetailPanel from "../components/FeaturedDetailPanel";
import TrackRecordStrip from "../components/TrackRecordStrip";
import UpsellCard from "../components/UpsellCard";
import AppToolbar from "../components/AppToolbar";
import SportsBar from "../components/SportsBar";
import TrendingBanner from "../components/TrendingBanner";

export default function Home() {
  const { user, isFullAccess, accessLevel } = useAuth();
  const [today] = useState(() => todayIso()); // real current date, America/Toronto
  const [date, setDate] = useState(null); // null => not resolved yet
  const [dates, setDates] = useState([]); // every match day present in the DB, ascending
  const [notice, setNotice] = useState(null); // caption when we auto-land off today
  const [statusFilter, setStatusFilter] = useState("all");
  const [league, setLeague] = useState("all");
  const [data, setData] = useState(null);
  const [loadState, setLoadState] = useState("loading");
  const [sport, setSport] = useState("football"); // football has data; others are empty until wired

  // Resolve the day to show, once: today when it has fixtures, else the nearest
  // upcoming day that has fixtures, else the most recent day we hold.
  useEffect(() => {
    let active = true;
    api
      .predictionDates()
      .then((dates) => {
        if (!active) return;
        const days = Array.isArray(dates) ? [...dates].sort() : [];
        setDates(days);
        if (days.includes(today) || days.length === 0) {
          setDate(today);
          return;
        }
        const upcoming = days.filter((d) => d > today);
        const initial = upcoming[0] ?? days[days.length - 1];
        setNotice(`No matches today — showing ${navDate(initial)}`);
        setDate(initial);
      })
      .catch(() => active && setDate(today));
    return () => {
      active = false;
    };
  }, [today]);

  // Fetch the shown day's predictions once a day is resolved.
  useEffect(() => {
    if (!date) return;
    let active = true;
    setLoadState("loading");
    api
      .predictions(date)
      .then((res) => {
        if (!active) return;
        setData(res);
        setLoadState("ready");
      })
      .catch(() => active && setLoadState("error"));
    return () => {
      active = false;
    };
  }, [date]);

  // Manual date changes clear the auto-landing caption.
  const changeDate = (next) => {
    setNotice(null);
    setDate(next);
  };

  const allMatches = data?.matches ?? [];

  // Competition list for the rail — stable across status changes, with per-day counts.
  const leagues = useMemo(() => {
    const map = new Map();
    for (const m of allMatches) map.set(m.league, (map.get(m.league) ?? 0) + 1);
    return [...map.entries()].map(([name, count]) => ({ name, count }));
  }, [allMatches]);

  const filtered = useMemo(
    () =>
      allMatches.filter(
        (m) =>
          (statusFilter === "all" || m.status === statusFilter) &&
          (league === "all" || m.league === league),
      ),
    [allMatches, statusFilter, league],
  );

  const grouped = useMemo(() => groupByLeague(filtered), [filtered]);

  // Top strip prefers upcoming fixtures; the right-rail panel highlights the first match.
  const featuredStripMatches = useMemo(() => {
    const upcoming = allMatches.filter((m) => m.status === "scheduled");
    return (upcoming.length ? upcoming : allMatches).slice(0, 12);
  }, [allMatches]);
  const featuredMatch = filtered[0] ?? allMatches[0] ?? null;

  return (
    <div>
      <AppToolbar />

      {sport !== "football" ? (
        <>
          <SportsBar sport={sport} onSportChange={setSport} />
          <ComingSoon sport={sport} />
        </>
      ) : (
        <>
      {!user && <Hero />}

      <FeaturedStrip matches={featuredStripMatches} />

      <SportsBar sport={sport} onSportChange={setSport} />

      <section className="shell py-6">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[216px_minmax(0,1fr)_320px]">
          {/* Left rail — filters. Below the list on mobile. */}
          <aside className="order-2 lg:order-1">
            <FilterRail
              date={date}
              today={today}
              dates={dates}
              notice={notice}
              onDateChange={changeDate}
              status={statusFilter}
              onStatusChange={setStatusFilter}
              league={league}
              onLeagueChange={setLeague}
              leagues={leagues}
              accessLevel={accessLevel}
            />
          </aside>

          {/* Center — the scores table. First on mobile. */}
          <main className="order-1 min-w-0 lg:order-2">
            {featuredMatch && (
              <div className="mb-4">
                <TrendingBanner match={featuredMatch} />
              </div>
            )}
            <div className="mb-4 flex items-end justify-between gap-4">
              <div>
                <h1 className="text-lg font-bold text-ink">Predictions</h1>
                <p className="text-sm text-muted">
                  {date ? longDate(date) : "Latest match day"}
                  {` · ${filtered.length} ${filtered.length === 1 ? "match" : "matches"}`}
                </p>
              </div>
            </div>

            {loadState === "loading" && <SkeletonList />}
            {loadState === "error" && (
              <EmptyState
                title="Couldn't load predictions"
                body="The API didn't respond. Check that the backend is running, then try again."
              />
            )}
            {loadState === "ready" &&
              (grouped.length ? (
                <div className="flex flex-col gap-6">
                  {grouped.map(([leagueName, matches]) => (
                    <div key={leagueName}>
                      <div className="mb-2 flex items-center justify-between">
                        <h2 className="text-sm font-semibold text-muted">{leagueName}</h2>
                        <span className="tnum text-xs text-faint">{matches.length}</span>
                      </div>
                      <div className="flex flex-col gap-2">
                        {matches.map((m) => (
                          <MatchRow key={m.id} match={m} />
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <EmptyState {...emptyState(statusFilter, league)} />
              ))}
          </main>

          {/* Right rail — featured detail, track record, upsell. */}
          <aside className="order-3 flex flex-col gap-5 lg:order-3">
            {loadState === "ready" && featuredMatch && (
              <FeaturedDetailPanel match={featuredMatch} />
            )}
            <TrackRecordStrip compact />
            {!isFullAccess && <UpsellCard />}
          </aside>
        </div>
      </section>
        </>
      )}
    </div>
  );
}

function ComingSoon({ sport }) {
  const label = sport.charAt(0).toUpperCase() + sport.slice(1);
  return (
    <section className="shell py-16">
      <div className="card mx-auto flex max-w-lg flex-col items-center gap-2 px-6 py-16 text-center">
        <p className="text-lg font-bold text-ink">{label} is coming</p>
        <p className="max-w-sm text-sm text-muted">
          No {label.toLowerCase()} matches are loaded yet. Once the {label.toLowerCase()} feed
          is connected, its fixtures and predictions will appear here.
        </p>
      </div>
    </section>
  );
}

function Hero() {
  return (
    <section className="shell pb-8 pt-10 sm:pt-12">
      <div className="max-w-2xl">
        <span className="tag">Updated daily · ~30 leagues</span>
        <h1 className="mt-4 text-3xl font-bold leading-[1.05] tracking-tight text-ink sm:text-4xl">
          Read the match before kickoff.
        </h1>
        <p className="mt-3 text-base leading-relaxed text-muted">
          Two models — statistical and machine-learning — call every fixture: the likely
          score, the winner, goals, both-teams-to-score, corners and cards. The track
          record stays in the open.
        </p>
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <Link to="/register" className="btn-accent">
            Start 3 days free
          </Link>
          <Link to="/pricing" className="btn-outline">
            See pricing
          </Link>
          <span className="text-sm text-faint">No card for the trial.</span>
        </div>
      </div>
    </section>
  );
}

function SkeletonList() {
  return (
    <div className="flex flex-col gap-2">
      {Array.from({ length: 8 }).map((_, i) => (
        <div key={i} className="card h-[68px] animate-pulse bg-surface-2" />
      ))}
    </div>
  );
}

function EmptyState({ title, body }) {
  return (
    <div className="card flex flex-col items-center gap-1 px-6 py-14 text-center">
      <p className="font-semibold text-ink">{title}</p>
      <p className="max-w-sm text-sm text-muted">{body}</p>
    </div>
  );
}

// Per-tab empty copy so an empty status filter reads as a real state, never a broken page.
function emptyState(statusFilter, league) {
  const here = league === "all" ? " for this day" : " in this competition";
  const tail = league === "all" ? "Try another day." : "Try another day or clear the competition filter.";
  switch (statusFilter) {
    case "live":
      return { title: "No live matches right now", body: `Nothing is in play${here}. Check the Upcoming or Finished tabs.` };
    case "scheduled":
      return { title: "No upcoming matches", body: `Every fixture${here} has already kicked off. Check the Live or Finished tabs.` };
    case "finished":
      return { title: "No finished matches for this day", body: `Nothing has finished${here} yet. ${tail}` };
    default:
      return { title: "No fixtures match these filters", body: `No predictions${here}. ${tail}` };
  }
}

function groupByLeague(matches) {
  const map = new Map();
  for (const m of matches) {
    if (!map.has(m.league)) map.set(m.league, []);
    map.get(m.league).push(m);
  }
  return [...map.entries()];
}
