// ── ITEM HELPERS ─────────────────────────────────────────────────────────────
// Shared garment classifiers + item utilities: slotForItem (the slot
// vocabulary), boot/hosiery/complete-set predicates, statement-piece detector,
// weather filter, color-filter predicate, sort comparators, sleeve classifier,
// taxonomy migration, and the server-wins mergeItems.

import { BAG_SUBCATEGORIES, BAG_NAME_RE, ATHLEISURE_SUBCATEGORY_ALIASES, weatherMatches, CATEGORY_ORDER, TAXONOMY, getSubcatL2, getL3Options, patternLabel } from "../constants/taxonomy.js";
import {
  COLOR_SORT_ORDER, SLEEVE_SORT, LENGTH_SORT, WEIGHT_SORT,
  COLOR_FAMILY_RANGES, familyForColorString, effectiveColorFamily,
} from "../constants/color.js";

// ── NOTES POLICY ────────────────────────────────────────────────────────────
// Notes come in two very different registers and the pipeline must tell them
// apart (owner data, 2026-08-11: 58 items carry 400-1300-char pasted product
// copy; the closet average is ~160 chars of curated tags):
//   · SHORT notes (≤ CURATED_NOTES_MAX) are her own curated tags ("good for
//     athleisure", "long sleeve", "sequin trim") — the strongest signal the
//     classifiers have. They keep full regex power.
//   · LONG notes are product copy. Copy talks about OTHER garments ("pairs
//     beautifully with shorts or sandals") and marketing textures ("metallic
//     hardware", "lace-up detail"), so keyword classifiers reading it produce
//     false positives: a silk cami hard-failed in Cold as "too light" because
//     its copy said "shorts", a tote flagged the same way via "sandal", wide-
//     leg trousers flagged as statement pieces via "metallic hardware".
// classifierNotes() is what every keyword CLASSIFIER must read: curated notes
// verbatim, empty string for product copy (structured fields — name,
// subcategory, material, season_weight, pattern — still classify the item).
// Display surfaces, closet search, and the free-form swap-sheet search keep
// reading full notes: matching copy is what a *search* should do.
// stylistNotes() below is the PROMPT-side counterpart: a bounded digest so
// long copy doesn't ride the uncached prompt body at full length.
//
// stylist_line (2026-08-20, migration 0018) is the designed end state from
// the descriptions plan: a curated ≤200-char line stored NEXT TO the full
// copy. Prompts read the line alone when present (promptNotes() below is the
// one helper prompt call sites should use); classifiers read the line PLUS
// her short notes, so a keyword she typed keeps firing after a line lands.
// The app writes the line for every piece that has none — Style Profile →
// AI Readiness, features/profile/stylistLines.js (2026-09-10).
export const CURATED_NOTES_MAX = 200;
// Prompt legend for READING notes, shared by every AI surface that shows the
// model raw or digested notes (evaluateLook, builder chat, trip-day looks;
// Style Me's static preamble teaches the long-form version of the same rule).
// Why it exists (owner report 2026-08-15): her tags use negation — "NOT FOR
// WORK", "NOT good for work" — and a model doing phrase-level constraint
// matching latches onto the embedded "for work" and inverts her meaning (the
// evaluator told her a mule noted "for casual or vacation — NOT FOR WORK" was
// not-for-casual). Negation must be resolved before any "for X" reading.
export const NOTES_NEGATION_LEGEND =
  'Read her notes exactly as written: "for X" / "X only" says where a piece belongs; "NOT for X" / "never for X" / "no X" ONLY excludes it from X and implies nothing about anywhere else. E.g. "for casual or vacation — NOT FOR WORK" = great for casual/vacation, excluded from work. Never invert a negation.';
// A classifier reads the line AND her short notes when both exist: the line
// is the app's write-up, the notes are her words, and a keyword she typed
// ("NOT FOR WORK") must keep firing after a line lands beside it. Long copy
// is still excluded (the line speaks for it).
//
// Since 2026-09-18 the stylist line is the ONE text field she edits (the
// Notes box left the Edit screen; the column stays as an archive of what she
// wrote before). notesBeyondLine() is the single reader for "what do her
// notes still say that the line does not": the Edit screen shows her exactly
// that text and offers to move it into the line, and this classifier reads
// the same text — so nothing the app reads is invisible to her, and a note
// she folded into the line is never counted twice.
const normText = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
export function notesBeyondLine(item) {
  const notes = item && item.notes ? String(item.notes).trim() : "";
  if (!notes || notes.length > CURATED_NOTES_MAX) return "";
  const line = item && item.stylist_line ? String(item.stylist_line) : "";
  if (line && normText(line).includes(normText(notes))) return "";
  return notes;
}
export function classifierNotes(item) {
  const line = item && item.stylist_line ? String(item.stylist_line).trim().slice(0, CURATED_NOTES_MAX) : "";
  const extra = notesBeyondLine(item);
  if (line && extra) return `${line} ${extra}`;
  return line || extra;
}

// The one line a DISPLAY surface shows for a piece (closet card, detail
// sheet, Visual AI): her stylist line, or — for a piece that has none yet —
// her notes. Prompts use promptNotes() (bounded); this is for her eyes.
export function pieceLine(item) {
  const line = item && item.stylist_line ? String(item.stylist_line).trim() : "";
  return line || (item && item.notes ? String(item.notes).trim() : "");
}

// ── SWIM PIECE KIND ─────────────────────────────────────────────────────────
// Is this swim row a complete suit or half of one? Her real swim rows are all
// subcategory "Swimsuits" with no set_id, so the NAME is the only signal
// separating "Rocky Bikini Bottom" from "Full coverage one-piece".
//
// Order matters: the one-piece test runs first so "Full Coverage One-Piece"
// never falls into the top/bottom buckets, while "Eliza Full Coverage Bottom"
// (no "one-piece" in the name) still classifies as a bottom. A row named just
// "Swimsuit" gives no signal and defaults to one-piece — complete on its own.
//
// Shared because two very different consumers need the same answer and had
// drifted: tripPacker composes complete suits with it, and EditorialCollage
// needs it to lay a two-piece out as top + bottom rather than stacking both
// into one role and dropping the second.
export function swimPieceKind(item) {
  const name = item?.name || "";
  if (/one.?piece|maillot/i.test(name)) return "one-piece";
  if (/\btop\b/i.test(name)) return "top";
  if (/\bbottoms?\b|\bbrief\b/i.test(name)) return "bottom";
  return "one-piece";
}

// ── COMFORT / ACTIVEWEAR CODING ─────────────────────────────────────────────
// Detects pieces that are athleisure/lounge in SPIRIT even when they're filed
// under real-garment categories (her FP Movement sets live under Sets/Tops,
// PopFlex skirts under Bottoms). Category gates alone kept letting leggings
// and sports bras into "restyle this" surfaces and color-story exemplars
// (owner, 2026-08-20 ×2). Signals: activewear brand, comfort-coded name, or
// her own formality tag ≤2.
const COMFORT_BRAND_RE = /fp movement|free people movement|popflex|beyond yoga|alo yoga|lululemon|l\*space/i;
const COMFORT_NAME_RE = /\b(hoodie|sweatshirt|jogger|legging|skort|sports?\s*bra|zip[- ]?up|athletic|swim|bikini|cover[- ]?up|lounge|pajama|sleep|cozy)\b/i;
// Her filed formality as a number, or null when she has not filed one. THE
// reader for the column: `Number(null)` is 0, and a bare Number() read made
// every unfiled piece "f0" — a lounge piece. That hid every trouser, blouse
// and cardigan with no formality from Back in Rotation, the recap's swaps and
// challenge, and the colour stories, which is why the resting list was
// "mostly shorts" (the shorts were filed f3; the trousers were not) — owner,
// 2026-10-04.
// The scale she files on, as the Edit screen offers it: her words for each
// step, the names a prompt reads, and the bands every room reaches for all
// live in constants/formality.js.
// ── Rooms, in her own words ──────────────────────────────────────────────────
// Her stylist line lists the ROOMS a piece goes to ("work, dinners,
// semiformal"; "work or evening"). ROOM_WORDS is the one vocabulary for
// reading a room off that line, positive and negative alike:
//   · noteNamesOccasion — "work" names Work; the room's keyword ban yields
//     to it (below), because a line that lists this room AND another is a
//     cross-room piece she wears here, not an evening-only piece that
//     happens to mention work.
//   · noteVetoesOccasion — "not for work" / "non-work" / "not regular
//     dinners" keeps the piece OUT of that room outright.
// One map, so a room she can name is exactly a room she can veto. (The
// comfort rooms' broader OCCASION_NOTE_HINTS stay a RESCUE — noteSaysOccasion
// — not a room name: "everyday" on a blazer vouches it past the dressiness
// gate, it does not make "structured" a Lounge word.)
export const ROOM_WORDS = {
  Work: "work|office|boardroom",
  "Work Dinner": "work|office|boardroom",
  Casual: "casual|weekend|everyday|brunch|errands?",
  Dinner: "dinner|date.?night|drinks|evening|night.?out",
  Occasion: "occasion|event|wedding|gala|cocktail|black.?tie",
  Lounge: "loung(?:e|ing)|home",
  Active: "gym|active|work.?out|training",
  "Travel Day": "travel|airport|flight",
  Vacation: "vacation|resort|beach",
};
const roomWordsRe = {};
const roomVetoRe = {};
// True when her own line or the name says this piece goes to this room.
// "Any occasion", "all occasions", "any season or occasion", "any event" say
// the piece goes ANYWHERE, not to the Occasion room: read as a room word, they
// sent a chunky sweater and a denim shirt into Occasion and would have filed
// them cocktail (2026-12-08). Struck before any room is read.
// "any occasion", "all weather and occasions", "any season or occasion" mean
// anywhere — but the words between may themselves be a room: "great for all
// work events" names Work (review, 2026-12-08: a 24-letter gap ate the room).
// So the phrase is struck only when nothing between "all" and "occasions" is
// a room word.
const ANY_ROOM_RE = /\b(?:any|all|every)\b([a-z\s]{0,24}?)\b(?:occasion|event)s?\b/gi;
let anyRoomWordRe = null;
const stripAnyRoom = (text) => text.replace(ANY_ROOM_RE, (m, between) => {
  anyRoomWordRe ||= new RegExp(`\\b(?:${Object.values(ROOM_WORDS).join("|")})s?\\b`, "i");
  return anyRoomWordRe.test(between) ? m.replace(/\b(?:occasion|event)s?\b/i, " ") : " ";
});
export function noteNamesOccasion(item, occasion) {
  const words = ROOM_WORDS[occasion];
  if (!words) return false;
  const rx = roomWordsRe[occasion] ||= new RegExp(`\\b(?:${words})s?\\b`, "i");
  return rx.test(stripAnyRoom((item.name || "") + " " + classifierNotes(item)));
}

