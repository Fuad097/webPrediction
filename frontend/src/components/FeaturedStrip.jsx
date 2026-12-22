import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { kickoffTime, teamShort } from "../lib/format";
import { ArrowLeftIcon, ArrowRightIcon } from "./icons";

// Sofascore-style featured strip: a horizontal, scrollable rail of match chips sitting
// above the scores layout. Each chip shows the two team short codes with the REAL score
// when the result is known (live / finished), otherwise just the kickoff time. The
// prediction is never shown here — it lives on the match detail. Tokens only.
//
// The native horizontal scrollbar is hidden; the rail is driven by subtle ‹ › edge
// buttons (shown only when there is more to scroll) plus the usual wheel / touch.
export default function FeaturedStrip({ matches }) {
  const scroller = useRef(null);
  const [atStart, setAtStart] = useState(true);
  const [atEnd, setAtEnd] = useState(true);

  const update = useCallback(() => {
    const el = scroller.current;
    if (!el) return;
    setAtStart(el.scrollLeft <= 1);
    setAtEnd(el.scrollLeft + el.clientWidth >= el.scrollWidth - 1);
  }, []);

  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    update();
    el.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      el.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [update, matches]);

  const scrollByDir = (dir) => {
    const el = scroller.current;
    if (!el) return;
    el.scrollBy({ left: dir * Math.max(240, el.clientWidth * 0.8), behavior: "smooth" });
  };

  if (!matches || matches.length === 0) return null;

  return (
    <div className="border-b border-line bg-surface">
      <div className="relative">
        <div ref={scroller} className="no-scrollbar shell flex gap-2 overflow-x-auto py-3">
          {matches.map((m) => (
            <Chip key={m.id} match={m} />
          ))}
        </div>

        {/* Edge fades hint that the rail continues. */}
        {!atStart && (
          <div className="pointer-events-none absolute inset-y-0 left-0 w-14 bg-gradient-to-r from-surface to-transparent" />
        )}
        {!atEnd && (
          <div className="pointer-events-none absolute inset-y-0 right-0 w-14 bg-gradient-to-l from-surface to-transparent" />
        )}

        {/* Arrow buttons replace the native scrollbar. */}
        {!atStart && <EdgeButton dir={-1} onClick={() => scrollByDir(-1)} />}
        {!atEnd && <EdgeButton dir={1} onClick={() => scrollByDir(1)} />}
      </div>
    </div>
  );
}

function EdgeButton({ dir, onClick }) {
  const side = dir < 0 ? "left-2" : "right-2";
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={dir < 0 ? "Scroll left" : "Scroll right"}
      className={[
        "absolute top-1/2 z-10 -translate-y-1/2 flex h-8 w-8 items-center justify-center",
        "rounded-full border border-line bg-surface text-muted shadow-sm",
        "transition-colors duration-150 hover:border-faint hover:text-ink",
        side,
      ].join(" ")}
    >
      {dir < 0 ? <ArrowLeftIcon size={16} /> : <ArrowRightIcon size={16} />}
    </button>
  );
}

function Chip({ match }) {
  const live = match.status === "live";
  const finished = match.status === "finished";
  const hasScore = match.home_score != null && match.away_score != null;
  const showScore = (live || finished) && hasScore;

  return (
    <Link
      to={`/match/${match.id}`}
      className="flex w-40 shrink-0 flex-col gap-1.5 rounded-card border border-line bg-surface-2 px-3 py-2 transition-colors duration-150 hover:border-faint"
    >
      <div className="flex items-center justify-between text-[11px]">
        <span className="truncate pr-1 text-faint">{match.league}</span>
        {live ? (
          <span className="flex items-center gap-1 font-semibold text-loss">
            <span className="h-1.5 w-1.5 rounded-full bg-loss" />
            Live
          </span>
        ) : finished ? (
          <span className="font-semibold text-faint">FT</span>
        ) : (
          <span className="tnum font-mono text-faint">{kickoffTime(match.kickoff_utc) ?? ""}</span>
        )}
      </div>
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="truncate text-[13px] font-semibold text-ink">{teamShort(match.home_team)}</div>
          <div className="truncate text-[13px] font-semibold text-ink">{teamShort(match.away_team)}</div>
        </div>
        {showScore && (
          <div
            className={[
              "shrink-0 text-right font-mono text-sm font-bold",
              live ? "text-loss" : "text-ink",
            ].join(" ")}
          >
            <div className="tnum">{match.home_score}</div>
            <div className="tnum">{match.away_score}</div>
          </div>
        )}
      </div>
    </Link>
  );
}
