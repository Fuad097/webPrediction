import { useState } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { ApiError } from "../lib/api";

// Shared register/login form. `mode` switches copy and which auth action runs; on
// success it sends the user to where they came from (or /account).
export default function AuthForm({ mode, action, title, subtitle }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const from = location.state?.from || "/account";

  async function onSubmit(e) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await action(email, password);
      navigate(from, { replace: true });
    } catch (err) {
      setError(messageFor(err, mode));
      setBusy(false);
    }
  }

  return (
    <div className="shell flex justify-center py-16">
      <div className="w-full max-w-sm">
        <h1 className="text-2xl font-bold tracking-tight text-ink">{title}</h1>
        <p className="mt-1.5 text-sm text-muted">{subtitle}</p>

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

          {error && (
            <p className="rounded-lg border border-loss/40 bg-loss/10 px-3 py-2 text-sm text-loss">
              {error}
            </p>
          )}

          <button type="submit" className="btn-accent w-full" disabled={busy}>
            {busy ? "Please wait…" : mode === "register" ? "Create account" : "Sign in"}
          </button>
        </form>

        <p className="mt-6 text-sm text-muted">
          {mode === "register" ? (
            <>Already have an account? <Link to="/login" className="link">Sign in</Link></>
          ) : (
            <>New here? <Link to="/register" className="link">Start free</Link></>
          )}
        </p>
      </div>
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
