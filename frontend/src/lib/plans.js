// Plan display data. PRICES ARE PLACEHOLDERS — exact amounts and currency are an open
// decision (BUILD_PROMPT). The real figures live server-side as Stripe price ids; these
// are only the marketing numbers shown on the pricing page. TODO: confirm with the user.
export const CURRENCY = "$"; // TODO: confirm currency (USD placeholder)

export const PLANS = [
  {
    id: "monthly",
    name: "Monthly",
    price: "9", // TODO: confirm price
    cadence: "/ month",
    note: "Billed monthly. Cancel anytime.",
    highlight: false,
  },
  {
    id: "quarterly",
    name: "Quarterly",
    price: "24", // TODO: confirm price
    cadence: "/ 3 months",
    note: "Billed every 3 months.",
    highlight: true,
    tagline: "Most popular",
  },
  {
    id: "yearly",
    name: "Yearly",
    price: "79", // TODO: confirm price
    cadence: "/ year",
    note: "Billed once a year.",
    highlight: false,
  },
];

export const PLAN_FEATURES = [
  "Full report on every fixture",
  "Winner, goals, BTTS, corners, cards",
  "Both models, side by side",
  "Model track record",
  "~30 leagues, updated daily",
];

// Pro prices shown on /plans (spec: monthly and yearly, read from settings, never
// written into a page). PLACEHOLDERS — confirm the real amounts before launch.
export const PRO_PRICES = {
  monthly: { amount: "9.99", cadence: "a month" },
  yearly: { amount: "79.99", cadence: "a year" },
};
