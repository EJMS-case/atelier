// ── WHAT THE APP HAS LEARNED ABOUT HER ───────────────────────────────────────
// One place that gathers EVERY signal she gives the app and turns it into the
// prompt blocks an advisory surface reads. Owner, 2026-09-10: "The app should
// learn from all discussions within the app, all saves, all outfits, all
// items in my closet, and all conversations in Claude, but hard rules should
// not be set — only preferences."
//
// Until now Style Me read most of these (loved looks, swap lessons, occasion
// memory, the fingerprint, About Me, colour pairs) while the builder chat and
// Evaluate look read three of them, and two things she has SAID were encoded
// nowhere she could see or edit. Now:
//   · STANDING PREFERENCES — "How I wear things": lines she sets herself in
//     Style Profile, seeded from what she has told the app (a blazer is always
//     open; tanks layer under a blazer at Work; …). Stored cross-device in
//     user_settings, key `style_notes`.
//   · CHAT LESSONS — after every stylist-chat turn, a small model distils any
//     preference she expressed ("I would never button a blazer") into a
//     one-line lesson. user_settings key `chat_lessons`, capped, editable in
//     Style Profile. The fingerprint reads them too.
//   · The rest — fingerprint, About Me, colour pairs, loved/disliked looks,
//     swap lessons, occasion memory, what reads current this season — fetched
//     once per session (soft-fail, memoised) and composed the same way for
//     every surface.
//
// Everything here is a PREFERENCE. The blocks say so, and the wording never
// calls a departure a violation: the stylist weighs it and says what it costs.
//
// Pure composition is exported separately from the fetching so tests can feed
// it data (scripts/stylist-standard.test.mjs).

import { z } from "zod";
import { sb } from "../../lib/supabase.js";
import { invokeTool } from "../../lib/ai/toolUse.js";
import { MODEL_FAST } from "../../constants/models.js";
import { STANDING_PREFERENCES, REWORDED_PREFERENCES } from "../../constants/styling.js";
import { loadAboutMe, loadStylePrefs } from "../../utils/storage.js";
import { resolveItemIds } from "../../utils/item-helpers.js";
import { autoColorPairs } from "../../utils/wardrobe-coverage.js";
import { summarizeSilhouette } from "./silhouette.js";
import { summarizeLookEdits } from "./lookEdits.js";
import { summarizeOccasionMemory } from "./occasionMemory.js";
import { loadTrendBrief, composeTrendBlock } from "./trendBrief.js";
import { describeInspirationRead } from "../inspiration/inspirationApi.js";
import { loadBrandFinds } from "../shopping/brandFinds.js";
import { loadShoppingList, describeShoppingList } from "../shopping/shoppingList.js";
import { loadTripMemory } from "../planner/tripMemory.js";
import { wornLooks } from "../wear/wearApi.js";

// The last verified gap analysis, saved cross-device by
// features/shopping/gapAnalysis.js so every surface knows what her closet is
// missing — the chat can style around a gap, and the next analysis builds on
// the last one instead of repeating it.
export const LAST_GAPS_KEY = "last_gap_analysis";

// Her shopping list, as one block: the list she writes and checks off
// herself (features/shopping/shoppingList.js — what she is looking for and
// what she just bought), and the labels she found. Pure; exported for the test.
export function composeShoppingBlock({ list = [], finds = [] } = {}) {
  const l = describeShoppingList(list);
  const f = (Array.isArray(finds) ? finds : []).filter(x => x && x.name);
  if (!l && !f.length) return "";
  const parts = [];
  if (l) parts.push(l);
  if (f.length) parts.push(`Labels she found and wants to shop: ${f.map(x => `${x.name}${x.categories?.length ? ` (${x.categories.join(", ")})` : ""}`).join(", ")}.`);
  return `HER SHOPPING LIST:\n${parts.join("\n")}`;
}

