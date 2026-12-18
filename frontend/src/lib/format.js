// Display helpers. Probabilities arrive as 0..1 floats (DATA_CONTRACT); show them as
// whole percentages. Dates are plain YYYY-MM-DD match days; kickoff is an ISO datetime.

export function pct(prob, digits = 0) {
  if (prob === null || prob === undefined || Number.isNaN(prob)) return "—";
  return `${(prob * 100).toFixed(digits)}%`;
}

export function pctNum(prob) {
  if (prob === null || prob === undefined || Number.isNaN(prob)) return 0;
  return Math.max(0, Math.min(100, prob * 100));
}

export function num(value, digits = 1) {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  return Number(value).toFixed(digits);
}

export function kickoffTime(iso) {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export function longDate(isoDate) {
  if (!isoDate) return "";
  const d = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(d.getTime())) return isoDate;
  return d.toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" });
}

export function shortDate(isoDate) {
  if (!isoDate) return "";
  const d = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(d.getTime())) return isoDate;
  return d.toLocaleDateString([], { month: "short", day: "numeric" });
}

// Compact label for the date navigator, e.g. "Sat 19 Dec".
export function navDate(isoDate) {
  if (!isoDate) return "";
  const d = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(d.getTime())) return isoDate;
  return d.toLocaleDateString([], { weekday: "short", day: "numeric", month: "short" });
}

export function addDays(isoDate, delta) {
  const d = new Date(`${isoDate}T00:00:00`);
  d.setDate(d.getDate() + delta);
  return d.toISOString().slice(0, 10);
}

// The real current calendar date, as YYYY-MM-DD, in the product's home zone
// (America/Toronto) — not the browser's local zone. en-CA already formats as
// YYYY-MM-DD, so this is a date-only, DST-safe "today".
export function todayIso(timeZone = "America/Toronto") {
  return new Intl.DateTimeFormat("en-CA", { timeZone }).format(new Date());
}

// Drop a trailing club suffix, then abbreviate: short code for chips, initials for crests.
function strip(name) {
  return (name || "").replace(/\s+(FC|CF|SC|AC|AFC|CD|SV|BK)$/i, "").trim();
}

export function teamShort(name, len = 3) {
  const cleaned = strip(name);
  if (!cleaned) return "";
  const words = cleaned.split(/\s+/);
  const base = words.length > 1 ? words[words.length - 1] : words[0];
  return base.slice(0, len).toUpperCase();
}

export function teamInitials(name) {
  const cleaned = strip(name);
  if (!cleaned) return "?";
  const words = cleaned.split(/\s+/);
  if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase();
  return cleaned.slice(0, 2).toUpperCase();
}

export const STATUS_LABEL = { scheduled: "Upcoming", live: "Live", finished: "Finished" };

export const MODEL_LABEL = { math: "Statistical", ml: "Machine learning" };

export const MARKET_LABEL = {
  score: "Score",
  winner_1x2: "Match winner",
  over_under: "Goals over / under",
  btts: "Both teams to score",
  corners: "Corners",
  cards: "Cards",
  red_card: "Red card",
};
