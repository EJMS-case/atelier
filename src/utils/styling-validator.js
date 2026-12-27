// ── STYLING VALIDATOR ─────────────────────────────────────────────────────────
// Wraps the Anthropic API call with structured validation and auto-retry.
// Ensures every generated look meets hard constraints before reaching the UI.
// Structured output comes via Anthropic tool-use + a Zod shape check, then
// runs through the semantic validators below (see runAllChecks for the full
// hard/soft roster — item-ID resolution, exclusions, coverage, weather, sets,
// hosiery, and friends).

import { STYLE_ME_LAST_KEY } from "../features/profile/learningHealth.js";
import { invokeToolRaw, invokeToolStream } from "../lib/ai/toolUse.js";
import { LooksResponseSchema, LooksTool } from "../lib/ai/schemas.js";
import { logAiError } from "../lib/ai/logError.js";
import { composeSecondLook, readScore, SECOND_LOOK_BAR, SECOND_LOOK_MS } from "./second-look.js";
import { coerceLooksShape as coerceLooksShapeCore, unescapeJsonStringPrefix } from "./coerce-shapes.js";
import { getSleeveType, isBootItem, isBlazerItem, isCompleteSetItem, isHosieryItem, isMaxiHem, withoutMaxiStockings, leavesLegBare, isSandalFormItem, classifierNotes, itemIdIndex, WEATHER_HEAVY_RE, WEATHER_WINTER_ONLY_RE, LIGHT_OUTER_RE, HEAVY_OUTER_RE, HEAVY_COAT_RE, isLightCardigan, readKnitWeight, isSkirtOrDressItem } from "./item-helpers.js";
import { weatherMatches } from "../constants/taxonomy.js";
import { explainFilterViolation, matchesActiveInclude, activeIncludeTypes } from "./style-filters.js";
import { MODEL_TOP, MODEL_STRONG } from "../constants/models.js";
import { fixBootiesUnderHems, trendWordsFor, trendPieceScore, LAYER_LINE } from "./hemShoes.js";

// Two retries (three total attempts). Each retry is ~5–8s, but the salvage
// step often returned 1–2 looks instead of 3 with only one retry — paying the
// extra latency once is worth landing a full set of three. If all attempts
// still fail, the salvage block at the end drops only the individual looks
// that failed a per-look check and returns whatever survives.
const MAX_RETRIES = 2;

// The styling brain runs on the top tier (constants/models.js) for the
// strongest outfit judgment, but Opus is also the most in-demand model and
// 529s ("Overloaded") during peak hours. When a whole attempt fails on a
// transient/overload error, the next attempt drops to the strong tier — far
// less contended and still excellent for styling — so a generation succeeds
// instead of surfacing an error. Opus stays primary; the fallback only kicks
// in when Opus can't be reached.
const PRIMARY_MODEL = MODEL_TOP;
const FALLBACK_MODEL = MODEL_STRONG;
const TRANSIENT_STATUS = new Set([408, 409, 429, 500, 502, 503, 529]);

// ── Validation Error ─────────────────────────────────────────────────────────
// Not exported: App identifies it by `e.name === "ValidationError"` (string
// check survives minification of the class binding), nothing imports the class.
class ValidationError extends Error {
  constructor(message, failures = []) {
    super(message);
    this.name = "ValidationError";
    this.failures = failures;
  }
}

// ── Garment role classifier ──────────────────────────────────────────────────
// Maps an item to its structural role — upper-half, lower-half, dress, outer,
// shoes, bag, accessory. For traditional categories the category IS the role;
// for Athleisure / Loungewear / Swim (which mix tops + bottoms + dresses
// inside a single category) we infer from the subcategory the same way the
// closet-sampler's getBucket does. Without this, Active-occasion looks (pool
// = Athleisure + Shoes) always fail the upper/lower-half checks because no
// item carries category "Tops" or "Bottoms".
const ATHL_SUB_TOP = /top|sleeve|bra|crop|hoodie|sweatshirt|tank/i;
const ATHL_SUB_BOTTOM = /pant|short|skirt|skort|legging|jogger|bottom/i;
const ATHL_SUB_DRESS = /dress|gown/i;

// "Sets" is a coordinated-piece category that gets tagged inconsistently —
// some rows are individual halves (Fast Break Zip-Up, Pirouette Skort), some
// are intended as full sets / day-set dresses. Treating every "Sets" item as
// `dress` makes checkLowerHalf pass for a Lounge look that's literally a
// zip-up + sandals + bag (no bottom). Infer from name + subcategory instead.
function getSetsRole(item) {
  // A complete two-piece is a full base — count it as a dress so it satisfies
  // BOTH upper- and lower-half coverage on its own (and the stylist is never
  // forced to bolt on a redundant second top or bottom).
  if (isCompleteSetItem(item)) return "dress";
  const sub = (item.subcategory || "").toLowerCase();
  const name = (item.name || "").toLowerCase();
  if (ATHL_SUB_DRESS.test(sub) || ATHL_SUB_DRESS.test(name)) return "dress";
  if (ATHL_SUB_TOP.test(name) || ATHL_SUB_TOP.test(sub)) return "upper";
  if (ATHL_SUB_BOTTOM.test(name) || ATHL_SUB_BOTTOM.test(sub)) return "lower";
  // "Day Sets" / "Matching Sets" with no top/bottom signal — assume an upper
  // half (a sweatshirt-and-shorts set photographed together is usually the
  // top half in the picker). Better to under-claim coverage than to fake it.
  return "upper";
}

function getGarmentRole(item) {
  if (!item) return "other";
  const cat = item.category;
  if (cat === "Tops" || cat === "Knits") return "upper";
  if (cat === "Bottoms") return "lower";
  if (cat === "Dresses" || cat === "Occasionwear" || cat === "Jumpsuits") return "dress";
  if (cat === "Sets") return getSetsRole(item);
  if (cat === "Outerwear") return "outer";
  if (cat === "Shoes") return "shoes";
  if (cat === "Bags") return "bag";
  if (cat === "Accessories" || cat === "Belts") return "accessory";
  if (cat === "Athleisure" || cat === "Loungewear" || cat === "Swim") {
    const sub = (item.subcategory || "").toLowerCase();
    if (ATHL_SUB_DRESS.test(sub)) return "dress";
    // Check TOP before BOTTOM so "Short Sleeves" doesn't get matched by the
    // /short/ inside ATHL_SUB_BOTTOM and classified as a lower-half piece.
    if (ATHL_SUB_TOP.test(sub)) return "upper";
    if (ATHL_SUB_BOTTOM.test(sub)) return "lower";
    if (cat === "Swim" && /cover/.test(sub)) return "dress";
    return "upper";
  }
  return "other";
}

// ── Look-item ID resolution ──────────────────────────────────────────────────
// The model returns look items as either bare "W012" strings or {id, role}
// objects, sometimes with a stray "ID:" prefix; idMap translates the short
// W-ID back to the real Supabase ID. Every check needs some slice of this
// chain, so it lives here once instead of being restated inline per check.

// Normalized short ID ("ID:W012 " → "W012") for a look item in either format.
function cleanLookItemId(lookItem) {
  const id = typeof lookItem === "string" ? lookItem : lookItem.id;
  return String(id).replace(/^ID:/i, "").trim();
}

// Real Supabase ID (falls back to the cleaned short ID when unmapped).
function realIdOf(lookItem, idMap) {
  const cleanId = cleanLookItemId(lookItem);
  return idMap?.[cleanId] || cleanId;
}

// The closet item object for a look item, or undefined when unresolvable.
// itemIdIndex is a WeakMap-cached id→item Map keyed on the array identity, so
// the ~25 checks funnelling through here per look do O(1) lookups instead of
// each rescanning the ~470-item closet.
function resolveLookItem(lookItem, idMap, allItems) {
  const realId = realIdOf(lookItem, idMap);
  return itemIdIndex(allItems).get(String(realId));
}

// All of a look's items resolved to closet objects, unresolvable ones dropped.
function resolveLookItems(look, idMap, allItems) {
  return (look.items || []).map(item => resolveLookItem(item, idMap, allItems)).filter(Boolean);
}

// ── 8 Validation Checks ──────────────────────────────────────────────────────

/**
 * Check 1: Valid JSON structure with required fields.
 */
function checkStructure(response) {
  const failures = [];
  if (!response.looks || !Array.isArray(response.looks)) {
    failures.push("Response missing 'looks' array.");
    return failures;
  }
  if (response.looks.length === 0) {
    failures.push("No looks came back. Build the look from the inventory, or return no_viable_looks with a stylist_note.");
    return failures;
  }
  const required = ["vibe", "items", "silhouette", "focal_point", "color_strategy", "texture_story", "rationale"];
  response.looks.forEach((look, i) => {
    for (const field of required) {
      if (!look[field] && look[field] !== "") {
        failures.push(`Look ${i + 1} missing required field '${field}'.`);
      }
    }
    if (!Array.isArray(look.items) || look.items.length === 0) {
      failures.push(`Look ${i + 1} has no items.`);
    } else {
      look.items.forEach((item, j) => {
        if (typeof item === "string") {
          // Old format — just an ID string. Acceptable but not ideal.
        } else if (!item.id) {
          failures.push(`Look ${i + 1}, item ${j + 1} missing 'id'.`);
        }
      });
    }
  });
  return failures;
}

/**
 * Check 2: All item IDs exist in the closet sample.
 */
function checkItemsExist(response, idMap) {
  const failures = [];
  const validIds = new Set(Object.keys(idMap));
  response.looks.forEach((look, i) => {
    (look.items || []).forEach((item) => {
      const cleanId = cleanLookItemId(item);
      if (!validIds.has(cleanId)) {
        failures.push(`Look ${i + 1} references non-existent item '${cleanId}'.`);
      }
    });
  });
  return failures;
}

/**
 * Check 3: No duplicate items across looks.
 */
function checkNoDuplicates(response, idMap = {}, forceIncludeIds = []) {
  const failures = [];
  // A piece she explicitly asked for is EXEMPT from the one-item-one-look
  // rule ACROSS looks: "style my Theory trousers" should give her the
  // trousers restyled, and with fewer requested pieces than looks that means
  // legitimate repeats. Within a single look, a duplicate is still a defect.
  const forced = new Set(forceIncludeIds);
  const usedIds = new Set();
  response.looks.forEach((look, i) => {
    const inThisLook = new Set();
    (look.items || []).forEach((item) => {
      const cleanId = cleanLookItemId(item);
      const isForced = forced.has(idMap[cleanId]);
      if (inThisLook.has(cleanId)) {
        failures.push(`Look ${i + 1}: Item '${cleanId}' appears twice in the same look — remove the duplicate.`);
      } else if (usedIds.has(cleanId) && !isForced) {
        failures.push(`Look ${i + 1}: Item '${cleanId}' is a duplicate — each item can only appear in one look.`);
      }
      inThisLook.add(cleanId);
      usedIds.add(cleanId);
    });
  });
  return failures;
}

/**
 * Check 4: Each look has a bottom or dress (lower-half coverage). Uses the
 * role classifier so Athleisure/Loungewear/Swim items count via their
 * subcategory (Athleisure leggings = lower, swim dress = dress, etc.).
 */
function checkLowerHalf(response, idMap, allItems) {
  const failures = [];
  response.looks.forEach((look, i) => {
    const resolved = resolveLookItems(look, idMap, allItems);

    const hasCoverage = resolved.some(it => {
      const role = getGarmentRole(it);
      return role === "lower" || role === "dress";
    });

    if (!hasCoverage) {
      failures.push(`Look ${i + 1} has no bottom or dress — missing lower-half coverage.`);
    }
  });
  return failures;
}

/**
 * Check 4b: Every separates look (no dress/jumpsuit/set) needs an upper-half
 * garment — a Top or a Knit. A skirt + coat with nothing underneath isn't an
 * outfit, it's a half-undressed mistake. Outerwear is a layer, not a top.
 */
function checkUpperHalf(response, idMap, allItems) {
  const failures = [];
  response.looks.forEach((look, i) => {
    const resolved = resolveLookItems(look, idMap, allItems);

    const roles = resolved.map(getGarmentRole);
    if (roles.includes("dress")) return;

    if (!roles.includes("upper")) {
      failures.push(`Look ${i + 1} has no top or knit — every separates look needs an upper-half garment. Outerwear is a layer, not a top.`);
    }
  });
  return failures;
}

/**
 * Check 5: Exclusion filter compliance.
 */
function checkExclusions(response, idMap, allItems, activeExclusions) {
  if (!activeExclusions || activeExclusions.length === 0) return [];

  // activeExclusions carries the raw filter keys ("no-jeans"/"only-heels").
  // Matching logic is shared with the closet-sampler via style-filters.js so
  // the two can never disagree; legacy keys and display labels are normalized
  // inside explainFilterViolation.
  const failures = [];
  response.looks.forEach((look, i) => {
    (look.items || []).forEach((item) => {
      const resolved = resolveLookItem(item, idMap, allItems);
      if (!resolved) return;

      const violation = explainFilterViolation(resolved, activeExclusions);
      if (violation) {
        failures.push(`Look ${i + 1} contains '${resolved.name}' which ${violation}.`);
      }
    });
  });
  return failures;
}

/**
 * Check 6: Occasion appropriateness (basic check against banned categories).
 *
 * `forceIncludeIds` (real Supabase IDs) are exempted: when the user's free-text
 * request explicitly named a piece, the sampler already let it bypass the
 * occasion ban — re-rejecting it here would undo the override and trigger a
 * pointless retry loop.
 */
function checkOccasion(response, idMap, allItems, occasionSlots, forceIncludeIds = []) {
  if (!occasionSlots?.banned) return [];
  const failures = [];
  const bannedCats = new Set(occasionSlots.banned.categories || []);
  const bannedSubs = new Set(occasionSlots.banned.subcategories || []);
  const overrideIds = new Set(forceIncludeIds);

  response.looks.forEach((look, i) => {
    (look.items || []).forEach((item) => {
      const realId = realIdOf(item, idMap);
      if (overrideIds.has(realId)) return;
      const resolved = itemIdIndex(allItems).get(String(realId));
      if (!resolved) return;

      if (bannedCats.has(resolved.category)) {
        failures.push(`Look ${i + 1} contains '${resolved.name}' (${resolved.category}) which is banned for this occasion.`);
      }
      if (bannedSubs.has(resolved.subcategory)) {
        failures.push(`Look ${i + 1} contains '${resolved.name}' (${resolved.subcategory}) which is banned for this occasion.`);
      } else if (occasionSlots.banned.sandalForms && isSandalFormItem(resolved)) {
        // Form-aware sandal ban (Work / Work Dinner): open sandal-form shoes
        // filed under heels shelves — a heeled thong under Kitten/Block —
        // are just as banned as subcategory "Sandals" (mirrors the sampler's
        // step-1 clause; owner screenshot 2026-08-19).
        failures.push(`Look ${i + 1} contains '${resolved.name}' — an open sandal-form shoe (thong/slide/sandal), which is banned for this occasion.`);
      }
    });
  });
  return failures;
}

/**
 * Check 7: Item count per look. Minimum 3 (a top + bottom + shoes is a
 * complete look) is hard; over 6 is a soft warning. A "look" of only
 * accessories/shoes/outerwear with no clothing is invalid.
 *
 * Hosiery is a legwear freebie for the MAX side: a full 4-6 item winter look
 * + tights is still a valid look, and flagging it (even softly — soft
 * failures burn a retry) would teach the model to drop the tights, undoing
 * the whole "skirts are winter-viable" push. Hosiery still counts toward the
 * minimum — it's not clothing coverage.
 */
