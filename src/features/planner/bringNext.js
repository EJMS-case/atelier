// ── BRING NEXT TIME ─────────────────────────────────────────────────────────
// Owner, 2026-11-22, in Arizona: "a way I can pin or bookmark or star items
// that I'd like to bring with me next time without it hindering too much or
// being too invasive." And 2026-11-23: "I want to bring more to Arizona to
// keep here next time I come, and I don't want to have to keep a list
// elsewhere." So the ★ moved off the Packing tab (it could only star what she
// had already carried) to the closet's Select bar while she looks through
// the closet she left: ▼ › NYC › Select › "★ Bring to Arizona next time".
//
// A ★ says "bring this to HERE next time". It pins
// nothing and changes no look: it waits, keyed by where she went, until she
// plans the next trip there. Then the "Bringing for sure" sheet leads with the
// starred pieces and offers one "Pin all ★" tap. She decides; the star only
// remembers.
//
// Keyed by the destination CLOSET when the trip has one (every Arizona trip
// shares the Arizona closet whatever she typed as the destination), else by
// the destination's name, lowercased ("las vegas"). Stored cross-device in
// user_settings (key bring_next) with a local mirror, like brand finds.

import { sb } from "../../lib/supabase.js";

export const BRING_NEXT_KEY = "bring_next";
const LOCAL_KEY = "atelier:bring-next";

/** The key a trip's stars live under. "" when the trip names no place. */
export function bringNextKey({ destClosetId = null, destination = "" } = {}) {
  if (destClosetId) return `closet:${destClosetId}`;
  const name = String(destination || "").split(",")[0].trim().toLowerCase();
  return name ? `place:${name}` : "";
}

/** Pure: { key: [ids] } with every list de-duplicated and non-empty. */
export function cleanStars(map) {
  const out = {};
  if (!map || typeof map !== "object" || Array.isArray(map)) return out;
  for (const [k, ids] of Object.entries(map)) {
    const list = [...new Set((Array.isArray(ids) ? ids : []).filter(id => id != null && id !== "").map(String))];
    if (k && list.length) out[k] = list;
  }
  return out;
}

/** Pure: the starred ids for one trip key, as a Set. */
export function starredFor(map, key) {
  return new Set(key ? (cleanStars(map)[key] || []) : []);
}

/** Pure: star (on) or unstar (off) several pieces under one key. */
export function setStars(map, key, ids, on) {
  const next = cleanStars(map);
  if (!key) return next;
  const list = new Set(next[key] || []);
  for (const id of ids || []) {
    if (id == null || id === "") continue;
    if (on) list.add(String(id)); else list.delete(String(id));
  }
  next[key] = [...list];
  return cleanStars(next);
}

function readLocal() { try { return JSON.parse(localStorage.getItem(LOCAL_KEY) || "null"); } catch { return null; } }
function writeLocal(map) { try { localStorage.setItem(LOCAL_KEY, JSON.stringify(map)); } catch { /* private mode */ } }

export async function loadBringNext() {
  const remote = await sb.getSettingJson(BRING_NEXT_KEY).catch(() => null);
  if (remote && typeof remote === "object") { const m = cleanStars(remote); writeLocal(m); return m; }
  return cleanStars(readLocal() || {});
}
export function saveBringNext(map, opts) {
  const m = cleanStars(map);
  writeLocal(m);
  return sb.saveSettingJson(BRING_NEXT_KEY, m, opts);
}

// ── STAR ANY TIME (owner, 2026-12-07) ───────────────────────────────────────
// "Where do I see / add to the list of things I want to bring to Arizona?"
// The ★ used to exist only while a trip was active and she was browsing the
// closet she left, and the list was visible only inside the next trip's pin
// sheet. So between trips (when she is home, looking at what she wants to
// take) she had no way to star a piece, and no way to see what she had
// starred. These helpers let the Select bar star for another closet with no
// trip on, and back the "To bring next time" list.

/**
 * Where the Select bar may star the selection for, as [{ key, name }].
 *  - On a trip, browsing the closet she left: the trip's place (as before).
 *  - On a trip, on the trip grid: nowhere (she is already there).
 *  - No trip: every closet except the one she is standing in. A ★ says
 *    "bring this to THERE", so starring for the closet a piece is in is
 *    meaningless.
 */
export function starTargets({ closets = [], activeTrip = null, browsedId = null, activeClosetId = null, tripPlaceName = "" } = {}) {
  if (activeTrip) {
    if (!browsedId) return [];
    const key = bringNextKey({ destClosetId: activeTrip.destination_closet_id || null, destination: activeTrip.destination_city || activeTrip.destination });
    return key ? [{ key, name: tripPlaceName || "this trip" }] : [];
  }
  return (closets || [])
    .filter(c => c && c.id && c.id !== activeClosetId)
    .map(c => ({ key: bringNextKey({ destClosetId: c.id }), name: c.name || "that closet" }));
}

/** Pure: a key's readable name — the closet's name, or the place as typed. */
export function placeNameForKey(key, closets = []) {
  if (!key) return "";
  if (key.startsWith("closet:")) {
    const id = key.slice("closet:".length);
    return (closets || []).find(c => c.id === id)?.name || "Another closet";
  }
  const name = key.startsWith("place:") ? key.slice("place:".length) : key;
  return name.replace(/\b\w/g, ch => ch.toUpperCase());
}

/**
 * Pure: the places the list shows, in order — every closet but the default
 * one (somewhere she travels to), then any closet or typed place that holds
 * stars. Each entry: { key, name, closetId, pieces, missingIds }.
 * `pieces` RESOLVE against `wardrobe` (a ★ is a committed set); an id no
 * longer in it is reported in `missingIds`, never dropped silently.
 */
export function bringLists({ map, closets = [], wardrobe = [], defaultClosetId = null } = {}) {
  const stars = cleanStars(map);
  const byId = new Map((wardrobe || []).map(it => [String(it.id), it]));
  const keys = [];
  for (const c of closets || []) {
    if (!c?.id) continue;
    const k = bringNextKey({ destClosetId: c.id });
    if (c.id !== defaultClosetId || stars[k]) keys.push(k);
  }
  for (const k of Object.keys(stars)) if (!keys.includes(k)) keys.push(k);
  return keys.map(key => {
    const ids = stars[key] || [];
    const pieces = ids.map(id => byId.get(id)).filter(Boolean);
    const missingIds = ids.filter(id => !byId.has(id));
    const closetId = key.startsWith("closet:") ? key.slice("closet:".length) : null;
    return { key, name: placeNameForKey(key, closets), closetId, pieces, missingIds };
  });
}
