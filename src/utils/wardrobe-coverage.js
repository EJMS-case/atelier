// ── WARDROBE COVERAGE ANALYTICS ──────────────────────────────────────────────
// Pure, deterministic reads over the closet that make the AI surfaces smarter
// without a single extra token: which color families anchor her palette, where
// a core color is MISSING from an anchor category ("no navy bag"), which
// textures the closet lacks for the season, which in-fashion pairs her closet
// can already make (auto color pairs — no manual typing), and which pairs are
// one purchase away (shopping unlocks).
//
// Consumed by: HomeView (Color Stories, seasonal neglected rotation),
// generateShoppingRecs (gap analysis signals), App (auto pairs into the
// styling prompt), evaluateLook / builder chat (auto pairs in context), and
// StyleProfileView (suggested pairs). Node-tested: npm run test:coverage.

import { COLOR_FAMILIES, effectiveColorFamily } from "../constants/color.js";
import { FASHION_COMBOS, TEXTURE_ROSTER } from "../constants/fashion-combos.js";
import { isComfortCoded } from "./item-helpers.js";
import { COMFORT_CATEGORIES } from "../constants/taxonomy.js";

// ── Season ──────────────────────────────────────────────────────────────────
// Meteorological seasons, month-based (NYC): matches the fashion-combos and
// texture-roster season tags.
export function seasonForDate(date = new Date()) {
  const m = date.getMonth(); // 0-11
  if (m === 11 || m <= 1) return "winter";
  if (m <= 4) return "spring";
  if (m <= 7) return "summer";
  return "fall";
}

const SEASON_ORDER = ["winter", "spring", "summer", "fall"];
export function nextSeason(season) {
  const i = SEASON_ORDER.indexOf(season);
  return SEASON_ORDER[(i + 1) % 4];
}

// Month-based NYC weather-bucket fallback for when the live forecast isn't
// available — a resurface list must NEVER show August wool just because the
// forecast fetch failed. Buckets match the app's Hot/Warm/Mild/Cool/Cold.
const MONTH_BUCKET = ["Cold", "Cold", "Cool", "Mild", "Mild", "Warm", "Hot", "Hot", "Warm", "Cool", "Cool", "Cold"];
export function seasonalBucketForDate(date = new Date()) {
  return MONTH_BUCKET[date.getMonth()];
}

// The bucket a WEAR-IT-THIS-WEEK nudge dresses for (Back in Rotation, the
// recap's swaps and challenge): the colder of today's forecast and the
// month. One mild October afternoon is not a reason to put shorts back in
// rotation (owner, 2026-10-04: "It's chilly now so the suggestion of shorts
// doesn't work anymore and it is mostly shorts") — the season is the floor,
// the forecast can only pull the nudge colder. Style Me keeps reading the
// live forecast alone: a request is about one day, a nudge is about a week.
const BUCKET_COLD_ORDER = ["Hot", "Warm", "Mild", "Cool", "Cold"];
export function resurfaceBucket(forecastBucket, date = new Date()) {
  const month = seasonalBucketForDate(date);
  const live = BUCKET_COLD_ORDER.includes(forecastBucket) ? forecastBucket : null;
  if (!live) return month;
  return BUCKET_COLD_ORDER.indexOf(live) > BUCKET_COLD_ORDER.indexOf(month) ? live : month;
}

// ── Core palette ────────────────────────────────────────────────────────────
// Family counts across the closet, plus the dominant shade label per family
// ("Blue (mostly Navy)") so coverage lines read like a stylist, not a chart.
const FAMILY_SHADES = (() => {
  const out = {};
  for (const fam of COLOR_FAMILIES) out[fam.name] = fam.shades.map(s => s.name);
  return out;
})();

// ── What counts ─────────────────────────────────────────────────────────────
// Every number this module reports is a claim about how she DRESSES, so it
// counts the pieces she styles: gym, lounge and swim are out, and a colour
// string that names a metal ("Silver" hoop earrings, "Gold" sandals) is a
// finish, not a palette colour. Owner, 2026-09-17: "What the numbers say"
// was wrong — Green read as a core colour on the strength of three hoodies,
// Gray on silver jewellery, and "zero charcoal" was three charcoal lounge
// pieces the panel never mentioned. One predicate, used by every count here;
// comboEligible narrows it further for a colour STORY (a promise about an
// outfit, so occasionwear and comfort-coded pieces stay out of those too).
const METAL_COLOR_RE = /^(silver|gold|platinum|rose gold|gunmetal|bronze|brass|metallic|pewter)$/i;
export function coverageEligible(item) {
  if (!item || COMFORT_CATEGORIES.has(item.category)) return false;
  return !METAL_COLOR_RE.test(String(item.color || "").trim());
}

