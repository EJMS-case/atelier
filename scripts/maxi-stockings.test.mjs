// ── NO STOCKINGS UNDER A MAXI (owner, 2026-12-27) ───────────────────────────
// "I never need stockings with maxi skirts or dresses. The cut-out skirt is
// the exception but I can add that on my own. This is a hard rule!"
// Held in every builder of a look and every surface that advises on one.
// Run: npm run test:maxi-stockings
import { test } from "node:test";
import assert from "node:assert/strict";
import { isMaxiHem, isCutOutHem, withoutMaxiStockings } from "../src/utils/item-helpers.js";
import { runAllChecks, salvageBySwappingItems, salvageByAddingShoes } from "../src/utils/styling-validator.js";
import { sampleClosetItems } from "../src/utils/closet-sampler.js";
import { resolveEvalMoves } from "../src/features/builder/evalResolve.js";
import { readLook, HOW_SHE_WEARS_THINGS } from "../src/features/stylist/standard.js";
import { acceptTripStyle } from "../src/features/planner/tripStylist.js";
import { buildDailyOutfits } from "../src/features/planner/tripPacker.js";
import { buildStylingPrompt, formatWeather } from "../src/prompts/styling-system-prompt.js";
import { STANDING_PREFERENCES } from "../src/constants/styling.js";
import { readFileSync } from "node:fs";

// Her own pieces, as filed (live rows, 2026-12-27).
const it = (id, name, category, subcategory, stylist_line = "") => ({ id, name, category, subcategory, stylist_line });
const cutOut  = it("eden", "Eden set", "Bottoms", "Maxi", "black maxi skirt, heavy knit, geometric cut-out lattice detail throughout");
const satin   = it("satin", "Satin Maxi Skirt", "Bottoms", "Maxi", "burgundy satin maxi skirt, a-line");
const mini    = it("bobbi", "Bobbi Skirt", "Bottoms", "Mini", "brown houndstooth plaid mini skirt, wool");
const virgoB  = it("virgob", "Virgo Sweater Dress", "Dresses", "Sweater Dress", "black maxi ribbed dress with a square neck and long sleeves");
const virgoR  = it("virgor", "Virgo Sweater Dress", "Dresses", "Sweater Dress", "Red heavy ribbed knit bodycon maxi with a square neck and long sleeves");
const jora    = it("jora", "Jora Dress", "Dresses", "Maxi", "Black stretch jersey maxi, fitted mermaid line, long raglan sleeves");
const gown    = it("melania", "Melania Off the Shoulder Gown", "Occasionwear", "Column", "Black off the shoulder, sculptural satin gown");
const danielle = it("danielle", "Danielle Gown", "Occasionwear", "Gowns", "red sleeveless maxi gown");
const fringe  = it("fringe", "Fringe gown", "Occasionwear", "Cocktail Dresses", "black sleeveless bodycon midi, square neck");
const cable   = it("cable", "Cable Knit Sweater Dress", "Dresses", "Sweater Dress", "navy cable knit sweater dress, long sleeve");
const windsor = it("windsor", "Windsor Dress", "Dresses", "Midi", "black long sleeve midi dress, high front slit");
const tights  = it("tights", "Noosh opaque tights — black", "Accessories", "Hosiery", "black opaque tights");
const top     = it("top", "Silk Blouse", "Tops", "Blouses", "ivory long sleeve silk blouse");
const pump    = it("pump", "Miss Z Pumps", "Shoes", "Stiletto", "black pump");
const trouser = it("trouser", "Terena Pant", "Bottoms", "Trousers", "black full-length trouser");

test("a maxi is what she filed, or what her line says it is", () => {
  for (const p of [cutOut, satin, virgoB, virgoR, jora, gown, danielle]) assert.equal(isMaxiHem(p), true, p.name);
  for (const p of [mini, windsor, fringe, cable, trouser, top, tights]) assert.equal(isMaxiHem(p), false, p.name);
  assert.equal(isCutOutHem(cutOut), true);
  assert.equal(isCutOutHem(satin), false);
});

test("the shared step takes the stockings off a maxi, the cut-out one included, and touches nothing else", () => {
  for (const m of [cutOut, satin]) assert.deepEqual(withoutMaxiStockings([top, m, tights, pump]).map(p => p.id), ["top", m.id, "pump"]);
  const miniLook = [top, mini, tights, pump];
  assert.equal(withoutMaxiStockings(miniLook), miniLook, "same array");
  const hers = [top, satin, tights];
  assert.equal(withoutMaxiStockings(hers, new Set(["satin", "tights"])), hers, "she named both");
  assert.equal(withoutMaxiStockings(hers, new Set(["satin"])).length, 2, "naming one is not adding them");
});

