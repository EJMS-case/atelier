#!/usr/bin/env node
// The 2026-10-20 sweep: one count of the closet, brand colour names, one shade
// vocabulary per pairing side, the bare-leg read, and the builder's shelf order.
//
// Run:  node scripts/closet-reads.test.mjs

import assert from "node:assert/strict";
import { test } from "node:test";
import { countCloset, isGarment, isEverydayGarment } from "../src/constants/taxonomy.js";
import { familyForColorString, effectiveColorFamily } from "../src/constants/color.js";
import { matchesComboSide, pairingInRequest, autoColorPairs, matchesPairSideText } from "../src/utils/wardrobe-coverage.js";
import { FASHION_COMBOS } from "../src/constants/fashion-combos.js";
import { resolveRequestedPieces } from "../src/utils/free-text-match.js";
import { leavesLegBare, shelfSortComparator } from "../src/utils/item-helpers.js";

const it = (category, extra = {}) => ({ id: Math.random().toString(36).slice(2), category, ...extra });

test("countCloset: pieces = garments + finishing; everyday leaves lounge, gym and swim out; Misc never counts", () => {
  const list = [it("Tops"), it("Bottoms"), it("Loungewear"), it("Swim"), it("Shoes"), it("Bags"), it("Accessories"), it("Misc")];
  const c = countCloset(list);
  assert.deepEqual(c, { pieces: 7, garments: 4, everyday: 2, finishing: 3 });
  assert.equal(isGarment(it("Misc")), false);
  assert.equal(isEverydayGarment(it("Athleisure")), false);
  assert.equal(isEverydayGarment(it("Sets")), true);
});

test("brand shade names resolve to their family (Cacao, Truffle, Brew are brown)", () => {
  for (const c of ["Cacao", "Truffle", "Brew", "Hickory", "Espresso", "Dark Chocolate", "Plum Brown", "Mahogany"]) {
    assert.equal(familyForColorString(c), "Brown", c);
  }
  assert.equal(familyForColorString("Bordeaux"), "Red");
  assert.equal(familyForColorString("Oatmeal"), "Neutrals");
  // A stored family never hides behind an unread name any more.
  assert.equal(effectiveColorFamily({ color: "Cacao", color_family: null }), "Brown");
});

test("every Chocolate side accepts the same browns — Cacao, plain Brown, Espresso alike", () => {
  const sides = FASHION_COMBOS.flatMap(c => [c.a, c.b]).filter(s => s.label === "Chocolate");
  assert.ok(sides.length >= 4);
  for (const color of ["Cacao", "Brown", "Espresso", "Truffle", "Dark Chocolate"]) {
    for (const side of sides) assert.ok(matchesComboSide(it("Bottoms", { color }), side), `${color} on ${side.label}`);
  }
  // Camel/caramel straddle Neutrals and Brown by brand.
  const caramel = FASHION_COMBOS.flatMap(c => [c.a, c.b]).find(s => s.label === "Caramel");
  assert.ok(matchesComboSide(it("Outerwear", { color: "Tan" }), caramel));
  assert.ok(matchesComboSide(it("Outerwear", { color: "Cognac" }), caramel));
});

test("a Color Stories tap names which pieces read as each side", () => {
  const pool = [it("Tops", { color: "Merlot" }), it("Bottoms", { color: "Cacao" }), it("Shoes", { color: "Black" })];
  const r = pairingInRequest("Color-block Burgundy + Chocolate — build the look around that pairing", pool);
  assert.equal(r.label, "Burgundy + Chocolate");
  assert.equal(r.a.items.length, 1);
  assert.equal(r.b.items.length, 1);
  assert.equal(pairingInRequest("something warm for the office", pool), null);
  // Named pieces joined by "+" are not a colour pairing (review, 2026-12-08):
  // only halves that are colour words (plus filler) read as one.
  assert.equal(pairingInRequest("my navy blazer + white jeans", pool), null);
  assert.equal(pairingInRequest("black top + sky high heels", pool), null);
});

