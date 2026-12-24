import { clock } from "../lib/format";

// Minute or time (spec: "dəqiqə və ya saat"). The feed has no live minute, so a live
// match reads "Live" in red; a finished one "FT"; anything else its kick-off, local time.
export default function MatchStatus({ match, className = "" }) {
  if (match.status === "live") {
    return <span className={`font-semibold text-live ${className}`}>Live</span>;
  }
  if (match.status === "finished") {
    return <span className={`text-dim ${className}`}>FT</span>;
  }
  return <span className={`tnum text-mid ${className}`}>{clock(match.kickoff_utc) ?? "TBD"}</span>;
}
