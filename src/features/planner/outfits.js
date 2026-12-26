// ── Multi-outfit-per-day helpers ─────────────────────────────────────────────
// A plan row used to be a single look: { items: [ids], occasion }. Now a plan
// can hold several outfits in `outfits` (jsonb) — e.g. Disneyland daytime +
// dinner. `outfits` is the only copy: the top-level `items` mirror of outfit
// #0 stopped being written on 2026-12-08 (it had drifted on 5 days, the month
// grid drew it while the day sheet drew outfits, and deleting a piece found
// days only through it). `items` is read only for the 24 rows from before
// `outfits` existed (Feb–Jul 2026), whose `outfits` is null.
//
// New shape on disk:
//   plan.outfits = [
//     { id, label, occasion, items: [itemId, ...] },
//     ...
//   ]
//
// Read path: always use outfitsOf(plan). It returns the new array if present,
// otherwise synthesises a single-outfit array from the legacy fields.

import { slotForItem } from "../../utils/item-helpers.js";

let _outfitCounter = 0;
export function newOutfitId() {
  return `o_${Date.now()}_${++_outfitCounter}`;
}

// Order-independent, de-duped signature for a set of garment IDs. Lets callers
// match "the same outfit" across saved looks, wear logs, and planner pins.
export const sigOf = (ids) => [...new Set((ids || []).map(String))].sort().join("|");

export function outfitsOf(plan) {
  // An empty array is a day with no looks — never a cue to read the old
  // mirror, which would bring a removed look back.
  if (Array.isArray(plan?.outfits)) {
    const lone = plan.outfits.length === 1;
    return plan.outfits.map(o => {
      const occasion = o.occasion || plan.occasion || null;
      return {
        id: o.id || newOutfitId(),
        label: o.label || "",
        occasion,
        occasions: lookOccasions(o.occasions, occasion, lone ? plan.occasions : null),
        items: Array.isArray(o.items) ? o.items : [],
      };
    });
  }
  if (Array.isArray(plan?.items) && plan.items.length > 0) {
    const occasion = plan.occasion || null;
    return [{
      id: "_legacy",
      label: "",
      occasion,
      occasions: lookOccasions(null, occasion, plan.occasions),
      items: plan.items,
    }];
  }
  return [];
}

// ── A look's occasions ───────────────────────────────────────────────────────
// Each look on a day carries its OWN occasion tags (owner, 2026-11-12: "When I
// have two looks in one day … if I'm working all day and traveling all night
// they both read as the outfit I made most recently"). The day's `occasions`
// used to be one row-level list that every save overwrote with the look it
// had just saved, and the builder opened every look with it. Now a look holds
// `occasion` (its first tag) and `occasions` (all of them, e.g. "Work, Work
// Dinner"), and the day's list is only ever DERIVED from its looks
// (dayOccasions). A row written before this held its multi-tags at the row:
// a lone look inherits them when they include its own occasion; on a day of
// several looks they can't be attributed, so each look keeps its own one.
function lookOccasions(own, occasion, rowTags) {
  if (Array.isArray(own) && own.filter(Boolean).length) return [...new Set(own.filter(Boolean))];
  if (Array.isArray(rowTags) && occasion && rowTags.includes(occasion)) return [...new Set([occasion, ...rowTags.filter(Boolean)])];
  return occasion ? [occasion] : [];
}

/**
 * A look's occasion tags, its `occasion` first. The single `occasion` is the
 * authority: a screen that changes a look with `{ ...o, occasion }` (the trip
 * day's occasion select) leaves the old list behind, and a list that no
 * longer holds the look's occasion is stale — the look is that occasion
 * alone. Pure.
 */
export function occasionsOfLook(o) {
  const list = Array.isArray(o?.occasions) ? [...new Set(o.occasions.filter(Boolean))] : [];
  const one = o?.occasion || null;
  if (!one) return list;
  if (!list.includes(one)) return [one];
  return [one, ...list.filter(x => x !== one)];
}

/**
 * The occasion tags of the look a builder edit opened: what the opener handed
 * in (`lookOccasions`), else the look at `tripOutfitIdx` (0 = the first) on
 * the day's row. Never the day's shared list — reading that is how every look
 * on a two-look day opened as the last one saved. Pure.
 */
