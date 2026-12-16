import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { LockIcon, CheckIcon } from "./icons";

// Shown in place of gated markets. Copy + primary action adapt to why access is locked:
// a guest registers (free trial), an expired/returning user subscribes.
export default function UpsellCard() {
  const { accessLevel } = useAuth();
  const guest = accessLevel === "guest";

  return (
    <div className="card relative overflow-hidden p-6">
      <div className="flex items-center gap-2 text-accent">
        <LockIcon size={18} />
        <span className="text-sm font-semibold">Full report locked</span>
      </div>
      <h3 className="mt-3 text-xl font-bold text-ink">
        {guest ? "See every market, free for 3 days" : "Unlock every market"}
      </h3>
      <p className="mt-1.5 max-w-md text-sm text-muted">
        {guest
          ? "Create an account and the full report opens for 3 days — no card needed."
          : "Your trial has ended. Subscribe to keep the full report for every fixture."}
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
              Start free trial
            </Link>
            <Link to="/login" className="btn-outline">
              Sign in
            </Link>
          </>
        ) : (
          <Link to="/pricing" className="btn-accent">
            See plans
          </Link>
        )}
      </div>
    </div>
  );
}