// The last gap analysis, as one block. Pure; exported for the test.
export function composeLastGapsBlock(last) {
  const gaps = Array.isArray(last?.gaps) ? last.gaps.filter(g => g && g.suggestion) : [];
  if (!gaps.length) return "";
  const when = last.at ? new Date(last.at).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "";
  return `WHAT HER CLOSET IS MISSING (the last gap analysis${when ? `, ${when}` : ""} — verified against what she owns): ${gaps.slice(0, 6).map(g => `${g.suggestion}${g.category ? ` [${g.category}]` : ""}`).join("; ")}. Style around a gap when it shows (a bag family she lacks, a texture she is thin on) rather than pretending the piece exists.`;
}

// The trips she has taken, as one block (features/planner/tripMemory.js
// gathers them): per trip, the looks she wore day by day, the pieces that
// came back on several days, and the pieces she chose to bring herself.
// Capped so three trips stay a few hundred tokens. Pure; exported for the test.
const SHORT_DATE = (iso) => new Date(iso + "T12:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
export function composeTripsBlock(memory, wardrobe, { maxLooks = 8, maxRepeat = 6 } = {}) {
  const byId = new Map((wardrobe || []).map(it => [String(it.id), it]));
  const piece = (it) => `${it.color || it.color_family || ""} ${it.subcategory || it.category}`.trim().replace(/\s+/g, " ");
  const sections = [];
  for (const { trip, looks } of Array.isArray(memory) ? memory : []) {
    if (!trip || !Array.isArray(looks) || !looks.length) continue;
    const where = trip.destination || trip.destination_city || "a trip";
    const days = new Set(looks.map(l => l.date)).size;
    const head = `${where}${trip.activity ? ` (${trip.activity})` : ""}, ${SHORT_DATE(trip.start_date)}–${SHORT_DATE(trip.end_date)}, ${days} day${days === 1 ? "" : "s"} dressed`;
    const lines = looks.slice(0, maxLooks)
      .map(l => describeLookLine(wardrobe, l.items, [l.occasion, l.label && l.label !== l.occasion ? l.label.toLowerCase() : ""].filter(Boolean).join(", ")))
      .filter(Boolean);
    // Days a piece was worn on — a piece in two looks on one day is one day.
    const daysOf = new Map();
    for (const l of looks) for (const id of l.items) {
      const k = String(id);
      if (!byId.has(k)) continue;
      if (!daysOf.has(k)) daysOf.set(k, new Set());
      daysOf.get(k).add(l.date);
    }
    const repeats = [...daysOf.entries()].filter(([, d]) => d.size >= 2)
      .sort((a, b) => b[1].size - a[1].size).slice(0, maxRepeat)
      .map(([id, d]) => `${piece(byId.get(id))} ×${d.size}`);
    const pins = (trip.must_include_ids || []).map(id => byId.get(String(id))).filter(Boolean).slice(0, 8).map(piece);
    const parts = [`• ${head}:`];
    if (lines.length) parts.push(`  wore: ${lines.join("; ")}`);
    if (repeats.length) parts.push(`  worked hardest (days worn): ${repeats.join(", ")}`);
    if (pins.length) parts.push(`  she chose to bring: ${pins.join(", ")}`);
    if (parts.length > 1) sections.push(parts.join("\n"));
  }
  if (!sections.length) return "";
  return `TRIPS SHE HAS TAKEN (what she actually wore away, newest first — the looks she settled on are her packing taste, and a piece worn on several days earned its suitcase space. When she packs for a trip like one of these, start from what worked there and say what you would change):\n${sections.join("\n")}`;
}

export const STYLE_NOTES_KEY = "style_notes";
export const STYLE_NOTES_SEEN_KEY = "style_notes_seen";
export const CHAT_LESSONS_KEY = "chat_lessons";
const LESSONS_CAP = 80;
const LOCAL_NOTES_KEY = "atelier:style-notes:v1";
const LOCAL_LESSONS_KEY = "atelier:chat-lessons:v1";

// ── Date / season ────────────────────────────────────────────────────────────
// The weather bands say how hot it is, not WHEN it is. July and October can
// share a "Warm" band yet call for different fabrics (linen and raffia vs
// suede and light wool). One line of calendar truth, shared by Style Me and
// the advisory surfaces.
const SEASON_BY_MONTH = [
  "deep winter", "late winter", "early spring", "mid spring", "late spring",
  "early summer", "high summer", "high summer", "early fall", "mid fall",
  "late fall", "early winter",
];
export function describeDateContext(now = new Date()) {
  const monthPhase = now.getDate() <= 10 ? "early" : now.getDate() <= 20 ? "mid" : "late";
  return `${monthPhase} ${now.toLocaleDateString("en-US", { month: "long" })} — ${SEASON_BY_MONTH[now.getMonth()]} in NYC`;
}

// ── Look lines ───────────────────────────────────────────────────────────────
// "[Work] navy Blouses + burgundy Trousers + black Heels" — the text-only
// exemplar format Style Me uses for loved / disliked looks. No ids, so a
// history line can never pollute item selection. Resolves against the
// WARDROBE (records, not offers): a past look can hold a piece from the other
// closet. Null below two pieces — a one-piece line teaches nothing.
export function describeLookLine(wardrobe, ids, occasion) {
  const pieces = resolveItemIds(wardrobe || [], ids || [])
    .slice(0, 8)
    .map(it => `${it.color || it.color_family || ""} ${it.subcategory || it.category}`.trim().replace(/\s+/g, " "));
  if (pieces.length < 2) return null;
  return `${occasion ? `[${occasion}] ` : ""}${pieces.join(" + ")}`;
}

// ── Standing preferences + chat lessons (cross-device, soft-fail) ────────────

function readLocal(key) {
  try { const v = JSON.parse(localStorage.getItem(key)); return Array.isArray(v) ? v : null; }
  catch { return null; }
}
function writeLocal(key, list) {
  try { localStorage.setItem(key, JSON.stringify(list)); } catch { /* private mode */ }
}
const cleanList = (list) => (Array.isArray(list) ? list : [])
  .map(x => (typeof x === "string" ? x : x?.lesson || "")).map(s => s.trim()).filter(Boolean);

// Supabase first (the truth), the device cache second, the seeds last. A
// stored EMPTY list is respected — she may have deleted every seed.
//
// New seeds reach her too. The seeds are how what she tells Claude in a
// session becomes something the app holds (2026-09-10: "learn from … all
// conversations in Claude"), so a seed added AFTER she first saved the list
// must still land — without resurrecting a seed she deleted. `style_notes_seen`
// records every seed ever offered; only never-offered seeds are appended.
// Pure merge in mergeNewSeeds() so the test can hold the contract.
// A REWORDED seed replaces its old wording where it stands; one she deleted
// stays deleted, since having seen the old wording counts for the new.
export function mergeNewSeeds(stored, seeds, seen, reworded = REWORDED_PREFERENCES) {
  const now = (line) => reworded[line] || line;
  const before = cleanList(stored);
  const list = before.map(now);
  const changed = list.some((l, i) => l !== before[i]);
  const seenSet = new Set(cleanList(seen).map(now));
  const fresh = cleanList(seeds).filter(sd => !seenSet.has(sd));
  if (!fresh.length) return { list, added: [], changed };
  const merged = mergeLessons(list, fresh, { cap: 200 });
  return { list: merged, added: fresh, changed: true };
}
export async function loadStandingPreferences() {
  const remote = await sb.getSettingJson(STYLE_NOTES_KEY).catch(() => null);
  if (Array.isArray(remote)) {
    const seen = await sb.getSettingJson(STYLE_NOTES_SEEN_KEY).catch(() => null);
    // Which seeds she was offered could not be read: adding "new" ones now
    // would bring back every seed she deleted.
    if (sb.settingUnread(STYLE_NOTES_SEEN_KEY)) return cleanList(remote);
    const { list, changed } = mergeNewSeeds(remote, STANDING_PREFERENCES, Array.isArray(seen) ? seen : []);
    if (changed) {
      sb.saveSettingJson(STYLE_NOTES_KEY, list).catch(() => {});
      sb.saveSettingJson(STYLE_NOTES_SEEN_KEY, STANDING_PREFERENCES).catch(() => {});
    }
    writeLocal(LOCAL_NOTES_KEY, list);
    return list;
  }
  const local = readLocal(LOCAL_NOTES_KEY);
  return cleanList(local || STANDING_PREFERENCES);
}
export async function saveStandingPreferences(list, opts) {
  const clean = cleanList(list);
  writeLocal(LOCAL_NOTES_KEY, clean);
  invalidateLearning();
  // Every seed counts as offered once she has edited the list, so a seed she
  // deletes stays deleted.
  sb.saveSettingJson(STYLE_NOTES_SEEN_KEY, STANDING_PREFERENCES, { replaces: true }).catch(() => {});
  return sb.saveSettingJson(STYLE_NOTES_KEY, clean, opts);
}
export async function loadChatLessons() {
  const remote = await sb.getSettingJson(CHAT_LESSONS_KEY).catch(() => null);
  if (Array.isArray(remote)) { writeLocal(LOCAL_LESSONS_KEY, remote); return cleanList(remote); }
  return cleanList(readLocal(LOCAL_LESSONS_KEY) || []);
}
export async function saveChatLessons(list, opts) {
  const clean = cleanList(list).slice(-LESSONS_CAP);
  writeLocal(LOCAL_LESSONS_KEY, clean);
  invalidateLearning();
  return sb.saveSettingJson(CHAT_LESSONS_KEY, clean, opts);
}

// Newest last; near-duplicates (same text ignoring case/punctuation) collapse
// onto the existing line so a repeated "blazer open" never stacks. Pure.
export function mergeLessons(existing, incoming, { cap = LESSONS_CAP } = {}) {
  const norm = (s) => s.toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
  const out = cleanList(existing);
  const seen = new Set(out.map(norm));
  for (const line of cleanList(incoming)) {
    const k = norm(line);
    if (!k || seen.has(k)) continue;
    seen.add(k);
    out.push(line);
  }
  return out.slice(-cap);
}

// ── Lesson extraction from a chat turn ───────────────────────────────────────
const LessonsSchema = z.object({ lessons: z.array(z.string()).max(3) });
const LessonsTool = {
  name: "return_lessons",
  description: "Return the standing preferences the client expressed in this exchange, if any.",
  input_schema: {
    type: "object",
    required: ["lessons"],
    properties: {
      lessons: {
        type: "array", maxItems: 3,
        items: { type: "string", description: "One standing preference, ≤22 words, written TO her in the second person ('You never button a blazer'). Only what SHE said or clearly corrected — never the stylist's own advice." },
      },
    },
  },
};

/**
 * Distil one chat exchange into 0–3 standing preferences. Returns the merged,
 * saved lesson list (or the existing one when nothing new was said). Never
 * throws — a missed lesson costs nothing; a broken chat would.
 */
export async function recordChatLessons({ userText, assistantText, apiKey }) {
  const existing = await loadChatLessons().catch(() => []);
  if (!apiKey || !userText || userText.trim().length < 12) return existing;
  try {
    const { lessons } = await invokeTool({
      apiKey,
      model: MODEL_FAST,
      maxTokens: 300,
      content: `A client is talking to her personal stylist while she builds an outfit. Extract ONLY standing preferences SHE expressed about how she dresses — things that should shape every future look ("I would never button a blazer", "I don't wear heels to the office", "I love a belt over a knit"). A question, a one-off request for today, or the stylist's own advice is NOT a preference. Return an empty list when there is none — most turns have none.\n\nSHE SAID:\n${userText.slice(0, 1500)}\n\nTHE STYLIST REPLIED (context only — never a source of preferences):\n${assistantText.slice(0, 800)}`,
      tool: LessonsTool,
      schema: LessonsSchema,
      kind: "chat_lessons",
    });
    if (!lessons?.length) return existing;
    const merged = mergeLessons(existing, lessons);
    if (merged.length !== existing.length) await saveChatLessons(merged);
    return merged;
  } catch {
    return existing;
  }
}

// ── Composition (pure) ───────────────────────────────────────────────────────

/**
 * Turn gathered signals into prompt blocks. Every block is framed as what she
 * has shown or said — preferences to weigh, never rules to enforce.
 */
export function composeLearnedBlocks({
  fingerprint = "", standing = [], lessons = [], silhouette = [],
  manualPairs = [], autoPairs = [], prefs = {},
  lovedLines = [], dislikedLines = [], swapLessons = [], occasionMemory = [],
  builtLines = [], trendBrief = null,
  inspirations = [], shoppingList = [], finds = [], lastGaps = null,
  tripsBlock = "",
  dateContext = "", maxLessons = 20,
} = {}) {
  const blocks = [];
  if (fingerprint) {
    blocks.push(`HER STYLE FINGERPRINT (the app's read of what she actually wears — written to her, so "you" means Elyce; judge against her taste, not a generic one):\n${fingerprint}`);
  }
  if (standing.length) {
    blocks.push(`HOW SHE WEARS THINGS (standing preferences she set herself — written to her; honor them the way you'd honor a client's own words, and when a look departs from one, say so and say whether the departure earns its place):\n${standing.map(l => `• ${l}`).join("\n")}`);
  }
  const recentLessons = lessons.slice(-maxLessons);
  if (recentLessons.length) {
    blocks.push(`WHAT SHE HAS TOLD HER STYLIST IN CONVERSATION (distilled from her chats, newest last — the freshest read on her taste):\n${recentLessons.map(l => `• ${l}`).join("\n")}`);
  }
  if (Array.isArray(silhouette) && silhouette.length) {
    blocks.push(`HER BODY & FIT (dress to flatter):\n${silhouette.join("\n")}`);
  }
  const pairLabels = [...manualPairs, ...autoPairs.map(p => (typeof p === "string" ? p : p.label))];
  if (pairLabels.length) {
    const autoNotes = autoPairs.filter(p => p && typeof p === "object" && p.note).map(p => `${p.label} — ${p.note}`);
    blocks.push(`HER COLOR PAIRINGS (hand-picked favorites${autoPairs.length ? " + in-fashion pairs her closet supports this season" : ""} — neutrals ground any pair; reaching for a pair's partner is a signature move, and a neutral look that could easily take one is fair game to push): ${pairLabels.join(", ")}${autoNotes.length ? `\nWhy the in-fashion ones read current:\n${autoNotes.map(n => `• ${n}`).join("\n")}` : ""}`);
  }
  const modes = [];
  if (prefs?.direction) modes.push(`Her overall direction: ${prefs.direction}.`);
  if (prefs?.monochromaticMode) modes.push("She reaches for monochrome — head-to-toe in one family with texture doing the work.");
  if (prefs?.tonalPairing) modes.push("She reaches for tonal layering — shades within one family (navy + powder blue, burgundy + blush).");
  if (modes.length) blocks.push(`HER STYLE MODES (set by her in Style Profile):\n${modes.join("\n")}`);
  if (builtLines.length) {
    blocks.push(`LOOKS SHE BUILT HERSELF (newest first — the clearest statement of her taste: she chose every piece; read them for her proportions, colour stories, and finishing, and hold new advice to that bar):\n${builtLines.map((l, i) => `${i + 1}. ${l}`).join("\n")}`);
  }
  if (lovedLines.length) {
    blocks.push(`LOOKS SHE LOVED (newest first — the bar for polish and finish; don't copy them, match their ambition):\n${lovedLines.map((l, i) => `${i + 1}. ${l}`).join("\n")}`);
  }
  if (dislikedLines.length) {
    blocks.push(`COMBINATIONS SHE RATED DOWN (don't recreate these pairings):\n${dislikedLines.map((l, i) => `${i + 1}. ${l}`).join("\n")}`);
  }
  if (swapLessons.length) {
    blocks.push(`HER EDITS TO SUGGESTED LOOKS (swap = what she took OUT → what she chose INSTEAD; ×N = the same correction N times — a repeated one is a settled preference, a single one is a data point):\n${swapLessons.map((l, i) => `${i + 1}. ${l}`).join("\n")}`);
  }
  if (tripsBlock) blocks.push(tripsBlock);
  if (occasionMemory.length) {
    blocks.push(`WHAT SHE RETURNS TO, PER OCCASION:\n${occasionMemory.map(l => `• ${l}`).join("\n")}`);
  }
  const drawnTo = describeInspirationRead(inspirations);
  if (drawnTo) blocks.push(drawnTo);
  const shopping = composeShoppingBlock({ list: shoppingList, finds });
  if (shopping) blocks.push(shopping);
  const missing = composeLastGapsBlock(lastGaps);
  if (missing) blocks.push(missing);
  if (dateContext) {
    blocks.push(`TODAY: ${dateContext}. Beyond the temperature band, what reads current is what reads right for this moment of the year — fabrics, colour depth, the weight of the shoe.`);
  }
  const trend = composeTrendBlock(trendBrief);
  if (trend) blocks.push(trend);
  return { blocks, pairs: pairLabels };
}

// ── Gathering (memoised per session, soft-fail) ─────────────────────────────

let cache = null; // { at, key, value }
let standingCache = null; // learnedForStyleMe's copy (below)
const TTL_MS = 10 * 60 * 1000;
// Every save calls this. It clears BOTH memos — the advisory surfaces' and
// Style Me's — so a preference she adds reaches every surface on the next
// tap. (Until 2026-09-17 the saves cleared only the first; Style Me kept its
// copy for up to ten minutes, and the function that cleared both had no caller.)
export function invalidateLearning() { cache = null; standingCache = null; }

/**
 * Everything the app has learned, as prompt blocks — for the builder chat,
 * Evaluate look, and the trip-day generator. Style Me gets most of these from
 * App's state already; it reads the standing preferences and chat lessons
 * through standingAndLessons() below.
 *
 * @param {Object}   opts
 * @param {Object[]} opts.wardrobe    - everything she owns (resolves history)
 * @param {Object[]} opts.available   - what she may pick from (auto pairs)
 * @param {number}   [opts.fingerprintMax]
 * @param {number}   [opts.maxAutoPairs]
 */
export async function learnedContext({ wardrobe = [], available = [], fingerprintMax = 1200, maxAutoPairs = 3 } = {}) {
  const key = `${fingerprintMax}|${maxAutoPairs}|${(available || []).length}|${(wardrobe || []).length}`;
  if (cache && cache.key === key && Date.now() - cache.at < TTL_MS) return cache.value;

  const safe = (p) => p.catch(() => null);
  const [fp, standing, lessons, favs, logs, plans, lovedFb, disliked, edits, inspirations, trendBrief, finds, shoppingList, lastGaps, tripMemory] = await Promise.all([
    safe(sb.fingerprintTextCached(fingerprintMax)),
    safe(loadStandingPreferences()),
    safe(loadChatLessons()),
    safe(sb.fetchFavorites()),
    safe(sb.fetchOutfitLogs()),
    safe(sb.fetchAllPlans()),
    safe(sb.fetchLovedLooks()),
    safe(sb.fetchDislikedLooks()),
    safe(sb.fetchLookEdits()),
    safe(sb.fetchInspirations()),
    safe(loadTrendBrief()),
    safe(loadBrandFinds()),
    safe(loadShoppingList()),
    safe(sb.getSettingJson(LAST_GAPS_KEY)),
    safe(loadTripMemory()),
  ]);
  const resolveAgainst = (wardrobe && wardrobe.length) ? wardrobe : available;

  // Loved looks = hearted outfit_logs (same derivation App makes for Style Me).
  const lovedIds = new Set((favs || []).filter(f => f.type === "outfit").map(f => f.reference_id));
  const lovedLines = (logs || [])
    .filter(l => lovedIds.has(l.id) && (l.garment_ids || []).length >= 2)
    .slice(0, 5)
    .map(l => describeLookLine(resolveAgainst, l.garment_ids, l.occasion))
    .filter(Boolean);
  const dislikedLines = (disliked || [])
    .slice(0, 5)
    .map(r => describeLookLine(resolveAgainst, r.item_ids || r.garment_ids, r.occasion))
    .filter(Boolean);
  const swapLessons = summarizeLookEdits(edits || [], resolveAgainst);
  // What she wears to each room reads the whole worn record — the calendar
  // and the logs (wornLooks); the logs alone stop in August (2026-12-08).
  const occasionMemory = summarizeOccasionMemory({ logs: wornLooks(plans || [], logs || []), lovedLooks: lovedFb || [], items: resolveAgainst });
  // Looks she assembled by hand in the builder (outfit_logs.source = 'builder',
  // migration 0036) — she chose every piece, so these outrank anything the
  // app generated as a statement of her taste.
  const builtLines = builtLookLines(logs || [], resolveAgainst);

  const prefs = loadStylePrefs();
  const manualPairs = prefs?.colorPairs || [];
  const autoPairs = (available || []).length
    ? autoColorPairs(available, { exclude: manualPairs, max: maxAutoPairs })
    : [];

  const value = composeLearnedBlocks({
    fingerprint: fp || "",
    standing: standing || [],
    lessons: lessons || [],
    silhouette: summarizeSilhouette(loadAboutMe()),
    manualPairs, autoPairs, prefs,
    lovedLines, dislikedLines, swapLessons, occasionMemory,
    builtLines, trendBrief,
    inspirations: inspirations || [],
    shoppingList: shoppingList || [],
    finds: finds || [],
    lastGaps: lastGaps || null,
    // Trips resolve against the WARDROBE: she carried pieces from home.
    tripsBlock: composeTripsBlock(tripMemory || [], resolveAgainst),
    dateContext: describeDateContext(),
  });
  value.standing = standing || [];
  value.lessons = lessons || [];
  value.inspirations = Array.isArray(inspirations) ? inspirations : [];
  value.trendBrief = trendBrief || null;
  cache = { at: Date.now(), key, value };
  return value;
}

// "[Work] navy Blouses + burgundy Trousers + black Heels" for the looks she
// built herself, newest first. Pure; exported for the test.
export function builtLookLines(logs, wardrobe, { max = 6 } = {}) {
  return (Array.isArray(logs) ? logs : [])
    .filter(l => l && l.source === "builder" && (l.garment_ids || []).length >= 2)
    .slice(0, max)
    .map(l => describeLookLine(wardrobe, l.garment_ids, l.occasion || (Array.isArray(l.occasions) ? l.occasions[0] : "")))
    .filter(Boolean);
}

// The signals Style Me did NOT already receive from App: standing
// preferences, chat lessons, the trend brief, and the looks she built herself.
// Memoised on the same cache-invalidation as above.
// `logs` should be the rows the caller already holds (App fetches them on
// load and hands them to Style Me as extras.outfitLogs) — passing them keeps
// the TAP free of any log fetch. Only when absent does this fetch, and
// fetchOutfitLogs is slim now (2026-09-10: this call sat on the Style Me tap
// re-downloading 2.2 MB of legacy base64 collages she was waiting on).
export async function learnedForStyleMe({ wardrobe = [], logs = null } = {}) {
  const key = `${(wardrobe || []).length}|${Array.isArray(logs) ? logs.length : "fetch"}`;
  if (standingCache && standingCache.key === key && Date.now() - standingCache.at < TTL_MS) return standingCache.value;
  const [standing, lessons, trendBrief, logRows, finds, shoppingList, lastGaps] = await Promise.all([
    loadStandingPreferences().catch(() => []),
    loadChatLessons().catch(() => []),
    loadTrendBrief().catch(() => null),
    Array.isArray(logs) ? Promise.resolve(logs) : sb.fetchOutfitLogs().catch(() => []),
    loadBrandFinds().catch(() => []),
    loadShoppingList().catch(() => []),
    sb.getSettingJson(LAST_GAPS_KEY).catch(() => null),
  ]);
  const value = {
    standing, lessons, trendBrief,
    builtLines: builtLookLines(logRows || [], wardrobe),
    shoppingBlock: composeShoppingBlock({ list: shoppingList || [], finds }),
    lastGapsBlock: composeLastGapsBlock(lastGaps),
  };
  standingCache = { at: Date.now(), key, value };
  return value;
}
