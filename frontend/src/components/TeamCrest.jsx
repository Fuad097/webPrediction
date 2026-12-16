import { teamInitials } from "../lib/format";

// No crest data arrives from the API yet, so we stand in a neutral monogram badge that
// occupies the crest's slot in the row. Pure tokens (surface-2 / line / muted), no new
// colour — when real crest URLs land this is the single place to swap for an <img>.
export default function TeamCrest({ name, size = 22 }) {
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-full border border-line bg-surface-2 font-semibold uppercase text-muted"
      style={{ width: size, height: size, fontSize: Math.round(size * 0.42) }}
      aria-hidden="true"
    >
      {teamInitials(name)}
    </span>
  );
}
