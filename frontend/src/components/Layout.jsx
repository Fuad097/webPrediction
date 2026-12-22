import { Link, NavLink, Outlet } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import ThemeToggle from "./ThemeToggle";
import { BallIcon } from "./icons";

function Wordmark() {
  return (
    <Link to="/" className="flex items-center gap-2 text-ink">
      <span className="text-accent">
        <BallIcon size={22} />
      </span>
      <span className="text-[15px] font-bold tracking-tight">
        Form<span className="text-muted">line</span>
      </span>
    </Link>
  );
}

function navClass({ isActive }) {
  return [
    "text-sm transition-colors duration-150",
    isActive ? "text-ink" : "text-muted hover:text-ink",
  ].join(" ");
}

export default function Layout() {
  const { user, accessLevel } = useAuth();

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-20 border-b border-line bg-bg/85 backdrop-blur">
        <div className="shell flex h-14 items-center justify-between gap-4">
          <div className="flex items-center gap-7">
            <Wordmark />
            <nav className="hidden items-center gap-5 sm:flex">
              <NavLink to="/" end className={navClass}>
                Predictions
              </NavLink>
              <NavLink to="/pricing" className={navClass}>
                Pricing
              </NavLink>
              <NavLink to="/about" className={navClass}>
                About
              </NavLink>
            </nav>
          </div>

          <div className="flex items-center gap-2">
            <ThemeToggle />
            {user ? (
              <Link to="/account" className="btn-outline">
                {accessLevel === "subscriber"
                  ? "Account"
                  : accessLevel === "trial"
                    ? "Trial active"
                    : "Account"}
              </Link>
            ) : (
              <>
                <Link to="/login" className="btn-ghost hidden sm:inline-flex">
                  Sign in
                </Link>
                <Link to="/register" className="btn-accent">
                  Start free
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      <footer className="mt-20 border-t border-line">
        <div className="shell flex flex-col gap-6 py-10 sm:flex-row sm:items-start sm:justify-between">
          <div className="max-w-sm">
            <Wordmark />
            <p className="mt-3 text-sm leading-relaxed text-muted">
              Model-driven football predictions across ~30 leagues, with the model's
              track record kept in the open. Estimates, not certainties.
            </p>
          </div>
          <div className="flex gap-14">
            <nav className="flex flex-col gap-2 text-sm">
              <span className="text-faint">Product</span>
              <Link to="/" className="text-muted hover:text-ink">
                Predictions
              </Link>
              <Link to="/pricing" className="text-muted hover:text-ink">
                Pricing
              </Link>
              <Link to="/about" className="text-muted hover:text-ink">
                About
              </Link>
              <Link to="/account" className="text-muted hover:text-ink">
                Account
              </Link>
            </nav>
            <div className="flex flex-col gap-2 text-sm">
              <span className="text-faint">Note</span>
              <span className="max-w-[16rem] text-muted">
                For information only. Please gamble responsibly; 18+.
              </span>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
