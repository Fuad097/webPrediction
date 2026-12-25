// Thin API client. The JWT (when present) is read from localStorage and sent as a
// Bearer token so guests, trial users and subscribers all hit the same endpoints —
// the server decides what each may see.
const BASE = (import.meta.env.VITE_API_URL || "http://localhost:8000/api").replace(/\/$/, "");

const TOKEN_KEY = "fp-token";

export function getToken() {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setToken(token) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* ignore storage errors (private mode) */
  }
}

export class ApiError extends Error {
  constructor(status, detail) {
    super(typeof detail === "string" ? detail : "Request failed");
    this.status = status;
    this.detail = detail;
  }
}

async function request(path, { method = "GET", body, auth = true } = {}) {
  const headers = {};
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const token = auth ? getToken() : null;
  if (token) headers["Authorization"] = `Bearer ${token}`;

  const res = await fetch(`${BASE}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  if (res.status === 204) return null;

  let data = null;
  const text = await res.text();
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }
  if (!res.ok) {
    const detail = data && data.detail !== undefined ? data.detail : data;
    throw new ApiError(res.status, detail);
  }
  return data;
}

const MARKET_ALIAS = { "1x2": "outcome", winner_1x2: "outcome", over_under: "over_2_5" };

export const api = {
  // auth
  register: (email, password) =>
    request("/auth/register", { method: "POST", body: { email, password }, auth: false }),
  login: (email, password) =>
    request("/auth/login", { method: "POST", body: { email, password }, auth: false }),
  me: () => request("/auth/me"),
  reactivate: (email, password) =>
    request("/auth/reactivate", { method: "POST", body: { email, password }, auth: false }),

  // account self-service
  updateProfile: (display_name) => request("/account/profile", { method: "POST", body: { display_name } }),
  setAvatar: (data_url) => request("/account/avatar", { method: "POST", body: { data_url } }),
  removeAvatar: () => request("/account/avatar/remove", { method: "POST" }),
  cancelSubscription: () => request("/account/subscription/cancel", { method: "POST" }),
  resumeSubscription: () => request("/account/subscription/resume", { method: "POST" }),
  freezeAccount: (password) => request("/account/freeze", { method: "POST", body: { password } }),
  deleteAccount: (password, confirm) =>
    request("/account/delete", { method: "POST", body: { password, confirm } }),

  // predictions
  predictions: (date, league) => {
    const q = new URLSearchParams();
    if (date) q.set("date", date);
    if (league) q.set("league", league);
    const qs = q.toString();
    return request(`/predictions${qs ? `?${qs}` : ""}`);
  },
  // Distinct match days present, ascending (YYYY-MM-DD) — for the date navigator.
  predictionDates: () => request("/predictions/dates"),
  match: (id) => request(`/match/${id}`),
  // The grading feed names the match-result market "outcome"; older files used
  // "1x2" / "winner_1x2" and "over_under" for the 2.5 line. Normalise to one set.
  trackRecord: (model) =>
    request(`/track-record${model ? `?model=${model}` : ""}`).then((rows) =>
      (rows ?? []).map((r) => ({ ...r, market: MARKET_ALIAS[r.market] ?? r.market })),
    ),

  // live scores (bot's live.json) and league names (bot's predictions.json)
  live: () => request("/live", { auth: false }),
  leagues: () => request("/leagues", { auth: false }),

  // billing
  checkout: (plan) => request("/billing/checkout", { method: "POST", body: { plan } }),
  portal: () => request("/billing/portal"),
};
