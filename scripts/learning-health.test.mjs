// What Atelier is learning from (features/profile/learningHealth.js) — the
// Style Profile card that says, in numbers, what every look is built on, and
// flags the signal that has gone quiet (2026-12-08: "How do we ensure this
// doesn't happen again"). Each case here is a freeze that actually happened.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { learningHealth, FINGERPRINT_REFRESH_EVERY } from "../src/features/profile/learningHealth.js";

const NOW = new Date("2026-12-08T15:00:00Z");
const row = (rows, key) => rows.find(r => r.key === key);

test("the worn record: recent looks counted, a record that stopped is flagged", () => {
  const fresh = learningHealth({ wornRecord: [{ date_worn: "2026-12-07" }, { date_worn: "2026-11-20" }, { date_worn: "2026-10-01" }], now: NOW });
  assert.match(row(fresh, "worn").value, /^2 looks in the last 30 days · newest Dec 7/);
  assert.equal(row(fresh, "worn").quiet, false);
  // The August freeze: the logs stopped, the record read as months old.
  const frozen = learningHealth({ wornRecord: [{ date_worn: "2026-08-30" }], now: NOW });
  assert.equal(row(frozen, "worn").quiet, true);
  assert.equal(row(learningHealth({ now: NOW }), "worn"), undefined, "no row until the record loads");
});

test("the style read: flagged once it has missed two rebuilds (it read 369 against a count of 72)", () => {
  const fp = { text: "You…", source_count: 100, generated_at: "2026-12-01T00:00:00Z" };
  assert.equal(row(learningHealth({ fingerprint: fp, lookCount: 105, now: NOW }), "fingerprint").quiet, false);
  const stuck = row(learningHealth({ fingerprint: fp, lookCount: 100 + FINGERPRINT_REFRESH_EVERY * 2, now: NOW }), "fingerprint");
  assert.equal(stuck.quiet, true);
  assert.match(stuck.value, /from 100 looks · written Dec 1 · 20 new since/);
});

test("the trend brief: 'researched' only when verified; unverified or stale is flagged", () => {
  const brief = { text: "• x", season: "Winter 2026", generated_at: "2026-12-01T00:00:00Z" };
  assert.equal(row(learningHealth({ trend: brief, trendVerified: true, now: NOW }), "trend").quiet, false);
  const unv = row(learningHealth({ trend: brief, trendVerified: false, now: NOW }), "trend");
  assert.equal(unv.quiet, true);
  assert.match(unv.value, /written without a live search/);
});

test("formality: filed, read from the line, unknown — and a mostly-unknown closet is flagged", () => {
  const wardrobe = [
    { id: "a", category: "Tops", subcategory: "Blouses", formality: 5 },
    { id: "b", category: "Tops", subcategory: "Blouses", stylist_line: "silk blouse; work and dinner" },
    { id: "c", category: "Tops", subcategory: "Blouses" },
    { id: "d", category: "Shoes", subcategory: "Flats" },
  ];
  const r = row(learningHealth({ wardrobe, now: NOW }), "formality");
  assert.equal(r.value, "1 of 3 garments filed · 1 read from your line · 1 unknown");
  assert.equal(r.quiet, true);
});

test("the last Style Me tap: cache share, first look, and rested pieces", () => {
  const lastTap = { at: "2026-12-08T14:00:00Z", inputTokens: 3000, cacheRead: 27000, cacheWrite: 0, firstTokenMs: 3200, rested: 0 };
  const r = row(learningHealth({ lastTap, now: NOW }), "styleme");
  assert.match(r.value, /90% of your closet read from memory · stylist started in 3\.2s/);
  const judged = row(learningHealth({ lastTap: { ...lastTap, secondLook: [{ score: 7, outcome: "changed" }, { score: null, outcome: "timeout" }] }, now: NOW }), "styleme");
  assert.match(judged.value, /second look: 7, improved before you saw it; didn't finish/);
  assert.equal(r.quiet, false);
  assert.equal(row(learningHealth({ lastTap: { ...lastTap, rested: 2 }, now: NOW }), "styleme").quiet, true);
});

test("the card is wired: Style Profile renders it, App hands it the record, the validator records the tap", () => {
  const view = readFileSync("src/features/profile/StyleProfileView.jsx", "utf8");
  assert.match(view, /learningHealth\(\{/);
  const app = readFileSync("src/App.jsx", "utf8");
  assert.match(app, /wornRecord=\{wearData\.logs \? wornRecord : null\}/);
  assert.match(app, /count - have < FINGERPRINT_REFRESH_EVERY/, "the rebuild threshold is the card's");
  assert.match(readFileSync("src/utils/styling-validator.js", "utf8"), /localStorage\.setItem\(STYLE_ME_LAST_KEY/);
});
