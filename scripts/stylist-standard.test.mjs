#!/usr/bin/env node
// ── THE STYLIST STANDARD ─────────────────────────────────────────────────────
//   npm run test:standard
//
// Owner, 2026-09-10: "It is not giving good recommendations. I'm pushing back
// and it's saying I'm right … My whole app should be smart and chic stylish
// using the items in My wardrobe … I do not trust it."
//
// The chat and the evaluator had a persona and no standard: none of Style
// Me's method reached them, no occasion or weather brief reached them, and
// nothing computed reached them. This suite holds the fix in place:
//   1. readLook() — the app's deterministic read of a canvas — flags what the
//      validator would flag, reports a half-built look as open rather than
//      wrong, treats staged alternatives as a question, and reads colour,
//      formality, fabric, statement, and her colour pairings correctly.
//   2. The briefs are Style Me's own rules, re-cut for one look.
//   3. Every advisory surface actually composes the standard in — the contract
//      that would have caught this class of bug. A surface that carries the
//      persona but drops the rubric fails here.
//
// Real vocabulary only (scripts/fixtures): no invented category strings.

import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

import {
  readLook, occasionBrief, weatherBrief, weatherAdjustedSlots, canonicalOccasions,
  describeItem, STYLIST_STANDARD, OPINION_RULES, STYLIST_PERSONA, VOICE_RULES, advisoryPhrasing,
} from "../src/features/stylist/standard.js";
import {
  composeLearnedBlocks, mergeLessons, describeLookLine, describeDateContext, mergeNewSeeds, builtLookLines,
} from "../src/features/stylist/learning.js";
import { parseTrendReply, trendBriefIsStale, composeTrendBlock, briefSeasonLabel, shouldAttemptTrendRefresh, REFRESH_RETRY_MS, briefWasResearched, briefIsVerified } from "../src/features/stylist/trendBrief.js";
import { inspirationBrief } from "../src/features/stylist/standard.js";
import { matchesBrief, vibesFor, describeInspirationRead } from "../src/features/inspiration/inspirationApi.js";
import { composeShoppingBlock, composeLastGapsBlock } from "../src/features/stylist/learning.js";

test("one brief matcher: Style Me's chip label matches a row saved with the short weather word", () => {
  // Style Me compared "Mild" === "Mild (55-69°F)" and read inspiration only
  // when weather was Any (2026-09-17). The chat's predicate was looser and
  // separate. One matcher now.
  const row = { vibe_text: "a column in tonal black", occasion: "Work", weather: "Mild" };
  assert.ok(matchesBrief(row, ["Work"], ["Mild (55-69°F)"]));
  assert.ok(!matchesBrief(row, ["Work"], ["Hot (85°F+)"]));
  assert.ok(matchesBrief(row, [], []), "no brief matches every row");
  assert.ok(matchesBrief({ vibe_text: "x" }, ["Dinner"], ["Cold"]), "an untagged row matches every brief");
  assert.ok(matchesBrief({ vibe_text: "x", occasion: "Date Night" }, ["Dinner"], []), "legacy occasion aliases fold");
  assert.equal(vibesFor([row], "Work", "Mild (55-69°F)").length, 1);
  assert.equal(vibesFor([row], "Work", "Cold (< 40°F)").length, 0);
  assert.equal(inspirationBrief([row], ["Work"], ["Mild (55-69°F)"]).includes("tonal black"), true);
});

