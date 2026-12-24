// League display names, derived only from the feed's own slug (e.g. "eng_premier_league").
// The slug's first part is an ISO-3166 alpha-3 country code; the rest is the league's
// name. Nothing here is invented: an unknown code is shown as the code itself.

const COUNTRY = {
  arg: "Argentina", aus: "Australia", aut: "Austria", aze: "Azerbaijan", bel: "Belgium",
  bgr: "Bulgaria", bra: "Brazil", che: "Switzerland", chl: "Chile", chn: "China",
  col: "Colombia", cyp: "Cyprus", cze: "Czechia", deu: "Germany", dnk: "Denmark",
  ecu: "Ecuador", egy: "Egypt", eng: "England", esp: "Spain", fin: "Finland",
  fra: "France", geo: "Georgia", grc: "Greece", hrv: "Croatia", hun: "Hungary",
  irl: "Ireland", isl: "Iceland", isr: "Israel", ita: "Italy", jpn: "Japan",
  kaz: "Kazakhstan", kor: "South Korea", mar: "Morocco", mex: "Mexico", nir: "Northern Ireland",
  nld: "Netherlands", nor: "Norway", par: "Paraguay", per: "Peru", pol: "Poland",
  prt: "Portugal", qat: "Qatar", rou: "Romania", rus: "Russia", sau: "Saudi Arabia",
  sco: "Scotland", srb: "Serbia", svk: "Slovakia", svn: "Slovenia", swe: "Sweden",
  tun: "Tunisia", tur: "Türkiye", ukr: "Ukraine", ury: "Uruguay", usa: "USA", wal: "Wales",
  are: "UAE",
};

// Words that title-casing would spell wrong.
const WORD = { i: "I", ii: "II", iii: "III", mls: "MLS", a: "A", b: "B", "1": "1", "2": "2" };

// Leagues whose predictions are shown but kept out of the Track Record figures
// (spec: "Eksperimental liqalar", e.g. Azerbaijan). Edit this list as the team decides.
export const EXPERIMENTAL_LEAGUES = new Set(["aze_premier_league"]);

// Club and league logos: the feed has no API-Football team/league ids yet, so there is
// nothing to fetch. Until then every logo slot shows initials (the spec's fallback).
export const LOGOS_ENABLED = false;

function titleCase(words) {
  return words
    .map((w) => WORD[w] ?? w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

export function parseLeague(slug) {
  const parts = String(slug || "").toLowerCase().split("_").filter(Boolean);
  if (parts.length === 0) return { code: "", country: "", name: String(slug || "") };
  const code = parts[0];
  const country = COUNTRY[code];
  if (!country) return { code: "", country: "", name: titleCase(parts) };
  return { code: code.toUpperCase(), country, name: titleCase(parts.slice(1)) || country };
}

// "England: Premier League"
export function leagueTitle(slug) {
  const l = parseLeague(slug);
  return l.country ? `${l.country}: ${l.name}` : l.name;
}

// "England, Premier League" (breadcrumbs)
export function leagueLong(slug) {
  const l = parseLeague(slug);
  return l.country ? `${l.country}, ${l.name}` : l.name;
}

export function leagueShort(slug) {
  return parseLeague(slug).name;
}

export function leagueCode(slug) {
  return parseLeague(slug).code;
}

export function isExperimental(slug) {
  return EXPERIMENTAL_LEAGUES.has(slug);
}