function checkItemCount(response, idMap, allItems) {
  const failures = [];
  response.looks.forEach((look, i) => {
    const count = (look.items || []).length;
    if (count < 3) {
      failures.push(`Look ${i + 1} has only ${count} items — minimum 3 required. Looks with only accessories/shoes/outerwear and no clothing are not valid.`);
    }
    const nonHosiery = (look.items || []).filter(item =>
      !isHosieryItem(resolveLookItem(item, idMap, allItems))
    ).length;
    if (nonHosiery > 6) {
      failures.push(`Look ${i + 1} has ${nonHosiery} items (maximum 6 allowed).`);
    }
  });
  return failures;
}

/**
 * Check 8: Hero diversity — each look's hero from a different category.
 */
function checkHeroDiversity(response, idMap, allItems) {
  const failures = [];
  const heroCategories = [];

  response.looks.forEach((look, i) => {
    const heroItem = (look.items || []).find(item => {
      const role = typeof item === "string" ? null : item.role;
      return role === "hero";
    });

    if (heroItem) {
      const resolved = resolveLookItem(heroItem, idMap, allItems);
      if (resolved) {
        heroCategories.push({ lookIndex: i, category: resolved.category });
      }
    }
  });

  // Check for duplicate hero categories (soft check — warn but don't fail hard)
  const seenCats = new Set();
  for (const { lookIndex, category } of heroCategories) {
    if (seenCats.has(category)) {
      failures.push(`Look ${lookIndex + 1} hero is from '${category}' which was already used as a hero category. Heroes should come from different categories.`);
    }
    seenCats.add(category);
  }
  return failures;
}

const isStructuralBalance = (message) => /\d+ (Shoes|Bottoms) items/.test(message);

/**
 * Check 9: Category balance — max items per category to prevent stacking (e.g. 4 shoes).
 */
function checkCategoryBalance(response, idMap, allItems, weather) {
  const failures = [];
  // Outerwear is handled separately below: capped at 1 like before, EXCEPT the
  // winter layering pair (owner, 2026-08-13: "I can wear a blazer with a
  // jacket in the winter") — in Cool/Cold exactly one blazer + one coat/jacket
  // over it is a legitimate two-layer look, not stacking.
  const MAX_PER_CAT = { Shoes: 1, Bags: 1, Belts: 1, Accessories: 2, Knits: 1, Tops: 1, Bottoms: 1 };
  const w = (weather || "").toLowerCase();
  const coolOrCold = !!w && (weatherMatches(w, "Cool") || weatherMatches(w, "Cold"));

  response.looks.forEach((look, i) => {
    const resolvedItems = (look.items || [])
      .map((item) => resolveLookItem(item, idMap, allItems))
      // Hosiery is a legwear layer, not a "real" accessory — it must not
      // consume the Accessories cap (earrings + necklace + tights is fine).
      .filter(Boolean)
      .filter((it) => !isHosieryItem(it));
    const catCounts = {};
    resolvedItems.forEach((it) => { catCounts[it.category] = (catCounts[it.category] || 0) + 1; });

    for (const [cat, max] of Object.entries(MAX_PER_CAT)) {
      if ((catCounts[cat] || 0) > max) {
        failures.push(`Look ${i + 1} has ${catCounts[cat]} ${cat} items (max ${max} allowed). Remove extras.`);
      }
    }
    const outer = resolvedItems.filter((it) => it.category === "Outerwear");
    if (outer.length > 1) {
      const blazerCount = outer.filter(isBlazerItem).length;
      const validWinterPair = coolOrCold && outer.length === 2 && blazerCount === 1;
      if (!validWinterPair) {
        failures.push(coolOrCold
          ? `Look ${i + 1} has ${outer.length} Outerwear items — layered outerwear here means exactly ONE blazer under ONE coat/jacket, not ${blazerCount === outer.length ? "two blazers" : blazerCount === 0 ? "two coats/jackets" : "a third layer"}. Remove extras.`
          : `Look ${i + 1} has ${outer.length} Outerwear items (max 1 in this weather — a blazer under a coat is a Cool/Cold move only). Remove extras.`);
      }
    }
    // NOTE: a single Top + a single Knit together is NOT flagged here — a woven
    // shirt or blouse under a knit pullover (collar and cuffs peeking out) is a
    // hallmark quiet-luxury layer, not "two tops". The per-category caps above
    // (Tops ≤ 1, Knits ≤ 1) still stop genuine stacking like two blouses.
  });
  return failures;
}


/**
 * Check 11: Weather compliance. Second line of defense — the sampler
 * pre-filters the pool by weather, but items with sparse data (no notes,
 * generic names) can still leak through. This re-checks each picked item
 * against the selected weather and rejects overtly wrong matches.
 */
function checkWeatherCompliance(response, idMap, allItems, weather, forceIncludeIds = [], activeExclusions = []) {
  if (!weather) return [];
  // A piece she explicitly asked for is exempt: the sampler's named-piece
  // weather re-union (closet-sampler step 3) deliberately puts her named
  // items back in the pool, so failing them here would turn her own request
  // into retry-bait ("Terena Stretch Virgin Wool Pants" on a Hot day is her
  // call). The prompt tells the model to style AROUND such a piece; every
  // item she didn't ask for is still held to the weather rules below.
  // Same principle for active INCLUDE-mode toggles (owner 2026-08-19:
  // "Include Blazers" is an instruction, not a suggestion): a blazer the
  // toggle demands must not become weather retry-bait — the prompt teaches
  // lightest-option, style-for-the-heat handling instead.
  const forcedExempt = new Set(forceIncludeIds);
  const w = weather.toLowerCase();
  if (w === "any" || w === "") return [];

  const isHot = weatherMatches(w, "Hot");
  const isWarm = weatherMatches(w, "Warm");
  const isMild = weatherMatches(w, "Mild");
  const isCool = weatherMatches(w, "Cool");
  const isCold = weatherMatches(w, "Cold");
  if (!isHot && !isWarm && !isMild && !isCool && !isCold) return [];

  const failures = [];

  response.looks.forEach((look, i) => {
    (look.items || []).forEach((item) => {
      const resolved = resolveLookItem(item, idMap, allItems);
      if (!resolved) return;
      if (forcedExempt.has(resolved.id)) return;
      if (activeExclusions.length > 0 && matchesActiveInclude(resolved, activeExclusions)) return;

      // classifierNotes, not raw notes (see item-helpers NOTES POLICY):
      // pasted product copy saying "pairs with shorts/sandals" was hard-
      // failing winter-layerable camis and shirts — and even a raffia tote —
      // as "too light" in Cool/Cold, and copy mentioning "trench"/"heavy" was
      // failing bottoms out of Hot/Warm. Curated notes keep full power.
      const text = ((resolved.name || "") + " " + classifierNotes(resolved) + " " + (resolved.subcategory || "") + " " + (resolved.material || "")).toLowerCase();
      const sw = (resolved.season_weight || "").toLowerCase();
      const heavy = WEATHER_HEAVY_RE.test(text);
      const winterOnly = WEATHER_WINTER_ONLY_RE.test(text);
      // For cool/cold: reject pieces that genuinely can't be worn into warmth.
      // Tanks/sleeveless tops are intentionally NOT here — the user layers them
      // under blazers and knits, so a tank as a cold-weather base is fine. Only
      // sandals/swim/shorts (which can't be layered warm) get flagged.
      const lightOnly = /sandal|bikini|swim|shorts/i.test(text) || resolved.subcategory === "Sandals";

      if (isHot || isWarm) {
        if (resolved.category === "Knits") {
          // Match filterByWeather: in HOT no knits at all; in WARM only genuinely
          // warm knits (chunky/winter weight, heavy fabric, a pullover, or a
          // winter-tagged piece). A fine OR untagged cardigan is fine at 70-84°F.
          // The old rule failed every knit whose knit_weight wasn't exactly
          // "Fine/Summer" — including the common null case — so it rejected
          // pieces the sampler had legitimately offered, wasting retries and
          // silently dropping looks.
          // Hot: only a fine-gauge cardigan survives — it is the office layer
          // her dress code needs at 90° (item-helpers isLightCardigan; the
          // sampler's pool gate and filterByWeather read the same predicate).
          const knitTooWarm = isHot
            ? !isLightCardigan(resolved)
            : (readKnitWeight(resolved).weight === "Chunky/Winter" || heavy || resolved.subcategory === "Pullovers" || sw === "winter");
          if (knitTooWarm) {
            failures.push(`Look ${i + 1}: "${resolved.name}" is a knit — too warm for ${weather}.`);
          }
        }
        // The broad "heavy fabric" check applies to garments worn ON the body
        // (tops, bottoms, dresses). Outerwear gets evaluated by the
        // Outerwear-specific block below, which already has a finer-grained
        // notion of "actually too heavy for warm" — running both meant a
        // regular wool blazer tripped here regardless of how the Outerwear
        // block decided, defeating HC_SHOULDER's warm-weather relaxation.
        if (heavy && resolved.category !== "Outerwear") {
          failures.push(`Look ${i + 1}: "${resolved.name}" uses a heavy fabric (wool/cashmere/heavy) — wrong for ${weather}.`);
        }
        // Boots are always wrong in hot/warm. isBootItem is L3-aware (Boots,
        // Ankle, Knee-High, Over-the-Knee + name regex) — a bare
        // subcategory === "Boots" test missed boots stored under L3 labels.
        // Coats are wrong in hot, and wrong in warm only when they're
        // actually heavy (a "trench" or "duster" can read fine on a 75°F
        // day; a long wool coat doesn't).
        if (isBootItem(resolved)) {
          failures.push(`Look ${i + 1}: "${resolved.name}" (Boots) is wrong for ${weather} — pick lighter.`);
        }
        // Explicitly-light outerwear (linen/unstructured/unlined etc. in the
        // item's own name/notes/material) is the one layer allowed in HOT —
        // this matches filterByWeather's isLightOuter rule, which deliberately
        // keeps light linen/unstructured pieces in the pool for AC/evening.
        // Previously the validator hard-failed ANY Outerwear in hot while the
        // sampler kept offering these pieces and the prompt banned them — a
        // three-way contradiction that burned retries.
        const isLightOuter = LIGHT_OUTER_RE.test(
          ((resolved.name || "") + " " + classifierNotes(resolved) + " " + (resolved.material || "")).toLowerCase()
        );
        if (resolved.subcategory === "Coats") {
          const isHeavyCoat = HEAVY_COAT_RE.test(text);
          if ((isHot && !isLightOuter) || isHeavyCoat) {
            failures.push(`Look ${i + 1}: "${resolved.name}" (Coats) is wrong for ${weather} — pick lighter.`);
          }
        }
        // Outerwear in HOT: only explicitly light pieces (linen blazer,
        // unlined cotton jacket) pass; everything else fails. For warm, only
        // reject the genuinely heavy / winter pieces — a regular blazer worn
        // over a blouse for the office in 75°F is fine. Previously the warm
        // branch rejected anything that didn't literally say
        // "linen|cotton|unstructured" in its text, which combined with the
        // HC_SHOULDER rule produced unsatisfiable Work + Warm validations.
        if (resolved.category === "Outerwear") {
          const isHeavyOuter = HEAVY_OUTER_RE.test(text);
          if (isHot && !isLightOuter) {
            failures.push(`Look ${i + 1}: "${resolved.name}" is outerwear without an explicitly lightweight/unlined fabric — wrong for ${weather}. Only genuinely light linen/cotton layers work in this heat; otherwise skip the layer entirely.`);
          } else if (!isHot && isHeavyOuter) {
            failures.push(`Look ${i + 1}: "${resolved.name}" is heavy outerwear — wrong for ${weather}. Pick a lighter blazer or skip the layer.`);
          }
        }
        if (sw === "winter") {
          failures.push(`Look ${i + 1}: "${resolved.name}" is marked Winter — wrong for ${weather}.`);
        }
      }
      if (isMild) {
        // Mild is forgiving for sleeves and most layers, but the dead-of-winter
        // silhouette pieces — parka, puffer, sherpa, shearling, fleece, heavy
        // floor-length wool coats — read as a costume mismatch. Light wool
        // blazers and trenches are fine and not flagged here.
        if (winterOnly) {
          failures.push(`Look ${i + 1}: "${resolved.name}" is a winter-only piece (parka/puffer/sherpa/shearling/fleece) — wrong for ${weather}.`);
        }
        if (resolved.subcategory === "Coats" && heavy) {
          const isLight = /linen|cotton|silk|unstructured|unlined|lightweight/i.test(text);
          if (!isLight) {
            failures.push(`Look ${i + 1}: "${resolved.name}" is a heavy long coat — wrong for ${weather}. Use a blazer, trench, or skip the layer.`);
          }
        }
        if (sw === "winter") {
          failures.push(`Look ${i + 1}: "${resolved.name}" is marked Winter — wrong for ${weather}.`);
        }
      }
      if (isCool || isCold) {
        if (lightOnly) {
          failures.push(`Look ${i + 1}: "${resolved.name}" is too light for ${weather} — needs more coverage.`);
        }
        if (sw === "summer") {
          failures.push(`Look ${i + 1}: "${resolved.name}" is marked Summer — wrong for ${weather}.`);
        }
      }
    });
  });
  return failures;
}

/**
 * Check 12a (HARD): every non-Lounge look needs shoes. A bare-footed Work look
 * really is incomplete, so this stays a hard requirement.
 */
function checkShoes(response, idMap, allItems, occasion) {
  const failures = [];
  const lounge = occasion === "Lounge";
  response.looks.forEach((look, i) => {
    const cats = (look.items || []).map(item =>
      resolveLookItem(item, idMap, allItems)?.category
    ).filter(Boolean);
    if (!lounge && cats.filter(c => c === "Shoes").length === 0) {
      failures.push(`Look ${i + 1} has no shoes. Every non-lounge look needs exactly 1 pair.`);
    }
  });
  return failures;
}

/**
 * Check 12b (SOFT): a bag is a finishing touch, not a make-or-break. A missing
 * bag used to hard-fail a whole generation (and the user would then see the
 * validator's rulebook). It's a soft nudge now — the look still ships and she
 * can add a bag herself; the retry prompt still asks for one.
 */
function checkBag(response, idMap, allItems, occasion, occasionSlots) {
  if (!occasionSlots?.required?.bag) return [];
  const failures = [];
  response.looks.forEach((look, i) => {
    const bags = (look.items || []).map(item =>
      resolveLookItem(item, idMap, allItems)?.category
    ).filter(Boolean).filter(c => c === "Bags").length;
    if (bags === 0) failures.push(`Look ${i + 1} could use a bag — ${occasion} usually calls for one.`);
  });
  return failures;
}

/**
 * Check: Must-include items. When the free-text request named specific
 * pieces, the sampler resolved them to forceIncludeIds — at least one must
 * appear in the generated looks. The AI tends to substitute pieces it likes
 * better unless we enforce this hard.
 */
function checkRequestedItems(response, idMap, forceIncludeIds) {
  if (!forceIncludeIds || forceIncludeIds.length === 0) return [];
  // forceIncludeIds are real Supabase IDs; idMap is shortId → realId.
  // Named by W-ID: the retry prompt carries this line, and the inventory the
  // model picks from knows no other id.
  const requested = new Map(Object.entries(idMap).filter(([, real]) => forceIncludeIds.includes(real)).map(([short, real]) => [real, short]));
  if (requested.size === 0) return [];
  const usedRealIds = new Set();
  response.looks.forEach(look => {
    (look.items || []).forEach(item => {
      usedRealIds.add(realIdOf(item, idMap));
    });
  });
  if ([...requested.keys()].some(id => usedRealIds.has(id))) return [];
  const names = [...requested.values()].join(", ");
  return [requested.size === 1
    ? `She asked for ${names} and it is not in the answer. Build a look around it.`
    : `She asked for ${names} and none of them are in the answer. Build a look around at least one.`];
}

/**
 * Check: Coord sets — a LOCKED item (set_id && !is_separable) must appear in
 * a look that also contains at least one of its set partners. If a partner
 * exists in the sampled pool (idMap) but none are in the same look, the
 * look is split and must be rebuilt.
 */