// ── Negative occasion notes ("NOT FOR WORK") ─────────────────────────────────
// The mirror image of noteNamesOccasion: her own note can veto a piece OUT of
// an occasion outright (owner report 2026-08-19: a shoe whose note read
// "NOT FOR WORK" was styled into a Work look — the note reached the prompt
// as context but nothing enforced it). Recognized shapes: "not for work",
// "no work", "never for work", "non-work", "not regular dinners" (any casing;
// a preposition or one qualifying word between is optional). Per the owner,
// "work" covers BOTH Work and Work Dinner. Curated notes only (NOTES POLICY)
// — product copy can't veto. Only literally NAMING the piece in the request
// box overrides: that's a per-tap instruction outranking a standing note.
export function noteVetoesOccasion(item, occasion) {
  const words = ROOM_WORDS[occasion];
  if (!words) return false;
  const rx = roomVetoRe[occasion] ||= new RegExp(
    `\\b(?:not?|never|non)(?:[-\\s]+(?:for|at|to|in|on|regular|the|a|your|my))*[-\\s]+(?:${words})s?\\b`, "i");
  return rx.test((item.name || "") + " " + classifierNotes(item));
}

// Her line puts this piece in this room: it names the room and does not veto
// it ("not for casual" names the word, and means the opposite). The one
// question every formality reader asks before letting the number speak — a
// piece is filed at ONE step, and her line is where a cross-room piece says
// it crosses (owner, 2026-10-10: "what do I do when something is good for
// work and elevated casual?"). Read by the Casual ordering (readsAsOffice),
// the stylist's LOOK FACTS band notes, and the trip packer's distance.
export function lineWearsTo(item, occasion) {
  if (!item || !occasion) return false;
  // The packer passes a trip day's label as typed ("work", "Work dinner");
  // the room vocabulary is keyed by the app's names.
  const room = ROOM_WORDS[occasion] ? occasion
    : Object.keys(ROOM_WORDS).find(k => k.toLowerCase() === String(occasion).trim().toLowerCase());
  return !!room && noteNamesOccasion(item, room) && !noteVetoesOccasion(item, room);
}

// ── The office, out of the off-duty rooms ────────────────────────────────────
// Casual and Dinner kept coming back as Work looks — trousers, blazers, pieces
// she filed "work" (owner, 2026-10-31: "It keeps giving work outfits for both
// — trousers etc and items that are labeled for work in formality"). The
// 2026-10-01 answer was an ORDERING (office pieces trailed the Casual
// inventory); a month on she was still seeing the office uniform, because the
// model still saw every trouser and blazer and the default briefs still
// handed it "bold trouser" and "blazer hero". So the read below now decides
// what reaches the inventory at all (closet-sampler step 3c), with
// the yields every pool gate here has: a piece she NAMED this tap, an active
// Only / Include toggle, and a floor so the room can never run dry.
//
// What reads as the office, from what she gave:
//   · her line names this room ("work or elevated casual", "work, dinners")
//     → never; she wears it here, whatever its number (2026-10-10);
//   · Casual: a blazer, a garment she filed f5+ (her scale: 5 "work", 6
//     "dressier work, a work dinner" — neither says casual), or a trouser by name.
//     Coats and jackets keep their seat: a leather jacket or a peacoat is the
//     Casual third piece, not tailoring.
//   · Dinner: a garment she filed f5 — "work" on her scale, and the only step
//     that doesn't say dinner. f6 is hers for dinner; a silk or lace trouser
//     is a dinner piece, so a trouser by name is not read here.
// Every surface that builds a Casual or Dinner look reads it (owner, 2026-11-01:
// "Are you thinking big picture?"): the sampler drops the pieces with a
// floor, the trip packer scores them down (OFFICE_PENALTY), and the trip
// screen's AI day look leaves them out of its inventory. A pin or a named
// piece wins everywhere.
const TROUSER_RE = /\b(trousers?|slacks|suit pants?|dress pants?)\b/i;
export const OFFICE_GATED_ROOMS = new Set(["Casual", "Dinner"]);
export function readsAsOffice(item, occasion) {
  if (!OFFICE_GATED_ROOMS.has(occasion)) return false;
  if (lineWearsTo(item, occasion)) return false;
  const slot = slotForItem(item);
  const f = formalityOf(item);
  if (occasion === "Dinner") {
    return f === 5 && slot !== "shoes" && slot !== "bag" && slot !== "accessory" && slot !== "outerwear";
  }
  if (isBlazerItem(item)) return true;
  if (slot === "outerwear" || slot === "shoes" || slot === "bag" || slot === "accessory") return false;
  if (f != null && f >= 5) return true;
  return slot === "bottom" && TROUSER_RE.test(`${item.name || ""} ${item.subcategory || ""}`);
}

// ── The workhorse at Dinner ──────────────────────────────────────────────────
// Most of her blouses and ponte pieces carry "work, dinners" in their line, so
// readsAsOffice (rightly) lets them into Dinner — she wears them there. But
// they outnumber her evening pieces several to one, and a Dinner inventory led
// by forty work-and-dinner pieces came back as the office (owner, 2026-11-07:
// "lots of work looks for a nice dinner … not chic at all"). A garment whose
// line names Work and that carries no evening texture is a SUPPORTING piece at
// Dinner: it stays in every pool, trails its bucket in Style Me (one band,
// behind the office's two), scores a little lower in the packer, and the
// Dinner brief pairs at most one of them with something evening in itself.
// A preference held by order and score, never by removal.
export const EVENING_TEXTURE_RE = /\b(silk|satin|charmeuse|lace|leather|suede|velvet|sequins?|mesh|sheer|metallic|lam[eé]|organza|chiffon|georgette|slip|cocktail|date.?night|drinks)\b/i;
export function workhorseAtDinner(item, occasion) {
  if (occasion !== "Dinner" || !item) return false;
  const slot = slotForItem(item);
  if (slot !== "top" && slot !== "bottom" && slot !== "dress") return false;
  if (!lineWearsTo(item, "Work")) return false;
  const text = `${item.name || ""} ${classifierNotes(item)} ${item.material || ""} ${item.subcategory || ""}`;
  return !EVENING_TEXTURE_RE.test(text);
}

// A value someone proposes for the column — the photo read, the Add Items
// select, the closet's bulk filer — is kept only if it is an integer on the
// scale. 0 and 9 have no band; a string is not a filing.
export function onFormalityScale(v) {
  return Number.isInteger(v) && v >= 1 && v <= 8 ? v : null;
}

// Her words for each step live in constants/formality.js (2026-11-23).
export { FORMALITY_SCALE } from "../constants/formality.js";
// The number she FILED, or null. Read only where the column itself is the
// subject: the Edit and Add Items selects, the Select bar's "Select unfiled",
// the audit's "no formality" flag, the bulk filer's undo. Everything that
// styles reads formalityOf.
export function formalityFiled(item) {
  const raw = item?.formality;
  if (raw === null || raw === undefined || raw === "") return null;
  const f = Number(raw);
  return Number.isFinite(f) ? f : null;
}

