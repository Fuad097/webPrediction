import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { CURRENCY, PRO_PRICES } from "../lib/plans";

// Spec "Plans": Free and Pro cards, monthly or yearly, and the access table below.
// Prices come from lib/plans.js, never from this page. Payments are not chosen yet,
// so Pro cannot be bought here — the page says so.
const ACCESS = [
  ["Scores, statistics, lineups, tables", true, true, true],
  ["Track record and finished coupons", true, true, true],
  ["Match result (1X2) prediction", true, true, true],
  ["Form and days of rest", true, true, true],
  ["Both teams to score, over/under 2.5", false, true, true],
  ["Exact score, first half, corners, cards", false, false, true],
  ["ML and Math side by side, reasons for the pick", false, false, true],
  ["Full match analysis", false, false, true],
  ["This week’s coupons", false, false, true],
];

export default function Plans() {
  const { tier } = useAuth();
  const location = useLocation();
  const [cycle, setCycle] = useState("monthly");
  const price = PRO_PRICES[cycle];

  return (
    <div className="shell py-6">
      <h1 className="text-3xl font-extrabold tracking-tight">Plans</h1>
      <p className="mt-1 max-w-2xl text-sm text-mid">
        Live scores and statistics are free for everyone. A plan only changes how deep the predictions go.
      </p>

      <div className="mt-4 inline-flex gap-1 rounded-lg bg-surf p-1">
        {["monthly", "yearly"].map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => setCycle(c)}
            aria-pressed={cycle === c}
            className={`pill ${cycle === c ? "pill-on" : "bg-transparent"}`}
          >
            {c === "monthly" ? "Monthly" : "Yearly"}
          </button>
        ))}
      </div>

      <div className="mt-4 grid gap-4 m:grid-cols-2">
        <div className="card flex flex-col p-5">
          <h2 className="text-xl font-bold">Free</h2>
          <div className="tnum mt-2 text-4xl font-extrabold">{CURRENCY}0</div>
          <p className="mt-2 text-sm text-mid">Match result, both teams to score and over/under 2.5. No card needed.</p>
          <div className="mt-auto pt-5">
            {tier === "guest" ? (
              <Link to="/register" state={{ from: location }} className="btn-quiet w-full">
                Create free account
              </Link>
            ) : (
              <span className="btn-quiet w-full cursor-default">{tier === "free" ? "Your plan" : "Included"}</span>
            )}
          </div>
        </div>

        <div className="card flex flex-col p-5">
          <h2 className="text-xl font-bold">Pro</h2>
          <div className="tnum mt-2 flex items-baseline gap-1.5">
            <span className="text-4xl font-extrabold">
              {CURRENCY}
              {price.amount}
            </span>
            <span className="text-sm text-mid">{price.cadence}</span>
          </div>
          <p className="mt-2 text-sm text-mid">
            Everything in Free, plus the exact score, corners, cards, both models side by side, the full analysis
            and this week’s coupons.
          </p>
          <div className="mt-auto pt-5">
            {tier === "pro" ? (
              <span className="btn-quiet w-full cursor-default">Your plan</span>
            ) : (
              <>
                <button type="button" className="btn-primary w-full" disabled>
                  Get Pro
                </button>
                <p className="mt-2 text-xs text-dim">Payments are not open yet.</p>
              </>
            )}
          </div>
        </div>
      </div>

      <div className="card mt-4 overflow-x-auto p-4">
        <h2 className="text-lg font-bold">What each level opens</h2>
        <table className="mt-3 w-full min-w-[520px] text-sm">
          <thead>
            <tr className="text-left text-xs text-dim">
              <th className="py-2 font-normal">Content</th>
              <th className="w-20 py-2 text-center font-normal">Guest</th>
              <th className="w-20 py-2 text-center font-normal">Free</th>
              <th className="w-20 py-2 text-center font-normal">Pro</th>
            </tr>
          </thead>
          <tbody>
            {ACCESS.map(([label, ...open]) => (
              <tr key={label} className="border-t border-line">
                <td className="py-2.5">{label}</td>
                {open.map((on, i) => (
                  <td key={i} className={`py-2.5 text-center ${on ? "text-ink" : "text-dim"}`}>
                    {on ? "Open" : "Locked"}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
