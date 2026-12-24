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
// (spec: "Eksperimental liqalar"). The bot's predictions.json flags them; this list is
// only the fallback until that file has loaded.
export const EXPERIMENTAL_LEAGUES = new Set(["aze_premier_league"]);

// Club logos. The spec wants them served from our own S3 copy and switchable off in one
// place (the rights are not API-Football's). Until the copy exists, the logo URLs come
// straight from the bot's live.json; set this to false to show initials everywhere.
export const LOGOS_ENABLED = true;

// League names and flags from the bot's predictions.json, set once by FeedProvider.
// Anything missing falls back to reading the slug.
let DIRECTORY = {};
export function setLeagueDirectory(dir) {
  DIRECTORY = dir && typeof dir === "object" ? dir : {};
}

function titleCase(words) {
  return words
    .map((w) => WORD[w] ?? w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

export function parseLeague(slug) {
  const known = DIRECTORY[slug];
  if (known?.name) {
    const country = known.country || "";
    // "Azerbaijan Premier League" -> "Premier League" under the "Azerbaijan" heading.
    const name =
      country && known.name.toLowerCase().startsWith(country.toLowerCase() + " ")
        ? known.name.slice(country.length + 1)
        : known.name;
    const code = String(slug || "").split("_")[0].toUpperCase();
    return { code: COUNTRY[code.toLowerCase()] ? code : "", country, name };
  }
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
  const known = DIRECTORY[slug];
  if (known && typeof known.experimental === "boolean") return known.experimental;
  return EXPERIMENTAL_LEAGUES.has(slug);
}
