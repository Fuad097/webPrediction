import { useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api, ApiError } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import { longDate } from "../lib/format";
import Avatar from "../components/Avatar";

// What each tier opens (spec: guest 1X2; free adds BTTS and over/under 2.5; Pro all).
const INCLUDED = [
  ["Match result (1X2) chances", ["free", "pro"]],
  ["Both teams to score", ["free", "pro"]],
  ["Over/under 2.5 goals", ["free", "pro"]],
  ["Full prediction: every market, ML and Math side by side", ["pro"]],
  ["Most likely scores", ["pro"]],
];

export default function Account() {
  const { me, user, tier, accessLevel, refresh, logout } = useAuth();
  const navigate = useNavigate();

  function signOut() {
    logout();
    navigate("/");
  }
  function closed() {
    logout();
    navigate("/", { replace: true });
  }

  const since = user?.created_at ? longDate(user.created_at.slice(0, 10)) : null;

  return (
    <div className="shell py-10 m:py-14">
      <div className="flex min-w-0 items-center gap-4">
        <Avatar user={user} size={64} />
        <div className="min-w-0">
          <h1 className="truncate text-2xl font-extrabold tracking-tight text-ink m:text-3xl">
            {user?.display_name || "Your account"}
          </h1>
          <p className="mt-0.5 truncate text-sm text-mid">
            {user?.email}
            {since && <span className="text-dim">, member since {since}</span>}
          </p>
        </div>
      </div>

      <div className="mt-8 grid items-start gap-5 l:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Profile user={user} refresh={refresh} />
        <Plan me={me} tier={tier} accessLevel={accessLevel} />
        <Subscription me={me} refresh={refresh} />
        <Danger onSignOut={signOut} onClosed={closed} />
      </div>
    </div>
  );
}

/* ---------- profile: picture and name ---------- */

function Profile({ user, refresh }) {
  const fileRef = useRef(null);
  const [name, setName] = useState(user?.display_name ?? "");
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(null);

  async function run(kind, fn, done) {
    setMsg(null);
    setBusy(kind);
    try {
      await fn();
      await refresh();
      setMsg({ ok: true, text: done });
    } catch (err) {
      setMsg({ ok: false, text: errText(err, "That did not work. Try again.") });
    } finally {
      setBusy(null);
    }
  }

  async function onFile(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) {
      setMsg({ ok: false, text: "Choose a PNG, JPEG or WebP image." });
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setMsg({ ok: false, text: "That image is over 10 MB. Choose a smaller one." });
      return;
    }
    run("photo", async () => api.setAvatar(await squareJpeg(file, 256)), "Photo updated.");
  }

  const dirty = (name.trim() || null) !== (user?.display_name ?? null);

  return (
    <section className="card p-5 m:p-6" aria-labelledby="profile-h">
      <h2 id="profile-h" className="text-lg font-bold text-ink">Profile</h2>

      <div className="mt-4 flex flex-wrap items-center gap-4">
        <Avatar user={user} size={72} />
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-quiet" onClick={() => fileRef.current?.click()} disabled={busy !== null}>
            {busy === "photo" ? "Uploading…" : user?.avatar ? "Change photo" : "Add photo"}
          </button>
          {user?.avatar && (
            <button
              type="button"
              className="btn-ghost"
              onClick={() => run("remove", () => api.removeAvatar(), "Photo removed.")}
              disabled={busy !== null}
            >
              Remove
            </button>
          )}
          <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={onFile} />
        </div>
      </div>
      <p className="mt-2 text-xs text-dim">PNG, JPEG or WebP. We crop it to a square and shrink it to 256 px.</p>

      <form
        className="mt-5"
        onSubmit={(e) => {
          e.preventDefault();
          run("name", () => api.updateProfile(name.trim()), "Name saved.");
        }}
      >
        <label htmlFor="display-name" className="label">Display name</label>
        <div className="flex gap-2">
          <input
            id="display-name"
            className="input"
            maxLength={80}
            autoComplete="nickname"
            placeholder="How we greet you"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <button type="submit" className="btn-primary shrink-0" disabled={!dirty || busy !== null}>
            {busy === "name" ? "Saving…" : "Save"}
          </button>
        </div>
      </form>

      <dl className="mt-5 border-t border-line pt-4 text-sm">
        <div className="flex items-center justify-between gap-4">
          <dt className="text-mid">Email</dt>
          <dd className="truncate font-medium text-ink">{user?.email}</dd>
        </div>
      </dl>

      <Note msg={msg} />
    </section>
  );
}