export function closetColorProfile(items) {
  const familyCounts = {};
  const shadeCounts = {}; // family → { shadeName: n }
  for (const it of (items || []).filter(coverageEligible)) {
    const fam = effectiveColorFamily(it);
    if (!fam) continue;
    familyCounts[fam] = (familyCounts[fam] || 0) + 1;
    const color = (it.color || "").toLowerCase();
    for (const shade of FAMILY_SHADES[fam] || []) {
      if (color.includes(shade.toLowerCase())) {
        (shadeCounts[fam] ||= {});
        shadeCounts[fam][shade] = (shadeCounts[fam][shade] || 0) + 1;
        break; // first (longest-listed) shade hit is enough per item
      }
    }
  }
  const ranked = Object.entries(familyCounts).sort((a, b) => b[1] - a[1]);
  const colored = ranked.reduce((s, [, n]) => s + n, 0);
  // Core = the families her closet demonstrably leans on: at least 5% of the
  // pieces she styles, capped at 7 families so "core" keeps meaning. The old
  // "or 8+ pieces" floor let Pink (13 of 389) and Green read as core on a
  // wardrobe this size, and then "no pink bag" as a gap.
  const threshold = Math.max(4, Math.round(colored * 0.05));
  const coreFamilies = ranked.filter(([, n]) => n >= threshold).slice(0, 7).map(([f]) => f);
  const dominantShade = (fam) => {
    const shades = Object.entries(shadeCounts[fam] || {}).sort((a, b) => b[1] - a[1]);
    return shades[0]?.[0] || null;
  };
  return { familyCounts, ranked, coreFamilies, dominantShade };
}

export function describeCorePalette(items) {
  const { ranked, coreFamilies, dominantShade } = closetColorProfile(items);
  if (ranked.length === 0) return "";
  const label = (fam) => {
    const shade = dominantShade(fam);
    return shade && shade.toLowerCase() !== fam.toLowerCase() ? `${fam} (mostly ${shade})` : fam;
  };
  const core = coreFamilies.map(f => `${label(f)}×${ranked.find(([fam]) => fam === f)?.[1] ?? ""}`);
  return `HER CORE PALETTE (by closet share): ${core.join(", ")}`;
}

// ── Color × category coverage — the "no navy bag" detector ──────────────────
// For each anchor category: which families she owns there, and which of her
// CORE families are absent. A core color missing from an anchor category is a
// concrete, high-confidence gap ("you live in navy and burgundy but own no
// navy bag") — exactly the class of finding the old taxonomy-only gap
// analysis could never see.
export const ANCHOR_CATS = ["Bags", "Shoes", "Outerwear", "Knits", "Tops", "Bottoms", "Dresses"];

export function colorCategoryCoverage(items) {
  const profile = closetColorProfile(items);
  const byCat = new Map(ANCHOR_CATS.map(c => [c, {}]));
  for (const it of (items || []).filter(coverageEligible)) {
    if (!byCat.has(it.category)) continue;
    const fam = effectiveColorFamily(it);
    if (!fam) continue;
    const counts = byCat.get(it.category);
    counts[fam] = (counts[fam] || 0) + 1;
  }
  return ANCHOR_CATS
    .filter(cat => (items || []).some(it => it.category === cat))
    .map(cat => {
      const owned = byCat.get(cat);
      const missingCore = profile.coreFamilies.filter(f => !owned[f]);
      return { category: cat, owned, missingCore, profile };
    });
}

export function describeColorCoverage(items) {
  const coverage = colorCategoryCoverage(items);
  if (coverage.length === 0) return "";
  const profile = closetColorProfile(items);
  const famLabel = (f) => {
    const shade = profile.dominantShade(f);
    return shade && shade.toLowerCase() !== f.toLowerCase() ? `${f.toLowerCase()} (her shade: ${shade.toLowerCase()})` : f.toLowerCase();
  };
  const lines = coverage.map(({ category, owned, missingCore }) => {
    const ownedStr = Object.entries(owned)
      .sort((a, b) => b[1] - a[1])
      .map(([f, n]) => `${f.toLowerCase()}×${n}`)
      .join(", ") || "none colored";
    const missStr = missingCore.length > 0
      ? ` — MISSING from her core palette: ${missingCore.map(famLabel).join(", ")}`
      : "";
    return `${category}: ${ownedStr}${missStr}`;
  });
  return `COLOR × CATEGORY COVERAGE (a core color absent from an anchor category is a real gap):\n${lines.join("\n")}`;
}

