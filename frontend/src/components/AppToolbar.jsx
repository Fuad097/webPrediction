import { NavLink, useNavigate } from "react-router-dom";
import { BallIcon, BasketballIcon, HockeyIcon, StarIcon } from "./icons";

// Sofascore-style app toolbar that sits under the main navbar on the scores/news views:
//   row 1 — Scores | News section tabs (route-driven)
//   row 2 — Football | Basketball | Hockey sport selector + Favourites
// Favourites is a gated feature, so it routes to sign-in for now. Only football has data
// today; the other sports switch a `sport` value the page turns into an empty state until
// that data is wired in.
const SPORTS = [
  { key: "football", label: "Football", Icon: BallIcon },
  { key: "basketball", label: "Basketball", Icon: BasketballIcon },
  { key: "hockey", label: "Hockey", Icon: HockeyIcon },
];

export default function AppToolbar({ sport = "football", onSportChange, showSports = true }) {
  const navigate = useNavigate();

  return (
    <div className="border-b border-line bg-surface">
      <div className="shell flex flex-col gap-2 py-2">
        <div className="flex items-center gap-1">
          <SectionTab to="/" label="Scores" />
          <SectionTab to="/news" label="News" />
        </div>

        {showSports && (
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
              {SPORTS.map(({ key, label, Icon }) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => onSportChange?.(key)}
                  aria-pressed={sport === key}
                  className={[
                    "flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors duration-150",
                    sport === key ? "bg-surface-2 text-ink" : "text-muted hover:text-ink",
                  ].join(" ")}
                >
                  <Icon size={16} />
                  {label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => navigate("/login")}
              aria-label="Favourites"
              title="Sign in to use favourites"
              className="flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium text-muted transition-colors duration-150 hover:text-ink"
            >
              <StarIcon size={16} />
              <span className="hidden sm:inline">Favourites</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function SectionTab({ to, label }) {
  return (
    <NavLink
      to={to}
      end
      className={({ isActive }) =>
        [
          "rounded-lg px-3 py-1.5 text-sm font-semibold transition-colors duration-150",
          isActive ? "bg-ink text-bg" : "text-muted hover:text-ink",
        ].join(" ")
      }
    >
      {label}
    </NavLink>
  );
}