/* ---------- plan: what this account opens ---------- */

function Plan({ me, tier, accessLevel }) {
  const trial = accessLevel === "trial";
  const ends = me?.trial_ends_at ? longDate(me.trial_ends_at.slice(0, 10)) : null;
  const title = trial ? "Pro trial" : tier === "pro" ? "Pro" : "Free";

  return (
    <section className="card p-5 m:p-6" aria-labelledby="plan-h">
      <h2 id="plan-h" className="text-lg font-bold text-ink">Your plan</h2>
      <p className="mt-3 text-3xl font-extrabold tracking-tight text-ink">{title}</p>
      {trial && ends && <p className="mt-1 text-sm text-mid">Full access until {ends}.</p>}
      {accessLevel === "expired" && <p className="mt-1 text-sm text-mid">Your trial has ended.</p>}

      <ul className="mt-5 space-y-2.5 text-sm">
        {INCLUDED.map(([label, tiers]) => {
          const open = tiers.includes(tier);
          return (
            <li key={label} className="flex items-start gap-2.5">
              <span aria-hidden="true" className={`mt-0.5 w-4 text-center font-bold ${open ? "text-good" : "text-dim"}`}>
                {open ? "✓" : "–"}
              </span>
              <span className={open ? "text-ink" : "text-dim"}>
                {label}
                <span className="sr-only">{open ? ", included" : ", not included"}</span>
              </span>
            </li>
          );
        })}
      </ul>

      <div className="mt-6">
        {tier === "pro" && !trial ? (
          <Link to="/plans" className="btn-quiet">Compare plans</Link>
        ) : (
          <Link to="/plans" className="btn-primary">See Pro</Link>
        )}
      </div>
    </section>
  );
}

/* ---------- subscription: status and stopping renewal ---------- */

function Subscription({ me, refresh }) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);

  const status = me?.subscription_status;
  const renewing = ["active", "trialing", "past_due"].includes(status);
  const ending = renewing && me?.cancel_at_period_end;
  const periodEnd = me?.current_period_end ? longDate(me.current_period_end.slice(0, 10)) : null;

  async function act(fn, done) {
    setMsg(null);
    setBusy(true);
    try {
      await fn();
      await refresh();
      setConfirming(false);
      setMsg({ ok: true, text: done });
    } catch (err) {
      setMsg({ ok: false, text: errText(err, "The change did not go through. Try again.") });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card p-5 m:p-6" aria-labelledby="sub-h">
      <h2 id="sub-h" className="text-lg font-bold text-ink">Subscription</h2>

      {!renewing ? (
        <>
          <p className="mt-3 text-sm text-mid">
            {status === "canceled" ? "Your subscription has ended." : "You have no paid subscription."}
          </p>
          <p className="mt-1 text-sm text-dim">Payments are not open yet.</p>
        </>
      ) : (
        <>
          <dl className="mt-3 space-y-2.5 text-sm">
            <Row label="Plan" value={me?.subscription_plan ? cap(me.subscription_plan) : "Pro"} />
            <Row label="Status" value={ending ? "Ends at period end" : status === "past_due" ? "Payment due" : "Active"} />
            <Row label={ending ? "Ends on" : "Renews on"} value={periodEnd ?? "Not known yet"} />
          </dl>

          {ending ? (
            <button type="button" className="btn-quiet mt-5" disabled={busy}
              onClick={() => act(() => api.resumeSubscription(), "Your subscription will renew again.")}>
              {busy ? "Please wait…" : "Keep my subscription"}
            </button>
          ) : !confirming ? (
            <button type="button" className="btn-quiet mt-5" onClick={() => setConfirming(true)}>
              Cancel subscription
            </button>
          ) : (
            <div className="mt-5 rounded-lg bg-up p-4 text-sm">
              <p className="font-semibold text-ink">Cancel your subscription?</p>
              <p className="mt-1 text-mid">
                It will not renew. You keep Pro until {periodEnd ?? "the end of the paid period"}, then move to Free.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" className="btn-primary" disabled={busy}
                  onClick={() => act(() => api.cancelSubscription(), "Cancelled. It will not renew.")}>
                  {busy ? "Please wait…" : "Yes, cancel"}
                </button>
                <button type="button" className="btn-ghost" onClick={() => setConfirming(false)} disabled={busy}>
                  Keep it
                </button>
              </div>
            </div>
          )}
        </>
      )}

      <Note msg={msg} />
    </section>
  );
}