const ITEMS = [top, satin, mini, tights, pump, virgoB];
const MAP = { W001: "top", W002: "satin", W003: "bobbi", W004: "tights", W005: "pump", W006: "virgob" };
const look = (...ids) => ({ looks: [{ vibe: "Effortless", items: ids.map(id => ({ id, role: "supporting" })), silhouette: "", focal_point: "", color_strategy: "", texture_story: "", rationale: "r" }] });
const check = (l, { filters = [], map = MAP, forced = [] } = {}) =>
  runAllChecks(l, map, ITEMS, filters, {}, "Dinner", "Cool (40-54°F)", forced).filter(f => f.hard);

test("Style Me: stockings under a maxi skirt or dress never pass; under a mini they do", () => {
  for (const l of [look("W001", "W002", "W004", "W005"), look("W006", "W004", "W005")]) {
    const f = check(l).find(x => x.type === "hosiery");
    assert.ok(f, "caught");
    assert.match(f.message, /^Look 1 puts stockings "Noosh opaque tights — black"/, "the drop salvage removes the first piece named");
  }
  assert.ok(!check(look("W001", "W003", "W004", "W005")).some(f => f.type === "hosiery"));
});

test("Include Stockings never walls her: only maxis to choose from, or a maxi she named", () => {
  const onlyMaxis = { W001: "top", W002: "satin", W004: "tights", W005: "pump", W006: "virgob" };
  const bare = look("W001", "W002", "W005");
  assert.ok(!check(bare, { filters: ["only-stockings"], map: onlyMaxis }).some(f => f.type === "include_toggle"));
  assert.ok(!check(bare, { filters: ["only-stockings"], forced: ["satin"] }).some(f => f.type === "include_toggle"));
  assert.ok(check(bare, { filters: ["only-stockings"] }).some(f => f.type === "include_toggle"), "with a mini on hand the toggle still holds");
});

