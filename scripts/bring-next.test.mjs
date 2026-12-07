// ── BRING NEXT TIME (owner, 2026-11-22) ─────────────────────────────────────
// A ★ (the closet's Select bar while she looks through the closet she left,
// since 2026-11-23) remembers pieces for the next trip to the same place.
// Run: npm run test:bring-next
import { test } from "node:test";
import assert from "node:assert/strict";
import { bringNextKey, cleanStars, starredFor, setStars, starTargets, bringLists, placeNameForKey } from "../src/features/planner/bringNext.js";

const AZ = "c0000000-0000-4000-8000-000000000002";

test("a trip's key is its destination closet, else its place name", () => {
  assert.equal(bringNextKey({ destClosetId: AZ, destination: "Scottsdale, AZ" }), `closet:${AZ}`);
  assert.equal(bringNextKey({ destination: "Las Vegas, NV" }), "place:las vegas");
  assert.equal(bringNextKey({ destination: "  " }), "");
  assert.equal(bringNextKey(), "");
});

test("every Arizona trip shares one set of stars, whatever it was called", () => {
  const a = bringNextKey({ destClosetId: AZ, destination: "Arizona" });
  const b = bringNextKey({ destClosetId: AZ, destination: "Phoenix" });
  assert.equal(a, b);
});

test("a selection stars and unstars together, and lists stay clean", () => {
  const k = `closet:${AZ}`;
  let m = setStars({}, k, ["tee", "pant"], true);
  assert.deepEqual([...starredFor(m, k)].sort(), ["pant", "tee"]);
  m = setStars(m, k, ["pant", "coat", "", null], true);
  assert.equal(starredFor(m, k).size, 3, "re-starring adds nothing twice");
  m = setStars(m, k, ["tee"], false);
  assert.deepEqual([...starredFor(m, k)].sort(), ["coat", "pant"]);
  m = setStars(m, k, ["coat", "pant"], false);
  assert.deepEqual(m, {}, "an emptied key is dropped");
  assert.equal(starredFor(m, "place:paris").size, 0);
  assert.deepEqual(setStars({}, "", ["tee"], true), {}, "no key, no star");
  const other = setStars({ "place:las vegas": ["heel"] }, k, ["tee"], true);
  assert.deepEqual(other["place:las vegas"], ["heel"], "another place's stars are untouched");
});

test("a stored map is cleaned on read", () => {
  assert.deepEqual(cleanStars({ a: ["x", "x", "", null], b: [], c: "nope" }), { a: ["x"] });
  assert.deepEqual(cleanStars(null), {});
  assert.deepEqual(cleanStars([1, 2]), {});
});

// ── Star any time + the list (owner, 2026-12-07: "Where do I see / add to
// the list of things I want to bring to Arizona?") ────────────────────────
const NYC = "c0000000-0000-4000-8000-000000000001";
const CLOSETS = [{ id: NYC, name: "NYC" }, { id: AZ, name: "Arizona" }];

test("between trips, the Select bar stars for every closet but the one she is in", () => {
  assert.deepEqual(starTargets({ closets: CLOSETS, activeClosetId: NYC }), [{ key: `closet:${AZ}`, name: "Arizona" }]);
  assert.deepEqual(starTargets({ closets: CLOSETS, activeClosetId: AZ }), [{ key: `closet:${NYC}`, name: "NYC" }]);
});

test("on a trip, it stars for the trip only while browsing the closet she left", () => {
  const trip = { destination_closet_id: AZ, destination: "Arizona" };
  assert.deepEqual(starTargets({ closets: CLOSETS, activeTrip: trip, browsedId: NYC, tripPlaceName: "Arizona" }), [{ key: `closet:${AZ}`, name: "Arizona" }]);
  assert.deepEqual(starTargets({ closets: CLOSETS, activeTrip: trip, browsedId: null }), []);
  // A star made between trips and one made on the trip land on the same list.
  assert.equal(starTargets({ closets: CLOSETS, activeClosetId: NYC })[0].key, bringNextKey({ destClosetId: AZ, destination: "Phoenix" }));
});