// ── Texture coverage ────────────────────────────────────────────────────────
// Detection reads material + name only (long pasted product copy is excluded
// from classifiers by the notes policy — same reasoning here).
function textureText(it) {
  return `${it.material || ""} ${it.name || ""}`;
}

export function textureInventory(items, { season } = {}) {
  const owned = {};
  for (const tex of TEXTURE_ROSTER) owned[tex.name] = 0;
  for (const it of (items || []).filter(coverageEligible)) {
    const text = textureText(it);
    for (const tex of TEXTURE_ROSTER) {
      if (tex.re.test(text)) owned[tex.name] += 1;
    }
  }
  const inSeason = (tex) => !season || tex.seasons.includes(season);
  const missing = TEXTURE_ROSTER.filter(t => owned[t.name] === 0 && inSeason(t)).map(t => t.name);
  const thin = TEXTURE_ROSTER.filter(t => owned[t.name] >= 1 && owned[t.name] <= 2 && inSeason(t)).map(t => t.name);
  return { owned, missing, thin };
}

export function describeTextureCoverage(items, season) {
  const { owned, missing, thin } = textureInventory(items, { season });
  const ownedStr = Object.entries(owned)
    .filter(([, n]) => n > 0)
    .sort((a, b) => b[1] - a[1])
    .map(([t, n]) => `${t}×${n}`)
    .join(", ");
  const parts = [`TEXTURE COVERAGE — owned: ${ownedStr || "none detected"}.`];
  if (missing.length > 0) parts.push(`Missing for ${season}: ${missing.join(", ")}.`);
  if (thin.length > 0) parts.push(`Thin (1-2 pieces): ${thin.join(", ")}.`);
  return parts.join(" ");
}

// ── Fashion-combo matching ──────────────────────────────────────────────────
export function matchesComboSide(item, side) {
  const fam = effectiveColorFamily(item);
  if (Array.isArray(side.family) ? !side.family.includes(fam) : fam !== side.family) return false;
  if (!side.shade) return true;
  return side.shade.test(item.color || "");
}

// Does a piece read as a pairing side she named in words ("Chocolate",
// "Chocolate Brown", "Burgundy")? Any side label the side's text contains is
// matched by matchesComboSide — the same shade vocabulary Home uses — so the
// stylist's LOOK FACTS see a Cacao skirt as the chocolate of "Burgundy +
// Chocolate" exactly as Home did. Null when no library label is in the text
// (the caller falls back to its word match).
const SIDE_BY_LABEL = (() => {
  const m = new Map();
  for (const c of FASHION_COMBOS) for (const s of [c.a, c.b]) if (!m.has(s.label.toLowerCase())) m.set(s.label.toLowerCase(), s);
  return [...m.entries()].sort((a, b) => b[0].length - a[0].length);
})();
export function matchesPairSideText(item, text) {
  const t = String(text || "").toLowerCase();
  const hit = SIDE_BY_LABEL.find(([label]) => new RegExp(`\\b${label}\\b`).test(t));
  return hit ? matchesComboSide(item, hit[1]) : null;
}

// A color story is a promise about how she can DRESS — so its supporting
// pieces must be styleable daily garments or real accessories, never
// activewear/lounge/swim (green leggings + a sports bra are not a "Forest"
// story — owner screenshot, 2026-08-20) and never occasionwear (a gown's
// color doesn't make a Tuesday pairing). Shoes/bags/belts/accessories stay
// eligible: a navy bag legitimately carries a navy story.
function comboEligible(item) {
  if (!coverageEligible(item) || item.category === "Occasionwear") return false;
  return !isComfortCoded(item);
}