function checkCoordSets(response, idMap, allItems) {
  const failures = [];
  const inSample = new Set(Object.values(idMap));

  response.looks.forEach((look, i) => {
    const resolved = resolveLookItems(look, idMap, allItems);

    const lookIds = new Set(resolved.map(it => it.id));
    const locked = resolved.filter(it => it.set_id && !it.is_separable);
    for (const piece of locked) {
      const partnersInSample = allItems.filter(o =>
        o.set_id === piece.set_id && o.id !== piece.id && inSample.has(o.id)
      );
      if (partnersInSample.length === 0) continue; // no partners available — AI can't be faulted
      const hasPartnerInLook = partnersInSample.some(p => lookIds.has(p.id));
      if (!hasPartnerInLook) {
        failures.push(`Look ${i + 1} uses LOCKED coord piece "${piece.name}" without any of its set partners.`);
      }
    }
  });
  return failures;
}

/**
 * Check (HC9): A dress, gown, or jumpsuit is a complete one-piece base.
 *   · No Top layered UNDER it (the bodysuit-under-a-dress mistake the user
 *     flagged). Outerwear / Knit OVER a dress is fine, so we only flag the
 *     Tops category — cardigans/pullovers (Knits) legitimately layer over.
 *   · No belt finishing a dress/jumpsuit — belts are for separates only.
 * Both are hard: the look must be rebuilt without the offending piece.
 */
/**
 * Hosiery pairing. STYLING_STATIC_PREAMBLE already states that Accessories >
 * Hosiery is "legwear layered under skirts/dresses", but nothing enforced it —
 * so the model could pair tights with tailored trousers and the look shipped
 * (owner screenshot 2026-08-02: navy tights beside black trousers on a Work
 * look, with the rationale not even mentioning them). Tights under trousers
 * aren't a taste call, they're an error.
 *
 * Bare-leg garments are what hosiery layers under: skirts, dresses, jumpsuits,
 * shorts, and skirted/dress-like sets. A full-length leg covering (trousers,
 * jeans, leggings) leaves nowhere for it to go. Hosiery is an OPTIONAL
 * accessory, so this is registered as droppable — the salvage removes the
 * tights and ships the look rather than erroring (owner's standing rule).
 */
function checkHosieryPairing(response, idMap, allItems, forceIncludeIds = []) {
  const failures = [];
  const named = new Set(forceIncludeIds);
  response.looks.forEach((look, i) => {
    const resolved = resolveLookItems(look, idMap, allItems);
    const hosiery = resolved.find(isHosieryItem);
    if (!hosiery) return;
    // Her words, 2026-12-27: never under a maxi (item-helpers isMaxiHem).
    if (withoutMaxiStockings(resolved, named) !== resolved) {
      failures.push(`Look ${i + 1} puts stockings "${hosiery.name}" under a maxi hem — she never wears stockings with a maxi skirt or dress. Drop it.`);
      return;
    }
    // Nothing on the lower half yet is a missing piece (checkLowerHalf says
    // so), not hosiery under trousers.
    if (!resolved.some(it => ["dress", "lower"].includes(getGarmentRole(it)))) return;

    const bareLeg = resolved.some(it => {
      const role = getGarmentRole(it);
      if (role === "dress") return true;                 // dresses, jumpsuits, occasionwear
      return role === "lower" && leavesLegBare(it);
    });

    if (!bareLeg) {
      failures.push(`Look ${i + 1} pairs hosiery "${hosiery.name}" with a full-length bottom — hosiery is legwear for skirts and dresses only. Drop it.`);
    }
  });
  return failures;
}

function checkDressStyling(response, idMap, allItems) {
  const failures = [];
  const DRESS_CATS = new Set(["Dresses", "Jumpsuits", "Occasionwear"]);
  const isBelt = (it) =>
    it.category === "Belts" ||
    it.subcategory === "Belts" ||
    /\bbelt\b/i.test(it.name || "");

  response.looks.forEach((look, i) => {
    const resolved = resolveLookItems(look, idMap, allItems);

    if (!resolved.some(it => DRESS_CATS.has(it.category))) return; // not a dress look

    const topUnder = resolved.find(it => it.category === "Tops");
    if (topUnder) {
      failures.push(`Look ${i + 1} layers "${topUnder.name}" (a top) under a dress/jumpsuit — remove it and finish the look another way. A dress is worn on its own; only outerwear layers over it.`);
    }
    const belt = resolved.find(isBelt);
    if (belt) {
      failures.push(`Look ${i + 1} adds belt "${belt.name}" to a dress/jumpsuit — drop the belt. Belts are for separates (trousers, skirts), not dresses.`);
    }
  });
  return failures;
}

/**
 * Check (HC7b): A COMPLETE two-piece set (top + bottom stored as one item) is a
 * full outfit base, exactly like a dress. The look must not also carry a
 * separate bottom, a separate top, or another full base — that's the "peachy
 * set + a second brown skirt" mistake. Outerwear / knit layered OVER the set is
 * fine (same as over a dress).
 */
function checkCompleteSets(response, idMap, allItems) {
  const failures = [];
  response.looks.forEach((look, i) => {
    const resolved = resolveLookItems(look, idMap, allItems);

    const set = resolved.find(isCompleteSetItem);
    if (!set) return;

    const extraBottom = resolved.find(it => it.category === "Bottoms");
    if (extraBottom) {
      failures.push(`Look ${i + 1} pairs complete set "${set.name}" with a separate bottom "${extraBottom.name}" — a two-piece set already includes its bottom. Drop the extra bottom (or drop the set and build from separates).`);
    }
    const extraTop = resolved.find(it => it.category === "Tops");
    if (extraTop) {
      failures.push(`Look ${i + 1} adds top "${extraTop.name}" to complete set "${set.name}" — the set already includes its top. Remove it; only outerwear/knit may layer over a set.`);
    }
    const otherBase = resolved.find(it => it !== set &&
      (it.category === "Dresses" || it.category === "Jumpsuits" || it.category === "Occasionwear" || isCompleteSetItem(it)));
    if (otherBase) {
      failures.push(`Look ${i + 1} combines complete set "${set.name}" with another full base "${otherBase.name}" — use only one complete base per look.`);
    }
  });
  return failures;
}

/**
 * Tank layering (SOFT). Tanks were un-banned for the dressy occasions on
 * 2026-08-06 (owner: "they're great under blazers… I'd rather it focus on the
 * notes"), with one accepted opening: nothing stopped a solo tank from
 * shipping as the only visible top at the office. The owner then asked for
 * the offered soft nudge. SOFT is deliberate — soft failures never trigger a
 * retry or an error wall on their own; they only steer the corrective prompt
 * when a retry happens for a hard reason. A shown look always beats an error,
 * and a piece's own notes may legitimately say it dresses up alone.
 *
 * Fires only for the dressy set (the four occasions tanks used to be banned
 * from), only on separates looks (a tank layered under a dress is the dress's
 * business), and only when no layer (Outerwear/Knits) is present.
 */
const TANK_LAYER_OCCASIONS = new Set(["Work", "Work Dinner", "Dinner", "Occasion"]);

function checkTankLayering(response, idMap, allItems, occasion) {
  if (!TANK_LAYER_OCCASIONS.has(occasion)) return [];
  const failures = [];
  response.looks.forEach((look, i) => {
    const resolved = resolveLookItems(look, idMap, allItems);
    const roles = resolved.map(getGarmentRole);
    if (roles.includes("dress")) return;
    const tank = resolved.find(it => it.category === "Tops" && (it.subcategory === "Tanks" || getSleeveType(it) === "sleeveless"));
    if (!tank) return;
    const hasLayer = resolved.some(it => it.category === "Outerwear" || it.category === "Knits");
    if (!hasLayer) {
      failures.push(`Look ${i + 1} styles tank "${tank.name}" as the only visible top — for ${occasion}, tanks read best layered under a blazer, jacket, or knit (see the piece's own notes). Add a layer or pick a different top.`);
    }
  });
  return failures;
}

/**
 * Check HC_SHOULDER: Work and Work Dinner looks must cover the shoulders in
 * cool/mild/cold weather. A sleeved top or sleeved dress satisfies this on its
 * own — only sleeveless pieces (tank, halter, strapless, slip dress) require
 * an Outerwear/Knits layer over them.
 *
 * Relaxed on hot/warm days — combined with the strict warm-weather rejection
 * of most outerwear and all non-summer knits this was unsatisfiable.
 */
// Her office is business professional, in every weather (owner, 2026-09-10:
// "Long sleeves, or if short sleeves or tank, I need a knit or blazer").
// This check used to stand down in Hot/Warm and accept a short sleeve alone —
// which is why the app "still didn't know her appropriate work dress" every
// summer. It now runs in every weather and only a LONG sleeve stands alone.
// It is SOFT, by her instruction ("avoid hard rules"): a soft failure never
// walls a generation, it only steers the corrective prompt when a retry
// happens for a hard reason. The prompt (HC_SHOULDER) carries the preference;
// the weather gates let a fine cardigan through in Hot so it is satisfiable.
function checkShoulderCoverage(response, idMap, allItems, occasion) {
  if (!["Work", "Work Dinner"].includes(occasion)) return [];
  const failures = [];

  response.looks.forEach((look, i) => {
    const resolved = resolveLookItems(look, idMap, allItems);

    const hasLayer = resolved.some(it =>
      it.category === "Outerwear" || it.category === "Knits"
    );
    // A long-sleeved top or long-sleeved dress/jumpsuit stands on its own.
    // getSleeveType returns "long" | "threeQuarter" | "short" | "sleeveless" | "unknown".
    const hasLongSleeve = resolved.some(it => {
      const isTop = it.category === "Tops";
      const isDress = it.category === "Dresses" || it.category === "Jumpsuits";
      if (!isTop && !isDress) return false;
      const sleeve = getSleeveType(it);
      return sleeve === "long" || sleeve === "threeQuarter";
    });
    if (!hasLayer && !hasLongSleeve) {
      failures.push(`Look ${i + 1}: ${occasion} — her office is business professional: a short-sleeve, tank, or sleeveless top takes a knit or blazer over it in every weather (the lightest she owns when it's hot, worn open). Add a Knits or Outerwear layer, or switch to a long-sleeve top (HC_SHOULDER).`);
    }
  });
  return failures;
}

/**
 * Check: active INCLUDE-mode toggles ("Include Blazers/Knits/Stockings") are
 * direct instructions — every look must carry one matching piece (owner
 * 2026-08-19: "I selected it, not as a suggestion. This is what I mean by
 * 'be smarter'"). Never an error wall on a thin closet: a type with zero
 * eligible candidates in the sampled inventory is skipped entirely, and the
 * requirement caps at the candidate count (cross-look duplicates stay
 * banned, so 1 candidate can only ever satisfy 1 look).
 */
function checkIncludeToggles(response, idMap, allItems, activeExclusions, occasionSlots, weather, forceIncludeIds = []) {
  const types = activeExclusions?.length ? activeIncludeTypes(activeExclusions) : [];
  if (types.length === 0) return [];
  const failures = [];

  for (const t of types) {
    const candidates = eligibleIncludeShortIds(t, idMap, allItems, { occasionSlots, weather, activeExclusions });
    if (candidates.length === 0) continue; // nothing to include — never fail over it
    // Stockings need a skirt or a dress to go under, and never a maxi
    // (checkHosieryPairing). With none in the inventory the toggle cannot be met, and demanding it
    // loops every retry into the hosiery check — never fail over that.
    if (t.group === "legwear" && !inventoryHasStockingHem(idMap, allItems)) continue;

    const lacking = [];
    let satisfied = 0;
    response.looks.forEach((look, i) => {
      const has = (look.items || []).some(item => {
        const resolved = resolveLookItem(item, idMap, allItems);
        return resolved && t.match(resolved);
      });
      // The maxi she named outranks the toggle: that look goes bare-legged.
      const namedMaxi = t.group === "legwear" && resolveLookItems(look, idMap, allItems)
        .some(it => isMaxiHem(it) && forceIncludeIds.includes(it.id));
      if (has || namedMaxi) satisfied++;
      else lacking.push(i);
    });

    // Can't demand more distinct pieces than exist (HC4 forbids reuse).
    const required = Math.min(response.looks.length, candidates.length);
    for (const i of lacking.slice(0, Math.max(0, required - satisfied))) {
      const how = t.group === "legwear"
        ? "Build the look on a mini or midi skirt or dress (hosiery never goes with full-length trousers or a maxi) and add one pair"
        : "In heat, pick the lightest and style it worn open or over the shoulders";
      failures.push(`Look ${i + 1} must include a ${t.label.replace(/s$/, "")} — her "Include ${t.label}" toggle is ON (a direct instruction, not a suggestion). Eligible: ${candidates.slice(0, 8).join(", ")}. ${how}.`);
    }
  }
  return failures;
}

function inventoryHasStockingHem(idMap, allItems) {
  const byId = itemIdIndex(allItems);
  return Object.values(idMap).some(realId => {
    const it = byId.get(String(realId));
    return isSkirtOrDressItem(it) && !isMaxiHem(it);
  });
}

// A completion that has to CHOOSE a piece prefers one that is not resting this
// tap (shown in the last few taps, or a near-twin was — `restShortIds`), and
// falls back to a resting one only when nothing fresh fits. The rotation line
// asks the model; this holds the same preference when the app adds the piece.
function freshFirst(ids, resting) {
  if (!resting || !resting.size) return ids;
  return [...ids.filter(id => !resting.has(id)), ...ids.filter(id => resting.has(id))];
}
const restingSetOf = (ctx) => ctx?.restingShortIds instanceof Set ? ctx.restingShortIds : new Set(ctx?.restingShortIds || []);

// Candidate short-IDs for an include type: in the sampled inventory, matching
// the type, and individually clean for this occasion/weather/filters context
// (include-matched items are weather-exempt inside that probe, so a crepe
// blazer on a Hot day still counts). Shared by checkIncludeToggles and
// salvageByAddingIncludes so the check never demands what the salvage can't add.
function eligibleIncludeShortIds(t, idMap, allItems, { occasionSlots, weather, activeExclusions = [] } = {}) {
  const out = [];
  const byId = itemIdIndex(allItems);
  for (const [shortId, realId] of Object.entries(idMap)) {
    const item = byId.get(String(realId));
    if (!item || !t.match(item)) continue;
    if (itemViolatesContext(shortId, idMap, allItems, { weather, activeExclusions, occasionSlots })) continue;
    out.push(shortId);
  }
  return out;
}

// ── Run all checks ───────────────────────────────────────────────────────────
// Exported so the offline style-me-matrix script can probe every
// (occasion × weather) cell for unsatisfiable rule combinations without
// burning real API tokens.


