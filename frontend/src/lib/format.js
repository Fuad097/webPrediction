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

// Date-only arithmetic in UTC so it never drifts a day in zones east of Greenwich.
export function addDays(isoDate, delta) {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
}

// Monday..Sunday of the week that contains isoDate.
export function weekDays(isoDate) {
  const d = new Date(`${isoDate}T00:00:00Z`);
  const offset = (d.getUTCDay() + 6) % 7; // Monday = 0
  const monday = addDays(isoDate, -offset);
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}

// ISO-8601 week number.
export function isoWeek(isoDate) {
  const d = new Date(`${isoDate}T00:00:00Z`);
  const day = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - day + 3);
  const firstThursday = new Date(Date.UTC(d.getUTCFullYear(), 0, 4));
  return 1 + Math.round(((d - firstThursday) / 86400000 - 3 + ((firstThursday.getUTCDay() + 6) % 7)) / 7);
}

const UTC = { timeZone: "UTC" };
export function weekdayShort(isoDate) {
  return new Date(`${isoDate}T00:00:00Z`).toLocaleDateString("en-GB", { ...UTC, weekday: "short" });
}
export function dayOfMonth(isoDate) {
  return new Date(`${isoDate}T00:00:00Z`).getUTCDate();
}
// "23 December"
export function dayMonth(isoDate) {
  return new Date(`${isoDate}T00:00:00Z`).toLocaleDateString("en-GB", { ...UTC, day: "numeric", month: "long" });
}
// "21 to 27 December" / "29 December to 4 January"
export function weekRange(days) {
  const a = new Date(`${days[0]}T00:00:00Z`);
  const b = new Date(`${days[6]}T00:00:00Z`);
  const month = (d) => d.toLocaleDateString("en-GB", { ...UTC, month: "long" });
  return month(a) === month(b)
    ? `${a.getUTCDate()} to ${b.getUTCDate()} ${month(b)}`
    : `${a.getUTCDate()} ${month(a)} to ${b.getUTCDate()} ${month(b)}`;
}
// Kick-off in the viewer's own time zone, 24h: "20:00".
export function clock(iso) {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
}
// "Wed 23 Dec, 20:00" in the viewer's zone.
export function kickoffLong(iso) {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const day = d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
  return `${day}, ${clock(iso)}`;
}
// The viewer's own calendar date (spec: times in the user's time zone).
export function localToday() {
  return new Intl.DateTimeFormat("en-CA").format(new Date());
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