// ── Formality from her own words, while a piece is unfiled ──────────────────
// Owner, 2026-12-08: "It will take me some time to edit every wardrobe piece
// for formality. Can the app read what's in style notes for now?" Her filing
// convention is the dressier step, with every room she wears it to named in
// the line (2026-10-10), so the line's dressiest room stands in for the
// number: work 5, dinner 4, casual / travel / vacation 3, lounge 2, active
// 1, a cocktail or formal occasion 7, black tie 8. A comfort or occasion
// CATEGORY she filed it under says it outright (Athleisure 1, Loungewear 2,
// Occasionwear 7). A line that names no room leaves it unknown — never a
// guess from fibre or silhouette. A filed number always wins, and her edit
// replaces this the moment she files one. Read by formalityOf; the Edit
// screen shows her what it read (`why`).
const ROOM_STEP = { Active: 1, Lounge: 2, "Travel Day": 3, Casual: 3, Vacation: 3, Dinner: 4, Work: 5, Occasion: 7 };
const CATEGORY_STEP = { Athleisure: 1, Loungewear: 2, Occasionwear: 7 };
const BLACK_TIE_RE = /\bblack.?tie\b/i;
const derivedCache = new WeakMap();
export function formalityFromLine(item) {
  if (!item || typeof item !== "object") return null;
  if (derivedCache.has(item)) return derivedCache.get(item);
  let out = null;
  const blackTie = BLACK_TIE_RE.test(classifierNotes(item));
  // Her line first — a room she names outranks a category's default
  // (CLAUDE.md: "A room her line names outranks the number"); the category
  // speaks only when the line names no room. Until the 2026-12-08 review the
  // order was reversed: an Occasionwear dress whose line said "dinner, date
  // night" read cocktail.
  const rooms = Object.keys(ROOM_STEP).filter(r => lineWearsTo(item, r));
  if (rooms.length) {
    const top = rooms.reduce((a, b) => (ROOM_STEP[b] > ROOM_STEP[a] ? b : a));
    const value = top === "Occasion" && blackTie ? 8 : ROOM_STEP[top];
    out = { value, why: `your line names ${rooms.map(r => r.toLowerCase()).join(", ")}` };
  } else if (CATEGORY_STEP[item.category] != null) {
    const v = item.category === "Occasionwear" && blackTie ? 8 : CATEGORY_STEP[item.category];
    out = { value: v, why: `filed under ${item.category}` };
  }
  derivedCache.set(item, out);
  return out;
}

// The formality every styling surface reads: what she filed, else what her
// line says (formalityFromLine), else unknown. null is unknown, never f0.
export function formalityOf(item) {
  const filed = formalityFiled(item);
  if (filed != null) return filed;
  return formalityFromLine(item)?.value ?? null;
}

export function isComfortCoded(item) {
  const f = formalityOf(item);
  if (f !== null && f <= 2) return true;
  const text = `${item?.brand || ""} ${item?.name || ""}`;
  return COMFORT_BRAND_RE.test(text) || COMFORT_NAME_RE.test(text);
}

// The notes text a PROMPT should carry for this item: her curated stylist
// line when present, otherwise the bounded stylistNotes digest of the notes.
export function promptNotes(item, { maxLen = PROMPT_NOTES_MAX } = {}) {
  const line = item && item.stylist_line ? String(item.stylist_line).trim() : "";
  if (line) return line.slice(0, maxLen);
  return stylistNotes(item?.notes, { maxLen });
}

// Prompt digest for long notes. Curated notes (and anything ≤ maxLen) pass
// through untouched. Product copy is condensed to the sentences a stylist
// actually uses — fabric, silhouette, fit, construction, styling advice — in
// original order, capped at maxLen. Copy with no such sentence (pure marketing
// fluff / care instructions / model-size lines) falls back to a word-boundary
// head trim, so an item never loses its notes entirely.
export const PROMPT_NOTES_MAX = 320;
const STYLIST_LINE_RE = new RegExp(
  "\\b(?:" + [
    // fabric / material
    "silk|satin|cotton|linen|wool|cashmere|ponte|crepe|jersey|knits?|knitted|denim|leather|suede",
    "chiffon|tweed|viscose|rayon|lyocell|tencel|modal|nylon|spandex|elastane|stretchy?|ribbed?",
    "eyelet|boucl[eé]|poplin|twill|gauze|velvet|sheer|lightweight|midweight|heavyweight",
    // silhouette / fit / construction
    "drapes?|draped|drapey|silhouette|fits?|fitted|relaxed|oversized|slouchy|cropped?",
    "high[- ]?rise|mid[- ]?rise|low[- ]?rise|high[- ]?waisted?|wide[- ]?leg|straight[- ]?leg|slim|a[- ]?line",
    "flowy|fluid|tailor(?:ed|ing)|structured|unstructured|unlined|hem(?:line)?|neckline",
    "v[- ]?neck|crew[- ]?neck|scoop|boat[- ]?neck|square[- ]?neck|collar(?:ed)?|waist(?:band|line)?",
    "inseam|sleeves?|sleeveless|strapless|halter|midi|maxi|mini",
    // styling advice
    "pairs?|layer(?:s|ed|ing)?|tuck(?:s|ed)?|dress(?:es)?\\s+(?:up|down)|day[- ]?to[- ]?night",
    "wears?\\s+(?:with|under|over)",
  ].join("|") + ")\\b", "i"
);
function wordTrim(s, maxLen) {
  if (s.length <= maxLen) return s;
  const cut = s.slice(0, maxLen - 1);
  const sp = cut.lastIndexOf(" ");
  return (sp > maxLen * 0.6 ? cut.slice(0, sp) : cut).replace(/[\s,;:]+$/, "") + "…";
}
export function stylistNotes(notes, { maxLen = PROMPT_NOTES_MAX } = {}) {
  const text = (notes ? String(notes) : "").trim();
  if (text.length <= maxLen) return text;
  // Sentence-ish units: split on bullets/newlines/pipes first, then on
  // sentence enders (kept attached). No lookbehind — old-Safari PWA safe.
  const units = text
    .split(/\s*[\n•|]+\s*/)
    .flatMap(chunk => chunk.match(/[^.!?;]+[.!?;]*/g) || [])
    .map(s => s.trim())
    .filter(Boolean);
  const picked = [];
  let len = 0;
  for (const u of units) {
    if (!STYLIST_LINE_RE.test(u)) continue;
    const add = u.length + (picked.length ? 1 : 0);
    if (len + add > maxLen) {
      if (!picked.length) picked.push(wordTrim(u, maxLen));
      break;
    }
    picked.push(u);
    len += add;
  }
  return picked.length ? picked.join(" ") : wordTrim(text, maxLen);
}

// ── SLEEVE CLASSIFICATION ───────────────────────────────────────────────────
export function getSleeveType(item) {
  // Sleeve signal: subcategory first, then the item NAME + curated notes (no
  // dropdown — she relies on her own words; "Ponte Short-Sleeve Top" carries
  // the signal in its name). Long product copy is excluded per the NOTES
  // POLICY above — "layer it over a tank" / "pairs with long sleeves" in
  // pasted copy was misclassifying sleeves, and both HC_SHOULDER and the hot-
  // weather top gate consume this. Returns "unknown" when nothing signals a
  // sleeve length, and "unknown" is NEVER weather-excluded — she layers, so
  // any sleeve works. Only a piece she has explicitly named/noted as
  // long-sleeve is treated as long (kept out of hot).
  // Keys are Tops + Athleisure subcategory names (Athleisure's Long/Short
  // Sleeves and Sports Bras are explicit sleeve declarations — sports bras are
  // sleeveless). Athleisure rows carry the plural names post-0023/normalizeItem.
  const SLEEVE_FROM_SUB = { "Tanks":"sleeveless", "T-Shirts":"short", "Polos":"short", "Short Sleeves":"short", "Long Sleeves":"long", "Sports Bras":"sleeveless" };
  if ((item.category === "Tops" || item.category === "Athleisure") && SLEEVE_FROM_SUB[item.subcategory]) return SLEEVE_FROM_SUB[item.subcategory];
  const text = ((item.name || "") + " " + classifierNotes(item)).toLowerCase();
  if (/\b(sleeveless|tank|strap|strappy|strapless|halter|tube)\b/.test(text)) return "sleeveless";
  if (/\b(short.?sleeve|cap.?sleeve)\b/.test(text)) return "short";
  if (/\b(3\/4|three.?quarter)\b/.test(text)) return "threeQuarter";
  if (/\blong.?sleeve\b/.test(text)) return "long";
  // Nothing in her words — read the photo. Visual AI (features/vision)
  // records what it SEES on the item as vision_data.sleeve; against her live
  // closet (2026-09-10) 27 tops carry no sleeve word at all, and her office
  // dress code turns on exactly this field. Her words still come first.
  const seen = String(item.vision_data?.sleeve || "").toLowerCase().trim();
  if (seen === "sleeveless") return "sleeveless";
  if (seen === "short") return "short";
  if (seen === "3/4" || seen === "three-quarter") return "threeQuarter";
  if (seen === "long") return "long";
  return "unknown";
}

