import { useNavigate } from "react-router-dom";
import { BallIcon, BasketballIcon, HockeyIcon, StarIcon } from "./icons";

// Sport selector + Favourites. Sits below the featured carousel. Football has data today;
// the other sports switch a `sport` value the page turns into an empty state until that
// data is wired. Favourites is gated, so it routes to sign-in for now.
const SPORTS = [
  { key: "football", label: "Football", Icon: BallIcon },
  { key: "basketball", label: "Basketball", Icon: BasketballIcon },
  { key: "hockey", label: "Hockey", Icon: HockeyIcon },
];

export default function SportsBar({ sport = "football", onSportChange }) {
  const navigate = useNavigate();

  return (
    <div className="border-b border-line bg-surface">
      <div className="shell flex items-center justify-between gap-3 py-2">
        <div className="no-scrollbar flex items-center gap-1 overflow-x-auto">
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
    </div>
  );
}
