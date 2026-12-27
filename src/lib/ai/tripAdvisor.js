// ── TRIP ADVISOR AI ───────────────────────────────────────────────────────────
// Two jobs:
//   1. analyzeTripDestination — one Haiku call per trip. Given destination + dates,
//      returns climate summary, temp range, weather notes, packing tip.
//      Stored in trips.notes as JSON so it's only called once.
//   2. generateTripDayLook — lightweight single-look generation for one trip day.
//      No contact sheets, no streaming, no retries — just a fast text call that
//      picks items from the wardrobe and returns a single structured look.

import { z } from "zod";
import { WEATHER_HIGH } from "../weather.js";
import { invokeTool } from "./toolUse.js";
import { MODEL_STANDARD, MODEL_FAST } from "../../constants/models.js";
import { filterByWeather, promptNotes, NOTES_NEGATION_LEGEND, formalityOf, readsAsOffice, withoutMaxiStockings } from "../../utils/item-helpers.js";
import { isGarment, categoryRank } from "../../constants/taxonomy.js";
import { personalGrounding, occasionBrief } from "../../features/stylist/standard.js";
import { STANDARD_LINES } from "../../features/stylist/standardLines.js";
import { inTheRoom } from "../../features/planner/roomKeepOuts.js";
import { fixBootiesUnderHems } from "../../utils/hemShoes.js";

// ── Destination brief ─────────────────────────────────────────────────────────

const BriefSchema = z.object({
  climate:      z.string(),
  tempHighF:    z.number(),
  tempLowF:     z.number(),
  weatherNotes: z.string(),
  packingTip:   z.string(),
});

const BriefTool = {
  name: "return_trip_brief",
  description: "Return climate and packing information for a travel destination.",
  input_schema: {
    type: "object",
    required: ["climate", "tempHighF", "tempLowF", "weatherNotes", "packingTip"],
    properties: {
      climate:      { type: "string", description: "One word: tropical, hot, warm, temperate, cool, cold, alpine" },
      tempHighF:    { type: "number", description: "Typical daily high in Fahrenheit" },
      tempLowF:     { type: "number", description: "Typical daily low in Fahrenheit" },
      weatherNotes: { type: "string", description: "One sentence on expected conditions (rain, humidity, wind, sun, etc.)" },
      packingTip:   { type: "string", description: "One specific practical tip (e.g. pack waterproof shoes, bring a light scarf)" },
    },
  },
};

/**
 * Call Claude Haiku once to get weather/climate context for a destination.
 * Returns null on any failure — callers degrade gracefully.
 */
export async function analyzeTripDestination(destination, startDate, apiKey) {
  if (!apiKey || !destination?.trim()) return null;
  try {
    const month = new Date(startDate + "T00:00:00Z").toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
    return await invokeTool({
      apiKey,
      model: MODEL_FAST,
      maxTokens: 300,
      content: `What is the typical weather in ${destination.trim()} during ${month}? Return a brief for packing purposes.`,
      tool: BriefTool,
      schema: BriefSchema,
      kind: "trip_brief",
    });
  } catch {
    return null;
  }
}

// ── Per-day look generation ───────────────────────────────────────────────────