test("a pairing she types that is not in the library still reads as two colours, not five pieces (2026-12-08)", () => {
  const pool = [
    it("Outerwear", { name: "Murphy Faux Leather Bomber coat", color: "Brown", notes: "black collar, brown leather look" }),
    it("Bottoms", { name: "Wide-leg Pants", color: "Black" }),
    it("Tops", { name: "Silk Shell", color: "Cacao" }),
    it("Shoes", { name: "Ankle Boot", color: "Espresso" }),
    it("Tops", { name: "Oxford", color: "White" }),
  ];
  const req = "Color-block Black + Brown — build the look around that pairing";
  const r = pairingInRequest(req, pool);
  assert.equal(r.label, "Black + Brown");
  assert.equal(r.a.items.length, 1);
  assert.equal(r.b.items.length, 3, "every brown — Brown, Cacao, Espresso");
  const read = resolveRequestedPieces(pool, req);
  assert.deepEqual(read.pieces, [], "a pairing forces no piece");
  assert.equal(read.pairing.label, "Black + Brown");
  // A library pairing keeps its sharper label; a piece she names still wins.
  assert.equal(pairingInRequest("Color-block Black + Espresso", pool).label, "Black + Espresso");
  assert.equal(resolveRequestedPieces(pool, 'Black + Brown with my "Wide-leg Pants"').pieces[0].name, "Wide-leg Pants");
  // No "+", or one colour twice, is not a pairing.
  assert.equal(pairingInRequest("black and brown", pool), null);
  assert.equal(pairingInRequest("black top + black trousers", pool), null);
  assert.equal(pairingInRequest("blazer + trousers", pool), null);
});

test("the stylist's LOOK FACTS read a pairing side by the same vocabulary", () => {
  assert.equal(matchesPairSideText(it("Bottoms", { color: "Cacao" }), "Chocolate"), true);
  assert.equal(matchesPairSideText(it("Bottoms", { color: "Cacao" }), "Chocolate Brown"), true);
  assert.equal(matchesPairSideText(it("Tops", { color: "Navy" }), "Chocolate"), false);
  assert.equal(matchesPairSideText(it("Tops", { color: "Red" }), "Cool Red"), null);
});

test("Home's pairings are not capped, and a brown pairing is not buried as a neutral", () => {
  const pool = [
    it("Tops", { color: "Burgundy" }), it("Bottoms", { color: "Cacao" }), it("Bottoms", { color: "Navy" }),
    it("Tops", { color: "Blush" }), it("Tops", { color: "Ivory" }), it("Shoes", { color: "Black" }),
  ];
  const pairs = autoColorPairs(pool, { date: new Date("2026-10-20") });
  const labels = pairs.map(p => p.label);
  assert.ok(labels.includes("Burgundy + Chocolate"), labels.join(", "));
  assert.ok(labels.indexOf("Burgundy + Chocolate") < labels.indexOf("Black + Blush"));
});

test("a ponte pencil SKIRT leaves the leg bare; ponte PANTS cover it (the Quince skirt flag)", () => {
  assert.equal(leavesLegBare({ name: "Ultra Stretch Ponte Knit Pencil Skirt", subcategory: "Midi" }), true);
  assert.equal(leavesLegBare({ name: "Ponte knit pencil skirt", subcategory: "Midi" }), true);
  assert.equal(leavesLegBare({ name: "Ponte Knit Pant", subcategory: "Ponte" }), false);
  assert.equal(leavesLegBare({ name: "Testra Trousers", subcategory: "Trousers" }), false);
  assert.equal(leavesLegBare({ name: "The Favorite Skort", subcategory: "Mini" }), true);
  assert.equal(leavesLegBare({ name: "Bobbi", subcategory: "Mini" }), true);
});

test("the builder lays a slot out shelf by shelf, then by colour — never upload order", () => {
  const pieces = [
    it("Knits", { subcategory: "Cardigans", name: "c", color: "Black" }),
    it("Tops", { subcategory: "Tanks", name: "t", color: "Black" }),
    it("Tops", { subcategory: "Blouses", name: "b2", color: "Ivory" }),
    it("Tops", { subcategory: "Blouses", name: "b1", color: "Black" }),
    it("Bottoms", { subcategory: "Jeans", name: "j" }),
    it("Bottoms", { subcategory: "Trousers", name: "tr" }),
    it("Bottoms", { subcategory: "Midi", name: "m" }),
  ];
  const order = [...pieces].sort(shelfSortComparator).map(p => p.name);
  assert.deepEqual(order, ["b1", "b2", "t", "c", "tr", "j", "m"]);
});