// ── UNIFIED ITEM → SLOT CLASSIFIER ───────────────────────────────────────────
// Single source of truth for "which slot does this garment fill." Used by the
// sampler (rotation buckets + lower-half availability) and the manual builder
// (canvas slots). Previously each place had its own regex and they disagreed —
// e.g. Athleisure "Leggings"/"Skirts" fell through to "tops". Returns builder-
// vocabulary slots: top | bottom | dress | set | swim | outerwear | shoes | bag
// | accessory.
export function slotForItem(item) {
  const cat = item?.category;
  const sub = (item?.subcategory || "").toLowerCase();
  if (cat === "Shoes") return "shoes";
  if (cat === "Bags") return "bag";
  if (cat === "Belts" || cat === "Accessories") return "accessory";
  if (cat === "Outerwear") return "outerwear";
  if (cat === "Sets") return "set";
  if (cat === "Swim") return "swim";
  if (cat === "Dresses" || cat === "Occasionwear" || cat === "Jumpsuits") return "dress";
  if (cat === "Bottoms") return "bottom";
  if (cat === "Tops" || cat === "Knits") return "top";
  if (cat === "Athleisure" || cat === "Loungewear") {
    if (/dress|romper|jumpsuit/.test(sub)) return "dress";
    // Test TOP signals BEFORE the bottom regex — "Short Sleeves" contains
    // "short" and would otherwise classify a tee as a bottom (same ordering
    // fix as styling-validator's getGarmentRole and EditorialCollage).
    if (/sleeve|bra|crop|hoodie|sweatshirt|tank|top/.test(sub)) return "top";
    if (/legging|jogger|trouser|pant|short|skirt|skort|bottom/.test(sub)) return "bottom";
    return "top"; // tee/shirt/polo/zip…
  }
  return "accessory";
}

// ── COMPLETE-SET CLASSIFIER ──────────────────────────────────────────────────
// A "Sets" item is one of two very different things, and the styling engine has
// to tell them apart:
//   · a COMPLETE two-piece stored as ONE item (top + bottom together, e.g.
//     "Ponte Knit Set", "CozyChic Cardigan & Pants") — a full outfit base, like
//     a dress. Nothing else (no extra top, no extra bottom) belongs in the look.
//   · a HALF of a set (e.g. "Fast Break Zip-Up", "Go with the Flow Pant") — a
//     single garment that still needs its counterpart.
// Distinguished by name signal first (a whole-set name / "&" beats a half word),
// then falling back to the stored flags (no linked partner + explicitly
// non-separable = the user stored it as one indivisible piece).
export function isCompleteSetItem(item) {
  if (!item || item.category !== "Sets") return false;
  const name = (item.name || "").toLowerCase();
  if (/\bset\b/.test(name) || /&| and /.test(name)) return true;   // whole-set signal
  if (/\b(top|tank|tee|shirt|blouse|hoodie|sweatshirt|zip|bra|crop|cami|pant|pants|trouser|short|shorts|skirt|skort|legging|jogger|bottom)\b/.test(name)) return false; // half signal
  return !item.set_id && item.is_separable === false;             // stored as one indivisible piece
}

// ── SHOE-TYPE HELPERS ────────────────────────────────────────────────────────
// The wardrobe splits heels and boots across several L3 subcategories, so a
// bare `subcategory === "Heels"` / `=== "Boots"` test both under- and
// over-matches. These are the single source of truth for the "Heels Only" and
// "No Boots" exclusion filters — imported by BOTH the closet-sampler (which
// pre-filters the pool) and the styling-validator (which re-checks the result),
// so the two never disagree and waste a retry.
//   Heels live under: Heels (L2) + Block/Kitten/Stiletto (L3), plus
//   Pumps/Mules/Slingback/Wedges if they appear. Boots live under: Boots (L2)
//   + Ankle/Knee-High/Over-the-Knee (L3), plus anything whose name reads
//   boot/bootie.
export const HEEL_SUBS = new Set(["Heels", "Block", "Kitten", "Stiletto", "Pumps", "Mules", "Slingback", "Slingbacks", "Wedges"]);
const BOOT_SUBS = new Set(["Boots", "Ankle", "Knee-High", "Over-the-Knee"]);
export function isBootItem(item) {
  if (!item) return false;
  return BOOT_SUBS.has(item.subcategory) ||
    /\bboot(s|ie|ies)?\b/i.test(item.name || "");
}
// An ANKLE-height boot — a bootie — as opposed to a knee or over-the-knee
// boot: the one boot whose top meets a skirt or dress hem mid-leg. One
// reader for LOOK FACTS' hem note (standard.js readLook). Filed knee-high /
// over-the-knee, or named tall/knee, is not one; a boot filed under the bare
// L2 "Boots" is one unless its name or line says otherwise.
const TALL_BOOT_RE = /\b(tall|knee|over[- ]the[- ]knee|otk|thigh)\b/i;
export function isAnkleBootItem(item) {
  if (!isBootItem(item)) return false;
  if (item.subcategory === "Knee-High" || item.subcategory === "Over-the-Knee") return false;
  return !TALL_BOOT_RE.test(`${item.name || ""} ${item.stylist_line || ""}`);
}
// Blazer predicate shared by the Blazers filter chip and the validator's
// winter outerwear-layering rule (blazer under coat/jacket in Cool/Cold) —
// one definition so the chip and the layering pair test can't drift.
export function isBlazerItem(item) {
  if (!item || item.category !== "Outerwear") return false;
  return item.subcategory === "Blazers" || /\bblazers?\b/i.test(item.name || "");
}
// ── SANDAL FORM ─────────────────────────────────────────────────────────────
// "Is this shoe an open sandal-form?" — wherever it's FILED. Her closet stores
// heeled thongs and sandal-mules under Kitten/Block (heels shelves), so a
// literal `subcategory === "Sandals"` test misses them (owner screenshot
// 2026-08-19: a heeled thong sandal filed under Kitten reached a Work look
// straight past the Work sandal ban). Name AND curated notes count — her
// "Leather Mules" carry "thong sandal" only in the note. Bare "mule" is
// deliberately NOT a match: a closed-toe mule isn't an open shoe; hers match
// via their own thong/sandal wording. Shared by the Sandals filter chip, the
// occasion sandal-form ban (styling.js `banned.sandalForms`), and the
// cool/cold weather gates in filterByWeather + the closet-sampler.
export const SANDAL_FORM_RE = /\b(sandal|slide|thong)s?\b|\bflip[ -]?flops?\b/i;
export function isSandalFormItem(item) {
  if (!item || item.category !== "Shoes") return false;
  if (item.subcategory === "Sandals") return true;
  return SANDAL_FORM_RE.test((item.name || "") + " " + classifierNotes(item));
}
// ── HOSIERY ─────────────────────────────────────────────────────────────────
// Tights/stockings live under Accessories > Hosiery (L3: Sheer / Semi-Opaque /
// Opaque / Fishnet). Single source of truth for "is this a legwear layer" —
// used by the closet-sampler (weather gating + cool/cold boost), the
// styling-validator (statement / item-count exemptions), and filterByWeather
// below. Category-gated to Accessories so a fishnet top or "tight" fit note
// on a garment never matches.
const HOSIERY_SUBS = new Set(["Hosiery", "Sheer", "Semi-Opaque", "Opaque", "Fishnet"]);
export function isHosieryItem(item) {
  if (!item || item.category !== "Accessories") return false;
  if (HOSIERY_SUBS.has(item.subcategory)) return true;
  return /\b(hosiery|stockings?|tights|fishnets?)\b/i.test(
    (item.subcategory || "") + " " + (item.name || "")
  );
}

// ── THE SMALL LINE UNDER A PIECE ────────────────────────────────────────────
// Owner, 2026-12-07, on a picker full of stockings captioned "Sheer":
// "Rather than it saying 'sheer' or 'semi sheer' in the small text under the
// stockings, can you have it say the color and print? … throughout the app."
// Her hosiery names already carry the opacity ("Play Sheer stockings"), and
// eight pairs of the same name differ only by colour — so a pair's line is its
// colour and, when it has one, its print: "Burgundy", "Black · Floral",
// "Black · Fishnet". Every other piece keeps its subcategory. ONE reader:
// every caption calls pieceSubLabel (or pieceCaption where the category is
// not also shown), never `it.subcategory` directly.
export function pieceSubLabel(item) {
  if (!item) return "";
  if (!isHosieryItem(item)) return item.subcategory || "";
  const pat = String(item.pattern || "").toLowerCase().trim();
  const print = pat && pat !== "solid" ? patternLabel(pat)
    : item.subcategory === "Fishnet" ? "Fishnet" : "";
  const line = [String(item.color || "").trim(), print].filter(Boolean).join(" · ");
  return line || item.subcategory || "";
}
/** The caption alone: the sub-label, else the category. */
export function pieceCaption(item) {
  return pieceSubLabel(item) || item?.category || "";
}
/** "Accessories · Burgundy" — the category, then the sub-label when there is one. */
export function pieceKindLine(item, sep = " · ") {
  if (!item) return "";
  const sub = pieceSubLabel(item);
  return sub ? `${item.category || ""}${sep}${sub}` : (item.category || "");
}

