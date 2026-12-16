import { useEffect, useState } from "react";
import { api } from "../lib/api";
import { pct, MODEL_LABEL, MARKET_LABEL } from "../lib/format";

// Public accuracy, shown to build trust (BUILD_PROMPT Phase 6). Aggregates the
// /track-record rows into one accuracy tile per market, averaged across models, plus a
// per-model line. Renders nothing until there is graded data.
export default function TrackRecordStrip({ compact = false }) {
  const [rows, setRows] = useState(null);

  useEffect(() => {
    let active = true;
    api
      .trackRecord()
      .then((data) => active && setRows(data))
      .catch(() => active && setRows([]));
    return () => {
      active = false;
    };
  }, []);

  if (!rows || rows.length === 0) return null;

  const byMarket = new Map();
  for (const r of rows) {
    if (!byMarket.has(r.market)) byMarket.set(r.market, []);
    byMarket.get(r.market).push(r);
  }
  const tiles = [...byMarket.entries()].map(([market, rs]) => {
    const graded = rs.reduce((s, r) => s + r.graded_count, 0);
    const correct = rs.reduce((s, r) => s + r.correct_count, 0);
    return { market, accuracy: graded ? correct / graded : null, graded };
  });

  // Compact variant: a narrow, stacked card for the right rail of the scores layout.
  // Same tiles and tokens as the full-width strip — only the framing/grid differs.
  if (compact) {
    return (
      <div className="card overflow-hidden">
        <div className="border-b border-line p-4">
          <h2 className="text-sm font-bold text-ink">Track record</h2>
          <p className="mt-0.5 text-xs text-muted">How often graded predictions were right.</p>
        </div>
        <div className="grid grid-cols-2 divide-line">
          {tiles.map((t) => (
            <div key={t.market} className="border-b border-r border-line p-4">
              <div className="tnum font-mono text-2xl font-bold text-ink">{pct(t.accuracy)}</div>
              <div className="mt-0.5 text-xs text-ink">{MARKET_LABEL[t.market] ?? t.market}</div>
              <div className="tnum mt-0.5 text-[11px] text-faint">{t.graded} graded</div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <section className="shell mt-16">
      <div className="card overflow-hidden">
        <div className="flex flex-col gap-1 border-b border-line p-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="text-lg font-bold text-ink">Track record</h2>
            <p className="text-sm text-muted">
              How often graded predictions were right. Nothing hidden.
            </p>
          </div>
          <span className="text-sm text-faint">
            {MODEL_LABEL.math} + {MODEL_LABEL.ml}
          </span>
        </div>
        <div className="grid grid-cols-2 divide-line sm:grid-cols-3 lg:grid-cols-5">
          {tiles.map((t) => (
            <div key={t.market} className="border-b border-r border-line p-5">
              <div className="tnum font-mono text-3xl font-bold text-ink">{pct(t.accuracy)}</div>
              <div className="mt-1 text-sm text-ink">{MARKET_LABEL[t.market] ?? t.market}</div>
              <div className="tnum mt-0.5 text-xs text-faint">{t.graded} graded</div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
