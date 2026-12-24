import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api, ApiError } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import { longDate } from "../lib/format";

const LEVEL_COPY = {
  trial: { title: "Free trial", tone: "accent" },
  subscriber: { title: "Subscribed", tone: "accent" },
  expired: { title: "Trial ended", tone: "muted" },
  guest: { title: "Guest", tone: "muted" },
};

export default function Account() {
  const { me, user, accessLevel, logout } = useAuth();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const level = LEVEL_COPY[accessLevel] ?? LEVEL_COPY.guest;
  const trialEnds = me?.trial_ends_at ? new Date(me.trial_ends_at) : null;
  const periodEnd = me?.current_period_end ? new Date(me.current_period_end) : null;

  async function openPortal() {
    setError(null);
    setBusy(true);
    try {
      const { url } = await api.portal();
      window.location.href = url;
    } catch (err) {
      setBusy(false);
      setError(
        err instanceof ApiError && err.status === 400
          ? "No billing account yet — subscribe first."
          : "Couldn't open the billing portal.",
      );
    }
  }

  function signOut() {
    logout();
    navigate("/");
  }

  return (
    <div className="shell py-14">
      <h1 className="text-2xl font-bold tracking-tight text-ink">Account</h1>
      <p className="mt-1 text-sm text-muted">{user?.email}</p>

      <div className="mt-8 grid gap-5 sm:grid-cols-2">
        <div className="card p-6">
          <h2 className="text-sm font-semibold text-muted">Access</h2>
          <div className="mt-2 flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full bg-accent" />
            <span className="text-xl font-bold text-ink">{level.title}</span>
          </div>

          {accessLevel === "trial" && trialEnds && (
            <p className="mt-3 text-sm text-muted">
              Full access through <span className="text-ink">{longDate(iso(trialEnds))}</span>.
              After that, subscribe to keep the full report.
            </p>
          )}
          {accessLevel === "subscriber" && (
            <p className="mt-3 text-sm text-muted">
              {me?.subscription_plan ? `${cap(me.subscription_plan)} plan` : "Active plan"}
              {periodEnd ? <> · renews {longDate(iso(periodEnd))}</> : null}.
            </p>
          )}
          {accessLevel === "expired" && (
            <p className="mt-3 text-sm text-muted">
              Your Pro trial has ended. You are on the free account: match result, both teams to score and over/under 2.5.
            </p>
          )}

          <div className="mt-5 flex flex-wrap gap-3">
            {accessLevel === "subscriber" ? (
              <button className="btn-outline" onClick={openPortal} disabled={busy}>
                {busy ? "Opening…" : "Manage billing"}
              </button>
            ) : (
              <Link to="/plans" className="btn-accent">
                {accessLevel === "trial" ? "Subscribe early" : "Subscribe"}
              </Link>
            )}
            <button className="btn-ghost" onClick={signOut}>Sign out</button>
          </div>

          {error && <p className="mt-3 text-sm text-loss">{error}</p>}
        </div>

        <div className="card p-6">
          <h2 className="text-sm font-semibold text-muted">Subscription</h2>
          <dl className="mt-3 space-y-2.5 text-sm">
            <Row label="Status" value={me?.subscription_status ?? "—"} />
            <Row label="Plan" value={me?.subscription_plan ? cap(me.subscription_plan) : "—"} />
            <Row label="Renews" value={periodEnd ? longDate(iso(periodEnd)) : "—"} />
          </dl>
          <p className="mt-5 text-xs text-faint">
            Subscription status is confirmed by the payment provider’s webhook and stored
            on our side, so it stays correct even if a payment is retried.
          </p>
        </div>
      </div>
    </div>
  );
}

function Row({ label, value }) {
  return (
    <div className="flex items-center justify-between">
      <dt className="text-muted">{label}</dt>
      <dd className="font-medium text-ink">{value}</dd>
    </div>
  );
}

const iso = (d) => d.toISOString().slice(0, 10);
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
