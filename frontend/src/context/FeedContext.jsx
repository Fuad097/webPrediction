import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { api } from "../lib/api";
import { setLeagueDirectory } from "../lib/leagues";

// Live scores and league names from the bot's JSON files, shared by every page.
// Live is polled at the bot's own pace (poll_seconds, never faster than 60 s) and only
// while the tab is visible, so a page left open does not hammer the API.
const FeedContext = createContext({ live: new Map(), leaguesVersion: 0 });

export function FeedProvider({ children }) {
  const [live, setLive] = useState(() => new Map());
  const [leaguesVersion, setLeaguesVersion] = useState(0);

  useEffect(() => {
    api
      .leagues()
      .then((d) => {
        setLeagueDirectory(d?.leagues ?? {});
        setLeaguesVersion((v) => v + 1);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    let timer;
    let alive = true;
    async function tick() {
      let wait = 120;
      if (document.visibilityState === "visible") {
        try {
          const d = await api.live();
          if (!alive) return;
          wait = Math.max(60, d?.poll_seconds ?? 120);
          setLive(new Map((d?.fixtures ?? []).map((f) => [String(f.api_fixture_id), f])));
        } catch {
          /* keep the last snapshot */
        }
      }
      if (alive) timer = setTimeout(tick, wait * 1000);
    }
    tick();
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        clearTimeout(timer);
        tick();
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      alive = false;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  const value = useMemo(() => ({ live, leaguesVersion }), [live, leaguesVersion]);
  return <FeedContext.Provider value={value}>{children}</FeedContext.Provider>;
}

export function useFeed() {
  return useContext(FeedContext);
}

const FINISHED = new Set(["FT", "AET", "PEN"]);

// Overlay a live.json entry on a match from our API: status, minute, score and logos.
// The API's own status is worked out from the kick-off clock. "Live" is shown only when
// live.json says so; a match the clock says has started but the feed does not confirm is
// "started": no minute, no score.
export function withLive(match, live) {
  if (!match) return match;
  const f = match.api_fixture_id ? live.get(String(match.api_fixture_id)) : null;
  if (!f) return match.status === "live" ? { ...match, status: "started", minute: null } : match;
  const finished = f.match_state === "finished" || FINISHED.has(f.status_short);
  const isLive = !finished && f.match_state === "live";
  const status = finished ? "finished" : isLive ? "live" : match.status === "live" ? "started" : match.status;
  const feedScore = f.home_score != null && f.away_score != null;
  return {
    ...match,
    status,
    minute: isLive ? f.minute : null,
    status_short: f.status_short,
    home_score: feedScore ? f.home_score : match.home_score,
    away_score: feedScore ? f.away_score : match.away_score,
    home_logo: f.home?.logo ?? null,
    away_logo: f.away?.logo ?? null,
    round: f.league?.round ?? null,
  };
}

export function useLiveMatches(matches) {
  const { live } = useFeed();
  return useMemo(() => (matches ? matches.map((m) => withLive(m, live)) : matches), [matches, live]);
}
