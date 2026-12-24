// ── BUILDER SLOTS: how many pieces a slot holds, and where each one lands ────
// Pure, so scripts/box-math.test.mjs can hold it.

import { isCompleteSetItem } from "../../utils/item-helpers.js";
import { coversLowerHalf } from "../../utils/style-filters.js";

// Slots that accept multiple items at once. Every slot except dress is
// multi: tops layer (tank under blouse under cardigan), bottoms can stage
// shorts-under-skirt or alternatives side-by-side, outerwear layers
// (cardigan under coat), accessories stack (necklace + earrings +
// bracelet), belts read as "options to compare" like shoes and bags. Dress
// stays single because you can only wear one.
//
// SET is multi because a set filed under category "Sets" is often TWO rows, a
// top and a pant, and both belong to this slot. While it held one, tapping the
// set kept only its last piece, and reopening a look holding both halves
// dropped one (owner, 2026-12-24: "only one piece of the set appeared").
export const MULTI_SLOTS = new Set(["top", "bottom", "outerwear", "swim", "shoes", "bag", "belt", "accessory", "set"]);

// The slot's ids once `id` is on the canvas: beside what is there in a multi
// slot, in its place in a single one.
export function addToSlot(slot, ids, id) {
  if (ids.includes(id)) return ids;
  return MULTI_SLOTS.has(slot) ? [...ids, id] : [id];
}

// Which slot's default box and stacking a piece takes. Its own, except a HALF
// of a set, which sits where a top or a bottom sits: the full-length set box
// is for a two-piece photographed as one, and two halves in it would land on
// top of each other.
export function boxSlotFor(slot, item) {
  if (slot !== "set" || isCompleteSetItem(item)) return slot;
  return coversLowerHalf(item) ? "bottom" : "top";
}