// LOCAL looks tool for trip days. Deliberately NOT the shared LooksTool from
// schemas.js: that schema pins item ids to the Style Me short-ID format
// (pattern ^W[0-9]{3}$, "never use UUIDs") while the trip prompt hands the
// model an inventory of RAW UUIDs — when the model obeyed the shared schema,
// every id failed to resolve and the day silently got no outfit. Ids here are
// plain strings, and the tool also carries the `title` field this flow reads.
const TripLooksTool = {
  name: "return_looks",
  description: "Return the single styled outfit look pulled from the client's wardrobe inventory.",
  input_schema: {
    type: "object",
    properties: {
      looks: {
        type: "array",
        minItems: 1,
        items: {
          type: "object",
          properties: {
            title: { type: "string", description: "Short, evocative name for the look (3-6 words)." },
            items: {
              type: "array",
              minItems: 3,
              items: {
                type: "object",
                properties: {
                  id:   { type: "string", description: "The item's real ID exactly as it appears after 'ID:' in the wardrobe inventory. Never invent IDs." },
                  role: { type: "string" },
                },
                required: ["id"],
              },
            },
            rationale: { type: "string", description: "One sentence, written TO her ('you', 'your' — never 'she'), on why this works for the day." },
          },
          required: ["items"],
        },
      },
    },
    required: ["looks"],
  },
};
// Its validator: lenient on what the reader below re-checks (every id is
// resolved against the pool), so a dropped title or rationale never costs the
// look. Through invokeTool, a miss logs `trip_day_look:*` to ai_errors.
const TripLooksSchema = z.object({
  looks: z.array(z.object({
    title: z.string().default(""),
    items: z.array(z.union([z.string(), z.object({ id: z.string() }).passthrough()])).default([]),
    rationale: z.string().default(""),
  }).passthrough()).min(1),
});

/**
 * Generate a single outfit look for one trip day.
 * Text-only (no contact sheets) → fast, cheap. Returns a normalized look object
 * with { items: [id,...], title, rationale } or null on failure.
 *
 * @param {Object[]} items        - full wardrobe
 * @param {string}   occasion     - e.g. "Casual", "Dinner", "Work"
 * @param {string}   weather      - "Hot" | "Warm" | "Mild" | "Cool" | "Cold"
 * @param {string}   destination  - e.g. "Paris"
 * @param {string}   apiKey
 * @param {Object}   [opts]
 * @param {Array}    [opts.priorDays] - [{ occasion, weather, itemIds: [...] }, ...]
 *                   for variety across the trip. The AI sees the names of items
 *                   already used on other days and avoids repeating the hero piece.
 * @param {Object}   [opts.brief]    - destination brief { climate, weatherNotes,
 *                   packingTip, tempHighF, tempLowF } — strengthens destination
 *                   weighting so a Lisbon trip isn't styled like Manhattan.
 * @param {Set<string>} [opts.preferItemIds] - ids already at the trip's
 *                   destination closet (Phase B): tagged AT DESTINATION in the
 *                   inventory, floated to the top of each category bucket, and
 *                   strongly preferred per slot (they pack for free) — with an
 *                   explicit exception for a day the destination closet can't
 *                   dress (a heel for dinner).
 * @param {Set<string>} [opts.mustIncludeIds] - ids she pinned as "bringing for
 *                   sure" and that no other day has used yet. Tagged MUST
 *                   INCLUDE, exempted from the weather filter, and required by
 *                   the prompt. Callers pass the STILL-UNPLACED pins only —
 *                   this generator builds one day at a time and has no view of
 *                   the trip, so handing it the whole list would put every pin
 *                   on every day.
 */
// The pieces a trip day's AI look may draw from: weather-fit, swim only on
// a pool activity, a pin always. On a Casual or Dinner day the office stays
// out (item-helpers readsAsOffice — the read Style Me's sampler and the
// packer apply), unless so few garments would be left that the day could
// not be dressed; then every piece stays and the brief decides.
export function eligibleForTripDay(items, occasion, weather, { allowSwim = false, mustInclude = null } = {}) {
  const weatherFit = (items || []).filter(it => {
    if (!it.category) return false;
    if (mustInclude?.has(it.id)) return true;
    if (!allowSwim && (it.category === "Swim" || it.category === "Loungewear")) return false;
    return filterByWeather([it], weather).length > 0;
  });
  // What the room keeps out (planner/roomKeepOuts.js — Style Me's room lists,
  // with her lines leading and a floor so a small pool is never emptied).
  const fits = inTheRoom(weatherFit, occasion, mustInclude);
  const offDuty = fits.filter(it => mustInclude?.has(it.id) || !readsAsOffice(it, occasion));
  return offDuty.filter(isGarment).length >= OFF_DUTY_FLOOR ? offDuty : fits;
}
const OFF_DUTY_FLOOR = 8;