// ── BARE-LEG LOWER HALF ─────────────────────────────────────────────────────
// Does this lower-half piece leave the leg bare (somewhere for hosiery to go)?
// The garment word wins over the fabric word: "Ultra Stretch Ponte Knit Pencil
// Skirt" is a skirt, and reading "ponte" first called it a trouser and flagged
// her brew tights under it on every chat turn (2026-10-20). Order: a skirt or
// shorts word → bare; a leg-covering word → covered; then the skirt-length
// subcategories (Mini / Midi / Maxi) → bare.
export function leavesLegBare(item) {
  if (!item) return false;
  const text = ((item.name || "") + " " + (item.subcategory || "")).toLowerCase();
  if (/\b(skirts?|skort|shorts?)\b/.test(text)) return true;
  if (/trouser|pant|jean|legging|culotte|chino|jogger/.test(text)) return false;
  return /\b(mini|midi|maxi)\b/.test(text);
}

// A piece with a HEM where a boot meets the leg: a dress, or a skirt. A skirt
// is not a category — it files under Bottoms > Skirts, or as its length
// (Mini / Midi / Maxi), or as Athleisure > Skirts — so a category test misses
// every one of hers (the 2026-11-02 bootie note shipped reading
// `category === "Skirts"` and fired on no skirt at all). Shorts are not a hem.
export function isSkirtOrDressItem(item) {
  if (!item) return false;
  const slot = slotForItem(item);
  if (slot === "dress") return true;
  if (slot !== "bottom" && item.category !== "Athleisure") return false;
  const text = `${item.name || ""} ${item.subcategory || ""}`.toLowerCase();
  if (/\b(shorts?|skort)\b/.test(text)) return false;
  return leavesLegBare(item);
}

// ── NO STOCKINGS UNDER A MAXI ───────────────────────────────────────────────
// Owner, 2026-12-27: "I never need stockings with maxi skirts or dresses. The
// cut-out skirt is the exception but I can add that on my own. This is a hard
// rule!" So no builder ever puts them there, cut-out skirt included; on a
// canvas she built, stockings under a cut-out maxi are her own choice.
//
// A maxi is one filed Maxi, or (sweater dresses, gowns, sets: filed by kind,
// not length) one whose name or line says so. Two of her Virgo sweater
// dresses are maxis only in the line; "Fringe gown" is a midi in its line.
export function isMaxiHem(item) {
  if (!item) return false;
  if (!isSkirtOrDressItem(item) && slotForItem(item) !== "set") return false;
  const sub = item.subcategory || "";
  if (sub === "Maxi") return true;
  if (sub === "Mini" || sub === "Midi") return false;
  const text = `${item.name || ""} ${sub} ${classifierNotes(item)}`;
  // A length that names something else ("under a full-length coat") is not
  // the hem, and a shorter length she wrote wins.
  const hem = text.replace(/\b(maxi|(floor|full)[- ]length)\s+(\w+\s+)?(coats?|jackets?|cardigans?|trousers?|pants?|sleeves?)\b/gi, " ");
  if (/\b(midi|mini|minidress|knee[- ]length|(above|below|at|past|to) the knees?)\b/i.test(hem)) return false;
  return /\bmaxi\b|\b(floor|full)[- ]length\b|\bgowns?\b/i.test(hem);
}
export function isCutOutHem(item) {
  return isMaxiHem(item) && /\bcut[- ]?outs?\b/i.test(`${item.name || ""} ${classifierNotes(item)}`);
}
/**
 * The look without stockings when it wears a maxi; the SAME array when there
 * is nothing to take out. Every builder runs it (Style Me, the packer, a trip
 * day, the trip pass). `namedIds` (a typed request): when she named BOTH the
 * maxi and the stockings, that is her adding them, and they stay. A trip pin
 * only says she is bringing the piece, so trips pass none.
 */
export function withoutMaxiStockings(items, namedIds = null) {
  const list = (items || []).filter(Boolean);
  const maxi = list.find(isMaxiHem);
  if (!maxi || !list.some(isHosieryItem)) return items;
  const named = (it) => !!namedIds?.has?.(it.id);
  const kept = list.filter(it => !isHosieryItem(it) || (named(it) && named(maxi)));
  return kept.length === list.length ? items : kept;
}

// ── STATEMENT-PIECE DETECTOR ────────────────────────────────────────────────
// Single source of truth for "is this a statement piece" — used by the
// LOOK FACTS (features/stylist/standard.js) and the trip packer's statement-stacking penalty; previously each kept a hand-synced
// copy. A statement = a non-solid PATTERN (floral, polka, plaid, animal,
// paisley, etc.) OR explicit heavy EMBELLISHMENT keywords (sequin, lace,
// brocade…). Texture cues (satin sheen, suede) DON'T count — they're accents,
// not statements, and counting them would block normal tonal layering.
//
// Earlier the validator used a "not solid" blacklist on the pattern field,
// which falsely flagged anything with a non-empty texture tag (e.g. a denim
// slingback whose pattern got auto-detected as "denim", or a leather bag
// tagged "leather"). Now it's a whitelist of pattern values that genuinely
// read as statement.
const STATEMENT_PATTERNS = new Set([
  "striped", "stripe", "stripes",
  "plaid", "tartan", "houndstooth", "gingham", "windowpane", "check", "checked", "chevron", "argyle",
  "floral", "botanical",
  "polka-dot", "polka dot", "polkadot", "polka.dot",
  "abstract", "abstract print", "graphic", "graphic print", "print",
  "animal", "leopard", "zebra", "snake", "cheetah", "tiger",
  "paisley",
  "lace",
  "tie-dye", "tie dye",
  "geometric",
  "camouflage", "camo",
]);

// `fringeCounts`: LOOK FACTS deliberately does NOT treat fringe as a
// statement (a texture accent), while the trip packer
// deliberately DOES (a fringe bag + argyle skirt on the same day was the
// user-flagged "yikes"). The option preserves both behaviors from one body.
export function isStatementPiece(item, { fringeCounts = false } = {}) {
  if (!item) return false;
  const pattern = (item.pattern || "").toLowerCase().trim();
  if (STATEMENT_PATTERNS.has(pattern)) return true;
  // Visual-AI read: when the closet has been enriched, the vision model reports
  // the actual pattern off the photo — this catches bold prints the user never
  // tagged (a floral or plaid saved with a blank pattern field), so the
  // one-statement rule stops two loud prints from landing in the same look.
  // ("solid"/"colourblock" aren't in STATEMENT_PATTERNS, so they never trip it.)
  const vpattern = (item.vision_data?.pattern || "").toLowerCase().trim();
  if (STATEMENT_PATTERNS.has(vpattern)) return true;
  // Notes are gated per NOTES POLICY: product copy's "metallic hardware" /
  // "lace-up detail" was statement-flagging plain trousers and jeans into the
  // statement count. Curated notes ("sequin trim") still count.
  const text = ((item.name || "") + " " + classifierNotes(item) + " " + (item.material || "")).toLowerCase();
  if (/\b(sequin|sequined|embroidered|embroider|beaded|brocade|jacquard|metallic|paillette|crystal|rhinestone|feather|featherwork|lace)\b/i.test(text)) return true;
  if (fringeCounts && /\bfringe\b/i.test(text)) return true;
  // Bold prints in the name even when pattern field is unset (sparse metadata).
  if (/\b(floral|polka.?dot|leopard|zebra|snake|cheetah|paisley|gingham|houndstooth|chevron|argyle|tartan|tie.?dye|abstract print|graphic print)\b/i.test(text)) return true;
  return false;
}