test("what she's drawn to: every saved note, newest first, trimmed, minus what today's brief already carries", () => {
  const rows = [
    { vibe_text: "Old: chocolate and white tonal ease. ".repeat(12), occasion: "Casual", weather: "Hot", created_at: "2026-05-13" },
    { vibe_text: "New: a teal coat over black and grey.", occasion: "Dinner", weather: "Cold", created_at: "2026-09-02" },
    { vibe_text: "", created_at: "2026-09-03" },
  ];
  const text = describeInspirationRead(rows);
  assert.match(text, /^WHAT SHE'S DRAWN TO/);
  assert.ok(text.indexOf("teal coat") < text.indexOf("chocolate"), "newest first");
  assert.match(text, /\[Dinner · Cold\] New: a teal coat/);
  assert.match(text, /…$/m, "a long note is trimmed");
  assert.equal(describeInspirationRead(rows, { exclude: ["New: a teal coat over black and grey."] }).includes("teal"), false);
  assert.equal(describeInspirationRead([]), "");
});

test("the funnel carries her shopping list and what her closet is missing", () => {
  const shop = composeShoppingBlock({ list: [{ id: "a", text: "Navy satin clutch", category: "Bags", status: "open" }], finds: [{ name: "Vagabond", categories: ["Shoes"] }, { name: "", categories: [] }] });
  assert.match(shop, /^HER SHOPPING LIST:/);
  assert.match(shop, /Navy satin clutch \[Bags\]/);
  assert.match(shop, /Vagabond \(Shoes\)/);
  assert.match(shop, /not a piece she owns/);
  assert.equal(composeShoppingBlock({}), "");
  const gaps = composeLastGapsBlock({ at: "2026-09-17T10:00:00Z", gaps: [{ category: "Bags", suggestion: "Navy satin clutch" }, { suggestion: "" }] });
  assert.match(gaps, /WHAT HER CLOSET IS MISSING \(the last gap analysis, Sep 17/);
  assert.match(gaps, /Navy satin clutch \[Bags\]/);
  assert.equal(composeLastGapsBlock(null), "");
  const { blocks } = composeLearnedBlocks({
    inspirations: [{ vibe_text: "a column", created_at: "2026-09-01" }],
    shoppingList: [{ id: "a", text: "Navy satin clutch", status: "open" }], finds: [], lastGaps: { gaps: [{ suggestion: "A camel coat" }] },
  });
  const joined = blocks.join("\n");
  assert.match(joined, /WHAT SHE'S DRAWN TO/);
  assert.match(joined, /HER SHOPPING LIST/);
  assert.match(joined, /WHAT HER CLOSET IS MISSING/);
  assert.doesNotMatch(joined, /\brule\b/i);
});
import { STANDING_PREFERENCES } from "../src/constants/styling.js";
import { composeSystemBlock, currentLookBlock } from "../src/features/builder/builderChat.js";
import { composeEvalPrompt, normalizeEval } from "../src/features/builder/evaluateLook.js";
import { EvalSchema, EvalTool } from "../src/lib/ai/schemas.js";
import { OCCASION_SLOTS } from "../src/constants/styling.js";
import { normalizeItem } from "../src/utils/item-helpers.js";
import { buildWardrobe } from "./fixtures/build-wardrobe.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const ROOT = join(here, "..");

// One real (category, subcategory) piece from her vocabulary, with the fields
// a test needs laid over it. Every piece gets a fresh id so a look can hold two
// of the same kind.
const fixture = buildWardrobe().map(normalizeItem);
let seq = 0;
function pick(category, subcategory, overrides = {}) {
  const base = fixture.find(it => it.category === category && (subcategory === undefined || it.subcategory === subcategory));
  assert.ok(base, `fixture has no ${category} > ${subcategory}`);
  return normalizeItem({ ...base, id: `t-${++seq}`, name: `${overrides.color || ""} ${subcategory || category}`.trim(), ...overrides });
}

const blouse   = (o) => pick("Tops", "Blouses", { color: "Navy", material: "silk", formality: 5, ...o });
const trouser  = (o) => pick("Bottoms", "Trousers", { color: "Burgundy", material: "wool", formality: 6, ...o });
const pump     = (o) => pick("Shoes", "Heels", { color: "Black", formality: 6, ...o });
const tote     = (o) => pick("Bags", "Tote", { color: "Black", ...o });

// ── 1. readLook ──────────────────────────────────────────────────────────────

test("a clean Work look has no violations and reads its colour story", () => {
  const r = readLook([blouse(), trouser(), pump(), tote()], { occasions: ["Work"], weathers: ["Mild (55-69°F)"] });
  assert.deepEqual(r.against, []);
  assert.deepEqual(r.gaps, []);
  assert.match(r.text, /Runs against how she has asked to be dressed for this room: nothing/);
  assert.match(r.text, /non-neutral families: Blue, Red \(2\)/);
  assert.match(r.text, /Shoes and bag share a family \(Black\)/);
  // An untagged sleeve is a check-the-sleeve note, never a violation.
  assert.match(r.text, /carries no sleeve tag/);
});

test("a tagged sleeveless top at Work in the cold, with no layer, IS a violation", () => {
  const tank = pick("Tops", "Tanks", { color: "Ivory", material: "silk", formality: 5 });
  const r = readLook([tank, trouser(), pump(), tote()], { occasions: ["Work"], weathers: ["Cool (40-54°F)"] });
  assert.ok(r.against.some(v => /business professional/.test(v)), r.against.join("\n"));
  assert.ok(r.against.some(v => /only visible top/.test(v)), r.against.join("\n"));
  assert.match(r.text, /Sleeveless: .* — no layer over it/);
});

test("sandals on Work are a violation; the same shoe on Casual is not", () => {
  const sandal = pick("Shoes", "Sandals", { color: "Cognac", formality: 3 });
  const work = readLook([blouse(), trouser(), sandal], { occasions: ["Work"] });
  assert.ok(work.against.some(v => /Sandals.*keeps out of this occasion/.test(v)), work.against.join("\n"));
  const casual = readLook([blouse(), trouser(), sandal], { occasions: ["Casual"] });
  assert.deepEqual(casual.against, []);
});

test("weather is the validator's read: a pullover on a Hot day is flagged", () => {
  const knit = pick("Knits", "Pullovers", { color: "Camel", material: "cashmere", formality: 4 });
  const r = readLook([knit, trouser({ material: "cotton" }), pump()], { occasions: ["Casual"], weathers: ["Hot (85°F+)"] });
  assert.ok(r.against.some(v => /too warm for Hot/.test(v)), r.against.join("\n"));
});

test("two statement pieces are a violation; one is reported, not flagged", () => {
  const printed = blouse({ pattern: "floral" });
  const plaid = trouser({ pattern: "plaid" });
  const two = readLook([printed, plaid, pump()], { occasions: ["Casual"] });
  assert.ok(two.against.some(v => /2 statement pieces/.test(v)), two.against.join("\n"));
  const one = readLook([printed, trouser(), pump()], { occasions: ["Casual"] });
  assert.deepEqual(one.against, []);
  assert.match(one.text, /Statement pieces: .*\(1\)/);
});

test("a top or a belt on a dress breaks her hard rule", () => {
  const dress = pick("Dresses", "Midi", { color: "Black", material: "crepe", formality: 6 });
  const belt = pick("Belts", undefined, { color: "Black" });
  const r = readLook([dress, blouse(), belt, pump()], { occasions: ["Dinner"] });
  assert.ok(r.against.some(v => /under a dress/.test(v)), r.against.join("\n"));
  assert.ok(r.against.some(v => /belt/.test(v)), r.against.join("\n"));
});

test("a half-built canvas is 'still open', never a violation", () => {
  const r = readLook([blouse()], { occasions: ["Work"] });
  assert.deepEqual(r.against, []);
  assert.ok(r.gaps.some(g => /no bottom or dress/.test(g)), r.gaps.join("\n"));
  assert.ok(r.gaps.some(g => /no shoes/.test(g)), r.gaps.join("\n"));
  assert.match(r.text, /Still open \(not faults/);
});

test("two shoes on the canvas are a choice to make, not a mistake", () => {
  const loafer = pick("Shoes", "Flats", { color: "Cognac", formality: 5 });
  const r = readLook([blouse(), trouser(), pump(), loafer, tote()], { occasions: ["Work"] });
  assert.deepEqual(r.against, []);
  assert.equal(r.alternatives.length, 1);
  assert.match(r.alternatives[0], /choosing between/);
  // …and the shoe/bag family is read per shoe, so the model can pick.
  assert.match(r.text, /different families: Cognac Flats.*\(Brown\) with .*\(Black\)/);
});

test("formality spread and the occasion band are read from her f tags", () => {
  const tee = pick("Tops", "T-Shirts", { color: "White", material: "cotton", formality: 3 });
  const r = readLook([tee, trouser({ formality: 7 }), pump()], { occasions: ["Work"] });
  assert.match(r.text, /4-step spread/);
  assert.match(r.text, /Below the Work band \(f5–6\): f3/);
  assert.match(r.text, /Above the Work band \(f5–6\): f7/);
});

test("her colour pairings: activated when both sides are on the canvas, half when one is", () => {
  const r = readLook([blouse(), trouser(), pump()], {
    occasions: ["Work"],
    colorPairs: ["Burgundy + Navy", "Navy + Cool Pink", "Chocolate Brown + Cool Red"],
  });
  assert.match(r.text, /Activates her pairing Burgundy \+ Navy/);
  assert.match(r.text, /Half of her pairing Navy \+ Cool Pink is here \(Navy\)/);
  // Burgundy is in the Red family, so Cool Red's side is met; chocolate is not.
  assert.match(r.text, /Half of her pairing Chocolate Brown \+ Cool Red/);
});

test("fabric read: one weight throughout is called out; matte × sheen is credited", () => {
  const flat = readLook([blouse({ material: "cotton" }), trouser({ material: "cotton" }), pump()], { occasions: ["Casual"] });
  assert.match(flat.text, /one weight throughout/);
  const mixed = readLook([blouse({ material: "silk" }), trouser({ material: "wool" }), pump()], { occasions: ["Casual"] });
  assert.match(mixed.text, /matte × sheen is in play/);
});

test("multi-occasion chips: occasion-dependent findings are labelled", () => {
  const sandal = pick("Shoes", "Sandals", { color: "Tan", formality: 3 });
  const r = readLook([blouse(), trouser(), sandal], { occasions: ["Work", "Casual"] });
  assert.ok(r.against.some(v => v.startsWith("[Work]")), r.against.join("\n"));
  assert.ok(!r.against.some(v => v.startsWith("[Casual]")), r.against.join("\n"));
});

test("an empty canvas reads as nothing, and duplicates collapse", () => {
  assert.equal(readLook([]).text, "");
  const b = blouse();
  const r = readLook([b, b, trouser(), pump()], { occasions: ["Casual"] });
  assert.match(r.text, /\(3 pieces on the canvas\)/);
});

// ── 2. The briefs ────────────────────────────────────────────────────────────

test("the occasion brief is Style Me's rule, re-cut for one look", () => {
  const work = occasionBrief(["Work"]);
  assert.match(work, /^WORK BRIEF \(how she has asked[^)]*\): WORK: Business professional/);
  assert.match(work, /She keeps these out of Work: .*Sandals.*open sandal-form shoe/);
  assert.match(work, /Work calls for a bag/);
  assert.match(work, /is the office default/);
  assert.doesNotMatch(work, /2 of 3 looks/);
  const dinner = occasionBrief(["Dinner"]);
  assert.match(dinner, /a dress is a strong option/);
  assert.doesNotMatch(dinner, /one of the 3 looks/);
});

test("heat changes WHICH layer, never whether — the office layer stays in the brief", () => {
  const hot = weatherAdjustedSlots(OCCASION_SLOTS.Work, "Hot (85°F+)");
  assert.ok(Array.isArray(hot.required.layer), "the layer must stay required in heat");
  assert.match(hot.promptNote, /lightest she owns/);
  assert.doesNotMatch(hot.promptNote, /OPTIONAL/);
  const cool = weatherAdjustedSlots(OCCASION_SLOTS.Work, "Cool (40-54°F)");
  assert.deepEqual(cool, OCCASION_SLOTS.Work);
  for (const occ of ["Work", "Work Dinner"]) {
    assert.match(OCCASION_SLOTS[occ].promptNote, /in every weather/);
    assert.match(OCCASION_SLOTS[occ].promptNote, /short-sleeve top, a tank, or anything sleeveless takes a knit or a blazer/);
    assert.doesNotMatch(OCCASION_SLOTS[occ].promptNote, /Avoid a tank as the only visible top/);
  }
  assert.match(occasionBrief(["Work"], "Hot (85°F+)"), /never no layer/);
});

// ── 5. Her office is business professional, in every weather ────────────────

test("Work + Hot: a short-sleeve or sleeveless top alone runs against how she dresses for the office", async () => {
  const tee = pick("Tops", "T-Shirts", { color: "White", material: "cotton", formality: 5 });
  const tank = pick("Tops", "Tanks", { color: "Burgundy", material: "silk", formality: 5 });
  for (const top of [tee, tank]) {
    const r = readLook([top, trouser({ material: "cotton" }), pump(), tote()], { occasions: ["Work"], weathers: ["Hot (85°F+)"] });
    assert.ok(r.against.some(v => /business professional/.test(v)), `${top.name}: ${r.against.join("\n")}`);
  }
  // …and the two things that satisfy it: a long sleeve alone, or a layer over it.
  const longSleeve = pick("Tops", "Blouses", { color: "Navy", material: "silk", formality: 5, name: "Long-sleeve silk blouse" });
  const alone = readLook([longSleeve, trouser({ material: "cotton" }), pump(), tote()], { occasions: ["Work"], weathers: ["Hot (85°F+)"] });
  assert.ok(!alone.against.some(v => /business professional/.test(v)), alone.against.join("\n"));
  const cardigan = pick("Knits", "Cardigans", { color: "Blush", knit_weight: "Fine/Summer", material: "cotton", formality: 5 });
  const layered = readLook([tank, cardigan, trouser({ material: "cotton" }), pump(), tote()], { occasions: ["Work"], weathers: ["Hot (85°F+)"] });
  assert.deepEqual(layered.against, [], layered.against.join("\n"));
  // Casual has no such preference.
  const casual = readLook([tee, trouser({ material: "cotton" }), pump()], { occasions: ["Casual"], weathers: ["Hot (85°F+)"] });
  assert.ok(!casual.against.some(v => /business professional/.test(v)));
});

test("the office layer is satisfiable in the heat: a fine cardigan passes every weather gate, a chunky one does not", async () => {
  const { runAllChecks } = await import("../src/utils/styling-validator.js");
  const { filterByWeather, isLightCardigan } = await import("../src/utils/item-helpers.js");
  const { sampleClosetItems } = await import("../src/utils/closet-sampler.js");
  const fine = pick("Knits", "Cardigans", { color: "Blush", knit_weight: "Fine/Summer", material: "alpaca" });
  const named = pick("Knits", "Cardigans", { color: "Ivory", material: "cotton", name: "Lightweight cotton cardigan" });
  const chunky = pick("Knits", "Cardigans", { color: "Camel", knit_weight: "Chunky/Winter", material: "wool" });
  const pullover = pick("Knits", "Pullovers", { color: "Navy", knit_weight: "Fine/Summer", material: "cotton" });
  assert.equal(isLightCardigan(fine), true);
  assert.equal(isLightCardigan(named), true);
  assert.equal(isLightCardigan(chunky), false);
  assert.equal(isLightCardigan(pullover), false, "a pullover is never the office layer in heat");
  const hot = "Hot (85°F+)";
  assert.deepEqual(filterByWeather([fine, named, chunky, pullover], hot).map(it => it.id), [fine.id, named.id]);
  const tank = pick("Tops", "Tanks", { color: "Burgundy", material: "silk", formality: 5 });
  const items = [tank, fine, chunky, trouser({ material: "cotton" }), pump(), tote()];
  const idMap = Object.fromEntries(items.map(it => [it.id, it.id]));
  const look = (ids) => ({ looks: [{ items: ids.map(id => ({ id })), vibe: "", silhouette: "", focal_point: "", color_strategy: "", texture_story: "", rationale: "" }] });
  const fineFailures = runAllChecks(look([tank.id, fine.id, items[3].id, items[4].id, items[5].id]), idMap, items, [], OCCASION_SLOTS.Work, "Work", hot);
  assert.deepEqual(fineFailures.filter(f => f.type === "weather"), []);
  assert.deepEqual(fineFailures.filter(f => f.type === "shoulder_coverage"), []);
  const chunkyFailures = runAllChecks(look([tank.id, chunky.id, items[3].id, items[4].id, items[5].id]), idMap, items, [], OCCASION_SLOTS.Work, "Work", hot);
  assert.ok(chunkyFailures.some(f => f.type === "weather" && /too warm/.test(f.message)));
  // Bare tank at the office in the heat: the preference fires — and it is SOFT.
  const bare = runAllChecks(look([tank.id, items[3].id, items[4].id, items[5].id]), idMap, items, [], OCCASION_SLOTS.Work, "Work", hot);
  const shoulder = bare.filter(f => f.type === "shoulder_coverage");
  assert.equal(shoulder.length, 1);
  assert.equal(shoulder[0].hard, false, "her preference steers, it never walls");
  // The sampler's Hot pool keeps the fine cardigan and drops the chunky one.
  const { sampled } = sampleClosetItems({ items, occasion: "Work", occasionSlots: OCCASION_SLOTS.Work, weather: hot, userId: "t" });
  const ids = new Set(sampled.map(it => it.id));
  assert.ok(ids.has(fine.id), "fine cardigan must reach the Hot Work pool");
  assert.ok(!ids.has(chunky.id), "chunky cardigan must not");
});

test("the standard, the preamble, and the chat all carry the office preference unprompted", async () => {
  assert.match(STYLIST_STANDARD, /Her office is business professional/);
  assert.match(STYLIST_STANDARD, /Say so unprompted/);
  assert.match(composeSystemBlock({ available: [] }), /say so in your FIRST reply, unprompted/);
  const { buildStylingPrompt } = await import("../src/prompts/styling-system-prompt.js");
  const { staticPreamble, dynamicBody } = buildStylingPrompt({ occasion: "Work", weather: "Hot (85°F+)", inventoryBlock: "", closetCount: 0, occasionSlots: weatherAdjustedSlots(OCCASION_SLOTS.Work, "Hot (85°F+)") });
  assert.match(staticPreamble, /HC_SHOULDER Work and Work Dinner only, in EVERY weather/);
  assert.match(staticPreamble, /never no layer over a short-sleeve or sleeveless top/);
  assert.match(dynamicBody, /EXCEPT at Work and Work Dinner/);
  assert.match(dynamicBody, /lightest she owns/);
  assert.match(STANDING_PREFERENCES.join("\n"), /Your office is business professional/);
});

test("the weather brief is the same block the generator reads; chips fold aliases", () => {
  assert.match(weatherBrief(["Hot (85°F+)"]), /WEATHER: HOT — HARD CONSTRAINT/);
  assert.match(weatherBrief(["Cool (40-54°F)"]), /Arms covered on every look/);
  assert.equal(weatherBrief([]), "");
  assert.deepEqual(canonicalOccasions(["Date Night", "Work", "Work", "", "Nonsense"]), ["Dinner", "Work"]);
});

test("item lines carry the signals Style Me's inventory carries", () => {
  const tank = pick("Tops", "Tanks", { color: "Ivory", material: "silk", formality: 5, season_weight: "Light", stylist_line: "for work under a blazer", vision_data: { fabric: "silk charmeuse", vibe: "quiet" } });
  const line = describeItem(tank);
  assert.match(line, /Tops > Tanks f5/);
  assert.match(line, /sleeve \[N\]/);
  assert.match(line, /season: light/);
  assert.match(line, /notes: for work under a blazer/);
  assert.match(line, /seen: silk charmeuse; quiet/);
});

// ── 3. The contract: every advisory surface composes the standard in ────────

test("the builder chat's system block carries the standard, the opinion rules, and the whole closet", () => {
  const available = [blouse(), trouser(), pump(), tote(), pick("Outerwear", "Blazers", { color: "Navy" })];
  const block = composeSystemBlock({ personal: ["HER STYLE FINGERPRINT: test"], available });
  assert.ok(block.includes(STYLIST_PERSONA));
  assert.ok(block.includes(STYLIST_STANDARD));
  assert.ok(block.includes(OPINION_RULES));
  assert.match(block, /Never "you're right" as a reflex/);
  assert.match(block, /HER STYLE FINGERPRINT: test/);
  for (const it of available) assert.ok(block.includes(it.name), `closet block dropped ${it.name}`);
});

test("the builder chat's per-turn block carries the brief, the rules, and the facts", () => {
  const sandal = pick("Shoes", "Sandals", { color: "Tan", formality: 3 });
  const block = currentLookBlock({
    assembledItems: [blouse(), trouser(), sandal],
    emptySlots: ["bag"],
    occasions: ["Work"], weathers: ["Cool (40-54°F)"],
    colorPairs: ["Burgundy + Navy"],
  });
  assert.match(block, /She's dressing for: Work · Cool/);
  assert.match(block, /Open slots: bag/);
  assert.match(block, /WORK BRIEF/);
  assert.match(block, /WEATHER: COOL/);
  assert.match(block, /LOOK FACTS/);
  assert.match(block, /✗ .*Sandals.*keeps out/);
  assert.match(block, /Activates her pairing Burgundy \+ Navy/);
});

test("the look facts never cite a line of the standard, and the validator's retry voice is re-cut for advice", () => {
  const facts = readLook([blouse(), trouser(), pump(), pick("Bags", "Tote", { color: "Tan" })], { occasions: ["Work"], weathers: ["Mild (55-69°F)"] });
  assert.doesNotMatch(facts.text, /standard line|line \d\b|\(line/i);
  assert.doesNotMatch(facts.text, /\(HC_/);
  assert.equal(
    advisoryPhrasing("Look 1: Work — her office is business professional: a tank takes a layer. Add a Knits or Outerwear layer (HC_SHOULDER)."),
    "Work — her office is business professional: a tank takes a layer. Add a Knits or Outerwear layer.",
  );
  assert.equal(
    advisoryPhrasing('Look 2 has 2 statement pieces (a, b) — only ONE per look. Pair the most important one with quiet neutrals; swap the rest for solids.'),
    "has 2 statement pieces (a, b) — she keeps a look to one statement. Pair the most important one with quiet neutrals; swap the rest for solids.",
  );
  assert.equal(advisoryPhrasing("Look 1 pairs hosiery \"x\" with a full-length bottom — hosiery is legwear for skirts and dresses only. Drop it."),
    "pairs hosiery \"x\" with a full-length bottom — hosiery is legwear for skirts and dresses only.");
  assert.equal(advisoryPhrasing("Look 1 contains 'Slides' (Sandals) which is banned for this occasion."),
    "contains 'Slides' (Sandals) which is something she keeps out of this occasion.");
});

test("the evaluator's prompt carries the standard, the brief, and the facts", () => {
  const prompt = composeEvalPrompt({
    items: [blouse(), trouser(), pump()],
    occasions: ["Work"], weathers: ["Mild (55-69°F)"],
    personal: ["HER BODY & FIT: test"],
  });
  assert.ok(prompt.includes(STYLIST_STANDARD));
  assert.ok(prompt.includes(OPINION_RULES));
  // The score is a stylist's, on two clocks; the app's computed facts inform
  // it and never set it (owner, 2026-10-04: "the ranking I get may be based on
  // hard rules rather than this season's style and timeless trends").
  assert.match(prompt, /CURRENT: does it read now\?/);
  assert.match(prompt, /TIMELESS: would this still read in five years/);
  assert.match(prompt, /nothing listed there moves the score by itself/);
  assert.doesNotMatch(prompt, /counts heavily against the score/);
  assert.doesNotMatch(prompt, /line of the standard/);
  assert.match(prompt, /never as a rule broken or a line cited/);
  assert.match(prompt, /WORK BRIEF/);
  assert.match(prompt, /WEATHER: MILD/);
  assert.match(prompt, /LOOK FACTS/);
  assert.match(prompt, /HER BODY & FIT: test/);
  assert.match(prompt, /On the canvas now:/);
});

test("every advisory surface imports the standard (source contract)", () => {
  // The surfaces that give her an OPINION on a look. Add a file here when a
  // new one lands; a surface that carries a persona but not the rubric is the
  // bug this suite exists for.
  const surfaces = [
    "src/features/builder/builderChat.js",
    "src/features/builder/evaluateLook.js",
  ];
  for (const rel of surfaces) {
    const src = readFileSync(join(ROOT, rel), "utf8");
    assert.match(src, /from "\.\.\/stylist\/standard\.js"/, `${rel} does not import the standard`);
    // The prose can arrive directly or through the chat's composeSystemBlock
    // (the evaluator shares that block so the two surfaces share one cache).
    assert.ok(src.includes("STYLIST_STANDARD") || src.includes("composeSystemBlock"), `${rel} does not compose the standard`);
    for (const sym of ["readLook", "occasionBrief", "weatherBrief", "personalGrounding"]) {
      assert.ok(src.includes(sym), `${rel} does not use ${sym}`);
    }
  }
  // The look-back judge ranks looks she WORE: it composes the persona, the
  // standard and the voice from standard.js and reads her grounding, but
  // judges a window of looks, not one look on a canvas — so no readLook or
  // briefs. A judge with a rubric of its own is the 2026-10-02 bug.
  // The wish read (owner, 2026-11-22) is the same kind of surface: an
  // opinion on one piece she might buy, from the same persona and standard.
  const judges = ["src/features/recap/recapAI.js", "src/features/shopping/wishRead.js"];
  for (const rel of judges) {
    const src = readFileSync(join(ROOT, rel), "utf8");
    assert.match(src, /from "\.\.\/stylist\/standard\.js"/, `${rel} does not import the standard`);
    for (const sym of ["STYLIST_PERSONA", "STYLIST_STANDARD", "VOICE_RULES", "personalGrounding"]) {
      assert.ok(src.includes(sym), `${rel} does not use ${sym}`);
    }
  }
  // …and no advisory surface keeps a private copy of the persona.
  for (const rel of [...surfaces, ...judges]) {
    const src = readFileSync(join(ROOT, rel), "utf8");
    assert.doesNotMatch(src, /You are Elyce's personal stylist/, `${rel} carries its own persona copy`);
  }
});


// ── 4. Preferences, voice, swaps, learning ──────────────────────────────────

test("the standard speaks in preferences, in the second person, and never buttons a blazer", () => {
  assert.doesNotMatch(STYLIST_STANDARD, /HARD RULES/);
  // Owner, 2026-09-17: "frequent mention of my hard rules and things like
  // (line 4)". The model cited the standard because the prompt TOLD it to.
  for (const text of [STYLIST_STANDARD, OPINION_RULES]) {
    assert.doesNotMatch(text, /Say which line|Name the line|line of the standard/i, "the prompt asks the model to cite the standard");
  }
  assert.match(OPINION_RULES, /never reach her/);
  assert.match(STYLIST_STANDARD, /Only two of them are fixed/);
  assert.match(STYLIST_STANDARD, /HOW SHE WEARS THINGS — her standing preferences/);
  assert.match(STYLIST_STANDARD, /blazer is always worn OPEN/);
  assert.match(OPINION_RULES, /Challenge her/);
  assert.match(OPINION_RULES, /what to SWAP/);
  assert.match(VOICE_RULES, /Never "she", "her"/);
  assert.match(STANDING_PREFERENCES.join("\n"), /blazer open — never buttoned/);
  for (const line of STANDING_PREFERENCES) assert.doesNotMatch(line, /\bshe\b|\bher\b/i, `seed speaks about her, not to her: ${line}`);
  assert.ok(composeSystemBlock({ available: [] }).includes(VOICE_RULES));
  const evalPrompt = composeEvalPrompt({ items: [blouse(), trouser(), pump()] });
  assert.match(evalPrompt, /Write every field TO her/);
  // A move names its piece three ways so the app can land on the row among
  // twins, and a piece to put on is an ADD (a button), never a tip.
  assert.match(evalPrompt, /"in_color"/);
  assert.match(evalPrompt, /"adds"/);
  assert.match(evalPrompt, /A tip never tells her to add or swap a piece/);
});

test("a blazer on the canvas gets the open-blazer note, with the belt placed under it", () => {
  const blazer = pick("Outerwear", "Blazers", { color: "Tan", material: "wool", pattern: "plaid", formality: 6 });
  const belt = pick("Belts", undefined, { color: "Brown", material: "suede" });
  const r = readLook([blouse(), trouser(), blazer, belt, pump()], { occasions: ["Work"], weathers: ["Warm (70-84°F)"] });
  assert.match(r.text, /she wears a blazer OPEN, always/);
  assert.match(r.text, /Brown Belts.*sits on the trouser\/skirt waist under the open blazer/);
  const dress = pick("Dresses", "Midi", { color: "Black", formality: 6 });
  const noBelt = readLook([dress, blazer, pump()], { occasions: ["Dinner"] });
  assert.match(noBelt.text, /blazer OPEN/);
  assert.doesNotMatch(noBelt.text, /under the open blazer/);
});

test("the evaluator answers through the evaluate_look tool; its moves are the card's", () => {
  // The task names the tool and its fields; the schema carries the shape.
  const prompt = composeEvalPrompt({ items: [blouse(), trouser(), pump()] });
  assert.match(prompt, /Answer with the evaluate_look tool/);
  assert.doesNotMatch(prompt, /strict JSON/);
  assert.equal(EvalTool.name, "evaluate_look");
  for (const k of ["score", "headline", "works", "swaps", "adds", "tips", "weather"]) {
    assert.ok(k in EvalTool.input_schema.properties, `tool lacks ${k}`);
  }
  const input = EvalSchema.parse({ score: 6, headline: "Safe.", works: "The column.", swaps: [{ out: "Black Tote", in: "Cognac Shoulder Bag", why: "Pulls the brown shoe into a story." }], tips: ["Half-tuck the blouse."], weather: null });
  const parsed = normalizeEval(input);
  assert.equal(parsed.swaps.length, 1);
  assert.deepEqual(parsed.swaps[0], { out: "Black Tote", in: "Cognac Shoulder Bag", inColor: "", inBrand: "", why: "Pulls the brown shoe into a story." });
});

test("learning: lessons merge without duplicates and cap; blocks compose from every signal", () => {
  const merged = mergeLessons(["You never button a blazer."], ["you never button a blazer", "You wear a belt over knits."]);
  assert.deepEqual(merged, ["You never button a blazer.", "You wear a belt over knits."]);
  assert.equal(mergeLessons([], Array.from({ length: 100 }, (_, i) => `lesson ${i}`), { cap: 10 }).length, 10);

  const { blocks, pairs } = composeLearnedBlocks({
    fingerprint: "• You anchor Work in one hue.",
    standing: ["You always wear a blazer open."],
    lessons: ["You never wear a belt over a knit."],
    silhouette: ["Long torso — high rise flatters."],
    manualPairs: ["Burgundy + Navy"],
    autoPairs: [{ label: "Navy + Black", note: "the modern clash" }],
    prefs: { direction: "quiet luxury", monochromaticMode: true },
    lovedLines: ["[Work] navy Blouses + black Trousers"],
    dislikedLines: ["[Casual] red Tops + green Skirts"],
    swapLessons: ["Work / Warm: swap black Flats → black Heels (×3)"],
    occasionMemory: ["Work: the black pump, the navy blazer"],
    dateContext: "early September — early fall in NYC",
  });
  const text = blocks.join("\n\n");
  for (const needle of [
    "HER STYLE FINGERPRINT", "HOW SHE WEARS THINGS", "TOLD HER STYLIST IN CONVERSATION", "HER BODY & FIT",
    "HER COLOR PAIRINGS", "the modern clash", "HER STYLE MODES", "LOOKS SHE LOVED", "RATED DOWN",
    "HER EDITS", "RETURNS TO", "TODAY: early September",
  ]) assert.ok(text.includes(needle), `missing ${needle}`);
  assert.deepEqual(pairs, ["Burgundy + Navy", "Navy + Black"]);
  assert.doesNotMatch(text, /\brule\b/i);
  assert.deepEqual(composeLearnedBlocks({}).blocks, []);
});

test("learning: look lines resolve against the wardrobe; the date line names the season", () => {
  const w = [blouse(), trouser()];
  assert.equal(describeLookLine(w, w.map(it => it.id), "Work"), "[Work] Navy Blouses + Burgundy Trousers");
  assert.equal(describeLookLine(w, [w[0].id], "Work"), null);
  assert.match(describeDateContext(new Date("2026-09-10T12:00:00")), /^early September — early fall in NYC$/);
  assert.match(describeDateContext(new Date("2026-01-25T12:00:00")), /^late January — deep winter in NYC$/);
});

test("Style Me carries her standing preferences and chat lessons", async () => {
  const { buildStylingPrompt } = await import("../src/prompts/styling-system-prompt.js");
  const { dynamicBody, staticPreamble } = buildStylingPrompt({
    occasion: "Work", weather: "Mild (55-69°F)", inventoryBlock: "W001 [Navy] Tops>Blouses | Silk Blouse", closetCount: 1,
    standingPreferences: ["You always wear a blazer open."], chatLessons: ["You never wear a belt over a knit."],
  });
  assert.match(dynamicBody, /HOW SHE WEARS THINGS/);
  assert.match(dynamicBody, /You always wear a blazer open/);
  assert.match(dynamicBody, /Told to her stylist in conversation/);
  assert.match(staticPreamble, /BLAZERS ARE WORN OPEN/);
  assert.match(staticPreamble, /written TO her: "you", "your"/);
});


test("office-coverage completion: the layer is ADDED, never demanded — and it picks the right one for the weather", async () => {
  const { completeOfficeCoverage, runAllChecks } = await import("../src/utils/styling-validator.js");
  const tank = pick("Tops", "Tanks", { color: "Burgundy", material: "silk", formality: 5 });
  const longSleeve = pick("Tops", "Blouses", { color: "Navy", material: "silk", formality: 5, name: "Long-sleeve silk blouse" });
  const woolBlazer = pick("Outerwear", "Blazers", { color: "Navy", material: "wool", formality: 6 });
  const linenBlazer = pick("Outerwear", "Blazers", { color: "Ivory", material: "linen", formality: 5, name: "Unlined linen blazer" });
  const fineCardigan = pick("Knits", "Cardigans", { color: "Blush", knit_weight: "Fine/Summer", material: "alpaca" });
  const chunky = pick("Knits", "Cardigans", { color: "Camel", knit_weight: "Chunky/Winter", material: "wool" });
  const bottoms = trouser({ material: "cotton" });
  const pool = [tank, longSleeve, woolBlazer, linenBlazer, fineCardigan, chunky, bottoms, pump(), tote()];
  const idMap = Object.fromEntries(pool.map(it => [it.id, it.id]));
  const look = (ids) => ({ looks: [{ items: ids.map(id => ({ id })), vibe: "", silhouette: "", focal_point: "", color_strategy: "", texture_story: "", rationale: "" }] });
  const shoes = pool[7].id, bag = pool[8].id;
  const ctx = (weather) => ({ occasionSlots: weatherAdjustedSlots(OCCASION_SLOTS.Work, weather), occasion: "Work", weather });

  // Cool: the wool blazer is the office default and it is eligible → added.
  const cool = completeOfficeCoverage(look([tank.id, bottoms.id, shoes, bag]), idMap, pool, ctx("Cool (40-54°F)"));
  assert.ok(cool, "a layer must be added");
  const coolAdded = cool.looks[0].items.map(i => i.id).find(id => ![tank.id, bottoms.id, shoes, bag].includes(id));
  assert.ok([woolBlazer.id, linenBlazer.id].includes(coolAdded), `a blazer first at the office, got ${coolAdded}`);
  assert.deepEqual(runAllChecks(cool, idMap, pool, [], OCCASION_SLOTS.Work, "Work", "Cool (40-54°F)").filter(f => f.hard || f.type === "shoulder_coverage"), []);

  // Hot: the wool blazer is out; the linen blazer or fine cardigan goes on; never the chunky knit.
  const hot = completeOfficeCoverage(look([tank.id, bottoms.id, shoes, bag]), idMap, pool, ctx("Hot (85°F+)"));
  assert.ok(hot, "a light layer must be added in the heat");
  const hotAdded = hot.looks[0].items.map(i => i.id).find(id => ![tank.id, bottoms.id, shoes, bag].includes(id));
  assert.ok([linenBlazer.id, fineCardigan.id].includes(hotAdded), `the lightest layer she owns, got ${hotAdded}`);
  assert.notEqual(hotAdded, chunky.id);
  assert.notEqual(hotAdded, woolBlazer.id);

  // A long sleeve stands alone — nothing added. Casual — nothing added.
  assert.equal(completeOfficeCoverage(look([longSleeve.id, bottoms.id, shoes, bag]), idMap, pool, ctx("Cool (40-54°F)")), null);
  assert.equal(completeOfficeCoverage(look([tank.id, bottoms.id, shoes, bag]), idMap, pool, { ...ctx("Cool (40-54°F)"), occasion: "Casual", occasionSlots: OCCASION_SLOTS.Casual }), null);

  // A layer used by another look in the response is not reused (HC4).
  const two = completeOfficeCoverage(
    { looks: [look([tank.id, bottoms.id, shoes, bag]).looks[0], { items: [{ id: longSleeve.id }, { id: woolBlazer.id }, { id: linenBlazer.id }, { id: fineCardigan.id }, { id: chunky.id }], vibe: "", silhouette: "", focal_point: "", color_strategy: "", texture_story: "", rationale: "" }] },
    idMap, pool, ctx("Cool (40-54°F)"));
  assert.equal(two, null, "every eligible layer is spoken for → ships as-is, soft");

  // Nothing eligible in the pool → null, the look ships as-is (soft, not a wall).
  const bare = [tank, bottoms, pool[7], pool[8]];
  assert.equal(completeOfficeCoverage(look([tank.id, bottoms.id, shoes, bag]), Object.fromEntries(bare.map(it => [it.id, it.id])), bare, ctx("Cool (40-54°F)")), null);

  // Rotation holds when the app adds the piece: a resting blazer yields to a
  // fresh one, and is still used when it is the only layer that fits.
  const restFirst = completeOfficeCoverage(look([tank.id, bottoms.id, shoes, bag]), idMap, pool, { ...ctx("Cool (40-54°F)"), restingShortIds: new Set([coolAdded]) });
  const restAdded = restFirst.looks[0].items.map(i => i.id).find(id => ![tank.id, bottoms.id, shoes, bag].includes(id));
  assert.notEqual(restAdded, coolAdded, "a resting layer yields to a fresh one");
  const onlyOne = [tank, bottoms, woolBlazer, pool[7], pool[8]];
  const forced = completeOfficeCoverage(look([tank.id, bottoms.id, shoes, bag]), Object.fromEntries(onlyOne.map(it => [it.id, it.id])), onlyOne, { ...ctx("Cool (40-54°F)"), restingShortIds: new Set([woolBlazer.id]) });
  assert.ok(forced?.looks[0].items.some(i => i.id === woolBlazer.id), "the only layer is used even when resting");
});

test("a light long sleeve survives a Hot pool — it is the office top that needs no layer", async () => {
  const { filterByWeather } = await import("../src/utils/item-helpers.js");
  const silk = pick("Tops", "Blouses", { color: "Navy", material: "silk", name: "Long-sleeve silk blouse" });
  const cotton = pick("Tops", "Blouses", { color: "White", material: "cotton", name: "Long-sleeve cotton shirt" });
  const ponte = pick("Tops", "Tops", { color: "Black", material: "ponte", name: "Long sleeve ponte top" });
  assert.deepEqual(filterByWeather([silk, cotton, ponte], "Hot (85°F+)").map(it => it.id), [silk.id]);
});


// ── 6. The whole-app sweep (2026-09-10, "think big picture") ────────────────

test("completion never forces a layer over a top whose sleeve is unknown", async () => {
  const { completeOfficeCoverage } = await import("../src/utils/styling-validator.js");
  const untagged = pick("Tops", "Blouses", { color: "Navy", material: "silk", formality: 5, name: "Silk blouse" });
  const blazer = pick("Outerwear", "Blazers", { color: "Navy", material: "wool", formality: 6 });
  const pool = [untagged, blazer, trouser(), pump(), tote()];
  const idMap = Object.fromEntries(pool.map(it => [it.id, it.id]));
  const look = { looks: [{ items: pool.slice(0, 1).concat(pool.slice(2)).map(it => ({ id: it.id })), vibe: "", silhouette: "", focal_point: "", color_strategy: "", texture_story: "", rationale: "" }] };
  assert.equal(completeOfficeCoverage(look, idMap, pool, { occasionSlots: OCCASION_SLOTS.Work, occasion: "Work", weather: "Cool (40-54°F)" }), null,
    "an untagged blouse may well be long-sleeved — the app must not over-rule her closet");
});

test("the photo read is a sleeve signal: vision_data.sleeve fills in when her words don't", async () => {
  const { getSleeveType } = await import("../src/utils/item-helpers.js");
  const base = pick("Tops", "Blouses", { color: "Navy", name: "Silk blouse" });
  assert.equal(getSleeveType(base), "unknown");
  assert.equal(getSleeveType({ ...base, vision_data: { sleeve: "long" } }), "long");
  assert.equal(getSleeveType({ ...base, vision_data: { sleeve: "short" } }), "short");
  assert.equal(getSleeveType({ ...base, vision_data: { sleeve: "sleeveless" } }), "sleeveless");
  assert.equal(getSleeveType({ ...base, vision_data: { sleeve: "3/4" } }), "threeQuarter");
  assert.equal(getSleeveType({ ...base, vision_data: { sleeve: "n/a" } }), "unknown");
  // Her words still come first.
  assert.equal(getSleeveType({ ...base, name: "Sleeveless silk blouse", vision_data: { sleeve: "long" } }), "sleeveless");
});

test("new standing-preference seeds reach a stored list without resurrecting deletions", () => {
  const stored = ["You always wear a blazer open — never buttoned."];
  const seeds = ["You always wear a blazer open — never buttoned.", "Old seed she deleted.", "Brand-new seed from a Claude session."];
  const seen = ["You always wear a blazer open — never buttoned.", "Old seed she deleted."];
  const { list, added } = mergeNewSeeds(stored, seeds, seen);
  assert.deepEqual(added, ["Brand-new seed from a Claude session."]);
  assert.deepEqual(list, [...stored, "Brand-new seed from a Claude session."]);
  assert.deepEqual(mergeNewSeeds(stored, seeds, seeds).added, [], "nothing new once every seed has been offered");
});

test("looks she built herself are read from outfit_logs.source, newest first", () => {
  const w = [blouse(), trouser(), pump()];
  const ids = w.map(it => it.id);
  const logs = [
    { source: "builder", garment_ids: ids, occasion: "Work" },
    { source: "style_me", garment_ids: ids, occasion: "Work" },
    { source: null, garment_ids: ids, occasion: "Dinner" },
    { source: "builder", garment_ids: [ids[0]], occasion: "Work" },
  ];
  const lines = builtLookLines(logs, w);
  assert.equal(lines.length, 1, "generated looks and one-piece rows are not her builds");
  assert.match(lines[0], /^\[Work\] Navy Blouses \+ Burgundy Trousers \+ Black Heels$/);
  const { blocks } = composeLearnedBlocks({ builtLines: lines });
  assert.match(blocks.join("\n"), /LOOKS SHE BUILT HERSELF/);
});

test("her saved inspiration reaches the chat and the evaluator, filtered to the brief", () => {
  const rows = [
    { occasion: "Work", weather: "Warm (70-84°F)", vibe_text: "Column of navy, one satin gesture." },
    { occasion: "Dinner", weather: "", vibe_text: "Slip dress under a sharp blazer." },
    { occasion: "", weather: "", vibe_text: "Tonal camel, matte against sheen." },
    { occasion: "Work", weather: "Cold (below 40°F)", vibe_text: "Long coat over everything." },
  ];
  const brief = inspirationBrief(rows, ["Work"], ["Warm (70-84°F)"]);
  assert.match(brief, /Column of navy/);
  assert.match(brief, /Tonal camel/);
  assert.doesNotMatch(brief, /Slip dress/);
  assert.doesNotMatch(brief, /Long coat/);
  assert.match(brief, /never pieces to find/);
  assert.equal(inspirationBrief([], ["Work"], []), "");
  const block = currentLookBlock({ assembledItems: [blouse(), trouser(), pump()], occasions: ["Work"], weathers: ["Warm (70-84°F)"], inspirations: rows });
  assert.match(block, /HER SAVED INSPIRATION/);
  const prompt = composeEvalPrompt({ items: [blouse(), trouser(), pump()], occasions: ["Work"], weathers: ["Warm (70-84°F)"], inspirations: rows });
  assert.match(prompt, /Column of navy/);
});

test("the trend brief: parsed from bullets, stale by season or age, composed as guidance for every surface", async () => {
  const reply = "Here is the brief.\n• The open blazer over a fluid trouser is the shape of the season.\n- Chocolate and burgundy over black; navy as the neutral.\n* Skinny jeans read dated.\nSources: vogue.com, businessoffashion.com";
  const parsed = parseTrendReply(reply);
  assert.equal(parsed.text.split("\n").length, 3);
  assert.ok(parsed.text.split("\n").every(l => l.startsWith("• ")));
  assert.deepEqual(parsed.sources, ["vogue.com", "businessoffashion.com"]);

  // A web-search reply arrives as text blocks split around citations; a line
  // that starts mid-sentence belongs to the bullet above it. The first stored
  // brief was parsed without this and every surface read "• Layer" as taste
  // guidance for a month's worth of taps.
  const split = "• Wear your open blazer over a nipped-waist knit or crisp collar—\nnever zipped outerwear indoors.\n• Go deeper this year:\nespresso, black cherry, and ink over charcoal.\nSources: vogue.com";
  const rejoined = parseTrendReply(split);
  assert.equal(rejoined.text.split("\n").length, 2, "fragments rejoin instead of becoming bullets or vanishing");
  assert.match(rejoined.text, /crisp collar— never zipped outerwear indoors/);
  assert.match(rejoined.text, /Go deeper this year: espresso, black cherry/);
  assert.ok(!/^• never/m.test(rejoined.text), "a continuation never starts its own bullet");
  const now = new Date("2026-09-10T12:00:00");
  const fresh = { text: parsed.text, season: briefSeasonLabel(now), generated_at: "2026-09-01T00:00:00Z", web: true, sources: ["vogue.com", "harpersbazaar.com"] };
  assert.equal(trendBriefIsStale(fresh, now), false);
  // A brief nothing verified (the 2026-12-01 one: web true, no sources) is
  // not "researched", and retries after a day rather than five weeks.
  const unverified = { ...fresh, sources: [] };
  assert.equal(briefIsVerified(unverified), false);
  assert.equal(trendBriefIsStale(unverified, now), true, "nine days old and never verified");
  assert.equal(trendBriefIsStale({ ...unverified, generated_at: "2026-09-10T06:00:00Z" }, now), false, "a few hours old: wait for the retry window");
  assert.match(composeTrendBlock(unverified), /written without a live search/);
  assert.match(composeTrendBlock(fresh), /researched/);
  assert.equal(briefWasResearched({ usedWeb: true, searched: false, sources: ["vogue.com"] }), false, "offering the tool is not a search");
  assert.equal(briefWasResearched({ usedWeb: true, searched: true, sources: [] }), false, "a search the reply never cites");
  assert.equal(briefWasResearched({ usedWeb: true, searched: true, sources: ["vogue.com"] }), true);
  assert.equal(trendBriefIsStale({ ...fresh, season: "summer 2026" }, now), true, "the season turned");
  assert.equal(trendBriefIsStale({ ...fresh, generated_at: "2026-07-20T00:00:00Z" }, now), true, "older than five weeks");
  assert.equal(trendBriefIsStale(null, now), true);
  // The mount refresh attempts once per device per half-day: a research call
  // that died on the phone is not re-fired on the next open, and the next.
  const t = now.getTime();
  assert.equal(shouldAttemptTrendRefresh(null, t), true, "never attempted → attempt");
  assert.equal(shouldAttemptTrendRefresh("garbage", t), true, "unreadable stamp → attempt");
  assert.equal(shouldAttemptTrendRefresh(String(t - 60_000), t), false, "attempted a minute ago → wait");
  assert.equal(shouldAttemptTrendRefresh(t - REFRESH_RETRY_MS, t), true, "half a day later → attempt again");
  const block = composeTrendBlock(fresh);
  assert.match(block, /WHAT READS CURRENT/);
  assert.match(block, /her closet and her own preferences always win/);
  assert.match(composeLearnedBlocks({ trendBrief: fresh }).blocks.join("\n"), /open blazer over a fluid trouser/);
  const { buildStylingPrompt } = await import("../src/prompts/styling-system-prompt.js");
  const { dynamicBody } = buildStylingPrompt({ occasion: "Work", weather: "Mild (55-69°F)", inventoryBlock: "", closetCount: 0, trendBrief: fresh, builtLooks: ["[Work] navy Blouses + black Trousers"] });
  assert.match(dynamicBody, /WHAT READS CURRENT/);
  assert.match(dynamicBody, /LOOKS SHE BUILT HERSELF/);
});

test("the shopping palette is a preference, not a ban", async () => {
  const { SHOPPING_STYLE_PROFILE } = await import("../src/constants/styling.js");
  assert.doesNotMatch(SHOPPING_STYLE_PROFILE, /No yellow/);
  assert.match(SHOPPING_STYLE_PROFILE, /a preference, never a restriction/);
  assert.match(SHOPPING_STYLE_PROFILE, /Every colour in her closet is approved/);
});

// LOOK FACTS' band notes yield to a room her line names (2026-10-10): a piece
// filed f4 whose line says "work or elevated casual" is not "below the Work
// band"; the same piece with no room word is.
test("readLook: a piece whose line names the room is not called out of that room's band", () => {
  const cardi = (line) => pick("Knits", "Cardigans", { color: "Burgundy", material: "merino", formality: 4, stylist_line: line });
  const crosses = readLook([blouse(), trouser(), pump(), tote(), cardi("burgundy cropped merino cardigan; work or elevated casual")], { occasions: ["Work"] });
  assert.doesNotMatch(crosses.text, /Below the Work band[^\n]*Cardigan/i);
  const unnamed = readLook([blouse(), trouser(), pump(), tote(), cardi("burgundy cropped merino cardigan")], { occasions: ["Work"] });
  assert.match(unnamed.text, /Below the Work band/);
});

// ── One language: Style Me builds to the standard Evaluate scores with ──────
// Owner, 2026-10-20: "the evaluator doesn't speak the same language as the
// builder — the builder will build me something and the evaluator will give
// it a very bad score." Style Me's preamble carried its own method; the
// evaluator had no score anchors and never saw what the look was meant to do.
test("one language: Style Me's preamble carries the standard's nine lines, and no private method", async () => {
  const { STANDARD_LINES, SCORE_SCALE } = await import("../src/features/stylist/standard.js");
  const { buildStylingPrompt } = await import("../src/prompts/styling-system-prompt.js");
  const { staticPreamble } = buildStylingPrompt({ occasion: "Work", weather: "Mild (55-69°F)", inventoryBlock: "", closetCount: 0 });
  assert.ok(staticPreamble.includes(STANDARD_LINES), "Style Me builds to the standard");
  assert.ok(STYLIST_STANDARD.startsWith(STANDARD_LINES), "the chat and Evaluate judge with the same lines");
  assert.doesNotMatch(staticPreamble, /MOLLY DICKSON|STYLING METHOD|ELEVATION MOVES/);
  assert.match(staticPreamble, /score 8 or higher there/);
  // One scale: Evaluate's task and the chat's opinion rules carry the same text.
  const evalPrompt = composeEvalPrompt({ items: [blouse(), trouser()] });
  assert.ok(evalPrompt.includes(SCORE_SCALE));
  assert.ok(OPINION_RULES.includes(SCORE_SCALE));
  assert.match(SCORE_SCALE, /not below 7 for being familiar/);
});

test("one language: Evaluate and the chat read the look's origin as their own earlier word", async () => {
  const { originBlock } = await import("../src/features/stylist/standard.js");
  const b = blouse(), t = trouser(), p = pump();
  const origin = { source: "styleme", text: "Navy silk tucked into burgundy wide-legs — tonal depth.", ids: [b.id, t.id, p.id] };
  const evalPrompt = composeEvalPrompt({ items: [b, t], origin });
  assert.match(evalPrompt, /YOUR OWN STYLE ME CARD FOR THIS LOOK/);
  assert.match(evalPrompt, /She has changed 1 piece since/);
  assert.match(evalPrompt, /tonal depth/);
  assert.match(currentLookBlock({ assembledItems: [b, t, p], origin }), /YOUR OWN STYLE ME CARD/);
  assert.doesNotMatch(currentLookBlock({ assembledItems: [b, t, p] }), /STYLE ME CARD/);
  assert.equal(originBlock(null, [b]), "");
  assert.match(originBlock({ source: "chat", text: "A solid 8." }, [b]), /YOUR LAST READ OF THIS CANVAS IN THE CHAT/);
});

// ── Where the hem meets the boot (owner, 2026-11-02; firmly 2026-11-22) ──────
// The builders never ship one (utils/hemShoes.js, test:hem-shoes); on a canvas
// she built, LOOK FACTS says swap it, in her terms — never "violation".
test("a bootie under a skirt or dress is flagged to swap, never as a violation; a knee boot is not flagged", async () => {
  const { isAnkleBootItem } = await import("../src/utils/item-helpers.js");
  // Filed as she files them: a skirt under Bottoms, by its length.
  const skirt = normalizeItem({ id: "h-skirt", name: "Uma Skirt", category: "Bottoms", subcategory: "Midi", color: "Brown" });
  const dress = normalizeItem({ id: "h-dress", name: "Knit Dress", category: "Dresses", subcategory: "Midi", color: "Black" });
  const shorts = normalizeItem({ id: "h-shorts", name: "Linen Shorts", category: "Bottoms", subcategory: "Shorts", color: "White" });
  const bootie = normalizeItem({ id: "h-boot", name: "Hendrix Ankle Boot", category: "Shoes", subcategory: "Ankle", color: "Espresso" });
  const bareBoot = normalizeItem({ id: "h-boot2", name: "Ankle Boots", category: "Shoes", subcategory: "Boots", color: "Black" });
  const knee = normalizeItem({ id: "h-knee", name: "Wally Foldover Boot", category: "Shoes", subcategory: "Knee-High", color: "Black" });
  const tall = normalizeItem({ id: "h-tall", name: "Giano Fringe Tall Boots", category: "Shoes", subcategory: "Boots", color: "Brown" });
  assert.ok(isAnkleBootItem(bootie) && isAnkleBootItem(bareBoot));
  assert.ok(!isAnkleBootItem(knee) && !isAnkleBootItem(tall));

  const r = readLook([blouse(), skirt, bootie], { occasions: ["Work"] });
  assert.match(r.text, /An ankle boot \(.*Hendrix.*\) under a hem/);
  assert.match(r.text, /keeps booties away from skirts and dresses/);
  assert.match(r.text, /Swap it for the shoe she owns/);
  assert.ok(!r.against.some(a => /ankle boot/i.test(a)), "the hem note is never a violation");
  assert.doesNotMatch(readLook([blouse(), skirt, knee], { occasions: ["Work"] }).text, /under a hem/);
  assert.doesNotMatch(readLook([blouse(), trouser(), bootie], { occasions: ["Work"] }).text, /under a hem/);
  assert.match(readLook([dress, bootie], { occasions: ["Dinner"] }).text, /under a hem/);
  assert.doesNotMatch(readLook([blouse(), shorts, bootie], { occasions: ["Casual"] }).text, /under a hem/);
});

test("her proportion directive carries how a boot meets a hem", async () => {
  const { summarizeSilhouette } = await import("../src/features/stylist/silhouette.js");
  const out = JSON.stringify(summarizeSilhouette({ torsoLength: "long torso" }) ?? "");
  assert.match(out, /knee boot the hem meets/);
  assert.doesNotMatch(JSON.stringify(summarizeSilhouette({ torsoLength: "short torso" })), /bootie/);
});

// ── The chat says the conclusion, about the canvas as it is now ─────────────
test("the chat is told to skip the deliberation and keep to the canvas now", () => {
  const sys = composeSystemBlock({});
  assert.match(sys, /say the conclusion, not the deliberation/);
  assert.match(sys, /don't argue against something she didn't raise/);
  assert.match(sys, /has left the canvas since an earlier turn is out of the look/);
});

test("the turn names what she took off since the last reply", async () => {
  const { canvasChange } = await import("../src/features/builder/builderChat.js");
  const b = blouse(), t = trouser(), p = pump(), k = pick("Tops", "Blouses", { color: "Black", name: "Brook Peplum Cardigan" });
  const line = canvasChange([b.id, k.id, p.id], [b, t, p], [b, t, p, k]);
  assert.match(line, /took off Black Brook Peplum Cardigan — out of the look/);
  assert.match(line, /put on Burgundy Trousers/);
  assert.doesNotMatch(line, /Burgundy Burgundy/);
  assert.equal(canvasChange(null, [b]), null);
  assert.equal(canvasChange([b.id], [b]), null);
  assert.match(currentLookBlock({ assembledItems: [b, t, p], available: [k], previousIds: [b.id, k.id, p.id] }), /Since your last reply/);
});

test("every surface that BUILDS a look reads the one standard (source contract)", () => {
  // Owner, 2026-10-20: "the evaluator doesn't speak the same language as the
  // builder"; 2026-11-02, of the trip looks: "really ugly outfits". A builder
  // with no rubric builds looks that only cover the day.
  const builders = {
    "src/prompts/styling-system-prompt.js": /STANDARD_LINES/,       // Style Me
    "src/lib/ai/tripAdvisor.js": /STANDARD_LINES/,                  // a trip day's AI look
    "src/features/planner/tripStylist.js": /STYLIST_STANDARD/,     // the whole trip
  };
  for (const [rel, re] of Object.entries(builders)) {
    assert.match(readFileSync(join(ROOT, rel), "utf8"), re, `${rel} builds looks without the standard`);
  }
});