export function editedLookTags(editingPlan) {
  if (!editingPlan) return [];
  const handed = Array.isArray(editingPlan.lookOccasions) ? editingPlan.lookOccasions.filter(Boolean) : [];
  if (handed.length) return [...new Set(handed)];
  const look = outfitsOf(editingPlan.plan)[editingPlan.tripOutfitIdx ?? 0];
  return look ? occasionsOfLook(look) : [];
}

/** The day's occasions: the union of its looks', in look order. Pure. */
export const dayOccasions = (outfits) => [...new Set((outfits || []).flatMap(occasionsOfLook))];

// ── Day / evening dayparts ───────────────────────────────────────────────────
// A second look on a calendar day is usually "the evening outfit" (dinner after
// a day out). The outfit `label` field carries the daypart — free text on trip
// days ("Pool"), but the calendar's add-a-look flow offers exactly these two.
export const DAYPART_DAY = "Day";
export const DAYPART_EVENING = "Evening";
export const daypartGlyph = (label) =>
  label === DAYPART_DAY ? "☀" : label === DAYPART_EVENING ? "☾" : "";

// Append a look to a day's outfits. When an Evening look joins a day whose
// only existing look is unlabeled, that first look implicitly becomes the
// daytime one — label it so the pair reads Day / Evening everywhere.
export function appendOutfit(current, outfit) {
  const next = [...current, outfit];
  if (current.length === 1 && !current[0].label && outfit.label === DAYPART_EVENING) {
    next[0] = { ...current[0], label: DAYPART_DAY };
  }
  return next;
}

// Flatten every itemId used across every outfit on a plan — primary use is the
// trip packing list. De-dupes silently.
export function flattenPlanItemIds(plan) {
  const seen = new Set();
  const out = [];
  for (const o of outfitsOf(plan)) {
    for (const id of (o.items || [])) {
      if (!seen.has(id)) { seen.add(id); out.push(id); }
    }
  }
  return out;
}

// ── What a trip has already committed to ─────────────────────────────────────
// The union of every id the trip names: her "bringing for sure" pins, every
// piece on every look across every day, and every row on the packing list.
//
// These are facts about the TRIP, not about a closet, so they must survive a
// change of the active closet chip. Closet scoping answers "what may I pick
// from here"; it has no business deciding what a trip already holds. Feed the
// result to poolIncluding() (features/closet/useVisibleWardrobe.js) and the
// trip's pool can only grow as the trip fills in — never shrink under it,
// which is what made an Arizona-trip look lose its NYC pieces the moment the
// Arizona closet was selected.
//
// @param {Object}   plans          - { iso: plan } for the trip's days
// @param {Object[]} [tripItems]    - trip_items rows
// @param {Iterable<string>} [mustIncludeIds] - trips.must_include_ids
// @returns {Set<string>} every committed item id
export function tripCommittedIds({ plans, tripItems, mustIncludeIds }) {
  const out = new Set(mustIncludeIds || []);
  for (const plan of Object.values(plans || {})) {
    for (const id of flattenPlanItemIds(plan)) out.add(id);
  }
  for (const row of (tripItems || [])) {
    if (row?.item_id) out.add(row.item_id);
  }
  return out;
}

// ── Coverage check ───────────────────────────────────────────────────────────
// Single shared rule for "is this outfit missing a core piece" — used by the
// trip packer, the trip-preview cards, and the trip-detail packing tab
// (previously three drifting category-list copies). Slot-based via slotForItem
// so athleisure bottoms, jumpsuits, complete sets, etc. all count correctly.
// Takes resolved item OBJECTS and returns the missing core slots — any of
// "top" / "bottom" / "shoes" (empty array = fully covered). A dress-like
// piece (dress or set) covers both top and bottom.
export function outfitCoverageGaps(items) {
  const slots = new Set((items || []).filter(Boolean).map(slotForItem));
  // An all-swim look IS a pool look — a complete suit is the whole outfit, and
  // it ships as its own look beside the day's regular one (tripPacker's
  // poolSuits). Measuring it against top/bottom/shoes flagged every pool day
  // "missing a core piece", which is noise, not a gap.
  if (slots.size === 1 && slots.has("swim")) return [];
  const hasDress = slots.has("dress") || slots.has("set");
  const gaps = [];
  if (!hasDress && !slots.has("top")) gaps.push("top");
  if (!hasDress && !slots.has("bottom")) gaps.push("bottom");
  if (!slots.has("shoes")) gaps.push("shoes");
  return gaps;
}