// ── WEATHER FABRIC REGEXES ──────────────────────────────────────────────────
// The pair checkWeatherCompliance judges a garment's warmth by, exported so the
// closet sampler's pre-filter gate can BE that rule instead of carrying a copy
// of it. The sampler's own comment said it plainly — "copied from
// checkWeatherCompliance — keep them in sync with the validator" — and a rule
// kept in sync by hand is a rule that drifts: the heavy test existed twice and
// the winter-only test three times, all byte-identical, with nothing to catch
// the day one of them changed alone.
//
// The validator stays authoritative and the sampler's gate may only be equal or
// NARROWER, never wider, or the pool loses pieces the validator would pass.
// Sharing the constant is what makes "equal" checkable instead of aspirational.
//
// NOT to be merged with filterByWeather's `isHeavyFabric` below, which is
// deliberately WIDER (corduroy, bouclé, tweed, velvet, flannel…): that gate
// answers "should this be packed for a 103°F week", a different and blunter
// question than "would the validator hard-fail this look".
export const WEATHER_HEAVY_RE = /wool|cashmere|chunky|heavy|fleece|sherpa|shearling|puffer|parka|overcoat|trench|cable[-\s]?knit|thick.?knit/i;
export const WEATHER_WINTER_ONLY_RE = /parka|puffer|sherpa|shearling|fleece|down|quilted/i;
// "Light enough to keep in the heat" — the exemption that lets an unlined linen
// jacket survive a Hot day on both sides of the pipeline. It was written out
// twice, identically, under a validator comment describing the last time the
// sampler, the validator and the prompt disagreed about outerwear in heat ("a
// three-way contradiction that burned retries"). One definition now.
export const LIGHT_OUTER_RE = /linen|cotton|silk|seersucker|unstructured|unlined|lightweight|sheer/i;
// The two OUTERWEAR rejections checkWeatherCompliance makes unconditionally:
// heavy outerwear outside Hot, and a heavy coat in any warm-or-hotter weather.
// Exported so the sampler's pool gate can mirror them instead of leaving 26 of
// her 29 outerwear pieces in every Hot pool for the validator to reject every
// single time — see the note in closet-sampler's step 3a.
export const HEAVY_OUTER_RE = /parka|puffer|sherpa|shearling|fleece|down|quilted|overcoat|peacoat|long\s*wool|heavy/i;
export const HEAVY_COAT_RE = /wool|cashmere|shearling|sherpa|puffer|parka|down|quilted|long|heavy/i;

// ── KNIT WEIGHT: HER TAG, THEN HER OWN WORDS ─────────────────────────────────
// knit_weight is the field her office dress code turns on in heat (a fine
// cardigan is the layer; a chunky one is not) and the field the heat gates
// read to drop a winter knit. 33 of her knits carried no tag on 2026-09-10 —
// and 11 of them SAID their weight in the name, material, or notes: "light
// knit cardigan", "summer weight", "heavy knitted pullover", "for winter".
// Owner: "If knit weight is unclear, check my notes. Do not guess or make
// things up, use what I have already given you."
//
// readKnitWeight is the ONE reader. The tag wins; then her words decide; then
// the photo (vision_data.fabric, the same fallback getSleeveType uses) —
// and only explicit weight/season/construction words count. A warm fibre is
// not a weight (a fine-gauge cashmere exists, so "cashmere" says nothing);
// a summer fibre is (a linen or silk knit is light by definition). Never the
// season_weight tag on its own (Knits imported as Heavy by default; "Eden set"
// says Heavy in the notes and Light in the tag). Colour phrases are removed
// first: "Light blue open knit cardigan" and "Light tan pullover" are colours,
// not weights — the old LIGHT_KNIT_RE read both as fine knits.
// Conflicting words ("heavy knit … summer casual") resolve to unknown — the
// audit shows her the piece instead of the app picking a side.
//
// Read by: isLightCardigan (below), filterByWeather, the sampler's pool gate,
// checkWeatherCompliance, the sort order, the AI Readiness audit, and the Edit
// screen (which shows her what the app read when the tag is empty).
// Three weights since 2026-11-22 (owner: "Knits need a medium weight"). Six
// of her lines said "medium weight" and had been forced into Fine or Chunky.
// Medium is the mild-to-cool knit: fine on a Warm day, out on a Hot one (only
// a fine cardigan is the heat office layer), never the winter-only knit.
export const KNIT_WEIGHTS = ["Fine/Summer", "Medium/Transitional", "Chunky/Winter"];
export const MEDIUM_KNIT = "Medium/Transitional";
const COLOUR_MODIFIER_RE = /\b(light|pale|dark|deep)\s+(blue|tan|pink|gr[ae]y|green|brown|purple|yellow|beige|camel|navy|wash|denim|olive|cream|lilac|lavender|coral|peach|mint|sage|rose|red|orange|teal|aqua|mauve|taupe|khaki|gold|silver|ivory|white|black)\b/gi;
const FINE_KNIT_RE   = /\b(light[-\s]?knit|lightweight|light[-\s]weight|fine[-\s]?(?:knit|gauge)|summer(?:[-\s]weight)?|open[-\s]?(?:knit|stitch|weave|work)|crochet|gauze|sheer|tissue|linen|silk)\b/i;
const CHUNKY_KNIT_RE = /\b(chunky|heavy(?:weight)?|thick|cable[-\s]?knit|winter|cold(?:er)?\s+weather|for\s+cold)\b/i;
// Her explicit word for the middle: it outranks a construction or season word
// beside it ("cable knit … medium weight" is a medium knit, by her words).
const MEDIUM_KNIT_RE = /\b(medium[-\s]?(?:weight|knit|gauge)|mid[-\s]?weight)\b/i;
export function stripColourPhrases(text) {
  return String(text || "").replace(COLOUR_MODIFIER_RE, " ");
}
/**
 * @returns {{ weight: ""|"Chunky/Winter"|"Medium/Transitional"|"Fine/Summer", source: ""|"tag"|"notes"|"photo", evidence: string }}
 */
export function readKnitWeight(item) {
  if (!item) return { weight: "", source: "", evidence: "" };
  if (KNIT_WEIGHTS.includes(item.knit_weight)) return { weight: item.knit_weight, source: "tag", evidence: item.knit_weight };
  const text = stripColourPhrases((item.name || "") + " " + classifierNotes(item) + " " + (item.material || ""));
  const medium = text.match(MEDIUM_KNIT_RE);
  if (medium) return { weight: MEDIUM_KNIT, source: "notes", evidence: medium[0] };
  const fine = text.match(FINE_KNIT_RE);
  const chunky = text.match(CHUNKY_KNIT_RE);
  if (fine && chunky) return { weight: "", source: "", evidence: `conflicting: "${fine[0]}" and "${chunky[0]}"` };
  if (fine)   return { weight: "Fine/Summer",   source: "notes", evidence: fine[0] };
  if (chunky) return { weight: "Chunky/Winter", source: "notes", evidence: chunky[0] };
  // Nothing in her words — read the photo, the way getSleeveType does (#232).
  // The vision pass records its read of fabric + drape ("chunky cable knit",
  // "fine merino") as vision_data.fabric. Her words always come first.
  const seen = stripColourPhrases(item.vision_data?.fabric || "");
  const seenMedium = seen.match(MEDIUM_KNIT_RE);
  if (seenMedium) return { weight: MEDIUM_KNIT, source: "photo", evidence: seenMedium[0] };
  const seenFine = seen.match(FINE_KNIT_RE);
  const seenChunky = seen.match(CHUNKY_KNIT_RE);
  if (seenFine && !seenChunky)   return { weight: "Fine/Summer",   source: "photo", evidence: seenFine[0] };
  if (seenChunky && !seenFine)   return { weight: "Chunky/Winter", source: "photo", evidence: seenChunky[0] };
  return { weight: "", source: "", evidence: "" };
}

// ── THE OFFICE LAYER IN HEAT ────────────────────────────────────────────────
// A fine-gauge cardigan is the one knit that survives a Hot day: it is the
// layer her business-professional office needs over a short-sleeve or
// sleeveless top when it is 90° outside (owner, 2026-09-10). readKnitWeight
// decides (her tag, then her words); a cardigan that says nothing about its
// weight still passes on a light fibre (cotton, linen, silk) as long as it
// doesn't read heavy. ONE predicate, read by filterByWeather, the sampler's
// pool gate, and checkWeatherCompliance, so the three can never disagree
// about which cardigan is allowed in the heat.
const LIGHT_FIBRE_RE = /\b(cotton|linen|silk|unlined)\b/i;
export function isLightCardigan(item) {
  if (!item || item.category !== "Knits" || item.subcategory !== "Cardigans") return false;
  const { weight } = readKnitWeight(item);
  if (weight === "Fine/Summer") return true;
  if (weight === "Chunky/Winter" || weight === MEDIUM_KNIT) return false;
  if ((item.season_weight || "").toLowerCase() === "winter") return false;
  const text = stripColourPhrases((item.name || "") + " " + classifierNotes(item) + " " + (item.material || "")).toLowerCase();
  return LIGHT_FIBRE_RE.test(text) && !WEATHER_HEAVY_RE.test(text);
}

// ── WEATHER FILTER ──────────────────────────────────────────────────────────
// Categories where leather/suede is fine even in extreme heat — the ban below
// is about leather ON the body, not leather you carry or step in.
const LEATHER_OK_IN_HEAT = new Set(["Shoes", "Bags", "Belts", "Accessories", "Swim"]);