test("a whole trip and the packer send her out bare-legged in a maxi", () => {
  const looks = [{ dayIdx: 0, part: "day", weather: "Cool", eligible: new Set(["top", "satin", "tights", "pump"]) }];
  const itemOf = new Map([["P001", top], ["P002", satin], ["P003", tights], ["P004", pump]]);
  const input = { days: [{ day: 1, look: ["P001", "P002", "P003", "P004"] }] };
  assert.deepEqual(acceptTripStyle(input, { looks, itemOf, dayCount: 1 }).days[0].look.map(p => p.id), ["top", "satin", "pump"]);

  const packed = buildDailyOutfits([top, satin, tights, pump], [48], { occasions: ["Dinner"], mustIncludeIds: new Set(["tights"]) });
  assert.ok(packed.dailyOutfits[0].some(p => p.id === "satin"));
  assert.ok(!packed.dailyOutfits[0].some(p => p.id === "tights"));
  assert.ok(packed.packingList.some(p => p.id === "tights"), "the pin still goes in the suitcase");
  assert.match(readFileSync("src/lib/ai/tripAdvisor.js", "utf8"), /withoutMaxiStockings\(fixBootiesUnderHems\(/, "a single trip day too");
});

test("the evaluator never offers stockings for a maxi, and leaves the pair she added alone", () => {
  const ev = { swaps: [], adds: [{ in: tights.name }] };
  assert.equal(resolveEvalMoves(ev, { canvas: [top, satin, pump], available: ITEMS }).adds.length, 0);
  assert.equal(resolveEvalMoves(ev, { canvas: [top, mini, pump], available: ITEMS }).adds.length, 1);
  const r = readLook([top, cutOut, tights, pump], { occasions: ["Dinner"], weathers: ["Cool (40-54°F)"] });
  assert.ok(!r.against.some(v => /stocking|hosiery/i.test(v)), r.against.join("\n"));
  assert.match(r.text, /her own choice/);
  assert.match(readLook([top, satin, pump], { occasions: ["Dinner"] }).text, /never wears stockings with one/);
  assert.ok(readLook([top, satin, tights, pump], { occasions: ["Dinner"] }).against.some(v => /maxi/.test(v)));
});

test("the sampler only makes room for stockings when there is a shorter hem to wear them under", () => {
  const src = readFileSync("src/utils/closet-sampler.js", "utf8");
  assert.match(src, /boostHosiery = coolOrCold && pool\.some\(it =>\s*\(it\.category === "Dresses" \|\| FILTER_TYPES\.skirts\.match\(it\)\) && !isMaxiHem\(it\)/);
  assert.equal(typeof sampleClosetItems, "function");
});

test("every prompt that asks for stockings leaves maxis out", () => {
  const { staticPreamble } = buildStylingPrompt({ occasion: "Dinner", weather: "Cool", inventoryBlock: "x", occasionSlots: {} });
  assert.match(staticPreamble, /NEVER put hosiery under a maxi skirt, a maxi dress or a gown/);
  for (const w of ["Cool", "Cold"]) assert.match(formatWeather(w), /A maxi skirt or dress is the exception: no hosiery, ever/);
  assert.match(HOW_SHE_WEARS_THINGS, /Never under a maxi/);
  assert.ok(STANDING_PREFERENCES.some(p => /A maxi never takes stockings/.test(p)));
});

// From the second review.
test("a length that belongs to a coat, or a shorter hem she wrote, is not a maxi", () => {
  assert.equal(isMaxiHem({ ...cable, stylist_line: "knee length, wear under a full-length coat" }), false);
  assert.equal(isMaxiHem({ ...cable, stylist_line: "wear under a full-length wool coat" }), false);
  assert.equal(isMaxiHem({ ...cable, stylist_line: "floor-length ribbed knit" }), true);
});

test("pinning a maxi and tights for a trip is packing both, not wearing them together", () => {
  const packed = buildDailyOutfits([top, satin, tights, pump], [48], { occasions: ["Dinner"], mustIncludeIds: new Set(["tights", "satin"]) });
  assert.ok(!packed.dailyOutfits[0].some(p => p.id === "tights"));
  assert.ok(packed.packingList.some(p => p.id === "tights"));
});

test("Evaluate can't swap a maxi in over stockings, but may move her to a mini with a pair", () => {
  const intoMaxi = { swaps: [{ out: mini.name, in: satin.name }], adds: [] };
  assert.ok(!resolveEvalMoves(intoMaxi, { canvas: [top, mini, tights, pump], available: ITEMS }).swaps.some(m => m.inPieces.length));
  assert.ok(resolveEvalMoves(intoMaxi, { canvas: [top, mini, pump], available: ITEMS }).swaps.some(m => m.inPieces.length));
});

test("the repair steps never leave her with an error over a maxi", () => {
  const bag = it("bag", "Clutch", "Bags", "Clutch", "black clutch");
  const all = [...ITEMS, bag], map = { ...MAP, W007: "bag" };
  const fix = (l, filters) => {
    const failures = runAllChecks(l, map, all, filters, {}, "Dinner", "Cool (40-54°F)", []);
    return salvageBySwappingItems(l, failures, map, all, { activeExclusions: filters, weather: "Cool (40-54°F)", occasion: "Dinner" })?.looks[0].items.map(i => i.id);
  };
  assert.deepEqual(fix(look("W006", "W004", "W005"), []), ["W006", "W007", "W005"], "a bag takes their place");
  assert.deepEqual(fix(look("W001", "W002", "W004", "W005"), ["only-stockings"]), ["W001", "W003", "W004", "W005"], "she asked for stockings, so the hem gives way");
  // A maxi she named, the toggle on, no shoes: shoes are added and it ships.
  const bare = look("W001", "W002", "W007");
  const ctx = { activeExclusions: ["only-stockings"], weather: "Cool (40-54°F)", occasion: "Dinner", forceIncludeIds: ["satin"] };
  const f = runAllChecks(bare, map, all, ctx.activeExclusions, {}, "Dinner", ctx.weather, ["satin"]);
  assert.ok(salvageByAddingShoes(bare, f, map, all, ctx)?.looks[0].items.some(i => i.id === "W005"));
});

test("her saved preference takes the new wording in place; one she deleted stays deleted", async () => {
  const { mergeNewSeeds } = await import("../src/features/stylist/learning.js");
  const { REWORDED_PREFERENCES } = await import("../src/constants/styling.js");
  const [[was, now]] = Object.entries(REWORDED_PREFERENCES);
  assert.ok(STANDING_PREFERENCES.includes(now));
  const kept = mergeNewSeeds(["a", was, "b"], STANDING_PREFERENCES, STANDING_PREFERENCES.map(l => (l === now ? was : l)));
  assert.deepEqual(kept.list, ["a", now, "b"]);
  assert.equal(kept.changed, true);
  assert.ok(!mergeNewSeeds(["a"], [now], [was]).list.includes(now));
});
