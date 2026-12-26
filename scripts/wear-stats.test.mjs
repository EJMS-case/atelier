// ── WEAR STATS TESTS ─────────────────────────────────────────────────────────
// features/wear/wearApi.js — the wear record the app derives from the calendar
// and the worn logs, and "Most worn" read BY ROOM (owner, 2026-09-22: "I'd
// rather it be separated by work / work dinner and casual and dinners only …
// shouldn't include swim"; 2026-10-04: "combine work and work dinner … skip
// most worn shoes, bags, jewelry … prioritize shirts first, blazers second,
// pants, skirts, then dresses").
//
//   npm run test:wear
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  WEAR_ROOMS, WORN_GROUPS, wornGroupOf, wearEligible, wearRoomsOf, deriveWearStats, applyWearStats, mostWornByRoom, lookHistory, wornLooks,
} from "../src/features/wear/wearApi.js";

const PAST = "2026-01-10", PAST2 = "2026-01-11", PAST3 = "2026-01-12", FUTURE = "2999-01-01";
const it = (id, category = "Tops", name = id) => ({ id, name, category });

test("the rooms are exactly her three, in her order", () => {
  assert.deepEqual(WEAR_ROOMS, ["Work", "Casual", "Dinner"]);
});

test("wearEligible: swim, gym and lounge never rank; everything she styles does", () => {
  assert.equal(wearEligible(it("s", "Swim")), false);
  assert.equal(wearEligible(it("a", "Athleisure")), false);
  assert.equal(wearEligible(it("l", "Loungewear")), false);
  for (const c of ["Tops", "Bottoms", "Shoes", "Bags", "Accessories", "Dresses", "Outerwear"]) {
    assert.equal(wearEligible(it("x", c)), true, c);
  }
  assert.equal(wearEligible(null), false);
});

test("wearRoomsOf: single occasion, multi-tag occasions, legacy aliases, and non-rooms", () => {
  assert.deepEqual(wearRoomsOf({ occasion: "Work" }), ["Work"]);
  assert.deepEqual(wearRoomsOf({ occasion: "Work", occasions: ["Work", "Work Dinner"] }), ["Work"], "Work Dinner is Work, counted once");
  assert.deepEqual(wearRoomsOf({ occasion: "Work Dinner" }), ["Work"]);
  assert.deepEqual(wearRoomsOf({ occasion: "Executive" }), ["Work"], "her April 'Executive' logs read as Work");
  assert.deepEqual(wearRoomsOf({ occasion: "Daytime" }), ["Casual"]);
  assert.deepEqual(wearRoomsOf({ occasion: "Lunch/Brunch" }), ["Casual"]);
  assert.deepEqual(wearRoomsOf({ occasion: "Active" }), [], "Active is not a room");
  assert.deepEqual(wearRoomsOf({ occasion: "Lounge" }), []);
  assert.deepEqual(wearRoomsOf({ occasion: "Occasion" }), []);
  assert.deepEqual(wearRoomsOf({ occasion: null }), []);
  assert.deepEqual(wearRoomsOf(null), []);
});

test("deriveWearStats: distinct days, future plans excluded, rooms counted per day", () => {
  const plans = [
    { date: PAST, outfits: [{ id: "o1", occasion: "Work", items: ["top", "pant"] }, { id: "o2", occasion: "Dinner", items: ["top", "heel"] }] },
    { date: FUTURE, outfits: [{ id: "o3", occasion: "Work", items: ["top"] }] },
    { date: PAST2, occasion: "Casual", items: ["top"] }, // legacy single-look day
  ];
  const logs = [
    { date_worn: PAST2, occasion: "Casual", garment_ids: ["top", "pant"] }, // same day as the plan → one wear
    { date_worn: PAST3, occasion: "Work", occasions: ["Work", "Work Dinner"], garment_ids: ["pant"] },
    { date_worn: null, occasion: "Work", garment_ids: ["never"] },
  ];
  const s = deriveWearStats(plans, logs);
  assert.equal(s.top.wears, 2, "two distinct days (the future plan and the same-day mirror do not add)");
  assert.equal(s.top.lastWorn, PAST2);
  assert.deepEqual(s.top.rooms, { Work: 1, Dinner: 1, Casual: 1 }, "one day in Work AND Dinner, one Casual");
  assert.deepEqual(s.pant.rooms, { Work: 2, Casual: 1 }, "the Work + Work Dinner log counts once, under Work");
  assert.equal(s.never, undefined, "a log with no date_worn is not a wear");
  assert.equal(s.heel.wears, 1);
});