// Lifestyle context per trip activity (Theme Park = comfortable shoes + no
// jeans, Beach = swim + cover-ups, Active = no silk or heels). Read by the
// single-day look below and by the whole-trip stylist (features/planner/
// tripStylist.js), so a day and a trip hear the same thing.
export const ACTIVITY_NOTES = {
  "Theme Park": "All-day walking and standing. PRIORITIZE sneakers / comfortable flats / sturdy sandals. NO heels, pumps, stilettos, mules, cocktail dresses, gowns, or silk gowns. NO jeans (too restrictive for ride lines and long days). Lean into breathable cotton, athletic-leaning silhouettes, and casual layered pieces. Bag should be a crossbody or backpack.",
  "Beach": "Pool / beach / waterfront day. Swim, cover-ups, sundresses, sandals, and lightweight sun-protective layers are first-class. NO wool, cashmere, chunky knits, boots, or heels. Raffia / canvas bag.",
  "Resort": "Pool + poolside dinner. Mix swim / cover-ups with elevated easy pieces (linen, silk, flowy fabrics). NO boots, NO stilettos.",
  "Family Visit": "Staying at family's home — pool swims, remote-work days, casual dinners out, playing with young kids. Comfortable, washable, low-fuss pieces; swim + cover-ups welcome. NO stilettos, sequins, or fragile dry-clean-only pieces — a kitten heel or wedge is fine for dinner out.",
  "Active": "Hiking, sport, gym, or city walking. Range of motion is mandatory. NO heels, pumps, stilettos, cocktail dresses, gowns, formal separates, silk, satin, lace, or sequin. Sneakers + athleisure + technical fabrics.",
  "Vegas": "Las Vegas, her way: a show (Cirque du Soleil and the like) or a nice dinner most evenings, and a remote-work day in the hotel by day. The DAY look is Casual with a camera-ready top — a knit, a blouse, a clean tee under a cardigan — easy below; it is a work-from-the-room day, never an office look, and she rarely brings a blazer (use one only if she pinned it). The EVENING look is a Dinner look and Vegas runs DRESSIER than her usual dinner: a dress, a skirt, or an evening trouser with sheen or skin, always a heel (never a flat, loafer or sneaker), a small bag — her dressiest dinner pieces, not the easy ones. Pack light across the trip — the evening pieces are the point, the day pieces repeat.",
  "City Walking": "Sightseeing in a city — walking 5-10 miles. Polished but practical. NO heels, NO stilettos. Jeans + blazers + comfortable boots/flats welcome.",
  "Sightseeing": "Default — minimal lifestyle constraints. Build for the occasion + weather + destination.",
};
// Activities whose days pack swim and loungewear (the pool days).
export function allowsSwim(activity) {
  return activity === "Beach" || activity === "Resort" || activity === "Family Visit";
}