export function runAllChecks(response, idMap, allItems, activeExclusions, occasionSlots, occasion, weather, forceIncludeIds = [], onlyRescueIds = []) {
  const allFailures = [];

  // Hard checks (must pass)
  allFailures.push(...checkStructure(response).map(f => ({ type: "structure", message: f, hard: true })));
  if (allFailures.some(f => f.type === "structure")) return allFailures; // Can't proceed if structure is broken

  allFailures.push(...checkItemsExist(response, idMap).map(f => ({ type: "items_exist", message: f, hard: true })));
  allFailures.push(...checkNoDuplicates(response, idMap, forceIncludeIds).map(f => ({ type: "no_duplicates", message: f, hard: true })));
  allFailures.push(...checkLowerHalf(response, idMap, allItems).map(f => ({ type: "lower_half", message: f, hard: true })));
  allFailures.push(...checkUpperHalf(response, idMap, allItems).map(f => ({ type: "upper_half", message: f, hard: true })));
  allFailures.push(...checkExclusions(response, idMap, allItems, activeExclusions).map(f => ({ type: "exclusions", message: f, hard: true })));
  // Occasion check exempts both free-text-requested items AND items an "Only"
  // toggle rescued past the occasion's subcategory bans in the sampler —
  // re-rejecting either here would undo the override and burn every retry.
  allFailures.push(...checkOccasion(response, idMap, allItems, occasionSlots, [...forceIncludeIds, ...onlyRescueIds]).map(f => ({ type: "occasion", message: f, hard: true })));
  // Category balance: only physically-unwearable stacking stays hard — two
  // pairs of Shoes or two Bottoms in one look can't be worn together and must
  // be rebuilt. Everything else the caps catch (an extra accessory, a second
  // knit layer, doubled outerwear) is a taste-level nit: a shown look beats an
  // error, so those demote to soft (owner request — stop forcing errors over
  // aesthetics). Soft failures never trigger retries; they only inform the
  // corrective prompt when a retry happens for a hard reason.
  checkCategoryBalance(response, idMap, allItems, weather).forEach(f => {
    allFailures.push({ type: "category_balance", message: f, hard: isStructuralBalance(f) });
  });
  allFailures.push(...checkWeatherCompliance(response, idMap, allItems, weather, forceIncludeIds, activeExclusions).map(f => ({ type: "weather", message: f, hard: true })));
  // Include-mode toggles ("Include Blazers") are direct instructions — every
  // look must carry one when eligible candidates exist in the inventory
  // (owner 2026-08-19: "I selected it, not as a suggestion"). Hard, like
  // checkShoes: a MISSING-piece failure with its own add-salvage
  // (salvageByAddingIncludes), so it can complete a look instead of walling.
  allFailures.push(...checkIncludeToggles(response, idMap, allItems, activeExclusions, occasionSlots, weather, forceIncludeIds).map(f => ({ type: "include_toggle", message: f, hard: true })));
  allFailures.push(...checkShoes(response, idMap, allItems, occasion).map(f => ({ type: "shoes", message: f, hard: true })));
  allFailures.push(...checkBag(response, idMap, allItems, occasion, occasionSlots).map(f => ({ type: "bag", message: f, hard: false })));
  allFailures.push(...checkCoordSets(response, idMap, allItems).map(f => ({ type: "coord_sets", message: f, hard: true })));
  allFailures.push(...checkDressStyling(response, idMap, allItems).map(f => ({ type: "dress_styling", message: f, hard: true })));
  allFailures.push(...checkHosieryPairing(response, idMap, allItems, forceIncludeIds).map(f => ({ type: "hosiery", message: f, hard: true })));
  allFailures.push(...checkCompleteSets(response, idMap, allItems).map(f => ({ type: "complete_sets", message: f, hard: true })));
  allFailures.push(...checkRequestedItems(response, idMap, forceIncludeIds).map(f => ({ type: "requested_items", message: f, hard: true })));
  allFailures.push(...checkTankLayering(response, idMap, allItems, occasion).map(f => ({ type: "tank_layering", message: f, hard: false })));
  // Office coverage is her PREFERENCE, held in every weather, and soft by her
  // instruction — it steers retries, it never walls a generation.
  allFailures.push(...checkShoulderCoverage(response, idMap, allItems, occasion).map(f => ({ type: "shoulder_coverage", message: f, hard: false })));

  // Under-minimum item count is hard — a look with only accessories/outerwear and no clothing is invalid.
  // Over-maximum is soft — acceptable to show, just noisy.
  checkItemCount(response, idMap, allItems).forEach(f => {
    const isUnder = f.includes("minimum");
    allFailures.push({ type: "item_count", message: f, hard: isUnder });
  });

  // Soft checks (warn, trigger retry, but won't throw after MAX_RETRIES)
  allFailures.push(...checkHeroDiversity(response, idMap, allItems).map(f => ({ type: "hero_diversity", message: f, hard: false })));

  return allFailures;
}

// ── Item-drop salvage ────────────────────────────────────────────────────────
// Last-resort recovery before the error wall: many hard failures name ONE
// offending item (a winter-tagged piece on a warm day, a banned subcategory,
// a top layered under a dress, a second pair of shoes). Dropping just that
// item usually leaves a wearable look — and a shown look always beats an
// error (owner's standing rule). The caller re-runs the full check suite on
// the trimmed looks; salvage only ships if the result is genuinely clean.

// Failure types whose message quotes the removable item's name. shoes /
// lower_half / upper_half / shoulder_coverage failures are about something
// MISSING and can't be fixed by removal, so they're deliberately absent.
const DROPPABLE_TYPES = new Set(["exclusions", "occasion", "weather", "dress_styling", "hosiery"]);

export function salvageByDroppingItems(parsed, failures, idMap, allItems) {
  if (!parsed?.looks?.length) return null;
  const looks = parsed.looks.map(l => ({
    ...l,
    items: Array.isArray(l.items) ? [...l.items] : l.items,
  }));
  let droppedAny = false;

  const resolveItem = (lookItem) => resolveLookItem(lookItem, idMap, allItems);
  const dropByName = (look, name) => {
    const idx = look.items.findIndex(it => resolveItem(it)?.name === name);
    if (idx !== -1) { look.items.splice(idx, 1); droppedAny = true; }
  };

  for (const f of failures) {
    if (!f.hard) continue;
    const lookMatch = f.message.match(/^Look (\d+)/);
    if (!lookMatch) continue;
    const look = looks[parseInt(lookMatch[1], 10) - 1];
    if (!look || !Array.isArray(look.items)) continue;

    if (DROPPABLE_TYPES.has(f.type)) {
      // The offender is the FIRST quoted name ('…' or "…") in the message.
      const nameMatch = f.message.match(/'([^']+)'|"([^"]+)"/);
      const offender = nameMatch && (nameMatch[1] || nameMatch[2]);
      if (offender) dropByName(look, offender);
    } else if (f.type === "complete_sets") {
      // Here the first quote is the SET (which stays); the extra piece is the
      // second quoted name in each message variant.
      const extra = f.message.match(/separate bottom "([^"]+)"|adds top "([^"]+)" to|another full base "([^"]+)"/);
      const offender = extra && (extra[1] || extra[2] || extra[3]);
      if (offender) dropByName(look, offender);
    } else if (f.type === "category_balance") {
      // "Look N has X Shoes items (max 1 allowed)" — keep the first of the
      // category, trim the rest. Only Shoes/Bottoms stacking is hard.
      const catMatch = f.message.match(/has \d+ (Shoes|Bottoms) items/);
      if (!catMatch) continue;
      let kept = 0;
      look.items = look.items.filter(it => {
        if (resolveItem(it)?.category !== catMatch[1]) return true;
        kept++;
        if (kept > 1) { droppedAny = true; return false; }
        return true;
      });
    }
  }
  return droppedAny ? { ...parsed, looks } : null;
}

// ── Slot eligibility ─────────────────────────────────────────────────────────
// Short-IDs from the sampled pool that could legitimately fill a structural
// slot ("shoes" / "lower_half" / "upper_half") under the current occasion,
// weather, and exclusion filters. Used by the retry prompt (to point the model
// at real acceptable picks instead of re-sending the same contradiction) and
// by the add-a-shoe salvage below.
const SLOT_ROLES = {
  shoes: new Set(["shoes"]),
  lower_half: new Set(["lower", "dress"]),
  upper_half: new Set(["upper"]),
};

// Which slot a look item occupies, for swap purposes. Only structurally
// REQUIRED slots are listed: dropping one of these turns a fixable "wrong
// item" failure into an unfixable "missing piece" one, so these must be
// swapped rather than removed. Bags/accessories/outerwear are absent on
// purpose — they're optional, so dropping them is always safe.
const ROLE_TO_SLOT = { shoes: "shoes", lower: "lower_half", dress: "lower_half", upper: "upper_half" };

// Does this single item, on its own, violate the per-item weather / exclusion /
// occasion rules? Probing the REAL check functions with a one-item look keeps
// this honest — an inlined copy of the rules is exactly what let a "no boots in
// heat" shortcut pass a wool trouser as a valid warm-weather swap.
function itemViolatesContext(shortId, idMap, allItems, { weather, activeExclusions = [], occasionSlots, forceIncludeIds = [] } = {}) {
  const probe = { looks: [{ items: [{ id: shortId, role: "supporting" }] }] };
  if (checkWeatherCompliance(probe, idMap, allItems, weather, forceIncludeIds, activeExclusions).length > 0) return true;
  if (activeExclusions.length > 0 && checkExclusions(probe, idMap, allItems, activeExclusions).length > 0) return true;
  if (checkOccasion(probe, idMap, allItems, occasionSlots, forceIncludeIds).length > 0) return true;
  return false;
}

function eligibleShortIdsForSlot(slotType, idMap, allItems, { occasionSlots, weather, activeExclusions = [], forceIncludeIds = [] } = {}) {
  const roles = SLOT_ROLES[slotType];
  if (!roles) return [];
  const bannedCats = new Set(occasionSlots?.banned?.categories || []);
  const bannedSubs = new Set(occasionSlots?.banned?.subcategories || []);
  const out = [];
  const byId = itemIdIndex(allItems);
  for (const [shortId, realId] of Object.entries(idMap)) {
    const item = byId.get(String(realId));
    if (!item) continue;
    if (!roles.has(getGarmentRole(item))) continue;
    if (bannedCats.has(item.category) || bannedSubs.has(item.subcategory)) continue;
    if (activeExclusions.length > 0 && explainFilterViolation(item, activeExclusions)) continue;
    // Full per-item weather/exclusion/occasion verdict, not a footwear-only
    // shortcut: a candidate offered for the lower_half or upper_half slot has
    // to survive the same heavy-fabric rules the validator will apply to it.
    if (itemViolatesContext(shortId, idMap, allItems, { weather, activeExclusions, occasionSlots, forceIncludeIds })) continue;
    out.push(shortId);
  }
  return out;
}

// ── Item-swap salvage ────────────────────────────────────────────────────────
// Runs BEFORE the item-drop salvage. When a hard failure names one offending
// item that occupies a REQUIRED slot (shoes, bottom/dress, top), removing it
// converts "wrong item" into "missing piece" — and only shoes have an add-back
// path, so a dropped bottom dooms the whole tap. Production 2026-08-02
// 18:22–18:25 UTC: three Work+Warm generations died exactly this way (a boot
// wrong for Warm was dropped, leaving a shoe-less 2-item look; in one case the
// wool trousers went too, leaving a single item).
//
// So: replace the offender IN PLACE with an eligible piece of the same slot,
// preserving item count and slot coverage. All swaps are applied, then the
// CALLER re-runs the full check suite and ships only if the result is clean —
// same contract as the drop salvage. Offenders in optional slots are left
// alone for the drop salvage to handle.
export function salvageBySwappingItems(parsed, failures, idMap, allItems, ctx = {}) {
  const { activeExclusions = [], occasionSlots = {}, weather = "", forceIncludeIds = [] } = ctx;
  if (!parsed?.looks?.length) return null;

  const looks = parsed.looks.map(l => ({
    ...l,
    items: Array.isArray(l.items) ? [...l.items] : l.items,
  }));

  // Every short-ID already in play anywhere in the response — HC4 forbids reuse.
  const usedShortIds = new Set();
  looks.forEach(l => (l.items || []).forEach(it => usedShortIds.add(cleanLookItemId(it))));

  const candidatesBySlot = new Map();
  const candidatesFor = (slot) => {
    if (!candidatesBySlot.has(slot)) {
      candidatesBySlot.set(slot, freshFirst(eligibleShortIdsForSlot(slot, idMap, allItems,
        { occasionSlots, weather, activeExclusions, forceIncludeIds }), restingSetOf(ctx)));
    }
    return candidatesBySlot.get(slot);
  };

  let swappedAny = false;

  for (const f of failures) {
    if (!f.hard || !DROPPABLE_TYPES.has(f.type)) continue;
    const lookMatch = f.message.match(/^Look (\d+)/);
    if (!lookMatch) continue;
    const look = looks[parseInt(lookMatch[1], 10) - 1];
    if (!look || !Array.isArray(look.items)) continue;

    const nameMatch = f.message.match(/'([^']+)'|"([^"]+)"/);
    const offender = nameMatch && (nameMatch[1] || nameMatch[2]);
    if (!offender) continue;

    const idx = look.items.findIndex(it => resolveLookItem(it, idMap, allItems)?.name === offender);
    if (idx === -1) continue;

    const offenderRole = getGarmentRole(resolveLookItem(look.items[idx], idMap, allItems));
    const slot = ROLE_TO_SLOT[offenderRole];
    if (f.type === "hosiery") {
      // Stockings under a maxi. When she asked for stockings the hem gives
      // way; otherwise a bag takes their place, so a three-piece look stays one.
      const at = (sid) => itemIdIndex(allItems).get(String(idMap?.[sid] || sid));
      const maxiIdx = look.items.findIndex(it => isMaxiHem(resolveLookItem(it, idMap, allItems)));
      if (maxiIdx === -1) continue;
      const asked = activeExclusions.length > 0 && matchesActiveInclude(resolveLookItem(look.items[idx], idMap, allItems), activeExclusions);
      const maxiRole = getGarmentRole(at(cleanLookItemId(look.items[maxiIdx])));
      const swapAt = asked ? maxiIdx : idx;
      const next = asked
        ? candidatesFor("lower_half").find(id => !usedShortIds.has(id) && getGarmentRole(at(id)) === maxiRole && isSkirtOrDressItem(at(id)) && !isMaxiHem(at(id)))
        : look.items.length <= 3 && !look.items.some(it => resolveLookItem(it, idMap, allItems)?.category === "Bags")
          ? freshFirst(Object.keys(idMap).filter(id => at(id)?.category === "Bags"), restingSetOf(ctx))
              .find(id => !usedShortIds.has(id) && !itemViolatesContext(id, idMap, allItems, { weather, activeExclusions, occasionSlots, forceIncludeIds }))
          : null;
      if (!next) continue;
      look.items[swapAt] = { id: next, role: asked ? (look.items[swapAt].role || "supporting") : "finishing" };
      usedShortIds.add(next);
      swappedAny = true;
      continue;
    }
    if (!slot) continue;   // optional piece — the drop salvage handles it

    // Like-for-like only. The lower_half slot legitimately accepts both a
    // bottom and a dress when building a look from scratch, but swapping a
    // trouser for a DRESS in a look that still has its own top just trades a
    // weather failure for a top-under-dress one. Match the offender's role.
    const replacement = candidatesFor(slot).find(id =>
      !usedShortIds.has(id) &&
      getGarmentRole(itemIdIndex(allItems).get(String(idMap?.[id] || id))) === offenderRole
    );
    if (!replacement) continue;  // nothing eligible; fall through to the drop salvage

    const prev = look.items[idx];
    const role = typeof prev === "string" ? "supporting" : (prev.role || "supporting");
    look.items[idx] = { id: replacement, role };
    usedShortIds.delete(cleanLookItemId(prev));
    usedShortIds.add(replacement);
    swappedAny = true;
  }

  return swappedAny ? { ...parsed, looks } : null;
}