test("a look's own room counts, not the day's: a two-look day puts each piece in its look's room (2026-12-08)", () => {
  // Her 2026-11-06: a Work look and a Dinner look, the day tagged Work + Dinner.
  // The jacket was in the Dinner look only; it counted as a Work wear too.
  const plans = [
    { date: PAST, occasion: "Work", occasions: ["Work", "Dinner"], outfits: [
      { id: "w", occasion: "Work", items: ["blouse"] },
      { id: "d", occasion: "Dinner", items: ["jacket"] },
    ] },
    // A lone look still takes the day's tags.
    { date: PAST2, occasion: "Work", occasions: ["Work", "Work Dinner", "Casual"], outfits: [{ id: "x", occasion: "Work", items: ["tank"] }] },
  ];
  const s = deriveWearStats(plans, []);
  assert.deepEqual(s.jacket.rooms, { Dinner: 1 });
  assert.deepEqual(s.blouse.rooms, { Work: 1 });
  assert.deepEqual(s.tank.rooms, { Work: 1, Casual: 1 });
  assert.deepEqual(s.jacket.roomDays, { Dinner: [PAST] });
});

test("mostWornByRoom with `since` counts only the recent window; a piece rested past it drops out", () => {
  const items = [
    { id: "old", category: "Tops", subcategory: "Blouses", name: "Old", wear_rooms: { Work: 6 }, wear_room_days: { Work: ["2026-04-01", "2026-05-01", "2026-06-01", "2026-07-01", "2026-08-01", "2026-09-01"] } },
    { id: "now", category: "Tops", subcategory: "Blouses", name: "Now", wear_rooms: { Work: 2 }, wear_room_days: { Work: ["2026-11-20", "2026-12-01"] } },
  ];
  const [work] = mostWornByRoom(items, 8, { since: "2026-10-09" });
  assert.deepEqual(work.items.map(x => [x.item.id, x.wears]), [["now", 2]]);
  const [all] = mostWornByRoom(items, 8);
  assert.deepEqual(all.items.map(x => [x.item.id, x.wears]), [["old", 6], ["now", 2]], "no window: all time");
});

test("applyWearStats: the record is the only source — no record reads 0 and never worn; a record not yet loaded passes through", () => {
  const stats = { a: { wears: 3, lastWorn: PAST, rooms: { Work: 3 } } };
  const [a, b] = applyWearStats([{ id: "a", wear_count: 99 }, { id: "b", wear_count: 4, last_worn: "2026-05-03" }], stats);
  assert.equal(a.wear_count, 3);
  assert.equal(a.last_worn, PAST);
  assert.deepEqual(a.wear_rooms, { Work: 3 });
  assert.equal(b.wear_count, 0, "the stored copy never speaks for a piece the record has not seen (2026-12-08)");
  assert.equal(b.last_worn, null);
  const raw = [{ id: "b", wear_count: 4 }];
  assert.equal(applyWearStats(raw, null), raw, "before the record loads, items pass through");
});

test("wornGroupOf: garments only, in her order", () => {
  assert.deepEqual(WORN_GROUPS, ["tops", "layers", "pants", "skirts", "dresses"]);
  assert.equal(wornGroupOf({ category: "Tops", subcategory: "Blouses" }), "tops");
  assert.equal(wornGroupOf({ category: "Knits", subcategory: "Pullovers" }), "tops");
  assert.equal(wornGroupOf({ category: "Knits", subcategory: "Cardigans" }), "layers");
  assert.equal(wornGroupOf({ category: "Outerwear", subcategory: "Blazers" }), "layers");
  assert.equal(wornGroupOf({ category: "Bottoms", subcategory: "Trousers" }), "pants");
  assert.equal(wornGroupOf({ category: "Bottoms", subcategory: "Shorts" }), "pants");
  assert.equal(wornGroupOf({ category: "Bottoms", subcategory: "Midi" }), "skirts");
  assert.equal(wornGroupOf({ category: "Dresses", subcategory: "Midi" }), "dresses");
  assert.equal(wornGroupOf({ category: "Jumpsuits" }), "dresses");
  for (const c of ["Shoes", "Bags", "Belts", "Accessories", "Swim", "Athleisure", "Loungewear"]) {
    assert.equal(wornGroupOf({ category: c }), null, `${c} never ranks`);
  }
});

