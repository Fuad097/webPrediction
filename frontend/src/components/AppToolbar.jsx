import { NavLink } from "react-router-dom";

// Top section tabs — Scores | News — shown directly under the main navbar on the
// scores/news views. The sport selector lives in a separate bar (SportsBar) placed
// below the featured carousel.
export default function AppToolbar() {
  return (
    <div className="border-b border-line bg-surface">
      <div className="shell flex items-center gap-1 py-2">
        <SectionTab to="/" label="Scores" />
        <SectionTab to="/news" label="News" />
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