export async function generateTripDayLook(items, occasion, weather, destination, apiKey, opts = {}) {
  if (!apiKey || !items?.length) return null;

  const highF = WEATHER_HIGH[weather] || 60;

  // Beach / Resort / Family Visit days explicitly want swim + cover-ups in the
  // inventory. Everything else excludes Swim / Loungewear so the AI doesn't
  // propose a bikini for City Walking. Without this branch the brief said
  // "swim and cover-ups are first-class" but the AI never saw any swimwear
  // and would fall back to a knit maxi skirt.
  const activity = opts.activity || "Sightseeing";
  const allowSwim = allowsSwim(activity);

  // Pinned pieces skip the weather + swim gates entirely. Same call the local
  // packer and Style Me's explicit-request override make: she named the piece,
  // so the model's job is to style AROUND the mismatch, not to drop it.
  const mustInclude = opts.mustIncludeIds instanceof Set && opts.mustIncludeIds.size > 0
    ? opts.mustIncludeIds
    : null;

  const eligible = eligibleForTripDay(items, occasion, weather, { allowSwim, mustInclude });

  if (eligible.length < 4) return null;

  // Compact inventory — no short IDs, just real IDs for simplicity.
  // Sample PER CATEGORY so shoes/bags/accessories are ALWAYS present. A flat
  // slice(0,60) after a category sort could cut them off entirely once
  // tops+bottoms+dresses exceeded 60, leaving the model unable to complete a
  // look it's required to build (silent no-result for the day). Per-category
  // caps keep the prompt bounded.
  //
  // The caps are per-category and GENEROUS: a destination closet plus what she
  // carries is around a hundred pieces (Arizona is 80 + 18 carried), so 40 a
  // category is "all of it" in practice while still bounding a pathological
  // pool. The old per-category numbers were tuned for prompt size alone and
  // hid real pieces from her real trip: Athleisure fell to the 4-item
  // fallback with 19 in the closet — on a vacation — Shoes 13 → 8, Dresses
  // 10 → 8. Measured 2026-09-07. Every category gets the same cap, listed in
  // closet order (taxonomy's CATEGORY_ORDER; one the order does not name
  // still comes, last) — the old local list left Sets, Athleisure and Swim to
  // a tail of their own.
  const PER_CATEGORY_CAP = 40;
  const byCat = {};
  eligible.forEach(it => { (byCat[it.category] ||= []).push(it); });
  const prefer = opts.preferItemIds instanceof Set && opts.preferItemIds.size > 0
    ? opts.preferItemIds
    : null;
  // Float preferred pieces to the front of each category bucket so the
  // per-category cap never drops them (stable sort keeps the original order
  // within each rank). Pins outrank destination-closet pieces here: a
  // capped-out pin would make the prompt's MUST INCLUDE line unsatisfiable.
  if (prefer || mustInclude) {
    const rank = (it) => (mustInclude?.has(it.id) ? 2 : 0) + (prefer?.has(it.id) ? 1 : 0);
    for (const arr of Object.values(byCat)) {
      arr.sort((a, b) => rank(b) - rank(a));
    }
  }
  const sampled = Object.keys(byCat)
    .sort((a, b) => categoryRank(a) - categoryRank(b))
    .flatMap(cat => byCat[cat].slice(0, PER_CATEGORY_CAP));

  // Inventory lines carry the same signals Style Me sends (2026-08-13 audit:
  // this path was signal-blind) — curated formality f#, non-solid pattern, and
  // the stylist-relevant notes digest (tight 120-char cap; this is a single
  // fast call, not the full pipeline).
  const inventory = sampled.map(it => {
    const fo = formalityOf(it);
    const f = fo != null ? ` f${fo}` : "";
    const pat = it.pattern && it.pattern !== "solid" && it.pattern !== "" ? ` | ${it.pattern}` : "";
    const pn = promptNotes(it, { maxLen: 120 });
    const dest = prefer?.has(it.id) ? " | AT DESTINATION" : "";
    const pin = mustInclude?.has(it.id) ? " | MUST INCLUDE" : "";
    return `ID:${it.id} | ${it.category}${it.subcategory ? ` > ${it.subcategory}` : ""}${f} | ${it.name}${it.color ? ` | ${it.color}` : ""}${pat}${it.brand ? ` | ${it.brand}` : ""}${pn ? ` | ${pn}` : ""}${dest}${pin}`;
  }).join("\n");

  // ── Destination context block: feed the brief in so the AI weighs the city
  // beyond just "for a trip day in X". Climate notes + packing tip already
  // capture local sensibility (humidity, walkability, dress codes).
  const brief = opts.brief;
  let destBlock = "";
  if (destination) {
    const bits = [`This outfit is for **${destination}**.`];
    if (brief?.climate)      bits.push(`Climate: ${brief.climate}.`);
    if (brief?.weatherNotes) bits.push(brief.weatherNotes);
    if (brief?.packingTip)   bits.push(`Local note: ${brief.packingTip}`);
    bits.push("Match the dress codes, formality, and aesthetic typical for this destination — do not default to NYC styling if the city calls for something else.");
    destBlock = `\nDESTINATION:\n${bits.join(" ")}\n`;
  }

  // ── Activity block: ACTIVITY_NOTES (module level, shared with the trip stylist).
  // Swim-friendly activities get one extra packing rule: a "swimsuit" must be
  // complete — a one-piece OR a matching top+bottom pair, never a lone
  // separate — and 1-2 suits cover the whole trip, reused across pool days.
  // A suit is also its OWN pool look: it never rides inside a daytime or
  // dinner outfit (same day is fine, same look is not).
  const swimNote = allowSwim
    ? " A swimsuit means a complete suit — a one-piece OR a matching top + bottom pair, never a lone separate — and 1-2 suits cover the whole trip, reused. A swimsuit is its own pool look, never mixed into a daytime or dinner outfit."
    : "";
  const activityBlock = activity && activity !== "Sightseeing"
    ? `\nACTIVITY: ${activity}. ${ACTIVITY_NOTES[activity] || ""}${swimNote}\n`
    : "";

  // ── Variety block: show the AI what's already been worn on OTHER days so it
  // rotates the hero piece. Without this the model picks the same flattering
  // outfit every day. Cap at 6 most-recent days to keep the prompt tight.
  const priorDays = (opts.priorDays || []).slice(-6);
  let varietyBlock = "";
  if (priorDays.length > 0) {
    const nameById = new Map(items.map(it => [it.id, it]));
    const summary = priorDays.map((d) => {
      const names = (d.itemIds || [])
        .map(id => nameById.get(id))
        .filter(Boolean)
        .map(it => it.name)
        .slice(0, 6);
      return `  · ${d.occasion || "?"} (${d.weather || "?"}): ${names.join(", ") || "(empty)"}`;
    }).join("\n");
    // Two different problems, so two different rule sets. Without a destination
    // closet every piece worn must be carried, so the model is told to ration.
    // WITH one, most of the wardrobe is already there and the binding
    // constraint is taste, not luggage — the rationing language was making it
    // spread thin over a closet that could dress her properly. Owner, on
    // Arizona: "it's ok if pieces are worn twice." Mirrors the packer's
    // `plentiful` mode; the two rules that never relax are the same in both.
    const varietyRules = prefer
      ? `VARIETY RULES (she has a full closet AT THE DESTINATION plus a packed suitcase — this is NOT a pack-light problem, so do not ration):\n- Re-wearing a piece is FINE. A top, dress or bottom may appear on two days across the trip when it earns its place — style it as a genuinely different outfit the second time (different partner pieces, different shoe, different register), never a repeat of the same recipe.\n- The hero/statement garment may return once, restyled. Two statement pieces in one look only when one clearly leads.\n- Never the same top or bottom on consecutive days.\n- Never produce the exact same outfit twice — re-wearing a piece is fine, re-wearing a whole look is not.\n- Spend the range you have: reach for the AT DESTINATION pieces and build the most tasteful look each day deserves, rather than protecting the wardrobe from being used.`
      : `CAPSULE + RE-WEAR (this trip packs from ONE suitcase — pack smart: re-wear is the method, owner 2026-11-02):\n- REUSE shoes, belts, bags and layers: whenever one from another day suits this occasion, pick THAT one instead of introducing a new one. The whole trip should need only 2-3 pairs of shoes, 1-2 belts and 1-2 bags.\n- Bottoms repeat by design — a trouser or skirt may carry up to 4 looks across the trip, styled differently each time — but never two days running.\n- A top may come back on a later day when it earns it (less often than bottoms), never two days running.\n- Rotate the hero/statement garment (the most distinctive top, dress, blazer, or print). The hero must NOT appear on more than one day.\n- Never produce the exact same outfit twice — re-wearing a piece is good packing; re-wearing a whole look is not.`;
    varietyBlock = `\nALREADY WORN ON OTHER TRIP DAYS:\n${summary}\n\n${varietyRules}\n`;
  }

  // Extreme heat: on-body leather/suede (skirts, pants, tops, jackets) is
  // miserable above ~95° — leather sandals and bags are still fine. The
  // bucket stand-in tops out at 88°, so the ~95° test needs the destination
  // brief's REAL typical high (105° in Arizona) when we have one.
  const realHigh = Number.isFinite(opts.brief?.tempHighF) ? opts.brief.tempHighF : highF;
  const heatNote = realHigh >= 95
    ? " Avoid on-body leather and suede (skirts, pants, tops, jackets) in this heat — leather shoes and bags are fine."
    : "";

  // ── Personal-signal block (2026-08-13 audit): this was the last AI
  // generator that ignored every signal she gives the app — no fingerprint,
  // no color pairs, no About Me. Same soft-bias framing as Style Me, kept
  // compact for this single fast call. All soft-fail: a missing fingerprint
  // or empty prefs just omit their lines.
  // The blocks come from features/stylist/standard.js so every AI surface
  // grounds in the same fingerprint / body & fit / colour-pair wording. Soft
  // bias by design: a missing fingerprint or empty prefs just omit their block.
  const { blocks: personalBits } = await personalGrounding({ wardrobe: opts.wardrobe, available: items, fingerprintMax: 800, maxAutoPairs: 2, wishes: false });
  const personalBlock = personalBits.length ? `\n${personalBits.join("\n\n")}\n` : "";

  // Strong preference with a stated exception — NOT an absolute rule. The old
  // wording ("when two pieces suit the day equally well") only fired on exact
  // ties, so the AI path had the same weakness the local packer did: a
  // destination closet whose register sits slightly below the day's (all
  // athleisure/loungewear, hers in Arizona) never surfaced at all. Marked
  // pieces are now the FIRST thing to reach for in every slot; a pulled piece
  // still wins when the occasion genuinely needs it (a heel for dinner).
  const preferBlock = prefer
    ? `\nPACKING PREFERENCE (important): Items marked "AT DESTINATION" are already in her closet at the destination — they cost NOTHING to pack, while every unmarked piece has to fit in the suitcase. For EACH slot of the look (top, bottom/dress, shoes, bag, layer), start from the AT DESTINATION pieces and use one whenever it is adequate for the day — it does not have to be the most obvious or the dressiest choice, only appropriate. Do not skip an AT DESTINATION piece merely because an unmarked one is a slightly better style match. Exception: when the day's occasion genuinely calls for something the destination closet does not have (a heel or a proper dress for a dinner, work-appropriate pieces for a work day), pack the unmarked piece for that slot — and keep using AT DESTINATION pieces for the rest of the look.\n`
    : "";

  // ── Must-include block. `mustInclude` holds only the pins no other day has
  // used yet (the caller filters), so the ask is "use at least one of these",
  // not "use all of them" — one day's look can't wear two pinned dresses, and
  // the remaining pins are offered again to the next day. Framed exactly like
  // Style Me's explicit-request override, weather exemption included.
  let mustBlock = "";
  if (mustInclude) {
    const pinned = sampled.filter(it => mustInclude.has(it.id));
    if (pinned.length) {
      const names = pinned.map(it => `\`${it.id}\` (${it.name})`).join(" / ");
      mustBlock = `\n📌 MUST-INCLUDE PIECES — she has already decided these are coming on this trip: ${names}.\nBuild this day's look AROUND at least one of them — it is the point of the day. ${pinned.length > 1 ? "The ones you don't use here are still unplaced and will go to another day, so pick whichever genuinely suits this occasion rather than forcing all of them into one look. " : ""}Do not substitute a similar piece: the named ID is the piece she wants.\n⚠️ These pieces OVERRIDE the weather and activity rules above — for the named pieces ONLY; every other item still obeys them. If a pinned piece is wrong for the forecast, she knows: style AROUND it so it works (its lightest, most breathable partners; drop the extra layer) rather than dropping it.\n`;
    }
  }

  const destNote = destination ? ` in ${destination}` : "";
  // The same occasion brief Style Me and the builder read — a Work day on a
  // trip is still her business-professional office (this generator used to
  // send the bare word "Work" and nothing about how she dresses for it).
  const occasionText = occasionBrief([occasion], weather);
  // The one rubric every look is built to (owner, 2026-10-20: "the evaluator
  // doesn't speak the same language as the builder") — this generator was the
  // last one with no standard at all, and her trip looks read that way.
  const prompt = `You are her personal stylist building ONE complete outfit for a trip day${destNote}.

${STANDARD_LINES}

OCCASION: ${occasion}
${occasionText ? `${occasionText}\n` : ""}WEATHER: ${weather} (around ${highF}°F)${heatNote}
${destBlock}${activityBlock}${mustBlock}${preferBlock}${varietyBlock}${personalBlock}
WARDROBE (use ONLY these IDs — lines may carry her curated formality as f1 (most casual) to f8 (most formal); match the day's register. A line ending in "| AT DESTINATION" is already in her closet at the destination and costs nothing to pack — see PACKING PREFERENCE above. A line ending in "| MUST INCLUDE" is a piece she has already decided to bring — see the MUST-INCLUDE block above. ${NOTES_NEGATION_LEGEND}):
${inventory}

Build exactly 1 polished, complete outfit appropriate for ${occasion} in ${weather} weather, to the standard above — a look with a hero, a colour story and a texture pair, not just pieces that cover the day.
The look must include at minimum: a top or dress, bottoms (unless dress), and shoes.
Add a bag where the occasion calls for one. A layer follows the OCCASION brief above first and the weather second — a Work day takes a knit or blazer over a short-sleeve or sleeveless top in every weather (the lightest one when it's hot); elsewhere add outerwear only when the weather wants it.

Return via the return_looks tool with exactly 1 look. Use the real item IDs (ID:xxxx format stripped to just the UUID).`;

  try {
    const input = await invokeTool({
      apiKey,
      model: MODEL_STANDARD,
      maxTokens: 800,
      content: prompt,
      tool: TripLooksTool,
      schema: TripLooksSchema,
      kind: "trip_day_look",
    });
    const raw = input.looks[0];
    // Resolve item IDs back to item objects
    const byId = new Map(items.map(w => [w.id, w]));
    // No bootie under a hem (utils/hemShoes.js): the swap comes from the
    // pieces this day was eligible for, led by what the season's research
    // speaks for.
    const trend = await import("../../features/stylist/trendBrief.js").then(m => m.loadTrendBrief()).catch(() => null);
    const resolvedItems = withoutMaxiStockings(fixBootiesUnderHems((raw.items || [])
      .map(it => byId.get(typeof it === "object" ? it.id : String(it).replace(/^ID:/i, "").trim()))
      .filter(Boolean), eligible, { weather, trendText: trend?.text || "" }));

    if (resolvedItems.length < 2) return null;

    return {
      title: raw.title || `${occasion} look`,
      rationale: raw.rationale || "",
      items: resolvedItems.map(it => it.id),
      occasion,
    };
  } catch {
    return null;
  }
}

// ── Weather bucket helper ─────────────────────────────────────────────────────

// Canonical temp→bucket lives in lib/weather.js (85/70/55/40 — matching the
// calendar + Style Me chips). Re-export so a trip buckets a temperature the
// SAME way the calendar does (previously 82/68/52/38 → 83°F was "Hot" on a trip
// but "Warm" on the calendar, filtering the wardrobe differently).
export { bucketFromHigh as tempToBucket } from "../weather.js";
