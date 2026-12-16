import { pctNum, pct } from "../lib/format";

// Horizontal 1X2 split: home / draw / away. Widths are the probabilities; each segment
// carries its own token colour. Used on cards (compact) and the match report (labelled).
export default function ProbBar({ home, draw, away, labelled = false, teams }) {
  const h = pctNum(home);
  const d = pctNum(draw);
  const a = pctNum(away);
  const total = h + d + a || 1;
  const seg = (v) => `${(v / total) * 100}%`;

  return (
    <div>
      <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-surface-2">
        <span className="block bg-home" style={{ width: seg(h) }} />
        <span className="block bg-draw" style={{ width: seg(d) }} />
        <span className="block bg-away" style={{ width: seg(a) }} />
      </div>
      {labelled && (
        <div className="mt-2 flex justify-between text-xs">
          <Leg color="home" label={teams?.home ?? "Home"} value={home} />
          <Leg color="draw" label="Draw" value={draw} center />
          <Leg color="away" label={teams?.away ?? "Away"} value={away} end />
        </div>
      )}
    </div>
  );
}

// Literal classes so Tailwind's JIT emits them (no dynamic `bg-${color}`).
const DOT = { home: "bg-home", draw: "bg-draw", away: "bg-away" };

function Leg({ color, label, value, center, end }) {
  const align = end ? "items-end text-right" : center ? "items-center text-center" : "items-start";
  return (
    <div className={`flex min-w-0 flex-col ${align}`}>
      <span className="flex items-center gap-1.5 text-muted">
        <span className={`inline-block h-2 w-2 shrink-0 rounded-sm ${DOT[color]}`} />
        <span className="truncate">{label}</span>
      </span>
      <span className="tnum mt-0.5 font-mono text-sm font-bold text-ink">{pct(value)}</span>
    </div>
  );
}
