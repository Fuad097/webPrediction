import { teamInitials } from "../lib/format";
import { leagueCode } from "../lib/leagues";

// Logo slots. The feed carries no API-Football ids yet, so there is no real logo to
// show: the spec's fallback is the name's initials. When ids arrive, a <img> from our
// own S3 copy goes here, behind LOGOS_ENABLED.
export function TeamCrest({ name, size = 18 }) {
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