test("the list resolves against the wardrobe and reports, never drops, a gone piece", () => {
  const wardrobe = [{ id: "a", name: "Navy blazer", closet_id: NYC }, { id: "b", name: "Loafers" }];
  const map = { [`closet:${AZ}`]: ["a", "gone"], "place:las vegas": ["b"] };
  const lists = bringLists({ map, closets: CLOSETS, wardrobe, defaultClosetId: NYC });
  assert.deepEqual(lists.map(l => l.name), ["Arizona", "Las Vegas"]);
  assert.deepEqual(lists[0].pieces.map(p => p.id), ["a"]);
  assert.deepEqual(lists[0].missingIds, ["gone"]);
  assert.deepEqual(lists[1].pieces.map(p => p.id), ["b"]);
});

test("an empty list still shows the place she travels to; home shows only once starred", () => {
  const lists = bringLists({ map: {}, closets: CLOSETS, wardrobe: [], defaultClosetId: NYC });
  assert.deepEqual(lists.map(l => [l.name, l.pieces.length]), [["Arizona", 0]]);
  const back = bringLists({ map: { [`closet:${NYC}`]: ["x"] }, closets: CLOSETS, wardrobe: [{ id: "x" }], defaultClosetId: NYC });
  assert.deepEqual(back.map(l => l.name), ["NYC", "Arizona"]);
});

test("a place key reads as she would name it", () => {
  assert.equal(placeNameForKey("place:las vegas", CLOSETS), "Las Vegas");
  assert.equal(placeNameForKey(`closet:${AZ}`, CLOSETS), "Arizona");
});

// ── The small line under a pair of stockings (owner, 2026-12-07: "Rather than
// it saying 'sheer' … say the color and print … throughout the app") ─────────
import { pieceSubLabel, pieceCaption, pieceKindLine } from "../src/utils/item-helpers.js";
import { readFileSync as readCaptionSrc } from "node:fs";
test("a pair of stockings is captioned by colour and print; every other piece by subcategory", () => {
  const st = (o) => ({ category: "Accessories", name: "Play Sheer stockings", ...o });
  assert.equal(pieceCaption(st({ subcategory: "Semi-Opaque", color: "Burgundy", pattern: "solid" })), "Burgundy");
  assert.equal(pieceCaption(st({ subcategory: "Sheer", color: "Black", pattern: "floral" })), "Black · Floral");
  assert.equal(pieceCaption(st({ subcategory: "Sheer", color: "Black", pattern: "polka-dot" })), "Black · Polka Dot");
  assert.equal(pieceCaption(st({ subcategory: "Fishnet", color: "Black", pattern: "" })), "Black · Fishnet");
  assert.equal(pieceCaption(st({ subcategory: "Sheer", color: "", pattern: "" })), "Sheer");
  assert.equal(pieceKindLine(st({ subcategory: "Sheer", color: "Nude" })), "Accessories · Nude");
  assert.equal(pieceCaption({ category: "Tops", subcategory: "Blouses", color: "Black" }), "Blouses");
  assert.equal(pieceSubLabel({ category: "Tops", color: "Black" }), "");
  assert.equal(pieceKindLine({ category: "Tops", color: "Black" }), "Tops");
});
test("no caption reads the subcategory around the one reader", () => {
  const files = ["src/App.jsx", "src/components/ItemCard.jsx", "src/components/SetEditModal.jsx", "src/components/ColorAdvisorView.jsx",
    "src/features/planner/MustIncludePicker.jsx", "src/features/planner/CalendarView.jsx", "src/features/profile/StyleProfileView.jsx", "src/components/ItemDetailSheet.jsx"];
  for (const f of files) {
    const src = readCaptionSrc(new URL(`../${f}`, import.meta.url), "utf8");
    assert.ok(!/(^|[^$])\{\s*(it|item)\.subcategory \|\| (it|item)\.category\s*\}/m.test(src), `${f} captions with subcategory || category`);
    assert.ok(!/\{(it|item)\.category\}\{(it|item)\.subcategory \?/.test(src), `${f} captions with category · subcategory`);
  }
});