export function filterByWeather(items, weather) {
  const raw = (weather || "").toLowerCase();
  if (!raw || raw === "any") return items;

  const isHot  = weatherMatches(raw, "Hot");
  const isWarm = weatherMatches(raw, "Warm");
  const isMild = weatherMatches(raw, "Mild");
  const isCool = weatherMatches(raw, "Cool");
  const isCold = weatherMatches(raw, "Cold");

  return items.filter(it => {
    const sleeve = getSleeveType(it);
    // classifierNotes, not raw notes (NOTES POLICY): product copy mentioning
    // "wool" / "leather" / "trench" was weather-excluding pieces the copy was
    // only styling against, not describing.
    const nameNotes = ((it.name || "") + " " + classifierNotes(it) + " " + (it.knit_weight || "") + " " + (it.material || "")).toLowerCase();
    // Owner report 2026-08-28: corduroy and bouclé were being packed for a
    // 103°F week. They aren't "heavy" by name and both bouclé pieces are even
    // tagged season_weight Light, so nothing here caught them. Napped/textured
    // winter cloth is added by NAME because the season tag can't be trusted.
    // Deliberately NOT a bare /knit/: that matches 71 pieces including the
    // "Fine Knit" and "Light Knit" summer tops, which are exactly right in
    // heat. Genuinely warm knits are already covered — the Knits CATEGORY is
    // dropped wholesale in Hot below, plus chunky/cable/thick here.
    const isHeavyFabric = /wool|cashmere|chunky|heavy|fleece|sherpa|shearling|puffer|cable-knit|thick.?knit|corduroy|boucl[eé]|tweed|velvet|velour|flannel|mohair|angora|alpaca|teddy/i.test(nameNotes);
    const isWinterOuter = WEATHER_WINTER_ONLY_RE.test(nameNotes);
    const isLightOuter = LIGHT_OUTER_RE.test(nameNotes);
    const isKnitDress = it.category === "Dresses" && /knit|sweater|cable|rib/i.test(nameNotes);
    const seasonTag = (it.season_weight || "").toLowerCase();

    // Swim only makes sense when it's genuinely warm out. The occasion sampler
    // already limits swimwear to Vacation/pool contexts, so here we just keep a
    // cold/cool/mild forecast from surfacing a bikini. Previously this stripped
    // swim UNCONDITIONALLY, so a Vacation + Hot request lost every swim piece.
    if (it.category === "Swim") return isHot || isWarm;

    // Hosiery is a cool-weather legwear layer: OUT in Hot/Warm regardless of
    // its season_weight tag, IN for Mild/Cool/Cold. The early return also
    // exempts hosiery from the generic `seasonTag === "winter"` removal in the
    // Mild block below — winter-tagged sheer hosiery is still fine at 55-69°F
    // when a skirt look wants it.
    if (isHosieryItem(it)) return !(isHot || isWarm);

    if (isHot) {
      // Hot: every knit goes EXCEPT a fine cardigan — the office layer over a
      // short-sleeve or sleeveless top (see isLightCardigan above). Accepted
      // here, before the wider fabric test below: her knit_weight tag wins
      // over a fibre word (a Fine/Summer alpaca cardigan is light because she
      // says so — the tag is the curated signal, the fibre is a guess).
      if (isLightCardigan(it)) return true;
      if (it.category === "Knits") return false;
      if (isKnitDress) return false;
      if (it.subcategory === "Sweater Dress") return false;
      if (isBootItem(it)) return false; // L3-aware: Boots/Ankle/Knee-High/Over-the-Knee
      // Hot = LIGHT outerwear only. Not a blanket ban: a linen blazer / unlined
      // cardigan is exactly the shoulder-covering layer she wants for AC,
      // evening, or an indoor lunch when it's 90° outside. Heavy layers still go.
      if (it.category === "Outerwear" && !isLightOuter) return false;
      if (it.subcategory === "Jackets" && isHeavyFabric) return false;
      // A long sleeve in a genuinely light weave (silk, linen, chiffon, gauze)
      // stays — it is the office top that needs no layer at 90° (her rule: a
      // long sleeve stands alone). A cotton or ponte long sleeve still goes.
      if (it.category === "Tops" && sleeve === "long" && !/\b(silk|linen|chiffon|gauze|sheer|voile|lightweight)\b/i.test(nameNotes)) return false;
      // A cape/poncho is a layering FORM, not a fabric — her knitted cape top
      // is category Tops (so the Knits ban misses it), sleeveless (so the long-
      // sleeve rule misses it) and tagged Light (so the season tag misses it),
      // and it still landed in a 103°F packing list. Nobody wears a cape at
      // 100°, whatever it's made of.
      if (/\b(cape|poncho)\b/i.test(nameNotes)) return false;
      if (it.category === "Dresses" && /long.?sleeve/i.test(nameNotes)) return false;
      if (isHeavyFabric) return false;
      if (seasonTag === "winter") return false;
      // On-body leather/suede is out in HOT only (leather mini skirts were
      // sailing into 105° day looks). Hot-only on purpose — a leather skirt at
      // 78° (Warm) is normal styling. Body-only on purpose — leather sandals,
      // bags, belts, and small accessories are fine in heat; it's leather
      // garments (skirts, pants, tops, jackets) that don't work at 100°+.
      // "Faux leather" / "vegan leather" match too — intended: they wear just
      // as hot as the real thing.
      if (!LEATHER_OK_IN_HEAT.has(it.category) &&
          /\b(leather|suede)\b/i.test(nameNotes + " " + (it.subcategory || "").toLowerCase())) {
        return false;
      }
    }
    if (isWarm) {
      if (it.category === "Knits" && it.subcategory === "Pullovers") return false;
      if (isKnitDress) return false;
      if (it.subcategory === "Sweater Dress") return false;
      if (it.subcategory === "Coats") return false;
      if (isBootItem(it)) return false; // L3-aware: Boots/Ankle/Knee-High/Over-the-Knee
      if (isHeavyFabric) return false;
      if (seasonTag === "winter") return false;
      // No sleeve-based top exclusion in warm — she layers, so any sleeve works;
      // her notes + the stylist handle it. Fabric/knit/season rules still apply.
      // For warm, ALL outerwear must be tagged as a light fabric. Items with no
      // material info default to "not light" — better to skip the layer than
      // ship a wool floral coat at 78°F.
      if (it.category === "Outerwear" && !isLightOuter) return false;
    }
    if (isMild) {
      if (isSandalFormItem(it)) return false; // form-aware: thongs filed under Kitten/Block too
      // Mild = spring/fall layering. Wool blazers and trenches are fine, but
      // dead-of-winter pieces (parka, puffer, sherpa, shearling, fleece) read
      // as a costume mismatch. Same for items the user tagged Winter-only.
      if (isWinterOuter) return false;
      if (seasonTag === "winter") return false;
      // Heavy long wool overcoats are also winter-only — allow only if the
      // item is explicitly tagged lightweight.
      if (it.subcategory === "Coats" && isHeavyFabric && !isLightOuter) return false;
    }
    if (isCool || isCold) {
      // No sleeve-based top exclusion — a sleeveless/short top layered under a
      // coat or blazer is exactly how she dresses for the cold. Fabric/season
      // still filtered; the stylist adds the outer layer.
      if (isSandalFormItem(it)) return false; // form-aware: thongs filed under Kitten/Block too
      if (it.subcategory === "Shorts") return false;
    }
    return true;
  });
}

// ── COLOR FILTER PREDICATE ──────────────────────────────────────────────────
// The one place the color chips are matched against an item. Shared by the
// closet item grid and the Sets view (a set matches when ANY member item
// does), so the two can't drift apart.
// The chip array mixes two vocabularies: color FAMILIES and the denim "wash"
// chips (Light/Medium/Dark/Black Wash). A wash is not a family —
// effectiveColorFamily never returns a "…Wash" string, so matching on family
// alone filtered the wash chips to zero results. Wash tokens are matched as a
// substring of the item's color/notes/name instead.
export function matchesColorFilter(item, colors) {
  if (!colors?.length) return true;
  // Family is derived from the actual color string when possible, so a "Gray"
  // item saved with the legacy "Neutral" family resolves to "Gray" and stays
  // out of the Neutrals bucket.
  if (colors.includes(effectiveColorFamily(item))) return true;
  const washSel = colors.filter(c => /wash/i.test(c));
  if (washSel.length) {
    const text = ((item?.color || "") + " " + (item?.notes || "") + " " + (item?.name || "")).toLowerCase();
    if (washSel.some(w => text.includes(w.toLowerCase()))) return true;
  }
  return false;
}

// ── COLOR SORT INDEX ────────────────────────────────────────────────────────
// Returns a numeric index aligned with COLOR_SORT_ORDER. We try the stored
// shade name first, then derive a family from the free-form color string
// and use the family's start-of-range index as a fallback. Items with no
// recognizable color land at the end of the sort.
function colorSortIdx(item) {
  const cf = item.color_family || "";
  if (COLOR_SORT_ORDER[cf] !== undefined) return COLOR_SORT_ORDER[cf];
  const c = (item.color || "").trim();
  if (!c) return 9999;
  if (COLOR_SORT_ORDER[c] !== undefined) return COLOR_SORT_ORDER[c];
  const family = familyForColorString(c);
  if (family && COLOR_FAMILY_RANGES[family]) return COLOR_FAMILY_RANGES[family][0];
  return 9999;
}

