// Reading a match's predictions. The server already trimmed what the caller's tier may
// see; these helpers only interpret what arrived. Nothing is estimated or filled in.

// The ML model is the site's headline model (spec: the bar shows the ML model's home,
// draw and away chances; Track Record grades ML picks). Fall back to Math if ML is absent.
export function leadPrediction(match) {
  const preds = match?.predictions ?? [];
  return preds.find((p) => p.model === "ml") ?? preds.find((p) => p.model === "math") ?? null;
}

export function modelPrediction(match, model) {
  return (match?.predictions ?? []).find((p) => p.model === model) ?? null;
}

export function has1x2(p) {
  return p != null && p.prob_home_win != null && p.prob_draw != null && p.prob_away_win != null;
}

// The model's pick: "1", "X" or "2", with its probability.
export function pick1x2(p) {
  if (!has1x2(p)) return null;
  const options = [
    { key: "1", prob: p.prob_home_win },
    { key: "X", prob: p.prob_draw },
    { key: "2", prob: p.prob_away_win },
  ];
  return options.reduce((a, b) => (b.prob > a.prob ? b : a));
}

export function pickLabel(key) {
  return key === "1" ? "Home win" : key === "2" ? "Away win" : "Draw";
}

// A score is shown only when it is real: a finished match with the bot's final score, or a
// match the live feed (live.json) reports as in play. Never a prediction, never a guess,
// never a score on a match that has not started.
const SCORE_STATES = new Set(["live", "finished"]);
const isGoals = (v) => Number.isInteger(v) && v >= 0;

export function hasScore(match) {
  return SCORE_STATES.has(match?.status) && isGoals(match?.home_score) && isGoals(match?.away_score);
}

export function result1x2(match) {
  if (!hasScore(match)) return null;
  if (match.home_score > match.away_score) return "1";
  if (match.home_score < match.away_score) return "2";
  return "X";
}

// true / false once a finished match has a score and a 1X2 pick, else null.
export function pickCorrect(match, p = leadPrediction(match)) {
  if (match?.status !== "finished") return null;
  const pick = pick1x2(p);
  const res = result1x2(match);
  if (!pick || !res) return null;
  return pick.key === res;
}

export function overProb(p, line = "2.5") {
  const ou = p?.over_under;
  if (!ou) return null;
  const row = ou[line];
  if (row == null) return null;
  return typeof row === "number" ? row : row.over ?? null;
}
