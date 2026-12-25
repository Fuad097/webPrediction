import { useState } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { ApiError } from "../lib/api";

// Shared register/login form. `mode` switches copy and which auth action runs; on
// success it sends the user to where they came from (or /account).
export default function AuthForm({ mode, action, reactivate, title, subtitle, aside }) {
  const [email, setEmail] = useState("");
  const [adult, setAdult] = useState(false);
  const [password, setPassword] = useState("");
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [frozen, setFrozen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const from = location.state?.from || "/";

  async function onSubmit(e) {
    e.preventDefault();
    setError(null);
    if (mode === "register" && !adult) {
      setError("Please confirm that you are 18 or older.");
      return;
    }
    setBusy(true);
    try {
      await action(email, password);
      navigate(from, { replace: true });
    } catch (err) {
      if (err instanceof ApiError && err.status === 403 && err.detail === "account_frozen" && reactivate) {
        setFrozen(true);
      } else {
        setError(messageFor(err, mode));
      }
      setBusy(false);
    }
  }

  async function onReactivate() {
    setError(null);
    setBusy(true);
    try {
      await reactivate(email, password);
      navigate("/account", { replace: true });
    } catch (err) {
      setError(messageFor(err, mode));
      setBusy(false);
    }
  }

  return (
    <div className="shell flex flex-col justify-center gap-8 py-10 m:flex-row m:items-start">
      <div className="card w-full max-w-md p-5">
        <h1 className="text-3xl font-extrabold tracking-tight text-ink">{title}</h1>
        {subtitle && <p className="mt-1.5 text-sm text-mid">{subtitle}</p>}

        <form onSubmit={onSubmit} className="mt-7 space-y-4" noValidate>
          <div>
            <label htmlFor="email" className="label">Email</label>
            <input
              id="email"
              type="email"
              autoComplete="email"
              required
              className="input"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="password" className="label">Password</label>
            <input
              id="password"
              type="password"
              autoComplete={mode === "register" ? "new-password" : "current-password"}
              required
              minLength={mode === "register" ? 8 : undefined}
              className="input"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            {mode === "register" && (
              <p className="mt-1.5 text-xs text-faint">At least 8 characters.</p>
            )}
          </div>

          {mode === "register" && (
            <label className="flex items-start gap-2.5 text-sm text-mid">
              <input
                type="checkbox"
                required
                checked={adult}
                onChange={(e) => setAdult(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-current"
              />
              I am 18 or older and accept the terms
            </label>
          )}

          {error && (
            <p role="alert" className="rounded-lg bg-live/10 px-3 py-2 text-sm text-live">
              {error}
            </p>
          )}

          {frozen && (
            <div role="status" className="rounded-lg bg-up px-3.5 py-3 text-sm text-mid">
              <p className="font-semibold text-ink">This account is frozen</p>
              <p className="mt-1">You froze it from your account page. Reactivate it to sign in again.</p>
              <button type="button" className="btn-primary mt-3 w-full" onClick={onReactivate} disabled={busy}>
                {busy ? "Please wait…" : "Reactivate and log in"}
              </button>
            </div>
          )}

          <button type="submit" className={frozen ? "hidden" : "btn-primary w-full"} disabled={busy}>
            {busy ? "Please wait…" : mode === "register" ? "Create account" : "Log in"}
          </button>
        </form>

        <p className="mt-6 text-sm text-mid">
          {mode === "register" ? (
            <>Already have an account? <Link to="/login" state={location.state} className="link">Log in</Link></>
          ) : (
            <>New here? <Link to="/register" state={location.state} className="link">Create a free account</Link></>
          )}
        </p>
      </div>
      {aside && <div className="w-full max-w-sm">{aside}</div>}
    </div>
  );
}

function messageFor(err, mode) {
  if (err instanceof ApiError) {
    if (err.status === 409) return "That email is already registered. Try signing in.";
    if (err.status === 401) return "Wrong email or password.";
    if (err.status === 422) return "Please enter a valid email and an 8+ character password.";
    if (typeof err.detail === "string") return err.detail;
  }
  return mode === "register" ? "Couldn't create the account." : "Couldn't sign in.";
}
