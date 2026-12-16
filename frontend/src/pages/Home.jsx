import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import { addDays, longDate } from "../lib/format";
import MatchCard from "../components/MatchCard";
import TrackRecordStrip from "../components/TrackRecordStrip";
import { ArrowLeftIcon, ArrowRightIcon, LockIcon } from "../components/icons";

export default function Home() {
  const { user, isFullAccess, accessLevel } = useAuth();
  const [date, setDate] = useState(null); // null => let the API pick the latest day
  const [data, setData] = useState(null);
  const [status, setStatus] = useState("loading");

  useEffect(() => {
    let active = true;
    setStatus("loading");
    api
      .predictions(date || undefined)
      .then((res) => {
        if (!active) return;
        setData(res);
        if (!date && res.date) setDate(res.date);
        setStatus("ready");
      })
      .catch(() => active && setStatus("error"));
    return () => {
      active = false;
    };
  }, [date]);

  const grouped = useMemo(() => groupByLeague(data?.matches ?? []), [data]);

  return (
    <div>
      <Hero user={user} />

      <section className="shell">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-bold text-ink">Fixtures</h2>
            <p className="text-sm text-muted">
              {date ? longDate(date) : "Latest match day"}
              {data ? ` · ${data.count} ${data.count === 1 ? "match" : "matches"}` : ""}
            </p>
          </div>
          <DateNav date={date} onChange={setDate} />
        </div>

        {!isFullAccess && <UpsellBanner level={accessLevel} />}

        <div className="mt-6">
          {status === "loading" && <SkeletonGrid />}
          {status === "error" && (
            <EmptyState
              title="Couldn't load predictions"
              body="The API didn't respond. Check that the backend is running, then try again."
            />
          )}
          {status === "ready" && (data?.matches?.length ? (
            <div className="flex flex-col gap-8">
              {grouped.map(([league, matches]) => (
                <div key={league}>
                  <h3 className="mb-3 text-sm font-semibold text-muted">{league}</h3>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {matches.map((m) => (
                      <MatchCard key={m.id} match={m} />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              title="No fixtures for this day"
              body="Nothing is loaded for this date yet. Try another day, or run the ingest to load a sample."
            />
          ))}
        </div>
      </section>

      <TrackRecordStrip />
    </div>
  );
}

function Hero({ user }) {
  return (
    <section className="shell pb-10 pt-12 sm:pt-16">
      <div className="max-w-2xl">
        <span className="tag">Updated daily · ~30 leagues</span>
        <h1 className="mt-4 text-4xl font-bold leading-[1.05] tracking-tight text-ink sm:text-5xl">
          Read the match before kickoff.
        </h1>
        <p className="mt-4 text-lg leading-relaxed text-muted">
          Two models — statistical and machine-learning — call every fixture: the likely
          score, the winner, goals, both-teams-to-score, corners and cards. The track
          record stays in the open.
        </p>
        {!user && (
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Link to="/register" className="btn-accent">
              Start 3 days free
            </Link>
            <Link to="/pricing" className="btn-outline">
              See pricing
            </Link>
            <span className="text-sm text-faint">No card for the trial.</span>
          </div>
        )}
      </div>
    </section>
  );
}

function DateNav({ date, onChange }) {
  const d = date || new Date().toISOString().slice(0, 10);
  return (
    <div className="flex items-center gap-1">
      <button className="btn-outline px-2.5" aria-label="Previous day" onClick={() => onChange(addDays(d, -1))}>
        <ArrowLeftIcon size={16} />
      </button>
      <button className="btn-outline" onClick={() => onChange(new Date().toISOString().slice(0, 10))}>
        Today
      </button>
      <button className="btn-outline px-2.5" aria-label="Next day" onClick={() => onChange(addDays(d, 1))}>
        <ArrowRightIcon size={16} />
      </button>
    </div>
  );
}

function UpsellBanner({ level }) {
  return (
    <div className="card mt-5 flex flex-col gap-3 border-accent/40 bg-surface-2 p-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-start gap-3">
        <span className="mt-0.5 text-accent">
          <LockIcon size={18} />
        </span>
        <p className="text-sm text-ink">
          {level === "expired" ? "Your free trial has ended." : "You're seeing predicted scores only."}{" "}
          <span className="text-muted">
            Unlock the winner, goals, BTTS, corners and cards for every match.
          </span>
        </p>
      </div>
      <Link to={level === "guest" ? "/register" : "/pricing"} className="btn-accent shrink-0">
        {level === "guest" ? "Start free trial" : "Subscribe"}
      </Link>
    </div>
  );
}

function SkeletonGrid() {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {Array.from({ length: 6 }).map((_, i) => (
        <div key={i} className="card h-[150px] animate-pulse bg-surface-2" />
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

function groupByLeague(matches) {
  const map = new Map();
  for (const m of matches) {
    if (!map.has(m.league)) map.set(m.league, []);
    map.get(m.league).push(m);
  }
  return [...map.entries()];
}