export function defaultSortComparator(a, b) {
  const ca = colorSortIdx(a), cb = colorSortIdx(b);
  if (ca !== cb) return ca - cb;

  const SLEEVE_CATS = new Set(["Tops","Knits","Athleisure"]);
  if (SLEEVE_CATS.has(a.category) && SLEEVE_CATS.has(b.category)) {
    const sa = SLEEVE_SORT[a.subcategory] ?? 50, sb = SLEEVE_SORT[b.subcategory] ?? 50;
    if (sa !== sb) return sa - sb;
  }
  if (a.category === "Dresses" && b.category === "Dresses") {
    const la = LENGTH_SORT[a.subcategory] ?? 50, lb = LENGTH_SORT[b.subcategory] ?? 50;
    if (la !== lb) return la - lb;
  }
  if (a.category === "Bottoms" && b.category === "Bottoms") {
    const la = LENGTH_SORT[a.subcategory] ?? 50, lb = LENGTH_SORT[b.subcategory] ?? 50;
    if (la !== lb) return la - lb;
  }

  const wa = WEIGHT_SORT[readKnitWeight(a).weight] ?? 50, wb = WEIGHT_SORT[readKnitWeight(b).weight] ?? 50;
  if (wa !== wb) return wa - wb;

  return 0;
}

// ── SHELF ORDER ─────────────────────────────────────────────────────────────
// How a picker lays a slot out (owner, 2026-10-20: "the order in which
// garments show up for each category don't make sense" — the builder showed
// the closet in upload order, oldest first, blouses beside cardigans beside
// tanks). Shelf by shelf, the way the taxonomy files them: category
// (CATEGORY_ORDER), then the piece's subcategory (TAXONOMY's L2 order, then
// its L3 child's order — Trousers before Ponte, Mini before Midi), then the
// closet grid's own order within a shelf (defaultSortComparator: colour dark
// to light, sleeve, length, knit weight), then name. The builder's subcategory
// chips read shelfSortComparator too, so the chip row and the grid agree.
function shelfIndex(category, subcategory) {
  const l2 = getSubcatL2(category, subcategory) || subcategory || "";
  const l2s = TAXONOMY[category] || [];
  const l2i = l2s.indexOf(l2);
  const l3i = l2 && subcategory && subcategory !== l2 ? getL3Options(category, l2).indexOf(subcategory) : -1;
  return (l2i === -1 ? 90 : l2i) * 100 + (l3i === -1 ? (subcategory === l2 ? 0 : 99) : l3i + 1);
}

export function shelfSortComparator(a, b) {
  const ca = CATEGORY_ORDER.indexOf(a.category), cb = CATEGORY_ORDER.indexOf(b.category);
  if (ca !== cb) return (ca === -1 ? 99 : ca) - (cb === -1 ? 99 : cb);
  const sa = shelfIndex(a.category, a.subcategory), sb = shelfIndex(b.category, b.subcategory);
  if (sa !== sb) return sa - sb;
  return defaultSortComparator(a, b) || String(a.name || "").localeCompare(String(b.name || ""));
}

// ── NORMALIZE ───────────────────────────────────────────────────────────────
// Keeps legacy Accessories items migrating into their new taxonomy buckets
// on every load so old rows don't re-surface as Accessories bags/belts.
export function normalizeItem(item) {
  if (item.category === "Accessories" && BAG_SUBCATEGORIES.has(item.subcategory)) {
    return { ...item, category: "Bags", subcategory: item.subcategory === "Bags" ? "" : item.subcategory };
  }
  if (item.category === "Accessories" && BAG_NAME_RE.test(item.name || "") && !item.subcategory) {
    return { ...item, category: "Bags" };
  }
  if (item.category === "Accessories" && (item.subcategory === "Belts" || /\bbelt\b/i.test(item.name))) {
    item = { ...item, category: "Belts", subcategory: "" };
  }
  // Athleisure subcategory consolidation (2026-08-28): retired labels
  // (Bra/Crop Top, Sports Bra, Pants, Skort, Long/Short Sleeve) fold into
  // their plural buckets. Runs on every localStorage load and mergeItems, so
  // legacy rows read correctly even before migration 0023 rewrites them.
  if (item.category === "Athleisure" && ATHLEISURE_SUBCATEGORY_ALIASES[item.subcategory]) {
    item = { ...item, subcategory: ATHLEISURE_SUBCATEGORY_ALIASES[item.subcategory] };
  }
  if (!item.created_at) item = { ...item, created_at: "2025-01-01T00:00:00.000Z" };
  return item;
}

// ── MERGE ───────────────────────────────────────────────────────────────────
// Supabase is source of truth. Merge uses Supabase's row set as the base,
// overlays local images (cached base64/URLs), and preserves *only* local-only
// items flagged `pending_sync: true` — those are items created on this device
// that haven't yet succeeded in Supabase. A local item missing from Supabase
// without that flag is treated as "deleted on another device" and dropped,
// so deletes propagate cross-device instead of being resurrected by the
// next merge.
//
// Critically: items that ARE in Supabase get `pending_sync` explicitly set
// to false, regardless of any stale local flag. Earlier builds set the flag
// once on every existing local item via reconcilePendingSyncFlag and never
// cleared it, which made cross-device deletes silently fail — the desktop
// kept resurrecting items the user deleted on her phone because their
// stale local copies still carried the protective flag.
export function mergeItems(sbItems, localItems) {
  const localMap = {};
  localItems.forEach(it => { localMap[it.id] = it; });
  const sbMap = {};
  sbItems.forEach(it => { sbMap[it.id] = it; });
  // If a local item has `pending_sync: true` AND its server twin exists, the
  // user edited it locally but the upsert hasn't succeeded yet. We MUST keep
  // the local field values — previously this branch spread Supabase fields
  // on top of local, silently wiping edits made just before a refresh.
  // The reloadFromSupabase code path retries the upsert for these rows.
  const merged = sbItems.map(it => {
    const local = localMap[it.id];
    if (local?.pending_sync) {
      // localStorage drops a photo that never uploaded, so a pending row can
      // arrive with none: the server's photo stands in.
      return { ...it, ...local, image: local.image || it.image || null };
    }
    // Server image wins when present — otherwise a server-side image change
    // (bulk re-cut, photo replacement) can never reach a device that holds a
    // cached copy of the old one, because the stale local URL would shadow the
    // fresh row forever. The local overlay stays only as a fallback for rows
    // whose server image is missing (e.g. upload failed after a local save).
    return {
      ...it,
      image: it.image || local?.image || null,
      pending_sync: false,
    };
  });
  localItems.forEach(it => {
    if (!sbMap[it.id] && it.pending_sync) merged.push(it);
  });
  return merged.map(normalizeItem);
}

// ── ITEM-ID RESOLUTION ──────────────────────────────────────────────────────
// Resolve a list of stored garment ids (strings, numbers, or {id} objects —
// legacy rows mix all three) against the live closet. Map-backed so callers
// resolving many looks don't rescan the items array per id; the String()
// key normalizes numeric-vs-string id drift. Missing ids (deleted items)
// drop out silently.
//
// The id index is cached per items-ARRAY-IDENTITY (WeakMap): App treats the
// closet immutably (every mutation replaces the array), so identity is a
// correct cache key, and callers resolving many looks against one closet —
// a 50-card Saved list, the calendar's 42-cell grid — pay the ~470 Map
// inserts once instead of per call. A stale-by-mutation entry is impossible
// unless someone mutates `items` in place; don't.
const _idIndexCache = new WeakMap();
export function itemIdIndex(items) {
  if (!Array.isArray(items)) return new Map();
  let byId = _idIndexCache.get(items);
  if (!byId) {
    byId = new Map(items.map(it => [String(it.id), it]));
    _idIndexCache.set(items, byId);
  }
  return byId;
}

export function resolveItemIds(items, ids) {
  const byId = itemIdIndex(items);
  return (ids || [])
    .map(raw => byId.get(String(typeof raw === "object" && raw !== null ? raw.id : raw)))
    .filter(Boolean);
}

// ── CATEGORY DISPLAY ORDER ──────────────────────────────────────────────────
// The order look/outfit cards render their pieces in (outer layers first,
// grounding pieces last). Single source of truth for LookCard, SavedLookCard,
// and EditorialCollage — previously each kept its own copy and two of them
// used a broken `indexOf(x) ?? 99` compare (indexOf returns -1, never null),
// so unknown categories (including "Knits", missing from those copies)
// sorted FIRST instead of last.
const CATEGORY_DISPLAY_ORDER = ["Outerwear","Dresses","Tops","Knits","Bottoms","Shoes","Bags","Accessories","Belts","Scarves"];

// Returns a NEW array sorted by CATEGORY_DISPLAY_ORDER; unknown categories
// sink to the end. Stable within a category (Array.prototype.sort is stable).
export function sortByCategoryOrder(items) {
  const rank = (it) => {
    const i = CATEGORY_DISPLAY_ORDER.indexOf(it.category);
    return i === -1 ? 99 : i;
  };
  return [...items].sort((a, b) => rank(a) - rank(b));
}

// ── SHUFFLE ─────────────────────────────────────────────────────────────────
export function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
