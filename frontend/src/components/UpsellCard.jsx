import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { LockIcon, CheckIcon } from "./icons";

// Shown in place of gated markets. Copy + primary action adapt to why access is locked:
// a guest registers (free trial), an expired/returning user subscribes.
export default function UpsellCard() {
  const { tier } = useAuth();
  const guest = tier === "guest";

  return (
    <div className="card relative overflow-hidden p-6">
      <div className="flex items-center gap-2 text-accent">
        <LockIcon size={18} />
        <span className="text-sm font-semibold">Full report locked</span>
      </div>
      <h3 className="mt-3 text-xl font-bold text-ink">
        {guest ? "Create a free account" : "Go Pro for the full report"}
      </h3>
      <p className="mt-1.5 max-w-md text-sm text-muted">
        {guest
          ? "A free account adds both-teams-to-score and Over/Under 2.5 — no card needed. Pro unlocks everything."
          : "You're on the free tier (1X2, BTTS, Over/Under). Pro adds the exact score, corners, cards, red-card risk and the full analysis."}
      </p>
      <ul className="mt-4 grid gap-2 text-sm text-ink sm:grid-cols-2">
        {["Match winner (1X2)", "Goals over / under", "Both teams to score", "Corners & cards", "Red-card risk", "Both models compared"].map(
          (f) => (
            <li key={f} className="flex items-center gap-2">
              <span className="text-accent">
                <CheckIcon size={16} />
              </span>
              {f}
            </li>
          ),
        )}
      </ul>
      <div className="mt-6 flex flex-wrap gap-3">
        {guest ? (
          <>
            <Link to="/register" className="btn-accent">
              Create free account
            </Link>
            <Link to="/login" className="btn-outline">
              Sign in
            </Link>
          </>
        ) : (
          <Link to="/pricing" className="btn-accent">
            Get Pro
          </Link>
        )}
      </div>
    </div>
  );
}
