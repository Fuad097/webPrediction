import { clock } from "../lib/format";

// Minute or time (spec: "dəqiqə və ya saat"). A live match shows its minute (or HT) in
// red from live.json; a finished one "FT"; anything else its kick-off, local time.
export default function MatchStatus({ match, className = "" }) {
  if (match.status === "live") {
    const label = match.status_short === "HT" ? "HT" : match.minute != null ? `${match.minute}′` : "Live";
    return <span className={`tnum font-semibold text-live ${className}`}>{label}</span>;
  }
  if (match.status === "started") {
    return <span className={`text-dim ${className}`}>Started</span>;
  }
  if (match.status === "finished") {
    return <span className={`text-dim ${className}`}>FT</span>;
  }
  return <span className={`tnum text-mid ${className}`}>{clock(match.kickoff_utc) ?? "TBD"}</span>;
}