// ── Add-a-shoe salvage ───────────────────────────────────────────────────────
// Complement to the item-drop salvage: shoes are a MISSING-piece failure, so
// dropping can never fix them — but the pool almost always contains an
// acceptable pair. When a look's only hard problem is "no shoes" (the Work+Hot
// incident: the prompt's weather block contradicted the occasion ban, so the
// model omitted footwear entirely and every retry re-sent the same
// contradiction), add an unused, occasion/weather/exclusion-eligible shoe and
// keep the addition only if the completed look re-validates clean.
export function salvageByAddingShoes(parsed, failures, idMap, allItems, ctx = {}) {
  const { activeExclusions = [], occasionSlots = {}, occasion = "Work", weather = "", onlyRescueIds = [], forceIncludeIds = [] } = ctx;
  if (!parsed?.looks?.length) return null;

  const shoeFailures = failures.filter(f => f.hard && f.type === "shoes");
  if (shoeFailures.length === 0) return null;

  const missing = new Set();
  for (const f of shoeFailures) {
    const m = f.message.match(/^Look (\d+)/);
    if (m) missing.add(parseInt(m[1], 10) - 1);
  }
  if (missing.size === 0) return null;

  // Every short-ID already used anywhere in the response — HC4 forbids reuse.
  const usedShortIds = new Set();
  parsed.looks.forEach(l => (l.items || []).forEach(item => {
    usedShortIds.add(cleanLookItemId(item));
  }));

  const candidates = freshFirst(eligibleShortIdsForSlot("shoes", idMap, allItems, { occasionSlots, weather, activeExclusions }), restingSetOf(ctx));

  const looks = parsed.looks.map(l => ({
    ...l,
    items: Array.isArray(l.items) ? [...l.items] : l.items,
  }));
  let addedAny = false;

  for (const idx of missing) {
    const look = looks[idx];
    if (!look || !Array.isArray(look.items)) continue;
    for (const shortId of candidates) {
      if (usedShortIds.has(shortId)) continue;
      const candidateLook = { ...look, items: [...look.items, { id: shortId, role: "supporting" }] };
      // Full per-look re-check: accept a shoe only if it leaves THIS look
      // completely clean — which also means salvage never ships a look whose
      // problems went beyond the missing shoes. (forceIncludeIds is
      // deliberately [] here: that check is response-wide and the caller's
      // full recheck re-verifies it.)
      const check = runAllChecks({ looks: [candidateLook] }, idMap, allItems, activeExclusions, occasionSlots, occasion, weather, forceIncludeIds, onlyRescueIds);
      if (!check.some(f => f.hard)) {
        looks[idx] = candidateLook;
        usedShortIds.add(shortId);
        addedAny = true;
        break;
      }
    }
  }
  return addedAny ? { ...parsed, looks } : null;
}

// ── Add-an-include salvage ───────────────────────────────────────────────────
// Same missing-piece logic as salvageByAddingShoes, for the include-toggle
// check: when a look lacks the layer an active "Include Blazers/…" toggle
// demands, add an unused eligible candidate rather than walling or dropping
// the look. Runs BEFORE the shoe salvage so a look missing both gets its
// layer first, then its shoe — its per-look recheck therefore tolerates a
// still-pending shoes failure (the shoe salvage completes it next).
export function salvageByAddingIncludes(parsed, failures, idMap, allItems, ctx = {}) {
  const { activeExclusions = [], occasionSlots = {}, occasion = "Work", weather = "", onlyRescueIds = [], forceIncludeIds = [] } = ctx;
  if (!parsed?.looks?.length) return null;
  if (!failures.some(f => f.hard && f.type === "include_toggle")) return null;

  const types = activeExclusions?.length ? activeIncludeTypes(activeExclusions) : [];
  if (types.length === 0) return null;

  // Every short-ID already used anywhere in the response — HC4 forbids reuse.
  const usedShortIds = new Set();
  parsed.looks.forEach(l => (l.items || []).forEach(item => usedShortIds.add(cleanLookItemId(item))));

  const looks = parsed.looks.map(l => ({
    ...l,
    items: Array.isArray(l.items) ? [...l.items] : l.items,
  }));
  let addedAny = false;

  for (const t of types) {
    const candidates = freshFirst(eligibleIncludeShortIds(t, idMap, allItems, { occasionSlots, weather, activeExclusions }), restingSetOf(ctx));
    if (candidates.length === 0) continue;
    looks.forEach((look, idx) => {
      if (!Array.isArray(look.items)) return;
      const has = look.items.some(item => {
        const resolved = resolveLookItem(item, idMap, allItems);
        return resolved && t.match(resolved);
      });
      if (has) return;
      for (const shortId of candidates) {
        if (usedShortIds.has(shortId)) continue;
        const candidateLook = { ...look, items: [...look.items, { id: shortId, role: "supporting" }] };
        const check = runAllChecks({ looks: [candidateLook] }, idMap, allItems, activeExclusions, occasionSlots, occasion, weather, forceIncludeIds, onlyRescueIds);
        if (!check.some(f => f.hard && f.type !== "shoes")) {
          looks[idx] = candidateLook;
          usedShortIds.add(shortId);
          addedAny = true;
          break;
        }
      }
    });
  }
  return addedAny ? { ...parsed, looks } : null;
}

// ── Office-coverage completion ───────────────────────────────────────────────
// Her office is business professional, in every weather, and the check for
// it is SOFT (her instruction: no hard rules). A soft failure never reaches
// the model unless a hard failure forces a retry — so on its own it would let
// a bare-shouldered Work look ship in October exactly as it did in July. The
// answer is not a rule; it is the same move a stylist makes in the fitting
// room: add the layer. When a Work / Work Dinner look has a short-sleeve,
// tank, or sleeveless top and no layer, add the best eligible Knits /
// Outerwear piece from the pool — a blazer first (the office default), then a
// cardigan, then a jacket — that survives the weather, occasion, and exclusion
// checks for that look, isn't used elsewhere in the response, and clears the
// finding. Runs on every look the generator is about to ship (streamed or
// final) and returns null when nothing changed, so a long-sleeve look is
// untouched and a pool with no viable layer ships the look as-is (soft).
const LAYER_RANK = (item) =>
  isBlazerItem(item) ? 0
  : item.category === "Knits" && item.subcategory === "Cardigans" ? 1
  : item.subcategory === "Jackets" ? 2
  : item.category === "Outerwear" ? 3
  : 4;

export function completeOfficeCoverage(parsed, idMap, allItems, ctx = {}) {
  const { activeExclusions = [], occasionSlots = {}, occasion = "Work", weather = "", forceIncludeIds = [], onlyRescueIds = [], usedShortIds: externalUsed = null, trendText = "" } = ctx;
  if (!parsed?.looks?.length) return null;
  if (!["Work", "Work Dinner"].includes(occasion)) return null;
  // WHICH layer reads now comes from the season's research (owner,
  // 2026-11-22: completion should pull "from live trends and styles than hard
  // rules"); LAYER_RANK is the stylist's default when the brief is silent.
  const layerWords = trendWordsFor(trendText, LAYER_LINE);
  const resting = restingSetOf(ctx);

  const usedShortIds = new Set(externalUsed ? [...externalUsed] : []);
  parsed.looks.forEach(l => (l.items || []).forEach(item => usedShortIds.add(cleanLookItemId(item))));

  // Candidate layers, best first, each already vetted per-item against the
  // weather / exclusion / occasion rules (a wool blazer never reaches a Hot
  // look; a fine cardigan does — see isLightCardigan).
  const byId = itemIdIndex(allItems);
  const candidates = [];
  for (const [shortId, realId] of Object.entries(idMap)) {
    const item = byId.get(String(realId));
    if (!item) continue;
    if (item.category !== "Outerwear" && item.category !== "Knits") continue;
    if (item.category === "Knits" && item.subcategory !== "Cardigans") continue; // a pullover is a top, not a layer over one
    if (itemViolatesContext(shortId, idMap, allItems, { weather, activeExclusions, occasionSlots, forceIncludeIds })) continue;
    candidates.push({ shortId, rank: LAYER_RANK(item), trend: trendPieceScore(item, layerWords), resting: resting.has(shortId) ? 1 : 0 });
  }
  if (candidates.length === 0) return null;
  candidates.sort((a, b) => a.resting - b.resting || b.trend - a.trend || a.rank - b.rank);

  const looks = parsed.looks.map(l => ({ ...l, items: Array.isArray(l.items) ? [...l.items] : l.items }));
  let addedAny = false;
  looks.forEach((look, idx) => {
    if (!Array.isArray(look.items)) return;
    if (checkShoulderCoverage({ looks: [look] }, idMap, allItems, occasion).length === 0) return;
    // Complete only when the top is KNOWN to need it. An untagged blouse
    // reads "unknown" — it may well be long-sleeved — and forcing a cardigan
    // over it would be the app over-ruling her closet. The soft finding
    // still steers a retry; the chat says "check the sleeve".
    const resolved = resolveLookItems(look, idMap, allItems);
    const knownBare = resolved.some(it => {
      if (it.category !== "Tops" && it.category !== "Dresses" && it.category !== "Jumpsuits") return false;
      const sleeve = getSleeveType(it);
      return sleeve === "short" || sleeve === "sleeveless";
    });
    if (!knownBare) return;
    for (const { shortId } of candidates) {
      if (usedShortIds.has(shortId)) continue;
      const candidateLook = { ...look, items: [...look.items, { id: shortId, role: "supporting" }] };
      const check = runAllChecks({ looks: [candidateLook] }, idMap, allItems, activeExclusions, occasionSlots, occasion, weather, forceIncludeIds, onlyRescueIds);
      if (check.some(f => f.hard)) continue;
      if (check.some(f => f.type === "shoulder_coverage")) continue;
      looks[idx] = candidateLook;
      usedShortIds.add(shortId);
      addedAny = true;
      break;
    }
  });
  return addedAny ? { ...parsed, looks } : null;
}

// ── No booties under a hem (owner, 2026-11-22) ───────────────────────────────
// "MAKE SURE booties never get shown with skirts." Held like the office layer:
// by completion on every look about to ship (streamed or final), never by
// refusing the look. The swap itself is utils/hemShoes.js, the one reader the
// packer and the trip looks use too; here it only translates W-ids. The
// replacement is drawn from this request's inventory, vetted per item against
// the weather / exclusion / occasion context, preferring a shoe no other look
// in the answer wears. Returns null when nothing changed.
export function completeHemShoes(parsed, idMap, allItems, ctx = {}) {
  const { activeExclusions = [], occasionSlots = {}, weather = "", forceIncludeIds = [], usedShortIds: externalUsed = null, trendText = "" } = ctx;
  if (!parsed?.looks?.length) return null;
  const byId = itemIdIndex(allItems);
  const shortOf = new Map();
  const pool = [], anyShoe = [];
  for (const [shortId, realId] of Object.entries(idMap)) {
    const item = byId.get(String(realId));
    if (!item || item.category !== "Shoes") continue;
    if (itemViolatesContext(shortId, idMap, allItems, { weather, activeExclusions, occasionSlots: {}, forceIncludeIds })) continue;
    shortOf.set(item.id, shortId);
    anyShoe.push(item);
    if (itemViolatesContext(shortId, idMap, allItems, { weather, activeExclusions, occasionSlots, forceIncludeIds })) continue;
    pool.push(item);
  }
  const usedElsewhere = new Set(externalUsed ? [...externalUsed] : []);
  parsed.looks.forEach(l => (l.items || []).forEach(it => usedElsewhere.add(cleanLookItemId(it))));
  const avoidIds = new Set(pool.filter(s => usedElsewhere.has(shortOf.get(s.id))).map(s => s.id));
  const restingHem = restingSetOf(ctx);
  const freshPool = pool.filter(s => !restingHem.has(shortOf.get(s.id)));
  let changed = false;
  const looks = parsed.looks.map(look => {
    if (!Array.isArray(look.items)) return look;
    const resolved = resolveLookItems(look, idMap, allItems);
    let fixed = freshPool.length && freshPool.length < pool.length
      ? fixBootiesUnderHems(resolved, freshPool, { weather, avoidIds, trendText }) : resolved;
    // This runs last, after the shoe salvage, so a swap that finds nothing
    // would ship a look with no shoes. Reach wider before that: every shoe
    // this room allows, then every shoe her own filters allow.
    const hasShoe = (l) => l.some(it => it.category === "Shoes");
    for (const wider of [pool, anyShoe]) {
      if (fixed !== resolved && hasShoe(fixed)) break;
      fixed = fixBootiesUnderHems(resolved, wider, { weather, avoidIds, trendText });
    }
    if (fixed === resolved) return look;
    const keep = new Set(fixed.map(it => it.id));
    const items = look.items.filter(li => {
      const it = resolveLookItem(li, idMap, allItems);
      return !it || keep.has(it.id);
    });
    for (const it of fixed) {
      if (!resolved.some(r => r.id === it.id) && shortOf.has(it.id)) items.push({ id: shortOf.get(it.id), role: "supporting" });
    }
    changed = true;
    return { ...look, items };
  });
  return changed ? { ...parsed, looks } : null;
}

// ── Normalize response ───────────────────────────────────────────────────────
// Handle both old format (items as string[]) and new format (items as {id, role}[])

function normalizeResponse(parsed) {
  if (!parsed.looks) return parsed;
  let strippedTotal = 0;
  parsed.looks = parsed.looks.map(look => {
    if (!look.items) return look;
    // Filter out anything whose id isn't a valid W-ID (W001, W014, etc.).
    // The model occasionally hallucinates real-looking IDs (timestamp_random
    // suffixes) that aren't in the sampled inventory. Stripping them at the
    // normalize step means downstream validators see only legitimate items;
    // if a look ends up undersized, HC2 catches it and triggers a retry with
    // an explicit "use only W-IDs" prompt.
    //
    // Sonnet 4-6 occasionally drops leading zeros ("W51" instead of "W051").
    // Pad to 3 digits so the validator's W001-padded idMap matches what the
    // AI returned — without this every unpadded W-ID was triggering a false
    // "non-existent item" failure.
    const normalizeWId = (id) => {
      const m = String(id).match(/^W(\d{1,3})$/i);
      return m ? `W${m[1].padStart(3, "0")}` : id;
    };
    const before = look.items.length;
    look.items = look.items
      .map(item => {
        if (typeof item === "string") {
          const cleaned = item.replace(/^ID:/i, "").trim();
          return { id: normalizeWId(cleaned), role: "supporting" };
        }
        if (item.id) {
          item.id = normalizeWId(String(item.id).replace(/^ID:/i, "").trim());
        }
        return item;
      })
      .filter(item => /^W\d{1,3}$/.test(item.id));
    strippedTotal += before - look.items.length;
    // Fill in defaults for missing new-format fields
    if (!look.vibe) look.vibe = look.mood || "";
    if (!look.silhouette) look.silhouette = "";
    if (!look.focal_point) look.focal_point = "";
    if (!look.color_strategy) look.color_strategy = look.colorStory || "";
    if (!look.texture_story) look.texture_story = "";
    if (!look.rationale) look.rationale = look.reasoning || look.styling || "";
    look.rationale = scrubRationale(look.rationale);
    return look;
  });
  // The top-level `notes` field is internal — never surface salvage/retry
  // commentary to the user. App.jsx no longer renders it, but clear it here
  // too so downstream consumers (saved looks, planner) don't see it either.
  delete parsed.notes;
  // Side-channel: how many items were dropped for having non-W-ID format.
  // The retry loop uses this to send the model an unambiguous corrective
  // prompt without echoing the bad IDs back (which only encourages copying).
  parsed.__strippedInvalidIds = strippedTotal;
  return parsed;
}