// `aElsewhere` / `bElsewhere` count the pieces that match a side but cannot
// carry a story (lounge, gym, a comfort-coded piece): "zero charcoal" to a
// woman with three charcoal sweatpants is a lie by omission — the unlock
// line names them.
export function comboOwnership(items, combo) {
  const all = items || [];
  const eligible = all.filter(comboEligible);
  const a = eligible.filter(it => matchesComboSide(it, combo.a));
  const b = eligible.filter(it => matchesComboSide(it, combo.b));
  const aElsewhere = all.filter(it => !comboEligible(it) && matchesComboSide(it, combo.a)).length;
  const bElsewhere = all.filter(it => !comboEligible(it) && matchesComboSide(it, combo.b)).length;
  return { a, b, aElsewhere, bElsewhere, owned: a.length > 0 && b.length > 0 };
}

const comboLabel = (combo) => `${combo.a.label} + ${combo.b.label}`;

// True when a user-entered pair string ("Chocolate Brown + Cool Red") covers
// both sides of a combo, in either order.
function textCoversCombo(text, combo) {
  const sides = String(text).toLowerCase().split("+").map(s => s.trim()).filter(Boolean);
  if (sides.length < 2) return false;
  const hits = (label) => sides.some(s => s.includes(label.toLowerCase()) || label.toLowerCase().includes(s));
  return hits(combo.a.label) && hits(combo.b.label);
}

/**
 * The pairing a Style Me request names ("Color-block Burgundy + Chocolate —
 * build the look around that pairing", Home's Color Stories tap), and which
 * pieces of a pool read as each side — by the same matcher Home used to offer
 * it, so a Cacao blazer counts as Chocolate here exactly as it did there. The
 * free-text matcher reads her words literally and matched nothing for a
 * pairing; this hands the stylist the answer instead of leaving the colour
 * read to the model's guess at "Cacao". Null when the text names no pairing.
 * Returns { label, a: { label, items }, b: { label, items } }.
 */
export function pairingInRequest(text, pool) {
  const combo = pairInText(text);
  if (!combo) return null;
  const eligible = (pool || []).filter(comboEligible);
  return {
    label: comboLabel(combo),
    a: { label: combo.a.label, items: eligible.filter(it => matchesComboSide(it, combo.a)) },
    b: { label: combo.b.label, items: eligible.filter(it => matchesComboSide(it, combo.b)) },
  };
}