test("mostWornByRoom: per room, garments only, a round across her groups then the seconds, swim out, empty rooms left out", () => {
  const g = (id, category, subcategory, rooms, last_worn = PAST) => ({ ...it(id, category), subcategory, wear_rooms: rooms, last_worn });
  const items = [
    g("pump", "Shoes", "Heels", { Work: 9, Dinner: 2 }, PAST3),
    g("tote", "Bags", "Tote", { Work: 9 }),
    g("blouse", "Tops", "Blouses", { Work: 4 }, PAST2),
    g("shirt", "Tops", "Shirts", { Work: 6 }),
    g("tee", "Tops", "T-Shirts", { Work: 1 }),
    g("blazer", "Outerwear", "Blazers", { Work: 5 }),
    g("trouser", "Bottoms", "Trousers", { Work: 7 }),
    g("skirt", "Bottoms", "Midi", { Work: 2 }),
    g("dress", "Dresses", "Midi", { Work: 3, Dinner: 1 }),
    g("jean", "Bottoms", "Jeans", { Casual: 5 }, PAST2),
    g("suit", "Swim", "Swimsuits", { Casual: 40 }, PAST3),
    g("bra", "Athleisure", "Sports Bras", { Casual: 40 }, PAST3),
    { ...it("legacy", "Tops"), wear_count: 50 }, // stored cache only: no room, cannot rank
  ];
  const rooms = mostWornByRoom(items, 6);
  assert.deepEqual(rooms.map(r => r.room), ["Work", "Casual", "Dinner"]);
  const work = rooms.find(r => r.room === "Work");
  assert.deepEqual(work.items.map(x => x.item.id), ["shirt", "blouse", "blazer", "trouser", "skirt", "dress"],
    "the top of each group first (shirt, blazer, trouser, skirt, dress), then the second shirt — shown in her order; the pump and the tote never");
  assert.deepEqual(work.items.map(x => x.wears), [6, 4, 5, 7, 2, 3]);
  assert.deepEqual(rooms.find(r => r.room === "Casual").items.map(x => x.item.id), ["jean"], "the pool suit and the sports bra never rank");
  assert.deepEqual(rooms.find(r => r.room === "Dinner").items.map(x => x.item.id), ["dress"], "shoes alone do not make a room");
  assert.deepEqual(mostWornByRoom([], 5), []);
});

test("mostWornByRoom caps each room at n and fills a thin closet from one group", () => {
  const items = Array.from({ length: 8 }, (_, i) => ({ ...it(`t${i}`), subcategory: "Blouses", wear_rooms: { Work: 8 - i } }));
  const [work] = mostWornByRoom(items, 3);
  assert.deepEqual(work.items.map(x => x.item.id), ["t0", "t1", "t2"]);
});

// ── One wear count everywhere (owner, 2026-12-07: "why are there different
// numbers for the cost per wear in different places?"). Home averaged over
// the wear RECORD; the Edit screen divided by the stored wear_count column,
// which had drifted on 213 of 451 priced pieces. A wear count she reads comes
// from deriveWearStats, never from the column.
import { readFileSync as readSrc } from "node:fs";
test("cost per wear and wear counts read the wear record, not the stored column", () => {
  const edit = readSrc(new URL("../src/components/EditItemView.jsx", import.meta.url), "utf8");
  assert.ok(!/item\.wear_count/.test(edit), "EditItemView reads item.wear_count");
  assert.ok(/wearStats\[item\.id\]/.test(edit), "EditItemView does not read the derived wear stats");
  const app = readSrc(new URL("../src/App.jsx", import.meta.url), "utf8");
  assert.ok(/wearStats=\{wearData\.stats\}/.test(app), "App does not hand the Edit screen the wear stats");
  assert.ok(/<ShoppingView[^>]*wardrobe=\{wardrobeWithWear\}/.test(app), "Shopping reads a wardrobe without the wear record");
});