// Defensive cleanup of rationale prose. The model still occasionally drops in
// "LOOK 1:" prefixes, all-caps section labels (TEXTURE HERO:, VOLUME BELOW:,
// OUTERWEAR HERO:, etc.), and W-ID parentheticals — patterns we explicitly
// disallow in the prompt. Strip them client-side as a fallback so users never
// see debug-style text.
function scrubRationale(text) {
  if (!text) return "";
  let out = String(text).trim();
  // Drop a leading "Look 1:" / "LOOK 2:" / "Look #1 —" prefix.
  out = out.replace(/^\s*look\s*#?\s*\d+\s*[:\-—–.]\s*/i, "");
  // Drop ALL-CAPS section labels followed by colon — at start of string OR
  // after a sentence boundary. Matches "TEXTURE HERO:", "VOLUME BELOW:",
  // "OUTERWEAR HERO:", "TONAL color approach:", etc. Allow up to 5 words,
  // each starting uppercase, ≤2 lowercase chars total.
  out = out.replace(/(^|[.!?]\s+|\n)(?:[A-Z][A-Z0-9+\-/]{1,}(?:\s+[A-Z][A-Z0-9+\-/]{1,}){0,4}(?:\s+[a-z]{2,12}){0,2}\s*:\s*)/g, "$1");
  // Strip "✦" markers, leading dashes / asterisks the model uses for fake bullets.
  out = out.replace(/(^|\n)\s*[•✦*\-–]\s+/g, "$1");
  // Strip W-ID parentheticals: "(W055)", " W093", "(W030, W055)".
  out = out.replace(/\s*\((?:W\d{2,4}(?:\s*,\s*W\d{2,4})*)\)/gi, "");
  out = out.replace(/\bW\d{2,4}\b/g, "");
  // Collapse multiple spaces / leftover whitespace.
  out = out.replace(/\s{2,}/g, " ").replace(/\s+([.,;:!?])/g, "$1").trim();
  return out;
}

// ── Partial-look extractor for streaming ────────────────────────────────────
// Scans an accumulating partial-JSON string for complete look objects and
// returns all it finds. Uses brace-depth counting so it doesn't need a full
// JSON parser — safe to call on every SSE delta.
//
// Depth model (scanning from position 0):
//   depth 1 = outer tool-input wrapper  { "looks": [...] }
//   depth 2 = look objects              { "name": ..., "items": [...] }
//   depth 3 = item objects inside looks { "id": ..., "role": ... }
//
// IMPORTANT: scan must start at position 0 so the outer { counts as depth 1.
// Starting at indexOf('"looks"') would miss that brace and shift everything
// down by one, making looks appear at depth 1 and never get extracted.

function scanCompleteLooks(partialJson) {
  const looks = [];
  let depth = 0;
  let inString = false;
  let escape = false;
  let lookStart = -1;

  for (let i = 0; i < partialJson.length; i++) {
    const ch = partialJson[i];
    if (escape) { escape = false; continue; }
    if (inString && ch === "\\") { escape = true; continue; }
    if (ch === '"') { inString = !inString; continue; }
    if (inString) continue;

    if (ch === "{") {
      depth++;
      if (depth === 2) lookStart = i;
    } else if (ch === "}") {
      if (depth === 2 && lookStart !== -1) {
        const slice = partialJson.slice(lookStart, i + 1);
        try {
          const parsed = JSON.parse(slice);
          // A look is the only depth-2 object carrying a non-empty items[].
          // (This used to require `parsed.name`, a field the LooksTool schema
          // has never had — looks carry `vibe` — so NO look ever streamed and
          // the fast-first-look flow plus the "keep what's shown" safety were
          // silently dead. Requiring items[] matches the real shape.)
          if (Array.isArray(parsed.items) && parsed.items.length > 0) {
            looks.push(parsed);
          }
        } catch { /* incomplete object — skip */ }
        lookStart = -1;
      }
      depth--;
    }
  }
  return looks;
}

export function extractCompleteLooks(partialJson) {
  // String-mode: the model sometimes double-encodes the whole looks array as a
  // JSON string (`"looks": "[{\"vibe\"…}]"`) — the dominant malformation since
  // 2026-08-01 (ai_errors case looks_string_parsed). Braces inside a string are
  // invisible to the depth scanner, so decode the string body and scan that,
  // re-wrapped so look objects sit at depth 2 like in the well-formed shape.
  const m = partialJson.match(/"looks"\s*:\s*"/);
  if (m) {
    const inner = unescapeJsonStringPrefix(partialJson.slice(m.index + m[0].length));
    // A bare array needs a wrapper so looks land at depth 2; a string that
    // carries its own `{"looks":[…]}` wrapper (coercion case 2) already has one.
    return scanCompleteLooks(inner.trimStart().startsWith("[") ? `{"looks":${inner}` : inner);
  }
  return scanCompleteLooks(partialJson);
}

// Shape recovery for malformed tool output lives in coerce-shapes.js (pure,
// node-testable — see scripts/coerce-looks-shapes.test.mjs). This wrapper
// injects the ai_errors logging via onRecover so callers keep the old
// zero-config signature. Only the case tags are logged — full payloads used
// to be written on every recovery, but when coercion falls short the
// :schema log right after already captures the whole input, so the payload
// here was pure write volume.
function coerceLooksShapeLogged(input) {
  return coerceLooksShapeCore(input, {
    onRecover: (_original, _coerced, cases) =>
      logAiError("stylist_outfit:recovered", { cases }, "coerceLooksShape recovered malformed tool output"),
  });
}

// ── Main entry point ─────────────────────────────────────────────────────────

/**
 * Generate validated looks with auto-retry on failure.
 *
 * @param {Object} params
 * @param {string}    params.apiKey
 * @param {string}    params.staticPreamble - stable rules/method block (prompt-cached)
 * @param {string}    [params.inventoryText] - the room's inventory, fixed for one occasion + weather;
 *   sent before the request with the contact sheets and cached with them
 * @param {string}    params.dynamicBody    - request-specific body (occasion, weather, this tap's rotation)
 * @param {string[]}  [params.restShortIds] - W-IDs sitting out this tap (the timing row counts uses)
 * @param {string}    [params.prompt]       - legacy fallback: full combined prompt
 * @param {Object}    params.idMap          - short ID → real ID
 * @param {Object[]}  params.allItems       - full closet for resolution
 * @param {string[]}  params.activeExclusions - raw filter keys ("no-jeans"/"only-heels")
 * @param {Object}    params.occasionSlots
 * @param {string}    params.occasion
 * @param {string[]}  [params.onlyRescueIds] - items an "Only" toggle rescued past occasion bans
 * @param {Function}  [params.onLook]      - streamed-look callback (attempt 0 streams when set)
 * @param {Function}  [params.onProgress]  - ({ step, detail }) stage reporting for the waiting
 *   screen. Steps this function emits: "stylist" { attempt, model } as a request
 *   goes out, "first-token" when the first streamed delta lands, "validating"
 *   when a response is complete, "retry" { attempt, reason } at the top of a
 *   second pass, "judging" as the second look goes out, "stalled" { attempt, model, stalled } when the watchdog gave up.
 * @param {Object}    [params.secondLook]  - set to have every look read once more on
 *   Evaluate's scale before she sees it (utils/second-look.js):
 *   { facts: (items) => string }. Streamed looks are then held, not shown.
 * @param {number}    [params.sheetMs]     - how long the contact sheets took (for the timing row)
 * @param {Object}    [params.watchdog]    - { idleMs, totalMs } overrides for the request watchdog
 *   (toolUse.js IDLE_MS / TOTAL_MS). Tests use it to prove the stall path in
 *   milliseconds; production leaves it unset.
 * @returns {Promise<Object>} - validated response with resolved item IDs
 */
export async function generateValidatedLooks(params) {
  // One `stylist_outfit:timing` row per generation, whatever the outcome.
  // Until 2026-09-11 the app recorded no token usage and no timing anywhere,
  // so "Style Me is very slow" could not be broken down into sheets / first
  // token / model / validation — and a tap that never finished left no row at
  // all. The row is deliberately small: counts and milliseconds, never a
  // prompt or a look (those already have their own :validation / :schema rows).
  const { occasion = "Work", weather = "", idMap = {}, contactSheets = [], sheetMs = null } = params;
  const started = Date.now();
  const trace = { attempts: [], outcome: "threw", held: [], heldShort: [], judge: [] };
  try {
    return await runValidatedLooks(params, trace);
  } catch (e) {
    // Looks held back for the second look are complete and passed the stream
    // gate; when the rest of the tap fails she gets them, not an error.
    for (const look of trace.held) params.onLook?.(look);
    if (trace.outcome === "threw") {
      trace.outcome = e?.name === "ValidationError" ? "validation_failed"
        : e?.stalled ? "stalled"
        : e?.status ? "http"
        : "error";
    }
    throw e;
  } finally {
    // The last tap's numbers, per device, for Style Profile's "What Atelier
    // is learning from" card (features/profile/learningHealth.js): how much
    // of the closet came from the prompt cache, the first-look time, and
    // how many pieces a look used while asked to rest them.
    try {
      const a0 = trace.attempts[0] || {};
      const u = a0.usage || {};
      localStorage.setItem(STYLE_ME_LAST_KEY, JSON.stringify({
        at: new Date().toISOString(), occasion, weather,
        inputTokens: u.input_tokens || 0, cacheRead: u.cache_read_input_tokens || 0, cacheWrite: u.cache_creation_input_tokens || 0,
        firstTokenMs: a0.firstTokenMs ?? null, secondLook: trace.judge, rested: trace.rested ?? null, outcome: trace.outcome,
      }));
    } catch { /* no storage (tests, private mode) */ }
    logAiError("stylist_outfit:timing", {
      occasion,
      weather,
      sampled: Object.keys(idMap).length,
      sheets: contactSheets.length,
      sheetMs,
      attempts: trace.attempts,
      // One entry per look read a second time: { score, outcome, ms, usage }.
      secondLook: trace.judge,
      // Pieces a shipped look used while sitting out this tap: the rotation
      // is a request line now, not a removal, so repetition is measured.
      rested: trace.rested ?? null,
      totalMs: Date.now() - started,
      outcome: trace.outcome,
    }, "timing");
  }
}

// The generation itself. `trace` is the timing row under construction: one
// entry per model attempt ({ attempt, model, streamed, firstTokenMs, totalMs,
// usage, stopReason, outcome }) and the overall outcome, set at every exit.
async function runValidatedLooks({
  apiKey,
  staticPreamble,
  inventoryText = "",
  dynamicBody,
  restShortIds = [],
  idMap,
  allItems,
  activeExclusions = [],
  occasionSlots = {},
  occasion = "Work",
  weather = "",
  contactSheets = [],
  forceIncludeIds = [],
  onlyRescueIds = [],
  lookCount = 3,
  onLook,
  onProgress,
  watchdog = {},
  // The researched trend brief's text: what a completion step reaches for
  // when it has to choose a piece (completeHemShoes).
  trendText = "",
  secondLook = null,
}, trace) {
  let lastFailures = [];
  let lastParsed = null;
  let lastStrippedCount = 0;
  // What a retry is correcting, for the "retry" progress step: the first
  // failure message, or the transient/stall reason when the last attempt
  // never produced looks to correct.
  let retryReason = null;

  // Every look that ships passes through the office-coverage completion
  // (see completeOfficeCoverage): the preference is soft, so this is where it
  // gets honored — by adding the layer, never by refusing the look.
  // `how` names the exit for the timing row: "ok" for a clean pass, or the
  // salvage step that made the looks shippable.
  const restingShort = new Set(restShortIds);
  const completionCtx = { activeExclusions, occasionSlots, occasion, weather, forceIncludeIds, onlyRescueIds, trendText, restingShortIds: restingShort };
  // The office layer, then the shoe under the hem: what every look gets last.
  const finishLooks = (p) => {
    const layered = completeOfficeCoverage(p, idMap, allItems, completionCtx) || p;
    return completeHemShoes(layered, idMap, allItems, completionCtx) || layered;
  };

  // Stockings under a maxi come straight off, before the checks: a retry
  // costs her seconds to fix what taking one piece away fixes. When she asked
  // for stockings, or the look would fall under three pieces, the checks and
  // salvage decide instead. The card stops describing them.
  const namedSet = new Set(forceIncludeIds);
  const dropMaxiStockings = (p) => {
    for (const look of p?.looks || []) {
      if (!Array.isArray(look.items)) continue;
      const worn = resolveLookItems(look, idMap, allItems);
      const kept = withoutMaxiStockings(worn, namedSet);
      if (kept === worn || kept.length < 3) continue;
      const off = worn.filter(it => !kept.includes(it));
      if (activeExclusions.length > 0 && off.some(it => matchesActiveInclude(it, activeExclusions))) continue;
      look.items = look.items.filter(li => !off.includes(resolveLookItem(li, idMap, allItems)));
      for (const k of ["rationale", "silhouette", "focal_point", "color_strategy", "texture_story"]) {
        look[k] = String(look[k] || "").split(/(?<=[.!?])\s+/).filter(s => !/\b(tights|stockings?|hosiery|fishnets?)\b/i.test(s)).join(" ");
      }
    }
    return p;
  };

  // What attempt 0 sends ahead of the request, and the second look repeats
  // byte for byte: preamble, inventory, contact sheets (two breakpoints).
  const prefixBlocks = (withSheets) => {
    const blocks = [];
    if (staticPreamble) {
      blocks.push({
        type: "text",
        text: staticPreamble,
        cache_control: { type: "ephemeral" },
      });
    }
    const inventoryBlocks = [];
    if (inventoryText) inventoryBlocks.push({ type: "text", text: inventoryText });
    // Contact sheets are heavy (~1.5K vision tokens each, often 2–3 sheets per
    // closet). They give the model real color / texture / silhouette context
    // on attempt 0; on retries the failure list is a text correction and the
    // model already saw the imagery — resending it just inflates cost without
    // changing the kind of fix the retry needs.
    if (withSheets && contactSheets.length > 0) {
      for (const dataUri of contactSheets) {
        inventoryBlocks.push({
          type: "image",
          source: {
            type: "base64",
            media_type: "image/jpeg",
            data: dataUri.replace(/^data:image\/jpeg;base64,/, ""),
          },
        });
      }
      inventoryBlocks.push({
        type: "text",
        text: "The contact sheet images above show every wardrobe item as a labeled thumbnail. Each ID (W001, W002…) matches the text inventory. USE THESE VISUALS to assess actual colors, textures, patterns, fabric weight, and silhouette when selecting items and building looks. Trust what you SEE in the photos over the text descriptions when they conflict.",
      });
    }
    if (inventoryBlocks.length) {
      inventoryBlocks[inventoryBlocks.length - 1] = { ...inventoryBlocks[inventoryBlocks.length - 1], cache_control: { type: "ephemeral" } };
      blocks.push(...inventoryBlocks);
    }
    return blocks;
  };

  // ── The second look (utils/second-look.js) ──
  // Every look in `p` is read at once; the changes are then taken one at a
  // time, so two looks can never land on the same piece. A changed look has to
  // pass everything a built one does, or the original ships. A read that
  // fails or runs long also ships the original: this step can only improve a
  // look, never cost her one.
  const takeSecondLook = async (p) => {
    if (!secondLook || !p?.looks?.length) return p;
    onProgress?.({ step: "judging", detail: { looks: p.looks.length } });
    const byId = itemIdIndex(allItems);
    const pieceOf = (sid) => byId.get(String(idMap[sid]));
    const idsOf = (look) => (look.items || []).map(cleanLookItemId);
    const forced = new Set(forceIncludeIds);
    const verdicts = await Promise.all(p.looks.map(async (look, i) => {
      const started = Date.now();
      const rec = { score: null, outcome: "no_verdict", ms: null, usage: null };
      let fixed = null;
      try {
        const ids = idsOf(look);
        let facts = "";
        try { facts = secondLook.facts?.(resolveLookItems(look, idMap, allItems)) || ""; } catch { /* the read stands without them */ }
        const prompt = composeSecondLook({
          pieces: ids.map(id => ({ id, name: pieceOf(id)?.name || "" })),
          rationale: look.rationale, facts,
          taken: p.looks.flatMap((l, j) => (j === i ? [] : idsOf(l))).filter(id => !forced.has(idMap[id])),
          keep: ids.filter(id => forced.has(idMap[id])),
        });
        const res = await invokeToolRaw({
          apiKey, model: PRIMARY_MODEL, maxTokens: 6000, outputConfig: { effort: "low" }, tool: LooksTool,
          content: [
            ...prefixBlocks(true),
            { type: "text", text: dynamicBody, cache_control: { type: "ephemeral" } },
            { type: "text", text: prompt },
          ],
          totalMs: watchdog.judgeMs ?? SECOND_LOOK_MS,
        });
        rec.usage = res.usage;
        const input = res.toolBlock ? coerceLooksShapeLogged(res.toolBlock.input) : null;
        rec.score = readScore(res.toolBlock?.input);
        if (rec.score != null) {
          rec.outcome = rec.score >= SECOND_LOOK_BAR ? "kept" : "no_fix";
          const shape = rec.score < SECOND_LOOK_BAR && input ? LooksResponseSchema.safeParse(input) : null;
          if (shape?.success && shape.data.looks.length) fixed = dropMaxiStockings(normalizeResponse({ looks: [shape.data.looks[0]] })).looks[0];
        }
      } catch (e) {
        rec.outcome = e?.stalled ? "timeout" : "error";
      }
      rec.ms = Date.now() - started;
      trace.judge.push(rec);
      return { rec, fixed };
    }));

    let out = p;
    verdicts.forEach(({ rec, fixed }, i) => {
      if (!fixed) return;
      const before = idsOf(out.looks[i]);
      const after = idsOf(fixed);
      const added = after.filter(id => !before.includes(id));
      const reject = (why) => { rec.outcome = `rejected:${why}`; };
      if (!added.length && after.length === before.length) return reject("same");
      if (after.some(id => !pieceOf(id))) return reject("unknown_piece");
      if (before.some(id => forced.has(idMap[id]) && !after.includes(id))) return reject("dropped_her_piece");
      if (added.some(id => restingShort.has(id))) return reject("resting");
      const elsewhere = new Set(out.looks.flatMap((l, j) => (j === i ? [] : idsOf(l))));
      if (added.some(id => elsewhere.has(id) && !forced.has(idMap[id]))) return reject("in_other_look");
      const next = finishLooks({ ...out, looks: out.looks.map((l, j) => (j === i ? { ...fixed, occasion: l.occasion } : l)) });
      const hard = runAllChecks(next, idMap, allItems, activeExclusions, occasionSlots, occasion, weather, forceIncludeIds, onlyRescueIds).find(f => f.hard);
      if (hard) return reject(hard.type);
      out = next;
      rec.outcome = "changed";
    });
    return out;
  };

  const ship = async (p, how = "ok") => {
    trace.outcome = how;
    const completed = completeOfficeCoverage(p, idMap, allItems, completionCtx);
    if (completed) {
      console.warn("[Atelier Validator] Office-coverage completion — added a layer over a short-sleeve/sleeveless top at the office.");
      logAiError("stylist_outfit:office_layer", { occasion, weather }, "added the office layer to a look that lacked it");
    }
    // No bootie under a skirt or dress (completeHemShoes): after the layer,
    // so it reads the look she will actually see.
    const hemmed = completeHemShoes(completed || p, idMap, allItems, completionCtx);
    if (hemmed) logAiError("stylist_outfit:hem_shoe", { occasion, weather }, "swapped a bootie under a hem for a shoe that keeps the leg long");
    const final = await takeSecondLook(hemmed || completed || p);
    trace.held = [];
    // Counted on the look she will SEE — after every completion step.
    trace.rested = (final?.looks || []).reduce((n, l) => n + (l.items || []).filter(i => restingShort.has(cleanLookItemId(i))).length, 0);
    // #231 shipped this line as `finish(...)` — the helper calling itself —
    // so every generation that PASSED validation died in a stack overflow
    // after its looks had streamed. resolveIds is what it always meant.
    return resolveIds(final, idMap, occasion);
  };

  // The connection can drop after the look itself arrived whole. Those looks
  // passed the stream gate, so they go on instead of being built again.
  // They take the full checks first; a set that fails one is only what the
  // retry and the salvage steps have to work from.
  const heldAll = () => {
    if (!trace.heldShort.length || lastParsed) return false;
    const held = { looks: structuredClone(trace.heldShort) };
    const failures = runAllChecks(held, idMap, allItems, activeExclusions, occasionSlots, occasion, weather, forceIncludeIds, onlyRescueIds);
    if (held.looks.length >= lookCount && !failures.some(f => f.hard)) return true;
    lastParsed = held;
    return false;
  };

  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    if (attempt > 0) onProgress?.({ step: "retry", detail: { attempt, reason: retryReason } });
    // Append retry failures to the dynamic body — never to the cached preamble.
    let dynamicText = dynamicBody;
    if (attempt > 0 && lastFailures.length > 0) {
      const failureList = lastFailures.map(f => `- ${f.message}`).join("\n");
      let prefix = "";
      // If the prior response had stripped IDs, lead with a clear correction.
      // We intentionally don't echo the bad IDs back — that tends to make the
      // model reuse them. State the rule and the count instead.
      if (lastStrippedCount > 0) {
        prefix = `\n\n🛑 IDs RULE VIOLATION: your last response had ${lastStrippedCount} item ID(s) that did NOT match the required W-ID format (W001-W999). Those items were discarded, which is why looks below are undersized.\n\nYou MUST use ONLY W-IDs from the WARDROBE INVENTORY above. Examples of valid IDs: W001, W014, W092. NEVER return long numeric IDs, timestamps, or UUIDs.\n`;
      }
      // Structural-slot hints: when a hard failure says a whole slot is
      // MISSING (shoes / lower half / upper half), name real eligible
      // short-IDs from the pool. Without this, a prompt contradiction (the
      // Work + Hot "sandals banned but sandals are the footwear" incident)
      // makes the model omit the slot again on every retry.
      const SLOT_HINT_LABELS = [
        ["shoes", "shoes"],
        ["lower_half", "bottoms/dresses"],
        ["upper_half", "tops/knits"],
      ];
      const slotHints = [];
      for (const [slotType, label] of SLOT_HINT_LABELS) {
        if (!lastFailures.some(f => f.hard && f.type === slotType)) continue;
        const all = eligibleShortIdsForSlot(slotType, idMap, allItems, { occasionSlots, weather, activeExclusions });
        const fresh = all.filter(id => !restingShort.has(id));
        const ids = (fresh.length ? fresh : all).slice(0, 10);
        if (ids.length > 0) {
          slotHints.push(`These ${label} ARE in the inventory and acceptable for this occasion and weather — pick exactly ONE per look: ${ids.join(", ")}.`);
        }
      }
      const slotHintBlock = slotHints.length > 0 ? `\n\n${slotHints.join("\n")}` : "";
      dynamicText += `${prefix}\n\n⚠️ RETRY ${attempt}/${MAX_RETRIES} — your previous response failed validation:\n${failureList}${slotHintBlock}\n\nPlease fix these specific issues and return the corrected answer through the return_looks tool.`;
    }

    // Build message content — always an array, in cache order:
    //   preamble (breakpoint 1: the same for every tap)
    //   inventory + contact sheets (breakpoint 2: the same for every tap in
    //     one room and weather — closet-sampler's `stable`)
    //   the request (uncached: her words, this tap's rotation, the seed).
    // Before 2026-12-08 the inventory rode the request, reshuffled per tap,
    // and a tap paid ~31k uncached tokens (open item 2.2).
    const messageContent = prefixBlocks(attempt === 0);
    // The second look re-sends the request, so attempt 0 caches it too.
    messageContent.push({ type: "text", text: dynamicText, ...(secondLook && attempt === 0 ? { cache_control: { type: "ephemeral" } } : {}) });

    // Tool-use call — Claude is forced to invoke LooksTool, response arrives
    // as a single tool_use content block with `input` matching the schema.
    // Attempt 0 streams so looks can surface one by one; retries use the
    // non-streaming path (simpler, and streaming isn't needed on a correction).
    const streamed = attempt === 0 && !!onLook;
    const model = attempt === 0 ? PRIMARY_MODEL : FALLBACK_MODEL;
    const rec = { attempt, model, streamed, firstTokenMs: null, totalMs: null, usage: null, stopReason: null, outcome: null };
    trace.attempts.push(rec);
    const attemptStarted = Date.now();
    onProgress?.({ step: "stylist", detail: { attempt, model } });
    let toolBlock, raw, stalled;
    try {
      if (streamed) {
        let streamedCount = 0;
        let firstToken = false;
        const streamedIds = new Set(); // track IDs already surfaced to caller
        // Short IDs of force-included pieces — exempt from the cross-look
        // duplicate hold below, matching checkNoDuplicates' exemption (a
        // requested piece may legitimately anchor more than one look).
        const forcedRealIds = new Set(forceIncludeIds);
        const forcedShortIds = new Set(
          Object.keys(idMap).filter(shortId => forcedRealIds.has(idMap[shortId]))
        );
        let streamResult;
        ({ toolBlock, raw, stalled, ...streamResult } = await invokeToolStream(
          {
            apiKey,
            // The top tier for the strongest outfit judgment. Look-to-look
            // variety comes from the per-look creative briefs and the random
            // Seed line in the dynamic body (no sampling params — the current
            // generation rejects them). This generation always thinks; this
            // is the call she is waiting on, so effort stays `low` — short
            // thinking, first token in seconds — and the cap carries that
            // thinking on top of the ~2.5k-token three-look JSON. `medium`
            // is the lever if the looks need more judgment than speed.
            model,
            maxTokens: 6000,
            outputConfig: { effort: "low" },
            content: messageContent,
            tool: LooksTool,
            kind: "stylist_outfit",
            idleMs: watchdog.idleMs,
            totalMs: watchdog.totalMs,
          },
          (partial) => {
            if (!firstToken) {
              firstToken = true;
              onProgress?.({ step: "first-token", detail: { attempt, model } });
            }
            const found = extractCompleteLooks(partial);
            for (let idx = streamedCount; idx < found.length; idx++) {
              const rawLook = found[idx];
              // Quick per-look structural validation before surfacing.
              const candidate = dropMaxiStockings(normalizeResponse({ looks: [rawLook] }));
              const cFailures = [
                ...checkStructure(candidate),
                ...checkItemsExist(candidate, idMap),
                ...checkLowerHalf(candidate, idMap, allItems),
                ...checkUpperHalf(candidate, idMap, allItems),
                ...checkDressStyling(candidate, idMap, allItems),
                // Shoes + weather were missing from this gate, so a shoe-less
                // or wool-in-July look could stream to screen and then be kept
                // by the "never replace shown looks with an error wall" rule.
                // Safe to gate now: the add-a-shoe salvage means the final pass
                // can still ship a completed version of a held-back look.
                ...checkShoes(candidate, idMap, allItems, occasion),
                ...checkWeatherCompliance(candidate, idMap, allItems, weather, forceIncludeIds, activeExclusions),
                // Include toggles gate streaming too: a streamed look survives
                // terminal validation by design, so without this a blazer-less
                // look would reach the screen despite the toggle. Held-back
                // looks can still ship completed via salvageByAddingIncludes.
                ...checkIncludeToggles(candidate, idMap, allItems, activeExclusions, occasionSlots, weather, forceIncludeIds),
                // 2026-08-07: the gate must cover every NON-NEGOTIABLE hard
                // check, because a streamed look survives even a terminal
                // validation failure (App keeps shown looks instead of an
                // error wall). Without these, a look violating the user's own
                // "No …" filter, an occasion ban, tights-with-trousers, bare
                // shoulders at Work in the cold, or a 2-item non-look could
                // reach the screen and be saveable. Taste-level checks stay
                // out — soft failures never gate.
                ...checkExclusions(candidate, idMap, allItems, activeExclusions),
                ...checkOccasion(candidate, idMap, allItems, occasionSlots, [...forceIncludeIds, ...onlyRescueIds]),
                ...checkNoDuplicates(candidate, idMap, forceIncludeIds),
                ...checkCoordSets(candidate, idMap, allItems),
                ...checkCompleteSets(candidate, idMap, allItems),
                ...checkHosieryPairing(candidate, idMap, allItems, forceIncludeIds),
                // Two pairs of shoes or two bottoms can't be worn together.
                ...checkCategoryBalance(candidate, idMap, allItems, weather).filter(isStructuralBalance),
                // One look asked for: it is the one that owes her the piece
                // she named. (With several, another look may carry it.)
                ...(lookCount === 1 ? checkRequestedItems(candidate, idMap, forceIncludeIds) : []),
                // Office coverage is SOFT and is honored by COMPLETION below,
                // not by holding the look back.
                ...checkItemCount(candidate, idMap, allItems).filter(f => f.includes("minimum")),
              ];
              // Also guard against duplicating items already shown.
              const rawIds = (candidate.looks[0]?.items || []).map(cleanLookItemId);
              const hasDupe = rawIds.some(id => streamedIds.has(id) && !forcedShortIds.has(id));
              if (cFailures.length === 0 && !hasDupe) {
                // A streamed look survives to the screen, so the office layer
                // has to be added HERE, before she sees it — the final pass
                // makes the same deterministic choice, so the two agree.
                const layered = completeOfficeCoverage(candidate, idMap, allItems, { ...completionCtx, usedShortIds: streamedIds }) || candidate;
                const toShow = completeHemShoes(layered, idMap, allItems, { ...completionCtx, usedShortIds: streamedIds }) || layered;
                const newIds = (toShow.looks[0]?.items || []).map(cleanLookItemId);
                if (secondLook) trace.heldShort.push(structuredClone(toShow.looks[0]));
                const resolved = resolveIds(toShow, idMap, occasion);
                newIds.forEach(id => streamedIds.add(id)); // short IDs for cross-look dupe check
                // With a second look to come she sees nothing yet; held, in
                // case the rest of the tap fails.
                if (secondLook) trace.held.push(resolved.looks[0]);
                else onLook(resolved.looks[0]);
              }
            }
            streamedCount = found.length;
          }
        ));
        Object.assign(rec, { usage: streamResult.usage, stopReason: streamResult.stopReason, ...(streamResult.timing || {}) });
      } else {
        // Retries appended a failure list to the dynamic body, so they need
        // at least as much budget as attempt 0 — not less. Previously 3500,
        // which caused retries to truncate mid-response.
        const rawResult = await invokeToolRaw({
          apiKey,
          // Attempt 0 (single-look, no streaming) stays on Opus; any RETRY runs
          // on the fallback model, which also covers the "Opus overloaded" case.
          model,
          maxTokens: 6000,
          content: messageContent,
          tool: LooksTool,
          kind: "stylist_outfit",
          totalMs: watchdog.totalMs,
          // A retry carries a failure list to act on, so it thinks a notch
          // harder than attempt 0: `medium` keeps enough reasoning for the
          // corrections without the long pause `high` (Sonnet's own default)
          // used to add — the retry was once the SLOW half of a slow tap.
          // Attempt 0 (single-look, no streaming) stays `low` like the
          // streamed attempt 0 above: the same call she waits on.
          outputConfig: { effort: attempt === 0 ? "low" : "medium" },
        });
        ({ toolBlock, raw } = rawResult);
        Object.assign(rec, { usage: rawResult.usage, stopReason: rawResult.stopReason, ...(rawResult.timing || {}) });
      }
    } catch (e) {
      rec.totalMs = rec.totalMs ?? (Date.now() - attemptStarted);
      rec.outcome = e.stalled ? "stalled" : "http";
      if (heldAll()) return ship({ looks: trace.heldShort }, "stream_dropped");
      // A stalled non-streaming call already wrote its :stalled row in toolUse.
      if (!e.stalled) logAiError("stylist_outfit:http", { attempt, status: e.status }, e);
      if (e.stalled) onProgress?.({ step: "stalled", detail: { attempt, model, stalled: e.stalled } });
      // A transient/overload failure (or a network blip) shouldn't kill the whole
      // generation: fall through to the next attempt, which runs on the fallback
      // model. Only a non-retryable error (bad key, 400) or the final attempt
      // surfaces to the user.
      const transient = !e.status || TRANSIENT_STATUS.has(e.status);
      if (transient && attempt < MAX_RETRIES) {
        // Clean re-request on the next attempt (fallback model) — this wasn't a
        // bad look to correct, so don't append it to the retry prompt.
        lastFailures = [];
        retryReason = e.stalled ? "the stylist stalled" : e.message;
        continue;
      }
      // Looks are already in hand from an earlier attempt: finish one of them
      // below rather than losing the tap to a blip on the retry.
      if (transient && lastParsed?.looks?.length) break;
      throw e;
    }
    rec.totalMs = rec.totalMs ?? (Date.now() - attemptStarted);

    if (!toolBlock) {
      if (heldAll()) {
        rec.outcome = "stream_dropped";
        return ship({ looks: trace.heldShort }, "stream_dropped");
      }
      // The tool is already steered (forced where the model allows it, the
      // TOOL_STEER line where it does not) — no need to echo an error on
      // retry. A clean attempt on the next round avoids confusing the model
      // with a "you didn't call the tool" message when it already has to.
      lastFailures = [];
      if (stalled) {
        // The stream watchdog gave up (idle or total) and toolUse already
        // wrote the :stalled row. Next attempt: non-streaming, fallback model.
        rec.outcome = "stalled";
        retryReason = "the stylist stalled";
        onProgress?.({ step: "stalled", detail: { attempt, model, stalled } });
      } else {
        rec.outcome = "no_tool_use";
        retryReason = "no looks came back";
        logAiError("stylist_outfit:no_tool_use", raw, "missing tool_use block");
      }
      continue;
    }
    onProgress?.({ step: "validating", detail: { attempt, model } });

    const coerced = coerceLooksShapeLogged(toolBlock.input);

    // Stylist honesty clause: if the model genuinely can't build a look,
    // surface the explanation rather than retrying into something forced.
    if (coerced?.no_viable_looks === true) {
      rec.outcome = "no_viable_looks";
      // One she could have been shown is already in hand: that is the answer.
      if (trace.heldShort.length) return ship({ looks: trace.heldShort }, "held_look");
      trace.outcome = "no_viable_looks";
      return {
        looks: [],
        no_viable_looks: true,
        stylist_note: coerced.stylist_note || "The stylist couldn't build a suitable look from the current wardrobe for this combination of occasion, weather, and filters.",
      };
    }

    const shapeCheck = LooksResponseSchema.safeParse(coerced);
    if (!shapeCheck.success) {
      const issueList = shapeCheck.error.issues.slice(0, 5).map(i =>
        `${i.path.join(".") || "(root)"}: ${i.message}`
      ).join("; ");
      lastFailures = [{ type: "parse", message: `Schema validation failed: ${issueList}`, hard: true }];
      rec.outcome = "schema";
      retryReason = lastFailures[0].message;
      logAiError("stylist_outfit:schema", { input: toolBlock.input, issues: shapeCheck.error.issues }, issueList);
      continue;
    }

    // Normalize the response to the old-format callers expect. Side effect:
    // sets parsed.__strippedInvalidIds so the next retry can warn the model
    // about hallucinated IDs without echoing them back.
    let parsed = dropMaxiStockings(normalizeResponse(shapeCheck.data));
    lastStrippedCount = parsed.__strippedInvalidIds || 0;

    // Run all validation checks
    const failures = runAllChecks(parsed, idMap, allItems, activeExclusions, occasionSlots, occasion, weather, forceIncludeIds, onlyRescueIds);
    const hardFailures = failures.filter(f => f.hard);

    if (hardFailures.length === 0) {
      // Passed all hard checks — resolve IDs and return
      rec.outcome = "ok";
      return ship(parsed);
    }

    rec.outcome = "hard_fail";
    retryReason = hardFailures[0].message;
    lastFailures = failures;
    if (parsed.looks?.length) lastParsed = parsed;
    console.warn(`[Atelier Validator] Attempt ${attempt + 1} failed with ${failures.length} issues (stripped ${lastStrippedCount} invalid IDs):`,
      failures.map(f => f.message));
  }

  // The last answer with looks in it is what gets salvaged. When a later
  // attempt came back malformed or not at all, `lastFailures` described that
  // attempt (or nothing), and the looks shipped with their problems unread:
  // a Dinner look with no shoes.
  if (lastParsed?.looks?.length) {
    lastFailures = runAllChecks(lastParsed, idMap, allItems, activeExclusions, occasionSlots, occasion, weather, forceIncludeIds, onlyRescueIds);
  }

  // Snapshot the model's terminal output BEFORE any salvage mutates it. The
  // :validation log used to report the salvage-mutated looks + failures,
  // which made it impossible to tell "the model omitted the shoes" from
  // "salvage removed them" during incident review.
  const snapshotLooks = (p) => p?.looks?.map(l => ({
    vibe: l.vibe,
    items: (l.items || []).map(it => (typeof it === "object" ? { id: it.id, role: it.role } : it)),
  })) ?? null;
  const preSalvage = {
    looks: snapshotLooks(lastParsed),
    failures: lastFailures.map(f => ({ type: f.type, hard: f.hard, message: f.message })),
  };

  // Salvage step 1: dedupe items across looks. Cross-look duplicates are a
  // common AI failure ("two looks both use the burgundy heels") that the
  // existing per-look salvage couldn't recover from because the failure
  // message starts with "Item …" not "Look N". Strip the duplicate from
  // the later look — earlier looks keep the item they were built around —
  // then re-run validation. Looks that now fall under the item-count
  // minimum will be caught by the per-look salvage below.
  if (lastParsed?.looks?.length) {
    const hadDuplicates = lastFailures.some(f => f.type === "no_duplicates" && f.hard);
    if (hadDuplicates) {
      // Mirror checkNoDuplicates' exemption: a force-included piece may
      // legitimately repeat across looks (she asked for it), so only strip
      // its within-look duplicates. Everything else dedupes globally,
      // earlier looks keeping the item they were built around.
      const forced = new Set(forceIncludeIds);
      const seen = new Set();
      lastParsed.looks.forEach(look => {
        if (!Array.isArray(look.items)) return;
        const inThisLook = new Set();
        look.items = look.items.filter(item => {
          const cleanId = cleanLookItemId(item);
          if (inThisLook.has(cleanId)) return false;
          if (seen.has(cleanId) && !forced.has(idMap[cleanId])) return false;
          inThisLook.add(cleanId);
          seen.add(cleanId);
          return true;
        });
      });
      // Re-run the full check suite against the deduped looks so the salvage
      // logic below operates on an accurate failure list.
      lastFailures = runAllChecks(lastParsed, idMap, allItems, activeExclusions, occasionSlots, occasion, weather, forceIncludeIds, onlyRescueIds);
      console.warn("[Atelier Validator] Cross-look duplicates auto-deduplicated; re-validated.");
    }
  }

  // Salvage step 1.5: SWAP offending items that hold a required slot. Must run
  // before the drop salvage — dropping a weather-wrong shoe or bottom turns a
  // fixable "wrong item" failure into a "missing piece" one that only shoes can
  // recover from. (Production 2026-08-02 18:22–18:25 UTC: three Work+Warm taps
  // died this way.) Replacing in place keeps the look's item count and slot
  // coverage intact.
  if (lastParsed?.looks?.length && lastFailures.some(f => f.hard)) {
    const swapped = salvageBySwappingItems(lastParsed, lastFailures, idMap, allItems,
      { activeExclusions, occasionSlots, weather, forceIncludeIds, restingShortIds: restingShort });
    if (swapped) {
      const recheck = runAllChecks(swapped, idMap, allItems, activeExclusions, occasionSlots, occasion, weather, forceIncludeIds, onlyRescueIds);
      if (!recheck.some(f => f.hard)) {
        console.warn("[Atelier Validator] Item-swap salvage succeeded — shipped after replacing offending items:",
          lastFailures.filter(f => f.hard).map(f => f.message));
        logAiError("stylist_outfit:item_swap",
          { failures: lastFailures.filter(f => f.hard).map(f => ({ type: f.type, message: f.message })) },
          "salvaged by swapping offending items for eligible ones");
        return ship(swapped, "salvage:item_swap");
      }
      // Swapping helped but didn't fully clear the board — carry the swapped
      // looks + fresh failures into the drop salvage below.
      lastParsed = swapped;
      lastFailures = recheck;
    }
  }

  // Salvage step 2: drop individually-offending items. A single bad piece — a
  // winter-tagged item on a warm day, a banned subcategory, a doubled shoe —
  // used to doom the whole look (and with single-look generation, the whole
  // tap). Remove exactly the pieces the hard failures name and re-validate;
  // ship only if the trimmed looks come back clean.
  if (lastParsed?.looks?.length && lastFailures.some(f => f.hard)) {
    const trimmed = salvageByDroppingItems(lastParsed, lastFailures, idMap, allItems);
    if (trimmed) {
      const recheck = runAllChecks(trimmed, idMap, allItems, activeExclusions, occasionSlots, occasion, weather, forceIncludeIds, onlyRescueIds);
      if (!recheck.some(f => f.hard)) {
        console.warn("[Atelier Validator] Item-drop salvage succeeded — shipped after removing offending items:",
          lastFailures.filter(f => f.hard).map(f => f.message));
        logAiError("stylist_outfit:item_salvage",
          { failures: lastFailures.filter(f => f.hard).map(f => ({ type: f.type, message: f.message })) },
          "salvaged by dropping offending items");
        return ship(trimmed, "salvage:item_drop");
      }
      // Item-dropping helped but didn't fully clear the board — hand the
      // trimmed looks + fresh failure list to the salvage steps below.
      lastParsed = trimmed;
      lastFailures = recheck;
    }
  }

  // Salvage step 2.7: ADD the include-toggle layer when a look lacks the
  // piece an active "Include Blazers/…" toggle demands — a MISSING-piece
  // failure like shoes, so drop/swap can't fix it. Runs before the shoe
  // salvage so a look missing both gets layer first, then shoe.
  if (lastParsed?.looks?.length && lastFailures.some(f => f.hard && f.type === "include_toggle")) {
    const completed = salvageByAddingIncludes(lastParsed, lastFailures, idMap, allItems,
      { activeExclusions, occasionSlots, occasion, weather, onlyRescueIds, forceIncludeIds, restingShortIds: restingShort });
    if (completed) {
      const recheck = runAllChecks(completed, idMap, allItems, activeExclusions, occasionSlots, occasion, weather, forceIncludeIds, onlyRescueIds);
      if (!recheck.some(f => f.hard)) {
        console.warn("[Atelier Validator] Include-add salvage succeeded — shipped after adding the toggled layer:",
          lastFailures.filter(f => f.hard).map(f => f.message));
        logAiError("stylist_outfit:include_salvage",
          { failures: lastFailures.filter(f => f.hard).map(f => ({ type: f.type, message: f.message })) },
          "salvaged by adding the include-toggle layer to a look that lacked it");
        return ship(completed, "salvage:include_add");
      }
      // The layer was added but other hard failures remain — hand the
      // completed looks + fresh failure list to the shoe salvage below.
      lastParsed = completed;
      lastFailures = recheck;
    }
  }

  // Salvage step 3: ADD footwear when a look's only problem is that the model
  // omitted shoes (the Work + Hot incident: the weather block's footwear line
  // contradicted the occasion's sandal ban, the model returned shoe-less looks,
  // and neither retries nor the drop-based salvages could fix a MISSING piece).
  // Pick an unused, occasion/weather/exclusion-eligible shoe from the pool and
  // ship only if the completed looks re-validate clean.
  if (lastParsed?.looks?.length && lastFailures.some(f => f.hard && f.type === "shoes")) {
    const completed = salvageByAddingShoes(lastParsed, lastFailures, idMap, allItems,
      { activeExclusions, occasionSlots, occasion, weather, onlyRescueIds, forceIncludeIds, restingShortIds: restingShort });
    if (completed) {
      const recheck = runAllChecks(completed, idMap, allItems, activeExclusions, occasionSlots, occasion, weather, forceIncludeIds, onlyRescueIds);
      if (!recheck.some(f => f.hard)) {
        console.warn("[Atelier Validator] Shoe-add salvage succeeded — shipped after adding footwear:",
          lastFailures.filter(f => f.hard).map(f => f.message));
        logAiError("stylist_outfit:shoe_salvage",
          { failures: lastFailures.filter(f => f.hard).map(f => ({ type: f.type, message: f.message })) },
          "salvaged by adding an eligible shoe to a shoe-less look");
        return ship(completed, "salvage:shoe_add");
      }
      // Shoes were added but other hard failures remain — hand the completed
      // looks + fresh failure list to the look-drop salvage below.
      lastParsed = completed;
      lastFailures = recheck;
    }
  }

  // All retries exhausted. Try to salvage the last parsed response by dropping
  // any look that triggered a hard per-look failure (messages start with "Look N").
  // Cross-cutting hard failures (parse, schema, structure, no_duplicates without
  // a "Look N" prefix) doom the whole batch.
  if (lastParsed?.looks?.length) {
    const lookFailureRegex = /^Look (\d+)/;
    const globalHardFailures = lastFailures.filter(f => f.hard && !lookFailureRegex.test(f.message));
    if (globalHardFailures.length === 0) {
      const badIndices = new Set();
      const dropReasons = [];
      for (const f of lastFailures) {
        if (!f.hard) continue;
        const m = f.message.match(lookFailureRegex);
        if (m) {
          badIndices.add(parseInt(m[1], 10) - 1);
          dropReasons.push(f.message);
        }
      }
      const surviving = lastParsed.looks.filter((_, idx) => !badIndices.has(idx));
      if (surviving.length > 0) {
        const dropped = lastParsed.looks.length - surviving.length;
        // Salvage info is logged for debugging only — never surfaced to the user.
        const salvaged = { ...lastParsed, looks: surviving };
        delete salvaged.notes;
        console.warn(`[Atelier Validator] Salvaging response — dropped ${dropped} look(s):`, dropReasons);
        return ship(salvaged, "salvage:look_drop");
      }
    }
  }

  // The terminal failure MUST be observable: for days the ai_errors table
  // showed only ":recovered" rows while the user kept hitting the error wall,
  // because the post-coercion semantic failures were never logged. Record the
  // failure list plus a compact item-level snapshot of what the model built,
  // so the next debugging session can see exactly which checks fired.
  logAiError("stylist_outfit:validation", {
    occasion,
    weather,
    failures: lastFailures.map(f => ({ type: f.type, hard: f.hard, message: f.message })),
    looks: snapshotLooks(lastParsed),
    // What the MODEL actually returned, before any salvage step mutated the
    // looks/failures above — lets incident review distinguish model-omitted
    // pieces from salvage-removed ones.
    pre_salvage: preSalvage,
  }, "hard validation failures persisted after all retries and salvage");

  throw new ValidationError(
    `Validation failed after ${MAX_RETRIES + 1} attempts. Issues: ${lastFailures.map(f => f.message).join("; ")}`,
    lastFailures
  );
}

/**
 * Resolve short IDs to real Supabase UUIDs and attach item metadata.
 */
function resolveIds(parsed, idMap, occasion) {
  if (!parsed.looks) return parsed;

  parsed.looks.forEach(look => {
    // Resolve item IDs
    if (look.items) {
      look.items = look.items.map(item => {
        const realId = realIdOf(item, idMap);
        return {
          ...(typeof item === "object" ? item : {}),
          id: realId,
          role: (typeof item === "object" ? item.role : null) || "supporting",
        };
      });
    }

    // Ensure occasion is set
    if (!look.occasion) look.occasion = occasion;
  });

  // Trust the hard checks that already ran — they proved every look has
  // lower-half coverage. A second, stricter filter here was silently dropping
  // valid Sets-based looks (the old post-filter didn't include "Sets" in its
  // dress categories). Leaving the looks as-is keeps the UI honest when the
  // validator says "3 looks passed".
  return parsed;
}