// The two sides of a colour pairing a request names, or null. A library
// pairing first (its shade vocabulary is the sharpest read); otherwise any
// two colours she typed either side of a "+" — "Black + Brown" is no library
// pairing (Black + Espresso is), and until 2026-12-08 it read as no pairing
// at all, so the piece matcher took the colour words as a description of
// garments and offered her five pieces (owner: "I have a lot of black and a
// lot of brown pieces"). A side is a library label, else a family name (every
// brown, from espresso to cognac), else a family's shade name.
const FAMILY_WORDS = (() => {
  const words = [];
  for (const f of COLOR_FAMILIES) {
    words.push([f.name.toLowerCase(), { family: f.name, label: f.name }]);
    for (const sh of f.shades || []) {
      if (sh.name.toLowerCase() === f.name.toLowerCase()) continue;
      words.push([sh.name.toLowerCase(), { family: f.name, label: sh.name }]);
    }
  }
  return words.sort((a, b) => b[0].length - a[0].length);
})();
// Colour words are letters and spaces only, so the word needs no escaping.
const wordIn = (word, t) => new RegExp(`(^|[^a-z])${word}([^a-z]|$)`).test(t);
function sideInText(text) {
  const t = String(text || "").toLowerCase();
  const label = SIDE_BY_LABEL.find(([l]) => wordIn(l, t));
  if (label) return label[1];
  const fam = FAMILY_WORDS.find(([w]) => wordIn(w, t));
  return fam ? fam[1] : null;
}
// A half of a "+" request is a COLOUR only when nothing but colour words and
// pairing filler is left in it. "my navy blazer + white jeans" names two
// pieces, and reading it as Navy + White dropped both from the request
// (review, 2026-12-08); Home's "Color-block Black + Brown" is colour only.
const PAIR_FILLER_RE = /\b(?:colou?r[\s-]*block(?:ing|ed)?|colou?rs?|pair(?:ing|ed|s)?|palette|story|stories|tones?|tonal|shades?|with|and|or|in|my|the|a|an|of|please|dark|light|deep|pale|soft|bright|rich|warm|cool|icy|muted)\b/gi;
const ALL_COLOUR_WORDS = () => [...SIDE_BY_LABEL.map(([w]) => w), ...FAMILY_WORDS.map(([w]) => w)].sort((a, b) => b.length - a.length);
function colourOnly(half) {
  let t = String(half || "").toLowerCase().replace(PAIR_FILLER_RE, " ");
  for (const w of ALL_COLOUR_WORDS()) if (wordIn(w, t)) t = t.split(w).join(" ");
  return !/[a-z]/.test(t);
}
// The pairing is the words AROUND the "+": the left half from its last clause
// break, the right half up to its first (a dash, a comma, "with my…", "for…").
// "Black + Brown — build the look around that pairing" is Black + Brown.
const CLAUSE_BREAK_RE = /[,.;:!?()"“”—–]| - |\b(?:with|for|to|at|on|into|using)\b/i;
function pairHalves(text) {
  const parts = String(text).split("+");
  if (parts.length !== 2) return null;
  const leftBreaks = parts[0].split(/[,.;:!?()"“”—–]| - /);
  const left = leftBreaks[leftBreaks.length - 1];
  const right = parts[1].split(CLAUSE_BREAK_RE)[0];
  return [left, right];
}
export function pairInText(text) {
  if (!text || !String(text).includes("+")) return null;
  const sides = pairHalves(text);
  if (!sides || !sides.every(colourOnly)) return null;
  const combo = FASHION_COMBOS.find(c => textCoversCombo(sides.join(" + "), c));
  if (combo) return combo;
  const a = sideInText(sides[0]);
  const b = sideInText(sides[1]);
  if (!a || !b || a.label === b.label) return null;
  return { a, b };
}

/**
 * In-fashion pairs her closet can make TODAY — both sides owned, in the
 * current OR upcoming season (late August should already whisper fall), not
 * already on her manual list. Ranked by closet depth with a strong bonus for
 * pairs carrying real color — an all-neutral story (Black + White) never
 * outranks a chromatic one (owner: "color stories are lame").
 * Returns [{ label, sides, note, aItems, bItems }].
 */
// Exported for features/stylist/standard.js, whose colour-story read counts
// non-neutral families with the SAME definition of "neutral" the pair ranking
// uses — a second list would be a second opinion on what a neutral is.
export const NEUTRAL_PAIR_FAMILIES = new Set(["Black", "Gray", "Brown", "Neutrals", "White"]);

// How much colour a side carries for the ranking: a true colour 1, brown ½
// (a warm neutral that still tells a story — Burgundy + Chocolate is one of
// her own pairings, and scoring brown as black buried every brown pairing
// under the cap, 2026-10-20), the other neutrals 0.
function sideColour(side) {
  const fams = Array.isArray(side.family) ? side.family : [side.family];
  if (fams.every(f => NEUTRAL_PAIR_FAMILIES.has(f))) return fams.includes("Brown") ? 0.5 : 0;
  return 1;
}

// `max` defaults to every owned pairing; a caller that has room for fewer
// passes one (the Style Me prompt takes 3).
export function autoColorPairs(items, { date = new Date(), exclude = [], max = Infinity } = {}) {
  const season = seasonForDate(date);
  const upcoming = nextSeason(season);
  const score = (x) =>
    (sideColour(x.combo.a) + sideColour(x.combo.b)) * 100 + Math.min(x.a.length, x.b.length);
  return FASHION_COMBOS
    .filter(c => c.seasons.includes(season) || c.seasons.includes(upcoming))
    .filter(c => !(exclude || []).some(text => textCoversCombo(text, c)))
    .map(c => ({ combo: c, ...comboOwnership(items, c) }))
    .filter(x => x.owned)
    .sort((x, y) => score(y) - score(x))
    .slice(0, max)
    .map(x => ({
      label: comboLabel(x.combo),
      sides: [x.combo.a.label, x.combo.b.label],
      note: x.combo.note,
      aItems: x.a,
      bItems: x.b,
    }));
}

// Hex for a combo-side label ("Burgundy", "Sky Blue") — EXACT name first,
// then longest-substring fallback. Shades override same-named families in
// the map: the old longest-substring-only lookup matched "Sky Blue" against
// the FAMILY "Blue" (whose anchor hex is navy) before the shade "Sky", so
// the Sky Blue swatch rendered navy (owner, 2026-08-20: "this isn't sky
// blue!"). Multi-word side labels get explicit entries. Local to this module
// so UI callers don't import the AI chunk's colorHex.
const LABEL_HEX_EXACT = (() => {
  const map = new Map();
  for (const fam of COLOR_FAMILIES) map.set(fam.name.toLowerCase(), fam.hex);
  for (const fam of COLOR_FAMILIES) for (const sh of fam.shades) map.set(sh.name.toLowerCase(), sh.hex); // shades win over same-named families
  map.set("sky blue", "#7CB0DC");
  map.set("cherry red", "#B71C1C");
  map.set("slate gray", "#5E6770");
  map.set("olive", "#6B7248");
  return map;
})();
const LABEL_HEX_KEYS = [...LABEL_HEX_EXACT.keys()].sort((a, b) => b.length - a.length);

export function hexForColorLabel(label) {
  if (!label) return "#C8BFB4";
  const lower = String(label).toLowerCase().trim();
  if (LABEL_HEX_EXACT.has(lower)) return LABEL_HEX_EXACT.get(lower);
  const hit = LABEL_HEX_KEYS.find(k => lower.includes(k));
  return hit ? LABEL_HEX_EXACT.get(hit) : "#C8BFB4";
}

/**
 * Pairs ONE PURCHASE away: in-season combos where one side is well-owned
 * (2+ pieces) and the other absent. Shopping-gap gold — "a chocolate bag
 * would unlock Cobalt + Chocolate against your 6 cobalt pieces".
 * Returns [{ label, note, haveLabel, haveCount, needLabel }].
 */
export function pairUnlocks(items, { date = new Date(), max = 4 } = {}) {
  const season = seasonForDate(date);
  const upcoming = nextSeason(season);
  return FASHION_COMBOS
    .filter(c => c.seasons.includes(season) || c.seasons.includes(upcoming))
    .map(c => ({ combo: c, ...comboOwnership(items, c) }))
    .filter(x => !x.owned && (x.a.length >= 2) !== (x.b.length >= 2)) // exactly one strong side
    .filter(x => (x.a.length >= 2 ? x.b.length : x.a.length) === 0)   // the other truly absent
    .sort((x, y) => Math.max(y.a.length, y.b.length) - Math.max(x.a.length, x.b.length))
    .slice(0, max)
    .map(x => {
      const aStrong = x.a.length >= 2;
      return {
        label: comboLabel(x.combo),
        note: x.combo.note,
        haveLabel: aStrong ? x.combo.a.label : x.combo.b.label,
        haveCount: aStrong ? x.a.length : x.b.length,
        needLabel: aStrong ? x.combo.b.label : x.combo.a.label,
        // Pieces in the needed colour that live in lounge / gym / comfort —
        // owned, but not what the pairing is about.
        needElsewhere: aStrong ? x.bElsewhere : x.aElsewhere,
      };
    });
}

// "nothing in charcoal you'd style (3 lounge pieces aside)" — the same
// sentence on the panel and in the prompt, so she and the stylist read one
// number.
export function unlockNeedPhrase(u) {
  const need = u.needLabel.toLowerCase();
  return u.needElsewhere > 0
    ? `nothing in ${need} you'd style (${u.needElsewhere} gym, lounge or comfort piece${u.needElsewhere === 1 ? "" : "s"} aside)`
    : `nothing in ${need}`;
}

export function describePairUnlocks(items, date = new Date()) {
  const unlocks = pairUnlocks(items, { date, max: 6 });
  if (unlocks.length === 0) return "";
  const lines = unlocks.map(u =>
    `${u.label}: she owns ${u.haveCount} ${u.haveLabel.toLowerCase()} pieces but ${unlockNeedPhrase(u)} — one ${u.needLabel.toLowerCase()} piece unlocks the pairing (${u.note})`
  );
  return `IN-FASHION PAIRINGS ONE PURCHASE AWAY:\n${lines.join("\n")}`;
}

// ── Deterministic daily rotation ────────────────────────────────────────────
// Same list + same day → same order; the order reshuffles every day. Keeps
// the Home "resting" list from showing the identical 12 pieces for weeks.
function hash32(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h;
}

export function rotateDaily(list, seedIso, keyOf = (x) => String(x?.id ?? x)) {
  return [...(list || [])]
    .map(x => ({ x, h: hash32(`${seedIso}|${keyOf(x)}`) }))
    .sort((a, b) => a.h - b.h)
    .map(({ x }) => x);
}