test("lookHistory: logs + every planner look with its own tags, a pin and its log once; wornLooks is the past, newest first (2026-12-08)", () => {
  const plans = [
    { date: PAST, occasion: "Work", occasions: ["Work", "Dinner"], items: ["a", "b"], outfits: [
      { id: "w", occasion: "Work", items: ["a", "b"] },
      { id: "d", occasion: "Dinner", items: ["c", "d"] },
    ] },
    { date: FUTURE, outfits: [{ id: "f", occasion: "Casual", items: ["e"] }] },
  ];
  const logs = [
    { id: "L1", date_worn: PAST, occasion: "Work", garment_ids: ["b", "a"], source: "builder" }, // same look as the pin
    { id: "L2", date_worn: PAST2, occasion: "Casual", garment_ids: ["x"] },
    { id: "S", date_worn: null, garment_ids: ["y"] }, // a saved look, never worn
  ];
  const all = lookHistory(plans, logs);
  assert.equal(all.length, 4, "pin + log once, the Dinner look, the casual log, the planned day");
  const dinner = all.find(r => r.garment_ids.includes("c"));
  assert.equal(dinner.occasion, "Dinner", "the second look keeps its own room");
  assert.deepEqual(dinner.occasions, ["Dinner"]);
  assert.equal(all.find(r => r.garment_ids.includes("a")).source, "builder", "the log wins the tie");
  const worn = wornLooks(plans, logs);
  assert.deepEqual(worn.map(r => r.date_worn), [PAST2, PAST, PAST], "no future day, newest first");
});

