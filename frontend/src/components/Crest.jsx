import { useState } from "react";
import { teamInitials } from "../lib/format";
import { leagueCode, LOGOS_ENABLED } from "../lib/leagues";

// Logo slots: the club's logo when the feed has one (live.json today), otherwise the
// name's initials — the spec's fallback. LOGOS_ENABLED switches every logo off at once.
export function TeamCrest({ name, size = 18, logo = null }) {
  const [broken, setBroken] = useState(false);
  if (LOGOS_ENABLED && logo && !broken) {
    return (
      <img
        src={logo}
        alt=""
        width={size}
        height={size}
        loading="lazy"
        onError={() => setBroken(true)}
        className="shrink-0 object-contain"
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      className="inline-flex shrink-0 items-center justify-center rounded-full bg-up font-bold text-mid"
      style={{ width: size, height: size, fontSize: Math.max(7, Math.round(size * 0.4)) }}
    >
      {teamInitials(name)}
    </span>
  );
}

export function LeagueMark({ slug, size = 20 }) {
  const code = leagueCode(slug) || "?";
  return (
    <span
      aria-hidden="true"
      className="inline-flex shrink-0 items-center justify-center rounded-full border border-line bg-up font-bold text-mid"
      style={{ width: size, height: size, fontSize: Math.max(7, Math.round(size * 0.34)) }}
    >
      {code.slice(0, 3)}
    </span>
  );
}

export default TeamCrest;
