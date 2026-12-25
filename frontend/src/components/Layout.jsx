import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import ThemeToggle from "./ThemeToggle";
import { MarkIcon, SearchIcon } from "./icons";
import Avatar from "./Avatar";
import { BRAND_NAME } from "../lib/brand";

// Spec "Səhifələr": four sections in the top menu; search, theme, Log in and Sign up on
// the right. On phones the four sections move to a bottom bar.
const SECTIONS = [
  { to: "/", label: "Matches", short: "Matches", end: true },
  { to: "/predictions", label: "Predictions", short: "Predictions" },
  { to: "/weekly-picks", label: "Weekly Picks", short: "Picks" },
  { to: "/track-record", label: "Track Record", short: "Track record" },
];

function Wordmark() {
  return (
    <Link to="/" className="flex items-center gap-2 text-ink">
      <span className="text-accent">
        <MarkIcon size={22} />
      </span>
      <span className="text-lg font-extrabold tracking-tight">{BRAND_NAME}</span>
    </Link>
  );
}

function topLink({ isActive }) {
  return [
    "relative flex h-14 items-center text-[15px] font-semibold transition-colors duration-150",
    isActive
      ? "text-ink after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:bg-accent"
      : "text-mid hover:text-ink",
  ].join(" ");
}

function Search() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const location = useLocation();
  const [q, setQ] = useState(params.get("q") ?? "");

  useEffect(() => {
    if (location.pathname === "/") setQ(params.get("q") ?? "");
  }, [location.pathname, params]);

  function submit(e) {
    e.preventDefault();
    const term = q.trim();
    navigate(term ? `/?q=${encodeURIComponent(term)}` : "/");
  }

  return (
    <form onSubmit={submit} role="search" className="relative hidden m:block">
      <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-dim">
        <SearchIcon size={16} />
      </span>
      <label htmlFor="site-search" className="sr-only">
        Search a team or league
      </label>
      <input
        id="site-search"
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Team or league"
        className="input h-10 w-52 py-0 pl-9 text-sm l:w-60"
      />
    </form>
  );
}

export default function Layout() {
  const { user } = useAuth();
  const location = useLocation();

  return (
    <div className="flex min-h-screen flex-col pb-16 m:pb-0">
      <header className="sticky top-0 z-20 border-b border-line bg-bg/90 backdrop-blur">
        <div className="shell flex h-14 items-center justify-between gap-4">
          <div className="flex items-center gap-8">
            <Wordmark />
            <nav aria-label="Sections" className="hidden items-center gap-7 m:flex">
              {SECTIONS.map((s) => (
                <NavLink key={s.to} to={s.to} end={s.end} className={topLink}>
                  {s.label}
                </NavLink>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-2">
            <Search />
            <ThemeToggle />
            {user ? (
              <Link to="/account" className="btn-quiet pl-2.5">
                <Avatar user={user} size={22} />
                Account
              </Link>
            ) : (
              <>
                <Link to="/login" state={{ from: location }} className="btn-quiet">
                  Log in
                </Link>
                <Link to="/register" state={{ from: location }} className="btn-primary">
                  Sign up
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      <footer className="mt-16 border-t border-line">
        <div className="shell space-y-2 py-8 text-sm text-mid">
          <p>
            18+. {BRAND_NAME} is for information only. Predictions are probabilities, not
            guarantees, and we do not take bets.
          </p>
          <p className="flex flex-wrap gap-x-5 gap-y-1 text-dim">
            <span>{BRAND_NAME} is a working name.</span>
            <Link to="/plans" className="hover:text-ink">
              Plans
            </Link>
            <Link to="/about" className="hover:text-ink">
              About
            </Link>
          </p>
        </div>
      </footer>

      <nav
        aria-label="Sections"
        className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-4 border-t border-line bg-bg/95 backdrop-blur m:hidden"
      >
        {SECTIONS.map((s) => (
          <NavLink
            key={s.to}
            to={s.to}
            end={s.end}
            className={({ isActive }) =>
              `flex h-14 items-center justify-center text-[13px] font-semibold ${
                isActive ? "text-accent" : "text-dim"
              }`
            }
          >
            {s.short}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
