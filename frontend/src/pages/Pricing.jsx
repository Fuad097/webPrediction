import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { api, ApiError } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import { CURRENCY, PLANS, PLAN_FEATURES } from "../lib/plans";
import { CheckIcon } from "../components/icons";

export default function Pricing() {
  const { user, isFullAccess } = useAuth();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState(null);

  async function subscribe(planId) {
    setError(null);
    if (!user) {
      // Send guests to register first; the trial starts there, they subscribe later.
      navigate("/register", { state: { from: "/pricing" } });
      return;
    }
    setBusy(planId);
    try {
      const { url } = await api.checkout(planId);
      window.location.href = url; // hand off to Stripe Checkout
    } catch (err) {
      setBusy(null);
      setError(
        err instanceof ApiError && err.status === 502
          ? "Checkout isn't available yet — Stripe prices aren't configured in this environment."
          : "Couldn't start checkout. Please try again.",
      );
    }
  }

  return (
    <div className="shell py-14">
      <div className="max-w-2xl">
        <h1 className="text-3xl font-bold tracking-tight text-ink sm:text-4xl">
          One subscription, every market.
        </h1>
        <p className="mt-3 text-lg text-muted">
          Start with 3 free days. Keep going from {CURRENCY}
          {PLANS[0].price} a month. Guests see the 1X2 pick, a free account adds BTTS and
          Over/Under, and Pro opens the full report.
        </p>
      </div>

      {isFullAccess && (
        <p className="mt-6 rounded-lg border border-accent/40 bg-surface-2 px-4 py-2.5 text-sm text-ink">
          You already have full access. Manage your plan on the{" "}
          <button className="link" onClick={() => navigate("/account")}>account page</button>.
        </p>
      )}

      {error && (
        <p className="mt-6 rounded-lg border border-loss/40 bg-loss/10 px-4 py-2.5 text-sm text-loss">
          {error}
        </p>
      )}

      <div className="mt-10 grid gap-5 lg:grid-cols-3">
        {PLANS.map((plan) => (
          <div
            key={plan.id}
            className={[
              "card flex flex-col p-6",
              plan.highlight ? "border-accent ring-1 ring-accent" : "",
            ].join(" ")}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-ink">{plan.name}</h2>
              {plan.tagline && (
                <span className="rounded-md bg-accent px-2 py-0.5 text-xs font-semibold text-accent-ink">
                  {plan.tagline}
                </span>
              )}
            </div>
            <div className="mt-4 flex items-baseline gap-1">
              <span className="tnum font-mono text-4xl font-bold text-ink">
                {CURRENCY}
                {plan.price}
              </span>
              <span className="text-sm text-muted">{plan.cadence}</span>
            </div>
            <p className="mt-1 text-xs text-faint">{plan.note}</p>

            <ul className="mt-6 flex-1 space-y-2.5 text-sm text-ink">
              {PLAN_FEATURES.map((f) => (
                <li key={f} className="flex items-start gap-2">
                  <span className="mt-0.5 text-accent">
                    <CheckIcon size={16} />
                  </span>
                  {f}
                </li>
              ))}
            </ul>

            <button
              className={plan.highlight ? "btn-accent mt-6 w-full" : "btn-outline mt-6 w-full"}
              disabled={busy === plan.id}
              onClick={() => subscribe(plan.id)}
            >
              {busy === plan.id ? "Starting…" : user ? "Subscribe" : "Start free trial"}
            </button>
          </div>
        ))}
      </div>

      <p className="mt-8 text-xs text-faint">
        Prices shown are placeholders pending confirmation. Payments run in Stripe test
        mode in this environment.
      </p>
    </div>
  );
}