/* ---------- sign out, freeze, delete ---------- */

function Danger({ onSignOut, onClosed }) {
  const [open, setOpen] = useState(null); // "freeze" | "delete" | null
  const [password, setPassword] = useState("");
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);

  function toggle(kind) {
    setOpen((cur) => (cur === kind ? null : kind));
    setPassword("");
    setTyped("");
    setMsg(null);
  }

  async function submit(e) {
    e.preventDefault();
    setMsg(null);
    setBusy(true);
    try {
      if (open === "freeze") await api.freezeAccount(password);
      else await api.deleteAccount(password, typed);
      onClosed();
    } catch (err) {
      setMsg({ ok: false, text: errText(err, "That did not work. Try again.") });
      setBusy(false);
    }
  }

  const canSubmit = password.length > 0 && (open === "freeze" || typed.trim().toUpperCase() === "DELETE");

  return (
    <section className="card p-5 m:p-6" aria-labelledby="acct-h">
      <h2 id="acct-h" className="text-lg font-bold text-ink">Account</h2>

      <ul className="mt-2 divide-y divide-line">
        <li className="flex items-center justify-between gap-4 py-3.5">
          <div>
            <p className="font-semibold text-ink">Sign out</p>
            <p className="text-sm text-mid">On this browser.</p>
          </div>
          <button type="button" className="btn-quiet shrink-0" onClick={onSignOut}>Sign out</button>
        </li>
        <li className="py-3.5">
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="font-semibold text-ink">Freeze account</p>
              <p className="text-sm text-mid">Pause it. Log in again any time to reactivate.</p>
            </div>
            <button type="button" className="btn-quiet shrink-0" aria-expanded={open === "freeze"} onClick={() => toggle("freeze")}>
              {open === "freeze" ? "Close" : "Freeze"}
            </button>
          </div>
        </li>
        <li className="py-3.5">
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="font-semibold text-ink">Delete account</p>
              <p className="text-sm text-mid">Removes your account and its data for good.</p>
            </div>
            <button type="button" className="btn-quiet shrink-0" aria-expanded={open === "delete"} onClick={() => toggle("delete")}>
              {open === "delete" ? "Close" : "Delete"}
            </button>
          </div>
        </li>
      </ul>

      {open && (
        <form onSubmit={submit} className="mt-2 rounded-lg bg-up p-4 text-sm">
          <p className="font-semibold text-ink">
            {open === "freeze" ? "Freeze your account?" : "Delete your account for good?"}
          </p>
          <p className="mt-1 text-mid">
            {open === "freeze"
              ? "You will be signed out. Your account stays, and logging in again lets you reactivate it."
              : "This cannot be undone. Your profile and account are removed. A paid subscription must be cancelled first."}
          </p>
          <label htmlFor="danger-pw" className="label mt-3">Your password</label>
          <input id="danger-pw" type="password" autoComplete="current-password" className="input bg-surf"
            value={password} onChange={(e) => setPassword(e.target.value)} />
          {open === "delete" && (
            <>
              <label htmlFor="danger-type" className="label mt-3">Type DELETE to confirm</label>
              <input id="danger-type" className="input bg-surf" autoComplete="off" value={typed}
                onChange={(e) => setTyped(e.target.value)} />
            </>
          )}
          <button type="submit" className="btn-primary mt-4" disabled={!canSubmit || busy}>
            {busy ? "Please wait…" : open === "freeze" ? "Freeze account" : "Delete account"}
          </button>
          <Note msg={msg} />
        </form>
      )}
    </section>
  );
}

/* ---------- helpers ---------- */

function Note({ msg }) {
  if (!msg) return null;
  return (
    <p role={msg.ok ? "status" : "alert"} className={`mt-3 text-sm ${msg.ok ? "text-good" : "text-live"}`}>
      {msg.text}
    </p>
  );
}

function Row({ label, value }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <dt className="text-mid">{label}</dt>
      <dd className="font-medium text-ink">{value}</dd>
    </div>
  );
}

function errText(err, fallback) {
  if (err instanceof ApiError) {
    if (err.status === 401) return "Wrong password.";
    if (typeof err.detail === "string") return err.detail;
  }
  return fallback;
}

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

// Centre-crop to a square and shrink, so the upload is a few dozen KB.
async function squareJpeg(file, size) {
  const bmp = await createImageBitmap(file);
  const side = Math.min(bmp.width, bmp.height);
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, size, size);
  bmp.close?.();
  return canvas.toDataURL("image/jpeg", 0.86);
}
