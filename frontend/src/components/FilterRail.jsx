import { addDays, navDate, todayIso } from "../lib/format";
import { ArrowLeftIcon, ArrowRightIcon, LockIcon, CheckIcon } from "./icons";

// Left rail of the scores layout: date switcher (‹ date ›), status tabs and a
// competition filter, plus a compact access-level badge so the rail still reflects
// guest / trial / subscriber. Pure structure over existing tokens.
const STATUS_TABS = [
  { key: "all", label: "All" },
  { key: "live", label: "Live" },
  { key: "scheduled", label: "Upcoming" },
  { key: "finished", label: "Finished" },
];

export default function FilterRail({
  date,
  today,
  dates,
  notice,
  onDateChange,
  status,
  onStatusChange,
  league,
  onLeagueChange,
  leagues,
  accessLevel,
}) {
  const realToday = today || todayIso();
  const d = date || realToday;
  const isToday = d === realToday;

  // Days that actually have fixtures (from the DB), ascending. The arrows hop
  // between these so they never land on an empty day; with none loaded yet we
  // fall back to ±1 calendar day so navigation still works.
  const fixtureDays = Array.isArray(dates) ? dates : [];
  const hasDays = fixtureDays.length > 0;
  const prevTarget = hasDays
    ? ([...fixtureDays].reverse().find((x) => x < d) ?? null)
    : addDays(d, -1);
  const nextTarget = hasDays
    ? (fixtureDays.find((x) => x > d) ?? null)
    : addDays(d, 1);

  return (
    <div className="flex flex-col gap-5 lg:sticky lg:top-[72px]">
      <div>
        <RailLabel>Date</RailLabel>
        <div className="flex items-center gap-1">
          <button
            className="btn-outline px-2.5 disabled:cursor-not-allowed disabled:opacity-40"
            aria-label="Previous match day"
            disabled={!prevTarget}
            onClick={() => prevTarget && onDateChange(prevTarget)}
          >
            <ArrowLeftIcon size={16} />
          </button>
          {/* Shows the selected day; reads "Today" and is marked only when it is
              the real current date in America/Toronto. */}
          <div
            className={[
              "btn-outline flex-1 cursor-default",
              isToday ? "border-accent text-accent" : "",
            ].join(" ")}
            aria-current={isToday ? "date" : undefined}
          >
            {isToday && (
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-accent" aria-hidden="true" />
            )}
            {isToday ? "Today" : navDate(d)}
          </div>
          <button
            className="btn-outline px-2.5 disabled:cursor-not-allowed disabled:opacity-40"
            aria-label="Next match day"
            disabled={!nextTarget}
            onClick={() => nextTarget && onDateChange(nextTarget)}
          >
            <ArrowRightIcon size={16} />
          </button>
        </div>
        {!isToday && (
          <button
            className="mt-2 text-xs font-medium text-accent underline-offset-4 hover:underline"
            onClick={() => onDateChange(realToday)}
          >
            Jump to today
          </button>
        )}
        {notice && <p className="mt-2 text-xs leading-snug text-faint">{notice}</p>}

        {/* Every day we hold fixtures for — so previous dates are visible and one
            click away, not hidden behind repeated arrow presses. */}
        {hasDays && fixtureDays.length > 1 && (
          <div className="mt-3">
            <RailLabel>All match days</RailLabel>
            <div className="card max-h-[32vh] overflow-y-auto p-1">
              {[...fixtureDays].reverse().map((x) => {
                const active = x === d;
                const xToday = x === realToday;
                return (
                  <button
                    key={x}
                    onClick={() => onDateChange(x)}
                    aria-pressed={active}
                    className={[
                      "flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-sm transition-colors duration-150",
                      active ? "bg-surface-2 text-ink" : "text-muted hover:text-ink",
                    ].join(" ")}
                  >
                    <span className="min-w-0 truncate">{navDate(x)}</span>
                    {xToday && (
                      <span className="shrink-0 text-xs font-medium text-accent">Today</span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      <div>
        <RailLabel>Status</RailLabel>
        <div className="flex flex-wrap gap-1.5">
          {STATUS_TABS.map((t) => (
            <button
              key={t.key}
              onClick={() => onStatusChange(t.key)}
              aria-pressed={status === t.key}
              className={[
                "rounded-md border px-2.5 py-1 text-xs font-medium transition-colors duration-150",
                status === t.key
                  ? "border-line bg-surface-2 text-ink"
                  : "border-transparent text-muted hover:text-ink",
              ].join(" ")}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <div>
        <RailLabel>Competition</RailLabel>
        <div className="card max-h-[40vh] overflow-y-auto p-1">
          <LeagueItem
            label="All competitions"
            active={league === "all"}
            onClick={() => onLeagueChange("all")}
          />
          {leagues.map((l) => (
            <LeagueItem
              key={l.name}
              label={l.name}
              count={l.count}
              active={league === l.name}
              onClick={() => onLeagueChange(l.name)}
            />
          ))}
        </div>
      </div>

      <AccessBadge level={accessLevel} />
    </div>
  );
}

function RailLabel({ children }) {
  return <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-faint">{children}</div>;
}

function LeagueItem({ label, count, active, onClick }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      className={[
        "flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-sm transition-colors duration-150",
        active ? "bg-surface-2 text-ink" : "text-muted hover:text-ink",
      ].join(" ")}
    >
      <span className="min-w-0 truncate">{label}</span>
      {count !== undefined && <span className="tnum shrink-0 text-xs text-faint">{count}</span>}
    </button>
  );
}

function AccessBadge({ level }) {
  const full = level === "subscriber" || level === "trial";
  const copy =
    level === "subscriber"
      ? "Subscriber — full reports unlocked"
      : level === "trial"
        ? "Trial active — full reports unlocked"
        : level === "expired"
          ? "Trial ended — scores only"
          : "Guest — predicted scores only";

  return (
    <div className="flex items-start gap-2 rounded-card border border-line bg-surface px-3 py-2.5 text-xs">
      <span className={`mt-0.5 shrink-0 ${full ? "text-accent" : "text-muted"}`}>
        {full ? <CheckIcon size={15} /> : <LockIcon size={15} />}
      </span>
      <span className="text-muted">{copy}</span>
    </div>
  );
}