// Union of tag arrays/scalars, deduped, falsy dropped. Every plan-day write
// path that touches an existing row should pass
// occasions/weathers through this with the row's stored plurals FIRST — the
// stored arrays can carry builder-authored multi-tags that outfit-derived
// values would silently collapse (production drift, fixed 2026-08-07).
export function unionTags(...lists) {
  return [...new Set(lists.flat().filter(Boolean))];
}

// When saving, we serialize the working outfits array. The day's `occasion`
// is still its first look's first tag; `items` is no longer written (see the
// header).
export function buildPlanPayload({ date, outfits, source, notes, weather, activity, day_label, weathers }) {
  const first = outfits[0] || { items: [], occasion: null };
  return {
    date,
    occasion: occasionsOfLook(first)[0] || null,
    outfits: outfits.map(o => {
      const tags = occasionsOfLook(o);
      return {
        id: o.id,
        label: o.label || "",
        occasion: tags[0] || null,
        ...(tags.length > 1 ? { occasions: tags } : {}),
        items: o.items || [],
      };
    }),
    // The day's occasions are ALWAYS its looks' (dayOccasions) — a caller
    // can't hand in a list, because a list handed in is how one look's tags
    // came to stand for the whole day. Multi-tags ride on the look.
    occasions: dayOccasions(outfits),
    weathers: weathers ?? (weather ? [weather] : []),
    source,
    notes,
    weather,
    activity: activity || null,
    day_label: day_label || null,
  };
}

// A day's row rebuilt OVER the row already there — the one reconcile every
// "change a day" path shares (wear a look, unpin a wear, schedule from the
// builder or Saved, assign a saved look, generate for a day, remove one look).
// Seven sites each re-typed this, and each drift (a dropped day_label, a
// layout lost on an empty day) was found on her phone. What the day already
// says wins (source, notes, weather, activity, label) over the caller's
// fallback; the linked look and its layout are carried unless the caller
// names them (`layoutData` / `outfitLogId`: undefined carries the row's, any
// other value — null included — sets it). `weathers` passes straight to
// buildPlanPayload (omitted = derived from the weather); occasions are always
// derived from the looks (dayOccasions).
export function planRowOver(existing, { date, outfits, source, notes = null, weather = null, weathers, layoutData, outfitLogId } = {}) {
  const merged = buildPlanPayload({
    date, outfits,
    source: existing?.source || source,
    notes: existing?.notes ?? notes,
    weather: existing?.weather ?? weather,
    activity: existing?.activity ?? null,
    day_label: existing?.day_label ?? null,
    weathers,
  });
  // The arrangement and the link describe the day's FIRST look: a new first
  // look drops both unless the caller names them.
  if (existing && sigOf(outfitsOf(existing)[0]?.items) !== sigOf(outfits?.[0]?.items)) {
    if (layoutData === undefined && existing.layout_data != null) layoutData = null;
    if (outfitLogId === undefined && existing.outfit_log_id != null) outfitLogId = null;
  }
  const layout = layoutData !== undefined ? layoutData : existing?.layout_data;
  const logId = outfitLogId !== undefined ? outfitLogId : existing?.outfit_log_id;
  if (layout !== undefined && (layout !== null || layoutData !== undefined)) merged.layout_data = layout;
  if (logId !== undefined && (logId !== null || outfitLogId !== undefined)) merged.outfit_log_id = logId;
  return merged;
}

// Which look on `date` a builder save writes: the look being edited when the
// builder was opened ON this day (a planner Edit or a trip day's ⊞ Build —
// `tripOutfitIdx`, or the first look), otherwise a NEW look after the ones
// already there. A fresh build, a Style Me look, or an edit moved to another
// date adds; it never replaces (owner, 2026-11-02: "Did selecting a new
// outfit on a day that already had one planned delete what existed on that
// day entirely?"). An index past the end appends.
export function scheduleSlot(editingPlan, date, current = []) {
  const editingThisDay = !!editingPlan && (editingPlan.iso || editingPlan.plan?.date) === date;
  return editingThisDay ? (editingPlan.tripOutfitIdx ?? 0) : (current || []).length;
}
