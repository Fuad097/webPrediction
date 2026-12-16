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

export function addDays(isoDate, delta) {
  const d = new Date(`${isoDate}T00:00:00`);
  d.setDate(d.getDate() + delta);
  return d.toISOString().slice(0, 10);
}

export function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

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