// ── The class check (2026-12-08 sweep) ──────────────────────────────────────
// `outfit_logs` stopped being the worn record in August; six readers kept
// reading it alone and went quiet without an error (the fingerprint refresh,
// the anti-repeat, occasion memory, Style Insights, Shopping's rooms, the look
// echo). Every file that reads the log table is listed here with why it may:
// a new reader fails until it is either a SAVED-look surface or reads the
// worn record through lookHistory / wornLooks.
test("only listed files read outfit_logs directly; every wear-record reader goes through lookHistory", async () => {
  const { readdirSync, readFileSync, statSync } = await import("node:fs");
  const { join } = await import("node:path");
  const ALLOWED = {
    "src/lib/supabase.js": "defines the fetch",
    "src/App.jsx": "refreshWearData loads plans + logs together; loved looks and the worn ♥ read SAVED looks",
    "src/components/ItemWearHistory.jsx": "joins logs with planner pins itself (and lists saved looks)",
    "src/components/LooksView.jsx": "Saved: the saved-look table",
    "src/components/OutfitHistory.jsx": "History: joins logs with planner looks itself",
    "src/features/planner/CalendarView.jsx": "the ♥ and displaced looks write SAVED looks",
    "src/features/profile/StyleProfileView.jsx": "the fingerprint refresh passes plans too",
    "src/features/stylist/learning.js": "loved / built looks are SAVED looks; occasion memory reads wornLooks",
  };
  const files = [];
  const walk = (d) => { for (const f of readdirSync(d)) { const p = join(d, f); statSync(p).isDirectory() ? walk(p) : /\.(js|jsx)$/.test(f) && files.push(p); } };
  walk("src");
  const readers = files.filter(f => /fetchOutfitLogs\(|wearData\.logs/.test(readFileSync(f, "utf8")));
  for (const f of readers) assert.ok(ALLOWED[f], `${f} reads outfit_logs directly — read the worn record through wornLooks/lookHistory, or list it here with why`);
  // The readers that once read the logs alone now read the shared record.
  const src = (f) => readFileSync(f, "utf8");
  assert.match(src("src/features/stylist/styleFingerprint.js"), /lookHistory\(plans, logs\)/);
  assert.match(src("src/features/stylist/learning.js"), /summarizeOccasionMemory\(\{ logs: wornLooks\(/);
  assert.match(src("src/lib/ai/stylist.js"), /logs: wornRecord \|\| outfitLogs/);
  assert.match(src("src/App.jsx"), /const count = lookHistory\(/, "the fingerprint's stale check counts the list it was built from");
  assert.match(src("src/App.jsx"), /const recentlyWornItems = recentlyWornIds\(record\)/, "the anti-repeat reads the calendar, at the tap");
  assert.match(src("src/App.jsx"), /logs=\{wornRecord\}/, "Shopping's rooms read the worn record");
  assert.match(src("src/App.jsx"), /echoRecord, \{/, "the look echo reads the worn record");
  // A day's occasions are never a look's (owner, 2026-11-12).
  for (const f of files) assert.doesNotMatch(src(f), /occasions:\s*p\.occasions\b/, `${f} hands a look the day's occasions`);
});

// The stored wear_count / last_worn columns are an archive (2026-12-08): 252
// of the 303 worn pieces disagreed with the calendar. Nothing may write them,
// and no reader may fall back to them.
test("nothing writes a piece's wear_count or last_worn; the overlay is the one source", async () => {
  const { readdirSync, readFileSync, statSync } = await import("node:fs");
  const { join } = await import("node:path");
  const files = [];
  const walk = (d) => { for (const f of readdirSync(d)) { const p = join(d, f); statSync(p).isDirectory() ? walk(p) : /\.(js|jsx)$/.test(f) && files.push(p); } };
  walk("src");
  for (const f of files) {
    const code = readFileSync(f, "utf8").split("\n").filter(l => !/^\s*(\/\/|\*)/.test(l) && !/costPerWear\(/.test(l)).join("\n");
    if (f !== "src/features/wear/wearApi.js") {
      assert.doesNotMatch(code, /\b(wear_count|last_worn)\s*:/, `${f} sets wear_count / last_worn — read them from applyWearStats`);
    }
    assert.doesNotMatch(code, /bumpWearCounts|unbumpWearCounts|setLastWornBulk/, `${f} writes the archived wear columns`);
    assert.doesNotMatch(code, /\?\?\s*\(Number\(it\.wear_count\)/, `${f} falls back to the stored count`);
  }
  const sb = readFileSync("src/lib/supabase.js", "utf8");
  assert.match(sb, /const \{ image, pending_sync, wear_count, last_worn, wear_rooms, wear_room_days, \.\.\.rest \} = item;/, "upsert must drop the overlay's wear fields");
});

// The style read reads the worn record AND the looks she saved without
// wearing — a builder save is her clearest statement of taste (review,
// 2026-12-08: reading lookHistory alone dropped every undated save).
test("the style read keeps her undated saved looks, once, and counts only the dated ones", async () => {
  let body;
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (_url, init) => { body = JSON.parse(init.body); return new Response(JSON.stringify({ content: [{ type: "text", text: "• You anchor in navy" }], usage: {} }), { status: 200, headers: { "content-type": "application/json" } }); };
  try {
    const { generateStyleFingerprint } = await import("../src/features/stylist/styleFingerprint.js");
    const items = ["a", "b", "c", "d"].map(id => ({ id, category: "Tops", subcategory: "Blouses", color: "Navy" }));
    const logs = [1, 2, 3, 4, 5].map(i => ({ date_worn: `2026-11-0${i}`, garment_ids: ["a", "b"], occasion: "Work" }));
    logs.push({ date_worn: null, garment_ids: ["c", "d"], source: "builder", occasion: "Dinner" });
    logs.push({ date_worn: null, garment_ids: ["b", "a"], source: "builder" }); // saved, later worn → once
    const r = await generateStyleFingerprint({ items, logs, plans: [], apiKey: "sk-test" });
    const prompt = body.messages[0].content;
    assert.equal((prompt.match(/^saved \|/gm) || []).length, 1, "the undated save is read, once");
    assert.match(prompt, /saved \| Dinner \| \[built by you\]/);
    assert.equal(r.source_count, 5, "source_count counts what App's stale check counts (dated looks)");
  } finally { globalThis.fetch = realFetch; }
});

test("the 3-day anti-repeat counts New York days, not UTC ones", async () => {
  const { recentlyWornIds } = await import("../src/features/wear/wearApi.js");
  // 8:30pm in New York on Dec 26 is already Dec 27 in UTC.
  const now = new Date("2026-12-27T01:30:00Z");
  const record = [{ date_worn: "2026-12-23", garment_ids: ["a"] }, { date_worn: "2026-12-22", garment_ids: ["b"] }];
  assert.deepEqual(recentlyWornIds(record, { days: 3, now }), ["a"]);
});
