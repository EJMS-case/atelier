// ── RENDER TEST ──────────────────────────────────────────────────────────────
// Loads the BUILT app in a headless browser, signed in, with the whole Supabase
// REST layer mocked, and walks every top-level screen — asserting each one
// renders and that no page error is thrown anywhere along the way.
//
//   npm run test:render      (builds first)
//
// ── Why this exists ──────────────────────────────────────────────────────────
// `npm run smoke` only ever loaded the sign-in screen, because AuthGate blocks
// the app until a session exists. So every screen behind the gate — the closet,
// the planner, the trip views, the builder — was verified by nothing at all.
//
// That gap has a shape: a bad identifier compiles fine, passes all 500+ unit
// assertions (they test pure functions, not components), and throws only when
// the screen renders. Renaming a prop and missing one reference is exactly that
// bug, and the pool-vocabulary rename of 2026-09-02 is exactly when it could
// have shipped.
//
// ── How the gate is opened ───────────────────────────────────────────────────
// lib/auth.js hands @supabase/auth-js `storageKey: "atelier:auth"`, so a
// session seeded into localStorage under that key is restored on boot exactly
// as a real one would be. `expires_at` is set far in the future so the client
// never tries to refresh. Nothing here touches the real project: every
// /rest/v1/, /auth/v1/ and /storage/ request is intercepted and answered from
// the fixtures below.
//
// Skips gracefully (exit 0) when playwright-core or chromium is unavailable,
// like smoke does.

import { findBrowser, serveDist } from "./browser-harness.mjs";
import { buildWardrobe, buildDuplicatedSet, NYC_CLOSET, AZ_CLOSET } from "./fixtures/build-wardrobe.mjs";
import { cutoutPng } from "./fixtures/cutout-png.mjs";

const found = await findBrowser("render");
if (!found) process.exit(0);
const { chromium, executablePath: exe } = found;

// ── Fixture data ─────────────────────────────────────────────────────────────
// The wardrobe uses her REAL vocabulary (see scripts/fixtures/), split across
// both rooms, with a coord set owned in both — so the screens render against
// the shapes that actually occur rather than invented ones.
// The Arizona piece the saved look below is made of, asserted by name in the
// walk. Named here, applied in the map, checked for uniqueness underneath.
const AZ_LOOK_ITEM = buildWardrobe({ closetId: AZ_CLOSET })[0];
const AZ_LOOK_ID = `az-${AZ_LOOK_ITEM.id}`;
// The Arizona look also carries a top: it is the walk's one Casual wear, and
// Most worn ranks garments only, so the Casual strip needs a garment in it.
const AZ_TOP_ID = `az-${buildWardrobe({ closetId: AZ_CLOSET }).find(it => it.category === "Tops").id}`;
const AZ_LOOK_PIECE = "Sedona Sheer Camisole";

const wardrobe = [
  ...buildWardrobe({ closetId: NYC_CLOSET }),
  ...buildWardrobe({ closetId: AZ_CLOSET }).map(it => ({ ...it, id: `az-${it.id}` })),
  ...buildDuplicatedSet().items,
  // A set whose two rows are BOTH category "Sets", like her Popflex set: they
  // share the builder's one SET slot.
  { id: "fx-flow-top", name: "Go with the Flow Top", category: "Sets", subcategory: "Day Sets", closet_id: NYC_CLOSET, set_id: "fx-set-flow", is_separable: false },
  { id: "fx-flow-pant", name: "Go with the Flow Pant", category: "Sets", subcategory: "Day Sets", closet_id: NYC_CLOSET, set_id: "fx-set-flow", is_separable: false },
].map(it => ({ ...it, color: "Black", brand: "Fixture", image: `https://ljcwsrfmojbjdveefoqa.supabase.co/storage/v1/object/public/wardrobe-images/${it.id}?v=1`, wear_count: 0 }))
 // The Arizona piece the saved look is made of gets a name that occurs NOWHERE
 // else in the fixture. The wardrobe deliberately mirrors the same vocabulary
 // in both rooms, so "<subcategory> piece" names a NYC row too — and an
 // assertion on a shared name proves nothing about which closet the piece came
 // from. An earlier version of this walk asserted exactly that, and reported
 // "the Arizona look is still listed" while it was correctly hidden, because a
 // NYC piece of the same name was on screen.
 .map(it => (it.id === AZ_LOOK_ID ? { ...it, name: AZ_LOOK_PIECE } : it));

// A test whose premise is unpinned proves nothing: if this name were shared
// with a NYC row, every assertion below would pass on the wrong garment.
const namedRows = wardrobe.filter(it => it.name === AZ_LOOK_PIECE);
if (namedRows.length !== 1 || namedRows[0].closet_id !== AZ_CLOSET) {
  console.error(`\n\u274c fixture broken — "${AZ_LOOK_PIECE}" must name exactly one Arizona row, found ${namedRows.length}\n`);
  process.exit(1);
}

const CLOSETS = [
  { id: NYC_CLOSET, name: "NYC", is_default: true },
  { id: AZ_CLOSET, name: "Arizona", is_default: false },
];
const TRIP_ID = "11111111-1111-4111-8111-111111111111";

// Dates are relative to TODAY, deliberately: the calendar opens on the current
// month, so a hard-coded trip drifts out of view and the walk starts skipping
// the screen it exists to cover. (It did — the check reported "no trip
// affordance" until this was fixed.) The trip starts TODAY, not in two days:
// on the last days of a month a +2 start put the whole trip in next month's
// grid and the walk failed on Oct 31 for a reason that wasn't the app.
// Anchored to New York's date, like the app (nyToday): a UTC date ran a day
// ahead every evening, so "the trip starts today" was tomorrow to the app.
const NY_TODAY = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(new Date());
const iso = (offsetDays) => {
  const d = new Date(NY_TODAY + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + offsetDays);
  return d.toISOString().slice(0, 10);
};
const TRIPS = [{
  id: TRIP_ID, destination: "Arizona", status: "planning",
  start_date: iso(0), end_date: iso(4),
  destination_closet_id: AZ_CLOSET, activity: "Casual",
  must_include_ids: [wardrobe[0].id], notes: "",
}];
// The first of LAST month, so there is always a planned day in a month the
// grid is not showing: the day view's ‹ › cross month ends (2026-10-04).
const PREV_MONTH_DAY = (() => {
  const d = new Date(); d.setUTCHours(12, 0, 0, 0); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() - 1);
  return d.toISOString().slice(0, 10);
})();
// Every worn look carries a top and a bottom beside the two accessories the
// walk's other steps address by index: Most worn ranks garments only (owner,
// 2026-10-04), so a look of two accessories would leave the strip empty.
const TOP = wardrobe.find(it => it.category === "Tops");
const BOTTOM = wardrobe.find(it => it.category === "Bottoms");
const LOOK_IDS = [wardrobe[0].id, wardrobe[5].id, TOP.id, BOTTOM.id];
const PLANS = [{
  date: iso(3), source: "trip", notes: "",
  items: LOOK_IDS,
  outfits: [{ id: "o1", label: "", occasion: "Casual", items: LOOK_IDS }],
  // Her arrangement, one piece mirrored with the builder's ⇋ Flip: the square
  // must draw it mirrored too (owner, 2026-11-02: "Match the flip in the
  // saved, favorites, and calendar thumbnail view").
  layout_data: LOOK_IDS.map((id, i) => ({ id, x: 5 + (i % 2) * 45, y: 5 + Math.floor(i / 2) * 45, w: 40, h: 40, z: 2 + i, ...(i === 0 ? { flip: true } : {}) })),
}, {
  // A Work day she built herself, with her arrangement saved: the square
  // must draw THAT arrangement, and the occasion filter must find it.
  date: PREV_MONTH_DAY, source: "manual", notes: "",
  items: LOOK_IDS, occasion: "Work", occasions: ["Work"], weather: "Mild", weathers: ["Mild"],
  outfits: [{ id: "o2", label: "", occasion: "Work", items: LOOK_IDS }],
  layout_data: [{ id: wardrobe[0].id, x: 8, y: 4, w: 54, h: 58, z: 2 }, { id: wardrobe[5].id, x: 44, y: 52, w: 44, h: 42, z: 5 }],
}];

const TABLE = {
  wardrobe_items: wardrobe,
  closets: CLOSETS,
  trips: TRIPS,
  trip_items: [{ trip_id: TRIP_ID, item_id: wardrobe[0].id, status: "suggested", outfit_ids: [] }],
  planned_outfits: PLANS,
  // Two saved looks, both worn, so Saved has something in EVERY scope:
  //
  //  · one made in Arizona — owner's report of 2026-09-02: it rendered as
  //    "These pieces are no longer in your closet." The walk asserts that
  //    message never appears and that the piece itself is on screen.
  //  · one made in NYC, so the NYC scope is not empty. A one-look fixture
  //    would narrow to nothing and the walk would be asserting on an empty
  //    list, which proves far less than it looks like it does.
  //
  // The Arizona one is worn more recently, so it sorts first and the walk's
  // "Edit" click lands on it.
  outfit_logs: [{
    // Worn nine days ago, in Casual and Work: Home's Most worn counts the
    // last 60 days only (2026-12-08), so a fixed date ages out of it, and the
    // Work day on the planner (the 1st of last month) can sit 61 days back.
    id: "log-az", date_worn: iso(-9), occasion: "Casual", occasions: ["Casual", "Work"], notes: "",
    garment_ids: [AZ_LOOK_ID, AZ_TOP_ID],
    layout_data: null,
  }, {
    id: "log-nyc", date_worn: "2026-08-01", occasion: "Work", notes: "",
    garment_ids: LOOK_IDS,
    layout_data: null,
  }],
  // The NYC look is hearted: Favorites is a ♥ chip on Saved → All since
  // 2026-10-01, and the walk taps it.
  look_edits: [], look_feedback: [], sets: [],
  favorites: [{ id: "fav-1", type: "outfit", reference_id: "log-nyc", created_at: "2026-08-02T00:00:00Z" }],
  user_settings: [], inspiration_images: [], shopping_collages: [], ai_errors: [],
};

const { server } = await serveDist(4322);

const browser = await chromium.launch({ executablePath: exe, args: ["--no-sandbox"] });
const context = await browser.newContext({ viewport: { width: 390, height: 844 } });

// Seed the session AND pin the active closet BEFORE any script runs.
//
// Pinning matters: the walk asserts that a look made from ARIZONA pieces still
// renders while standing in NYC. If the app boots into Arizona, that Arizona
// piece is "available" and the assertion can never fail — which is exactly how
// the first version of this check passed with the bug present. A test whose
// premise is unpinned proves nothing.
const YEAR_2099 = 4102444800;
await context.addInitScript(([authKey, closetKey, nyc, exp]) => {
  window.localStorage.setItem(authKey, JSON.stringify({
    access_token: "fixture-token", refresh_token: "fixture-refresh",
    token_type: "bearer", expires_in: 999999, expires_at: exp,
    user: { id: "00000000-0000-4000-8000-000000000000", email: "fixture@example.com", aud: "authenticated", role: "authenticated" },
  }));
  window.localStorage.setItem(closetKey, JSON.stringify(nyc));
  // A key, so the trip preview's Atelier pass runs (answered below by the
  // style_trip route); every other Anthropic call is still aborted.
  window.localStorage.setItem("atelier:api-key", "sk-ant-fixture");
}, ["atelier:auth", "atelier:active-closet:v1", NYC_CLOSET, YEAR_2099]);

const page = await context.newPage();
const errors = [];
page.on("pageerror", e => errors.push(e.message));
page.on("console", m => { if (m.type() === "error" && !/favicon|Failed to load resource/i.test(m.text())) errors.push("console: " + m.text()); });

// Answer the whole data layer from the fixtures. PostgREST-style: the table is
// the first path segment after /rest/v1/.
//
// THE MOCK MUST HONOUR THE QUERY FILTERS THE APP SENDS. A previous harness
// answered `trips?status=eq.active` with a PLANNING trip, which put the whole
// app into trip mode against a trip that was not active — every pool was then
// wrong and every measurement taken through it was meaningless. Returning "all
// rows for this table" is not a shortcut, it is a different app.
const CONTROL = new Set(["select", "order", "limit", "offset", "on_conflict", "columns"]);
function applyFilters(rows, url) {
  let out = rows;
  for (const [field, raw] of url.searchParams) {
    if (CONTROL.has(field)) continue;
    const [op, ...rest] = raw.split(".");
    const value = rest.join(".");
    out = out.filter(r => {
      const v = r?.[field];
      switch (op) {
        case "eq":  return String(v) === value;
        case "neq": return String(v) !== value;
        case "gte": return String(v) >= value;
        case "lte": return String(v) <= value;
        case "gt":  return String(v) > value;
        case "lt":  return String(v) < value;
        case "is":  return value === "null" ? (v == null) : String(v) === value;
        case "in":  return value.replace(/[()]/g, "").split(",").includes(String(v));
        default:    return true;              // unknown operator → don't filter
      }
    });
  }
  return out;
}

// Every REST read, in order — the planner steps assert WHAT the planner
// fetched, not only what it drew.
const restReads = [];
const restWrites = [];
await page.route("**/rest/v1/**", route => {
  const url = new URL(route.request().url());
  const table = url.pathname.split("/rest/v1/")[1]?.split("?")[0];
  const method = route.request().method();
  if (method === "GET") restReads.push(url.pathname.split("/rest/v1/")[1] + url.search);
  if (method !== "GET") {
    // A trip save must come back as a ROW: the sheet refuses to pin days under
    // a trip that did not save (2026-09-22), so an empty 201 here would read
    // as that failure, not as success.
    if (method === "POST" && table === "trips") {
      const body = JSON.parse(route.request().postData() || "{}");
      return route.fulfill({ status: 201, contentType: "application/json", body: JSON.stringify([{ id: "22222222-2222-4222-8222-222222222222", created_at: new Date().toISOString(), ...(Array.isArray(body) ? body[0] : body) }]) });
    }
    // A saved look and a favorite come back as ROWS, as PostgREST returns
    // them: the heart on a worn day saves the look, then hearts its id.
    if (method === "POST" && (table === "outfit_logs" || table === "favorites")) {
      const body = JSON.parse(route.request().postData() || "{}");
      const row = { id: `${table}-${restWrites.length + 1}`, created_at: new Date().toISOString(), ...(Array.isArray(body) ? body[0] : body) };
      restWrites.push({ table, row });
      return route.fulfill({ status: 201, contentType: "application/json", body: JSON.stringify([row]) });
    }
    // The shared wish list (migration 0040): the token the walk shares with.
    if (method === "POST" && table === "rpc/shared_wishlist") {
      const { share_token } = JSON.parse(route.request().postData() || "{}");
      const body = share_token === "walk-share-token-0123456789abcdef"
        ? { wishes: [{ text: "Cassia Nodo", brand: "Christian Louboutin", price: 895, image: "", url: "https://example.com/cassia", note: "Size 40", mustHave: true }] }
        : null;
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
    }
    if (method === "POST") restWrites.push({ table, row: JSON.parse(route.request().postData() || "null") });
    return route.fulfill({ status: 201, contentType: "application/json", body: "[]" });
  }
  const rows = applyFilters(TABLE[table] ?? [], url);
  return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(rows) });
});
await page.route("**/auth/v1/**", route =>
  route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ user: { id: "u", email: "fixture@example.com" } }) }));
await page.route("**/storage/v1/**", route => route.fulfill({ status: 200, body: "" }));
// Every photo is a real transparent cutout (registered AFTER the catch-all:
// Playwright tries the newest route first), served cacheable and CORS-open the
// way the bucket does since migration 0037 — so TrimmedImage's real path runs
// and a tile that never paints is a failure, not an invisible fallback.
const CUTOUT = cutoutPng();
await page.route("**/storage/v1/object/public/wardrobe-images/**", route =>
  route.fulfill({ status: 200, body: CUTOUT, headers: { "content-type": "image/png", "cache-control": "public, max-age=31536000", "access-control-allow-origin": "*" } }));
// The whole-trip stylist (planner/tripStylist.js) is answered from its own
// prompt: per day, the first top, bottom and shoe the day's lines allow —
// enough for the walk to see Atelier's looks replace the packer's draft. Every
// other Anthropic call is aborted, as the walk has always done.
const styleTripCalls = [];
await page.route("**/api.anthropic.com/**", route => {
  let body = null;
  try { body = JSON.parse(route.request().postData() || "null"); } catch { /* not JSON */ }
  if (body?.tools?.[0]?.name !== "style_trip") return route.abort();
  const prompt = String(body.messages?.[0]?.content?.[0]?.text ?? body.messages?.[0]?.content ?? "");
  const lines = prompt.split("\n").filter(l => /^P\d{3} \| /.test(l));
  const dayCount = (prompt.match(/^D\d+ /gm) || []).length;
  const pickFor = (tag, cats) => cats.map(cat => lines.find(l => l.includes(`| ${cat}`) && (!/\| only: /.test(l) || new RegExp(`only: [^|]*\\b${tag}\\b`).test(l))))
    .filter(Boolean).map(l => l.slice(0, 4));
  const days = Array.from({ length: dayCount }, (_, i) => ({
    day: i + 1, look: pickFor(`D${i + 1}`, ["Tops", "Bottoms", "Shoes"]), note: `Walk note for day ${i + 1}.`,
  }));
  const nameOf = sid => (lines.find(l => l.startsWith(sid)) || "").split(" | ")[2] || "";
  styleTripCalls.push({ dayCount, lines: lines.length, names: days.map(d => d.look.map(nameOf)) });
  return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({
    id: "msg_walk", type: "message", role: "assistant", model: body.model, stop_reason: "tool_use",
    content: [{ type: "tool_use", id: "tu_walk", name: "style_trip", input: { story: "Walk story: navy, cream and camel.", days } }],
    usage: { input_tokens: 1, output_tokens: 1 },
  }) });
});
await page.route("**/api.open-meteo.com/**", route =>
  route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ daily: { time: [], temperature_2m_max: [] } }) }));
// The trip sheet geocodes its destination before it forecasts; answer with one
// hit so the walk exercises the same path a typed city takes on her phone.
await page.route("**/geocoding-api.open-meteo.com/**", route =>
  route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ results: [{ name: "Paris", latitude: 48.85, longitude: 2.35, timezone: "Europe/Paris", country: "France" }] }) }));

let failed = 0;
const check = async (label, fn) => {
  const before = errors.length;
  try { await fn(); } catch (e) { errors.push(`${label}: ${e.message}`); }
  await page.waitForTimeout(600);
  const rootLen = await page.evaluate(() => document.getElementById("root")?.innerHTML?.length || 0).catch(() => 0);
  const fresh = errors.slice(before);
  const ok = fresh.length === 0 && rootLen > 200;
  if (!ok) {
    failed++;
    console.error(`  ✗ ${label} — #root ${rootLen} chars`);
    for (const e of fresh) console.error(`      ${e}`);
  } else {
    console.log(`  ✓ ${label}`);
  }
};

console.log("\n— screens behind the auth gate\n");

await check("boot (signed in, not the sign-in form)", async () => {
  await page.goto("http://localhost:4322/", { waitUntil: "domcontentloaded", timeout: 20000 });
  await page.waitForTimeout(2500);
  const signInVisible = await page.locator("text=Sign in").count();
  const brand = await page.locator("text=ATELIER").count();
  if (brand === 0) throw new Error("ATELIER header never rendered");
  if (signInVisible > 0 && brand === 0) throw new Error("still on the sign-in screen — session seeding failed");
});

// Click by dispatching on the element itself rather than by pointer: an
// overlay intercepting a tap is a layout question, and this test is only
// asking whether the screen RENDERS.
const clickText = async (selector, text) => {
  const hit = await page.evaluate(([sel, txt]) => {
    const el = [...document.querySelectorAll(sel)]
      .find(e => (e.textContent || "").trim().startsWith(txt));
    if (!el) return false;
    el.click();
    return true;
  }, [selector, text]);
  if (!hit) throw new Error(`no ${selector} matching "${text}"`);
};
const tab = (label) => () => clickText("nav button", label);

// ATELIER is home; the closet chip's NAME is the closet (owner, 2026-09-17).
const brandHome = () => page.evaluate(() => document.querySelector('button[aria-label="Go home"]')?.click());
await check("Home (the ATELIER brand)", brandHome);
// Most worn reads by room (owner, 2026-09-22): Work / Work Dinner / Casual /
// Dinner strips, swim, gym and lounge never ranked. The fixture's two worn
// looks are a Work day and a Casual day, so both rooms must be on screen.
// A trip she is ON that never started (owner, 2026-11-22: day 2 in Arizona,
// the trip still in planning, so what she brought was out of styling). The
// fixture trip is planning and starts today — exactly that case. Home says so,
// and the card opens the trip, where the line and Start trip sit together.
await check("Home → a trip underway but never started says so, and opens the trip", async () => {
  await page.waitForTimeout(400);
  const card = await page.evaluate(() => document.querySelector('button[aria-label="Start your trip"]')?.innerText || "");
  if (!/Arizona trip started today/.test(card)) throw new Error(`no "your trip started" card on Home (got "${card.slice(0, 80)}")`);
  await page.evaluate(() => document.querySelector('button[aria-label="Start your trip"]').click());
  await page.waitForTimeout(1200);
  const text = await page.evaluate(() => document.body.innerText);
  if (!/Start trip/.test(text)) throw new Error("the card did not open the trip screen");
  if (!/pieces you brought show up/.test(text)) throw new Error("the trip screen does not say why to start it");
  await page.evaluate(() => document.querySelector('button[aria-label="Go home"]')?.click());
  await page.waitForTimeout(400);
});
await check("Home → Most worn is split by room", async () => {
  await page.waitForTimeout(900);
  const text = await page.evaluate(() => document.querySelector('[aria-label="Most worn"]')?.innerText || "");
  if (!text) throw new Error("the Most worn section did not render");
  if (!/^WORK$/m.test(text) || !/^CASUAL$/m.test(text)) throw new Error("Most worn is not split into its rooms");
  if (/swim/i.test(text)) throw new Error("a swim piece ranks as most worn");
});
await check("Closet grid (the closet chip)", async () => {
  await page.evaluate(() => document.querySelector('button[aria-label="Go to closet"]')?.click());
});
// "All" is the whole closet (owner, 2026-11-22: "I can't view my whole
// Arizona closet under all"). It showed only the two landing shelves (two
// weeks of adds + uncategorized), so a closet with no recent adds read as
// empty. The fixture's rows carry no created_at — exactly her Arizona case.
await check("Closet → All shows every piece in the closet", async () => {
  await page.waitForTimeout(300);
  const { label, cards } = await page.evaluate(() => ({
    label: (document.body.innerText.match(/All pieces · (\d+)/i) || [])[1],
    cards: document.querySelectorAll('button[aria-label="Edit"]').length,
  }));
  if (!label) throw new Error('"All pieces · n" did not render under All');
  if (Number(label) === 0) throw new Error("All counts no pieces — the check proves nothing");
  if (cards < Number(label)) throw new Error(`All shows ${cards} cards for ${label} pieces`);
});
await check("Closet switcher opens from the chip's arrow", async () => {
  await page.evaluate(() => document.querySelector('button[aria-label="Switch closet"]')?.click());
  await page.waitForTimeout(300);
  const listed = await page.evaluate(() => document.querySelector('[role="listbox"]')?.textContent || "");
  if (!/NYC/.test(listed) || !/Arizona/.test(listed)) throw new Error("the closet menu did not list both closets");
  await page.evaluate(() => document.querySelector('button[aria-label="Switch closet"]')?.click());
});

// Select mode (owner, 2026-10-07: "is there a way to bulk edit quickly?"):
// the chip shows for any closet with a grid (it used to need a second
// closet), and the bar carries a Formality select with a "Select unfiled"
// shortcut so a shelf files in three taps. The fixture's pieces carry no
// formality, so the shortcut must count them.
await check("Closet → Select mode: the bar files a formality across the selection", async () => {
  // The landing view carries cards only for two weeks after an add (the
  // fixture's rows have no created_at), so a shelf is a category chip away —
  // the same first tap she makes.
  await clickText("button", "Tops");
  await page.waitForTimeout(300);
  await clickText("button", "Select");
  await page.waitForTimeout(300);
  const text = await page.evaluate(() => document.body.innerText);
  if (!/Select unfiled \(\d+\)/.test(text)) throw new Error('"Select unfiled (n)" did not render in the bar');
  if (!/Select all \(\d+\)/.test(text)) throw new Error('"Select all (n)" did not render in the bar');
  const hasSelect = await page.evaluate(() => !!document.querySelector('select[aria-label="Formality for the selected pieces"]'));
  if (!hasSelect) throw new Error("the Formality select did not render in the bar");
  await clickText("button", "Select unfiled");
  await page.waitForTimeout(200);
  const after = await page.evaluate(() => document.body.innerText);
  const m = after.match(/(\d+) selected/);
  if (!m || Number(m[1]) === 0) throw new Error("Select unfiled selected nothing");
  if (!/formality not filed/.test(after)) throw new Error("the select card does not say where a piece is filed");
  await clickText("button", "✕ Cancel select");
  await clickText("button", "All");
  await page.waitForTimeout(200);
});

// A screen opened from far down the closet opens at ITS top (owner,
// 2026-11-02: "every time I open an item in my closet … it starts at the
// bottom of the page"). No view reset scrollY, so Edit inherited the grid's
// offset and the browser clamped it to the bottom. Back still lands where she
// was in the grid (restoreScroll).
await check("Closet, scrolled deep → a piece's Edit opens at the top; Back returns to the spot", async () => {
  // The fixture closet is a few pieces; a short window gives it room to scroll.
  await page.setViewportSize({ width: 390, height: 360 });
  await page.waitForTimeout(200);
  try { await deepOpen(); } finally { await page.setViewportSize({ width: 390, height: 844 }); }
});
async function deepOpen() {
  // A shelf carries the cards (the landing view does not, for the fixture).
  await clickText("button", "Tops");
  await page.waitForTimeout(400);
  const deep = await page.evaluate(() => {
    window.scrollTo(0, document.documentElement.scrollHeight);
    return window.scrollY;
  });
  if (deep < 150) throw new Error(`the fixture closet is too short to scroll (scrollY ${deep}) — the check proves nothing`);
  const clicked = await page.evaluate(() => {
    const all = [...document.querySelectorAll('button[aria-label="Edit"]')];
    const b = all[all.length - 1];
    if (!b) return false;
    b.click();
    return true;
  });
  if (!clicked) throw new Error("no Edit button on the grid");
  await page.waitForTimeout(600);
  const y = await page.evaluate(() => window.scrollY);
  if (y > 2) throw new Error(`Edit opened at scrollY ${y}, not the top`);
  await clickText("button", "← Back");
  await page.waitForTimeout(900);
  const back = await page.evaluate(() => window.scrollY);
  if (Math.abs(back - deep) > 40) throw new Error(`Back landed at scrollY ${back}, not the grid spot ${deep}`);
  await clickText("button", "All");
  await page.waitForTimeout(200);
}

// A garment's Edit screen (owner, 2026-09-18): the stylist line is the ONE
// text field — no Notes box, no "≤200" instruction — and every "In Your
// Looks" row is a way out. The fixture's NYC look (log-nyc, 2026-08-01) is
// made of wardrobe[0], so that piece's screen must list the look, and the
// date must land on the Planner with August 2026 showing and August 1 open.
// The walk searches the grid by name first so the Edit tap lands on a piece
// the look is made of, not on whatever sorts first.
await check("Closet → a garment's Edit screen: one stylist-line field, no Notes box", async () => {
  await page.fill('input[placeholder^="Search name"]', wardrobe[0].name);
  await page.waitForTimeout(500);
  const clicked = await page.evaluate(() => {
    const b = document.querySelector('button[aria-label="Edit"]');
    if (!b) return false;
    b.click();
    return true;
  });
  if (!clicked) throw new Error("no Edit button on the filtered grid");
  await page.waitForTimeout(600);
  const text = await page.evaluate(() => document.body.innerText);
  if (!/Stylist line · what the AI reads/.test(text)) throw new Error("the stylist-line field did not render");
  if (/≤\s*200/.test(text)) throw new Error('the "≤200 chars" instruction is back on the label');
  if (/^Notes$/m.test(text)) throw new Error("the Notes box is back");
  if (!/In Your Looks/.test(text)) throw new Error("In Your Looks did not render for the piece the fixture's look is made of");
  // Each row draws the look as an outfit (LookTile: a composed collage of
  // every piece, this garment included) and the tile opens the day — owner,
  // 2026-10-04: "I want to click it and see the whole canvas".
  // The rows sit below the fold, and a tile draws only when it is near the screen.
  await page.locator('button[aria-label$="in the Planner"]').first().scrollIntoViewIfNeeded();
  await page.waitForFunction(() => [...document.querySelectorAll('button[aria-label$="in the Planner"]')].some(b => b.querySelector("img")), null, { timeout: 5000 }).catch(() => {});
  const tiles = await page.evaluate(() => [...document.querySelectorAll('button[aria-label$="in the Planner"]')]
    .filter(b => b.querySelector("img")).length);
  if (tiles === 0) throw new Error("no worn-look tile draws the outfit as a collage");
  // Duplicating is gone from the app (owner, 2026-11-22: "Remove the code to
  // duplicate entirely. I'll just ask you to do it manually").
  if (/I have this in both closets|Duplicate into/.test(text)) throw new Error("the Edit screen still offers a duplicate");
  if (await page.evaluate(() => !!document.querySelector('[aria-label^="Duplicate into"]'))) throw new Error("a duplicate button is still on screen");
});
// Remove.bg closed (owner screenshot, 2026-12-26: "API Sunset"). The cut runs
// in the page now: a store-style photo in, the button, a clear corner out.
await check("Edit → Remove Background cuts a store photo out, with no service behind it", async () => {
  const photo = await page.evaluate(() => {
    const c = document.createElement("canvas"); c.width = 300; c.height = 400;
    const g = c.getContext("2d");
    g.fillStyle = "#ececee"; g.fillRect(0, 0, 300, 400);
    g.fillStyle = "#b81f33"; g.fillRect(70, 60, 160, 280);
    return c.toDataURL("image/jpeg", 0.9).split(",")[1];
  });
  await page.setInputFiles('input[type="file"]', { name: "store.jpg", mimeType: "image/jpeg", buffer: Buffer.from(photo, "base64") });
  await page.waitForTimeout(300);
  await clickText("button", "Remove Background");
  await page.waitForFunction(() => /Background removed|original photo was kept/.test(document.body.innerText), null, { timeout: 8000 });
  const text = await page.evaluate(() => document.body.innerText);
  if (!/Background removed\. Tap Save Changes/.test(text)) throw new Error("the plain backdrop was not cut");
  const corner = await page.evaluate(async () => {
    const src = [...document.querySelectorAll("img")].map(i => i.src).find(s => s.startsWith("data:image/png"));
    if (!src) return null;
    const i = new Image(); i.src = src; await i.decode();
    const c = document.createElement("canvas"); c.width = i.width; c.height = i.height;
    const g = c.getContext("2d"); g.drawImage(i, 0, 0);
    return [g.getImageData(0, 0, 1, 1).data[3], g.getImageData(i.width >> 1, i.height >> 1, 1, 1).data[3]];
  });
  if (!corner || corner[0] !== 0 || corner[1] !== 255) throw new Error(`the preview is not a cutout (corner, middle alpha: ${corner})`);
});
await check("Edit → a worn date opens that day in the Planner", async () => {
  const clicked = await page.evaluate(() => {
    const b = [...document.querySelectorAll("button[aria-label]")]
      // The piece is also pinned to the fixture's future trip day, and that row
      // sorts first; the assertion is about the AUGUST wear.
      .find(el => /Aug 1 in the Planner$/.test(el.getAttribute("aria-label") || ""));
    if (!b) return false;
    b.click();
    return true;
  });
  if (!clicked) throw new Error("no row for the August 1 wear to open");
  await page.waitForTimeout(1500);
  const text = await page.evaluate(() => document.body.innerText);
  if (!/August 2026/.test(text)) throw new Error("the Planner did not open on the look's month");
  if (!/Saturday, August 1/.test(text)) throw new Error("the day modal did not open on the look's day");
  await page.evaluate(() => [...document.querySelectorAll("button")].find(b => b.textContent.trim() === "×")?.click());
  // The planner remembers the month she last looked at — by design, and now
  // that month is August. Walk it forward to the current month so the trip
  // step below (a trip pinned relative to today) finds its strip.
  const nowLabel = new Date().toLocaleDateString("en-US", { month: "long", year: "numeric" });
  for (let i = 0; i < 24; i++) {
    const label = await page.evaluate(() => document.body.innerText);
    if (label.includes(nowLabel)) break;
    await page.evaluate(() => [...document.querySelectorAll("button")].find(b => b.textContent.trim() === "›")?.click());
    await page.waitForTimeout(200);
  }
});

// Everything that is not a true setting lives on Home now (owner, 2026-09-17),
// and Style Profile is the screen that errored on open for a session because
// nothing walked it — a `const` read above its declaration passes every unit
// suite and esbuild alike. Each of these opens from its Home row and must
// render; the walk also proves the rows exist.
const homeTool = (label) => async () => {
  await brandHome();
  await page.waitForTimeout(400);
  await clickText("button", label);
};
await check("Home → Style Profile", async () => {
  await homeTool("✦ Style Profile")();
  // The learning card (2026-12-08): every signal Atelier reads, the quiet one
  // flagged. The fixture's worn record must reach it.
  await page.waitForTimeout(400);
  const card = page.locator("text=What Atelier Is Learning From");
  if (!(await card.count())) throw new Error("the learning card did not render");
  if (!(await page.locator("text=What you wore").count())) throw new Error("the learning card has no worn-record row");
});
await check("Home → Style Intelligence", homeTool("✦ Style Intelligence"));
await check("Home → Color Advisor", homeTool("✦ Color Advisor"));
await check("Home → Visual AI", homeTool("✦ Visual AI"));
// The ★ list, between trips (owner, 2026-12-07: "Where do I see / add to the
// list of things I want to bring to Arizona?"). Home's row opens it; "+ Add
// pieces" opens the phone pick sheet on the list itself ("It's not mobile
// friendly" — the first version sent her to the closet grid); a tapped piece
// lands on the list, and its ☆ takes it off.
await check("Home → To bring next time: add from the sheet, see it, take it off", async () => {
  await homeTool("★ To bring next time")();
  await page.waitForTimeout(400);
  let text = await page.evaluate(() => document.body.innerText);
  if (!/★ Arizona/.test(text)) throw new Error("the Arizona list did not render");
  if (process.env.WALK_SHOTS) await page.screenshot({ path: `${process.env.WALK_SHOTS}/bring-1-empty.png` });
  await clickText("button", "+ Add pieces");
  await page.waitForTimeout(400);
  text = await page.evaluate(() => document.body.innerText);
  if (!/TO BRING TO ARIZONA/.test(text)) throw new Error("the pick sheet did not open");
  const picked = await page.evaluate(() => { const c = document.querySelector('button[aria-pressed="false"]'); const name = c?.querySelector("div + div")?.textContent || ""; c?.click(); return name; });
  if (!picked) throw new Error("no piece to pick in the sheet");
  await page.waitForTimeout(300);
  if (process.env.WALK_SHOTS) await page.screenshot({ path: `${process.env.WALK_SHOTS}/bring-2-sheet.png` });
  await clickText("button", "Done · 1 starred");
  await page.waitForTimeout(400);
  text = await page.evaluate(() => document.body.innerText);
  if (process.env.WALK_SHOTS) await page.screenshot({ path: `${process.env.WALK_SHOTS}/bring-3-list.png` });
  if (!/1 piece/.test(text) || !text.includes(picked)) throw new Error(`the starred piece (${picked}) is not on the list`);
  await page.evaluate(() => document.querySelector('button[aria-label^="Take "][aria-label$="off the Arizona list"]')?.click());
  await page.waitForTimeout(300);
  text = await page.evaluate(() => document.body.innerText);
  if (!/Nothing starred yet/.test(text)) throw new Error("☆ did not take the piece off the list");
});
await check("Home → Wish List", homeTool("◇ Wish List"));
await check("Shopping → an entry she writes lands on her list", async () => {
  // The list she writes herself is the screen's centre (owner, 2026-09-17);
  // the add path is the one that must work on the phone.
  // Since 2026-11-22 the list is her wish list: + Add wish opens the sheet,
  // and a wish with nothing but its words is still a wish.
  await clickText("button", "+ Add wish");
  await page.waitForTimeout(300);
  await page.fill('input[aria-label="Wish name"]', "a burgundy suede loafer");
  await clickText("button", "Add to my wish list");
  await page.waitForTimeout(300);
  const text = await page.evaluate(() => document.body.innerText);
  if (!/a burgundy suede loafer/.test(text)) throw new Error("the entry did not render on the list");
  if (!/FROM YOUR CLOSET'S NUMBERS/.test(text)) throw new Error("the numbers card is missing");
});
await check("Shopping → the brand-finds editor opens", async () => {
  await clickText("button", "MY BRAND FINDS");
  await page.waitForTimeout(300);
  const text = await page.evaluate(() => document.body.innerText);
  if (!/Add brand find/.test(text)) throw new Error("the brand-finds editor did not open");
});
await check("Home → Brand Atlas", homeTool("✧ Brand Atlas"));
await check("Settings (plumbing only)", async () => {
  await page.evaluate(() => [...document.querySelectorAll("nav button")].pop()?.click());
  await page.waitForTimeout(500);
  const text = await page.evaluate(() => document.body.innerText);
  if (!/Anthropic API Key/.test(text)) throw new Error("Settings did not render its key card");
  if (/Remove\.bg/i.test(text)) throw new Error("Settings still asks for a Remove.bg key");
  if (/More Tools|Open Style Profile/.test(text)) throw new Error("Settings still carries the tools that moved to Home");
});
await check("Planner (calendar month grid)", tab("Planner"));
// Owner, 2026-10-04: "just the month I'm on and, if it doesn't cost too much,
// the month prior so I can toggle in the early weeks of the month." A visit
// reads the visible month's grid range and then warms the month before it
// as its own grid range — never anything wider (the whole history is a
// filter's question). The earliest month this walk ever shows is August
// 2026 (the Edit → worn-date step above), so a range holding the WHOLE of
// July 2026 can only have come from the warm-up; the whole-history read
// is checked from this tab's open, since Home reads the table whole for
// Today / Coming up.
const plannerOpenedAt = restReads.length;
await check("Planner (calendar month grid)", tab("Planner"));
await check("Planner → the month before the visible one is warmed after the grid, and nothing wider", async () => {
  await page.waitForTimeout(500);
  const wide = restReads.slice(plannerOpenedAt).find(u => u.startsWith("planned_outfits?") && !/date=gte\./.test(u));
  if (wide) throw new Error("the planner read the whole history on a visit: " + wide);
  const ranges = restReads.filter(u => u.startsWith("planned_outfits?") && /date=gte\./.test(u))
    .map(u => u.match(/date=gte\.(\d{4}-\d{2}-\d{2})&date=lte\.(\d{4}-\d{2}-\d{2})/)).filter(Boolean);
  const holdsJuly = ranges.some(m => m[1] <= "2026-07-01" && m[2] >= "2026-07-31");
  if (!holdsJuly) throw new Error("the month before the first visible month was not warmed; ranges read: " + ranges.map(m => m[1] + "…" + m[2]).join(" | "));
});
await check("Planner → day modal", async () => {
  // Any day cell — the modal is where saved looks resolve, which is the code
  // the pool vocabulary runs through.
  const opened = await page.evaluate(() => {
    const cell = [...document.querySelectorAll("button")]
      .find(b => /^\d{1,2}$/.test((b.textContent || "").trim()));
    if (!cell) return false;
    cell.click(); return true;
  });
  if (!opened) throw new Error("no day cell found on the month grid");
});
const monthLabelOf = (isoDay) => new Date(isoDay + "T12:00:00Z").toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
const closeSheet = () => page.evaluate(() => [...document.querySelectorAll("button")].find(b => b.textContent.trim() === "×")?.click());
const setFilter = async (label, value) => {
  await page.evaluate(([l, v]) => {
    const sel = document.querySelector(`select[aria-label="${l}"]`);
    sel.value = v;
    sel.dispatchEvent(new Event("change", { bubbles: true }));
  }, [label, value]);
  await page.waitForTimeout(150);
};
// Owner, 2026-10-04: "keep the format I have saved in the builder on the
// individual calendar squares … that shows the outfit as an outfit." A planned
// square draws the composed look — every piece, positioned — from thumbs.
await check("Planner → a planned square draws the look as composed, not as a grid of tiles", async () => {
  await closeSheet();
  await page.waitForTimeout(200);
  // iso(3) can fall in next month at a month's end; the grid shows that month then.
  if (!(await page.evaluate(() => document.body.innerText)).includes(monthLabelOf(iso(3)))) {
    await page.evaluate(() => document.querySelector('button[aria-label="Next month"]')?.click());
    await page.waitForTimeout(300);
  }
  await page.waitForTimeout(400);
  const r = await page.evaluate((day) => {
    const cell = document.querySelector(`button[aria-label^="${day},"]`);
    if (!cell) return { err: `no planned square for ${day}` };
    const imgs = [...cell.querySelectorAll("img")];
    return {
      imgs: imgs.length,
      positioned: imgs.filter(i => getComputedStyle(i.parentElement).position === "absolute").length,
      mirrored: [...cell.querySelectorAll("img, canvas")].filter(el => /^matrix\(-1, 0, 0, 1/.test(getComputedStyle(el).transform)).length,
    };
  }, iso(3));
  if (r.err) throw new Error(r.err);
  if (r.imgs !== LOOK_IDS.length) throw new Error(`the square shows ${r.imgs} pieces of a ${LOOK_IDS.length}-piece look`);
  if (r.positioned !== LOOK_IDS.length) throw new Error("the square's pieces are not composed (not positioned)");
  if (r.mirrored !== 1) throw new Error(`the piece she flipped is not drawn flipped on the square (${r.mirrored} mirrored)`);
});
// "Would it be too much to filter by occasion and/or weather?" — a day outside
// the pick fades, the line under the filters counts the days inside it, this
// month and in all, and Clear brings the month back.
await check("Planner → the occasion filter fades the days outside it and counts the ones inside", async () => {
  await setFilter("Filter by occasion", "Work");
  // A filter is the one thing that loads the whole history; give it a beat.
  await page.waitForTimeout(600);
  const faded = await page.evaluate((day) => getComputedStyle(document.querySelector(`button[aria-label^="${day},"]`)).opacity, iso(3));
  if (Number(faded) > 0.3) throw new Error(`a Casual day did not fade under the Work filter (opacity ${faded})`);
  const text = await page.evaluate(() => document.body.innerText);
  if (!/No Work looks? this month/.test(text) && !/1 Work look this month/.test(text)) throw new Error("the filter line does not count this month's matches");
  if (!/in all/.test(text)) throw new Error("the filter line does not say how many looks match across every month");
  await setFilter("Filter by occasion", "Casual");
  const back = await page.evaluate((day) => getComputedStyle(document.querySelector(`button[aria-label^="${day},"]`)).opacity, iso(3));
  if (Number(back) < 0.9) throw new Error("the Casual day is still faded under the Casual filter");
  await page.evaluate(() => [...document.querySelectorAll("button")].find(b => b.textContent.trim() === "Clear")?.click());
  await page.waitForTimeout(100);
  if (/looks? this month/.test(await page.evaluate(() => document.body.innerText))) throw new Error("Clear did not clear the filter");
});
// "Can you update that to be more seamless between months?" — ‹ in the day
// view steps to the previous planned day even when it sits in last month,
// fetching that month on the way, and the grid follows.
await check("Planner → ‹ in the day view crosses into the previous month, and its worn look takes a heart", async () => {
  await page.evaluate((day) => document.querySelector(`button[aria-label^="${day},"]`)?.click(), iso(3));
  await page.waitForTimeout(300);
  const prev = await page.evaluate(() => { const b = document.querySelector('button[aria-label="Previous outfit"]'); if (!b || b.disabled) return false; b.click(); return true; });
  if (!prev) throw new Error("‹ is not offered although a planned day exists in the previous month");
  // The previous month was warmed after the grid painted, so this is a
  // store walk, not a fetch; the wait covers the grid's flip.
  await page.waitForTimeout(400);
  const text = await page.evaluate(() => document.body.innerText);
  if (!text.includes(monthLabelOf(PREV_MONTH_DAY))) throw new Error("the grid did not follow the day view into the previous month");
  if (!/WORN/.test(text)) throw new Error("the previous month's day did not open as a worn day");
  // A worn look takes a heart from the day itself (owner, 2026-10-25: "I
  // can't heart outfits from planner outfits I already wore"): it saves as a
  // look with its date and pieces, then the heart lands on that look's id.
  const before = restWrites.length;
  await page.waitForTimeout(600); // the sheet's saved looks load with it
  const loved = await page.evaluate(() => { const b = document.querySelector('button[aria-label="Love this look"]'); if (!b) return false; b.click(); return true; });
  if (!loved) throw new Error("a worn day offers no heart");
  await page.waitForTimeout(600);
  const writes = restWrites.slice(before);
  const log = writes.find(w => w.table === "outfit_logs")?.row;
  if (!log || log.date_worn !== PREV_MONTH_DAY || (log.garment_ids || []).length !== LOOK_IDS.length) throw new Error("the heart did not save the worn look with its date and pieces");
  const fav = writes.find(w => w.table === "favorites")?.row;
  if (!fav || fav.reference_id !== log.id) throw new Error("the heart did not land on the saved look");
  const label = await page.evaluate(() => document.querySelector('button[aria-label="Remove from favorites"]')?.innerText || "");
  if (!/Loved/.test(label)) throw new Error("the day's heart did not fill");
  await closeSheet();
  // Back to the current month: the trip steps below find their strip there.
  const nowLabel = new Date().toLocaleDateString("en-US", { month: "long", year: "numeric" });
  for (let i = 0; i < 3; i++) {
    if ((await page.evaluate(() => document.body.innerText)).includes(nowLabel)) break;
    await page.evaluate(() => document.querySelector('button[aria-label="Next month"]')?.click());
    await page.waitForTimeout(200);
  }
});
await check("Saved", tab("Saved"));

// ── The scope chip, from NYC ─────────────────────────────────────────────────
// Owner, home in NYC the day after an Arizona trip: "I am in my NY closet and
// seeing many Arizona outfits." Saved → All now starts narrowed when something
// would be hidden — and the whole risk of that default is the mistake this app
// has already made once, where filtered-out looks read as LOST. So the walk
// asserts the narrowing is LOUD: both counts on screen, and a sentence saying
// how many are hidden. A silent narrowing must fail here.
// A piece is "on screen" as its name in the text OR as its photo (the img's
// alt is the name) — the fixture carries real photos now, and a look card
// draws the collage rather than printing its pieces.
const pieceOnScreen = (name) => page.evaluate((n) =>
  document.body.innerText.includes(n) || !![...document.querySelectorAll("img")].find(i => i.alt === n), name);
await check("Saved: standing in NYC, the list narrows itself and says so", async () => {
  const text = await page.evaluate(() => document.body.innerText);
  if (!/All looks \(2\)/.test(text) || !/Wearable now \(1\)/.test(text)) {
    throw new Error("the scope chips are missing their counts — she cannot see what was hidden");
  }
  if (!/1 look is hidden/.test(text)) {
    throw new Error("the list narrowed itself without saying so — this is how looks read as lost");
  }
  if (await pieceOnScreen(AZ_LOOK_PIECE)) {
    throw new Error("the Arizona look is still listed — the default did not narrow");
  }
});

// Her exact report, from NYC, 2026-09-02: "atelier is pulling in saved outfits
// from Arizona and marking them as nonexistent."
//
// Asserts the PIECE IS THERE, not that some message is absent — an earlier
// version checked for the old wording, which that same commit had already
// changed, so it could never fail. Assert on what the user sees, never on a
// string you control.
//
// It now taps "All looks" first, because that is where the whole list lives.
// That is NOT a loosening of the check: the thing it has always protected is
// that a look never renders as "my pieces are gone", and it still fails if the
// Arizona piece cannot be reached, if the tap does not stick, or if the look
// comes back without its pieces.
await check("Saved: All looks brings the Arizona look back, with its pieces", async () => {
  await clickText("button", "All looks");
  await page.waitForTimeout(700);
  const text = await page.evaluate(() => document.body.innerText);
  if (!(await pieceOnScreen(AZ_LOOK_PIECE))) {
    throw new Error(`the Arizona piece "${AZ_LOOK_PIECE}" is missing from the saved look`);
  }
  if (/no longer in your closet|deleted from your wardrobe/.test(text)) {
    throw new Error("a saved look reports its pieces as gone while they exist");
  }
  if (/looks? (is|are) hidden/.test(text)) {
    throw new Error('"All looks" still claims to be hiding something — the tap did not stick');
  }
});

// Favorites folded into All (2026-10-01): the ♥ chip narrows the list to the
// hearted looks, and the card keeps its action row — Edit included — which is
// the whole reason the tab went away ("Why can't I edit favorites?").
await check("Saved → ♥ Favorites chip narrows to the hearted look, with Edit on it", async () => {
  await clickText("button", "♥ Favorites");
  await page.waitForTimeout(500);
  const text = await page.evaluate(() => document.body.innerText);
  if (!/Work/.test(text)) throw new Error("the hearted NYC look is not listed under ♥ Favorites");
  if (await pieceOnScreen(AZ_LOOK_PIECE)) throw new Error("an unhearted look survived the ♥ Favorites chip");
  if (!/\bEdit\b/.test(text)) throw new Error("a favorite has no Edit — the fold lost the action row");
  // Five buttons read "All…" on this screen (the Saved tab, the "All looks"
  // scope chip, and the first chip of the status, occasion and weather rows);
  // the status row's "All" is the chip right before "♥ Favorites".
  const restored = await page.evaluate(() => {
    const fav = [...document.querySelectorAll("button")].find(b => (b.textContent || "").trim() === "♥ Favorites");
    const el = fav?.previousElementSibling;
    if (!el || (el.textContent || "").trim() !== "All") return false;
    el.click(); return true;
  });
  if (!restored) throw new Error("no status chip reading All");
  await page.waitForTimeout(400);
  if (!(await pieceOnScreen(AZ_LOOK_PIECE))) throw new Error("tapping All did not bring the list back");
});

// ── The builder, opened from Saved ───────────────────────────────────────────
// Her report of 2026-09-07: tapping Edit on a saved outfit opened a builder
// with a blank canvas and a picker offering nothing. The cause was a prop
// renamed at the call site and not in the component (#217), so the pool
// arrived as `undefined` — no crash, no failing suite, five days live.
//
// Two checks, because the two halves fail independently: the look must LAND in
// its slots, and the pool must OFFER the wardrobe (including the look's own
// out-of-closet piece, which is the widening App.jsx documents).
await check("Saved → Edit opens the builder ON the look, not on a blank canvas", async () => {
  await clickText("button", "Edit");
  await page.waitForTimeout(1400);
  const state = await page.evaluate(() => ({
    mounted: /BUILD A LOOK/.test(document.body.innerText),
    filledChip: [...document.querySelectorAll("button")]
      .map(b => (b.textContent || "").trim())
      .find(t => /(\u2713|\u00d7\d+)$/.test(t)) || "",
    onCanvas: document.querySelectorAll("[data-resize]").length,
  }));
  if (!state.mounted) throw new Error("Edit did not open the builder");
  if (!state.filledChip) throw new Error("every slot chip reads empty — the look's pieces never resolved in the builder's pool");
  if (state.onCanvas < 1) throw new Error("the canvas holds no pieces — the look opened blank");
});

// Her report of 2026-10-02: "There are 2 shoes selected here but I can't see
// the second pair." The pumps had been sent ↓ Back past every other piece,
// which gives them a negative z-index; a positioned parent that is not a
// stacking context paints a negative child BENEATH its own background, so
// the pumps counted on the chip and painted under the white canvas. This
// step pushes a piece behind everything and reads the real paint order:
// elementsFromPoint lists top→bottom, and the piece must come before the
// canvas, never after it.
await check("Builder → a piece sent behind every other piece still paints on the canvas", async () => {
  const target = await page.evaluate(() => {
    const handle = document.querySelector("[data-resize]");
    const box = handle?.parentElement;
    if (!box) return null;
    window.__atelierBox = box;
    const r = box.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  });
  if (!target) throw new Error("no piece on the canvas to select");
  // A pointerdown on the piece selects it and opens the Front/Back toolbar.
  await page.mouse.click(target.x, target.y);
  await page.waitForTimeout(300);
  let z = 0;
  for (let i = 0; i < 8 && z >= 0; i++) {
    await clickText("button", "↓ Back");
    await page.waitForTimeout(150);
    z = await page.evaluate(() => {
      const active = [...document.querySelectorAll("[data-resize]")].map(h => h.parentElement)
        .find(b => getComputedStyle(b).outlineStyle === "dashed");
      return active ? Number(getComputedStyle(active).zIndex) : NaN;
    });
    if (Number.isNaN(z)) throw new Error("the tap did not select a piece — no dashed outline on the canvas");
  }
  if (z >= 0) throw new Error(`↓ Back never produced a negative z-index (ended at ${z})`);
  const order = await page.evaluate(() => {
    const active = [...document.querySelectorAll("[data-resize]")].map(h => h.parentElement)
      .find(b => getComputedStyle(b).outlineStyle === "dashed");
    const canvas = active.parentElement;
    const r = active.getBoundingClientRect();
    const stack = document.elementsFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    const pieceAt = stack.findIndex(el => el === active || active.contains(el));
    const canvasAt = stack.indexOf(canvas);
    return { pieceAt, canvasAt, isolation: getComputedStyle(canvas).isolation };
  });
  if (order.pieceAt === -1) throw new Error("the piece is not under its own centre at all");
  if (order.canvasAt !== -1 && order.pieceAt > order.canvasAt) {
    throw new Error(`the piece paints BENEATH the canvas background (piece #${order.pieceAt}, canvas #${order.canvasAt}, isolation=${order.isolation}) — a negative z-index needs the canvas to be a stacking context`);
  }
});

// Owner, 2026-11-02: "add a 'flip image' in builder … like a mirror image."
// The piece selected above flips on ⇋ Flip and flips back on a second tap;
// only its picture mirrors, never its box.
await check("Builder → ⇋ Flip mirrors the selected piece and a second tap restores it", async () => {
  const read = () => page.evaluate(() => {
    const active = [...document.querySelectorAll("[data-resize]")].map(h => h.parentElement)
      .find(b => getComputedStyle(b).outlineStyle === "dashed");
    const img = active?.querySelector("img, canvas");
    const r = active?.getBoundingClientRect();
    return active ? { t: img ? getComputedStyle(img).transform : "no-img", box: `${Math.round(r.left)},${Math.round(r.width)}` } : null;
  });
  const before = await read();
  if (!before) throw new Error("no selected piece to flip");
  await clickText("button", "⇋ Flip");
  await page.waitForTimeout(200);
  const flipped = await read();
  if (flipped.t === "no-img") throw new Error("the selected piece has no picture to flip");
  if (!/^matrix\(-1, 0, 0, 1/.test(flipped.t)) throw new Error(`Flip did not mirror the picture (transform ${flipped.t})`);
  if (flipped.box !== before.box) throw new Error("Flip moved or resized the piece's box");
  await clickText("button", "⇋ Flip");
  await page.waitForTimeout(200);
  const back = await read();
  if (back.t !== before.t) throw new Error(`a second Flip did not restore the picture (transform ${back.t})`);
});

await check("Saved → the builder's picker offers the wardrobe, the look's own piece included", async () => {
  // The look fills two slots (the camisole's and its top's); open each filled
  // chip in turn until the picker for the camisole's slot is on screen.
  const filled = await page.evaluate(() =>
    [...document.querySelectorAll("button")].filter(b => /(\u2713|\u00d7\d+)$/.test((b.textContent || "").trim())).length);
  if (!filled) throw new Error("no filled slot chip to open the picker with");
  let text = "";
  for (let i = 0; i < filled; i++) {
    await page.evaluate((idx) => {
      const chips = [...document.querySelectorAll("button")].filter(b => /(\u2713|\u00d7\d+)$/.test((b.textContent || "").trim()));
      chips[idx]?.click();
    }, i);
    await page.waitForTimeout(700);
    text = await page.evaluate(() => document.body.innerText);
    if (/No items in this category/.test(text)) {
      throw new Error("the picker is empty — the builder was handed no pool");
    }
    if (text.toLowerCase().includes(AZ_LOOK_PIECE.toLowerCase())) return;
  }
  throw new Error(`"${AZ_LOOK_PIECE}" is missing from its own look's picker — the pool was not widened by the look's ids`);
});

// Owner, 2026-10-04: "when I add a new item to the builder canvas, please put
// it on top as I have to move things around to find it." The picker is still
// open from the step above: pick a piece that is not on the canvas and read
// the canvas back — the new piece must carry the highest z of every piece on
// it and be the active (dashed) one, so the Front/Back row is already hers.
await check("Builder → a newly picked piece lands on top and is the active piece", async () => {
  const before = await page.evaluate(() => document.querySelectorAll("[data-resize]").length);
  const picked = await page.evaluate(() => {
    const sheet = [...document.querySelectorAll("div")].find(d => d.style.height === "68vh");
    const card = sheet && [...sheet.querySelectorAll("button")]
      .find(b => b.querySelector("img") && getComputedStyle(b).backgroundColor === "rgb(255, 255, 255)");
    if (!card) return false;
    card.click(); return true;
  });
  if (!picked) throw new Error("no unpicked piece in the open picker to add");
  await page.waitForTimeout(500);
  const state = await page.evaluate(() => {
    const boxes = [...document.querySelectorAll("[data-resize]")].map(h => h.parentElement);
    const zs = boxes.map(b => Number(getComputedStyle(b).zIndex));
    const active = boxes.find(b => getComputedStyle(b).outlineStyle === "dashed");
    return { count: boxes.length, max: Math.max(...zs), activeZ: active ? Number(getComputedStyle(active).zIndex) : NaN, ties: zs.filter(z => z === Math.max(...zs)).length };
  });
  if (state.count !== before + 1) throw new Error(`the pick did not add a piece to the canvas (${before} → ${state.count})`);
  if (Number.isNaN(state.activeZ)) throw new Error("the new piece is not the active piece — no dashed outline");
  if (state.activeZ !== state.max || state.ties !== 1) throw new Error(`the new piece is not alone on top (z ${state.activeZ}, top ${state.max}, ${state.ties} at the top)`);
});

// Owner, 2026-12-24: "I went to add a set in my Arizona closet and only one
// piece of the set appeared in builder mode."
await check("Builder → tapping a set puts every piece of it on the canvas, top above pant", async () => {
  const boxes = () => page.evaluate(() => [...document.querySelectorAll("[data-resize]")].map(h => {
    const b = h.parentElement;
    return { key: `${b.style.left}|${b.style.top}`, top: parseFloat(b.style.top) };
  }));
  const before = (await boxes()).length;
  const tapped = await page.evaluate(async () => {
    const sheet = [...document.querySelectorAll("div")].find(d => d.style.height === "68vh");
    [...sheet.querySelectorAll("button")].find(b => /^SET/.test(b.textContent.trim()))?.click();
    await new Promise(r => setTimeout(r, 400));
    const card = [...sheet.querySelectorAll("button")].find(b => /2 pcs/.test(b.textContent) && /Day Sets/.test(b.textContent));
    card?.click();
    return !!card;
  });
  if (!tapped) throw new Error("the SET picker does not offer the two-row set");
  await page.waitForTimeout(700);
  const after = await boxes();
  if (after.length !== before + 2) throw new Error(`the set added ${after.length - before} of its 2 pieces`);
  const [top, pant] = after.filter(b => b.top === 12 || b.top === 42).slice(-2);
  if (!top || !pant || top.top >= pant.top) throw new Error(`the set's halves are not laid out top above pant (${JSON.stringify(after)})`);
  // Close the picker, then leave the builder so the remaining screens start
  // from the Saved list.
  await page.evaluate(() => {
    [...document.querySelectorAll("button")]
      .filter(b => /^\u2190\s*Back$/.test((b.textContent || "").trim()))
      .pop()?.click();
  });
});

// The other half of the scope decision, and the one that is easy to get wrong.
// History is a RECORD of what she wore. 16 of the 19 looks the NYC scope drops
// from her real data are New York outfits worn in New York last July that hold
// one piece she has since moved to Arizona — hiding those would be rewriting
// her history to match her closet. So History offers the chip and never
// applies it on its own.
await check("Saved → History shows a worn Arizona look by default", async () => {
  await clickText("button", "History");
  await page.waitForTimeout(900);
  const text = await page.evaluate(() => document.body.innerText);
  if (!(await pieceOnScreen(AZ_LOOK_PIECE))) {
    throw new Error("History hid a worn look — a record must not narrow itself to the current closet");
  }
  if (/looks? (is|are) hidden/.test(text)) {
    throw new Error("History narrowed itself; it must start on All looks");
  }
  if (!/Wearable now \(/.test(text)) {
    throw new Error("History never offers the scope chip — the fix stopped at one surface again");
  }
});

await check("Saved → Inspo tab (folded in from the nav, 2026-09-17)", async () => {
  await clickText("nav button", "Saved");
  await page.waitForTimeout(400);
  await clickText("button", "Inspo");
  await page.waitForTimeout(500);
  const nav = await page.evaluate(() => [...document.querySelectorAll("nav button")].map(b => b.textContent.trim()));
  if (nav.includes("Inspo")) throw new Error("the Inspo nav chip is still there");
  const text = await page.evaluate(() => document.body.innerText);
  if (!/inspiration|Upload|Inspo/i.test(text)) throw new Error("the Inspo tab did not render");
});
await check("Style Me", tab("Style Me"));
// The request box reads back which piece it resolved to (2026-09-24: two
// Theory dresses, "it keeps showing the wrong one"). A named piece must
// surface as "Building around …" from the same reader the sampler uses.
await check("Style Me → 'Anything specific?' reads back the piece she named", async () => {
  const input = 'input[placeholder^="Anything specific"]';
  if (!(await page.$(input))) throw new Error("the Style Me request box is not on screen");
  // A name shared by two NYC pieces would read back as chips, not an anchor
  // — pick one that is unique in the closet she is standing in.
  const nyc = wardrobe.filter(it => it.closet_id === NYC_CLOSET);
  const unique = nyc.find(it => nyc.filter(o => o.name === it.name).length === 1);
  if (!unique) throw new Error("no uniquely named NYC fixture piece");
  await page.fill(input, `include my "${unique.name}"`);
  await page.waitForTimeout(300);
  const text = await page.evaluate(() => document.body.innerText);
  if (!/Building around/.test(text)) throw new Error("the panel did not read the named piece back");
  await page.fill(input, "");
});
// Opening a trip is what dereferences `available` down the planner chain. The
// walk missed it once and a prop rename shipped an `undefined` straight
// through the planner's props — build green, twelve unit suites green, caught
// by nothing. The check REFUSES TO PASS VACUOUSLY: if it cannot find the trip to
// open, that is a failure of the itinerary and it says so, rather than
// quietly clicking nothing and reporting a tick.
await check("back to Planner", tab("Planner"));

// The trip PLANNER is the "✦ Plan a trip" sheet, not the trip detail below —
// and until 2026-09-22 nothing walked it. Owner: "My trip planner stopped
// working!" A Preview that throws, or a sheet that never mounts, leaves no
// trace anywhere (no REST write, no ai_errors row), so this walk is the only
// check that can see it. It refuses to pass vacuously: the day cards must
// render with an "ITEMS TO PACK" header, and any previewError is a failure.
await check("Planner → Plan a trip sheet opens", async () => {
  await clickText("button", "✦ Plan a trip");
  await page.waitForTimeout(500);
  const text = await page.evaluate(() => document.body.innerText);
  if (!/PLAN A TRIP/.test(text)) throw new Error("the Plan a trip sheet did not open");
});
// Owner, 2026-11-02: "It's making me scroll left and right instead of up and
// down when choosing pieces I know I want to bring, and all the filters are
// gone." The Bringing-for-sure picker must scroll one way — down — with its
// filters on screen, at phone width.
await check("Plan a trip → + Pick pieces scrolls down only, with its filters showing", async () => {
  await clickText("button", "+ Pick pieces");
  await page.waitForTimeout(600);
  const m = await page.evaluate(() => {
    const head = [...document.querySelectorAll("div")].find(d => d.textContent.trim() === "BRINGING FOR SURE" && d.children.length === 0);
    let sheet = head; while (sheet && getComputedStyle(sheet).overflowY !== "auto") sheet = sheet.parentElement;
    if (!sheet) return null;
    const chips = [...sheet.querySelectorAll("button")].filter(b => /^(All|Tops|Shoes|Dresses|Bottoms)$/.test(b.textContent.trim()));
    const vw = window.innerWidth;
    return {
      sheetW: sheet.clientWidth, sheetScrollW: sheet.scrollWidth, docScrollW: document.documentElement.scrollWidth, vw,
      chips: chips.length, chipsOnScreen: chips.filter(b => { const r = b.getBoundingClientRect(); return r.right <= vw && r.left >= 0 && r.width > 0; }).length,
      search: !!sheet.querySelector('input[placeholder^="Search"]'),
    };
  });
  if (!m) throw new Error("the Bringing-for-sure sheet did not open");
  if (m.sheetScrollW > m.sheetW + 1) throw new Error(`the picker scrolls sideways (content ${m.sheetScrollW}px in a ${m.sheetW}px sheet)`);
  if (m.docScrollW > m.vw + 1) throw new Error(`the page scrolls sideways (${m.docScrollW}px on a ${m.vw}px screen)`);
  if (!m.search) throw new Error("the picker lost its search");
  if (m.chips < 2 || m.chipsOnScreen < m.chips) throw new Error(`the category filters are missing or off screen (${m.chipsOnScreen}/${m.chips} visible)`);
  // Scrolled to the bottom of the grid, search and filters are still there.
  const stuck = await page.evaluate(() => {
    const input = document.querySelector('input[placeholder="Search your closet…"]');
    let sheet = input; while (sheet && getComputedStyle(sheet).overflowY !== "auto") sheet = sheet.parentElement;
    sheet.scrollTop = sheet.scrollHeight;
    const s = sheet.getBoundingClientRect(), r = input.getBoundingClientRect();
    return { scrolled: sheet.scrollTop, inside: r.top >= s.top - 1 && r.bottom <= s.bottom };
  });
  if (stuck.scrolled > 0 && !stuck.inside) throw new Error("search and filters scrolled away with the grid");
  await clickText("button", "Done");
  await page.waitForTimeout(300);
});
// Owner, 2026-11-22: "when I add them, I don't want the list to scroll up to
// the top." A tap re-sorted the grid (pinned first), so the card she picked
// jumped to the top and her place moved. Scrolled down, a tapped card must
// stay where it was, and so must the grid.
await check("Plan a trip → a pick deep in the grid stays where she tapped it", async () => {
  await clickText("button", "+ Pick pieces");
  await page.waitForTimeout(600);
  const before = await page.evaluate(() => {
    const input = document.querySelector('input[placeholder="Search your closet…"]');
    let sheet = input; while (sheet && getComputedStyle(sheet).overflowY !== "auto") sheet = sheet.parentElement;
    const cards = [...sheet.querySelectorAll("button[aria-pressed]")];
    const target = cards.filter(c => c.getAttribute("aria-pressed") === "false").pop();
    if (!target) return null;
    target.scrollIntoView({ block: "center" });
    target.dataset.walk = "picked";
    return { n: cards.length, idx: cards.indexOf(target), top: target.getBoundingClientRect().top, scroll: sheet.scrollTop };
  });
  if (!before) throw new Error("no unpicked card in the sheet");
  if (before.idx < 1) throw new Error("the fixture grid is too short to prove anything");
  await page.evaluate(() => document.querySelector('[data-walk="picked"]').click());
  await page.waitForTimeout(400);
  const after = await page.evaluate(() => {
    const t = document.querySelector('[data-walk="picked"]');
    const input = document.querySelector('input[placeholder="Search your closet…"]');
    let sheet = input; while (sheet && getComputedStyle(sheet).overflowY !== "auto") sheet = sheet.parentElement;
    const cards = [...sheet.querySelectorAll("button[aria-pressed]")];
    return t && { idx: cards.indexOf(t), on: t.getAttribute("aria-pressed"), top: t.getBoundingClientRect().top, scroll: sheet.scrollTop };
  });
  if (!after || after.on !== "true") throw new Error("the tap did not pick the piece");
  if (after.idx !== before.idx) throw new Error(`the picked card moved from slot ${before.idx} to ${after.idx}`);
  if (Math.abs(after.top - before.top) > 2) throw new Error(`the grid shifted ${Math.round(after.top - before.top)}px on a tap`);
  await page.evaluate(() => document.querySelector('[data-walk="picked"]').click());   // un-pick: leave the fixture as it was
  await clickText("button", "Done");
  await page.waitForTimeout(300);
});
await check("Plan a trip → Preview looks builds every day", async () => {
  await page.fill('input[placeholder^="e.g. Disneyland"]', "Paris");
  await page.waitForTimeout(600);
  await clickText("button", "Preview looks");
  // With a key, Preview asks for the destination brief first; the walk aborts
  // that call and the client's retry backoff runs before the draft builds.
  let text = "";
  for (let i = 0; i < 60; i++) {
    await page.waitForTimeout(500);
    text = await page.evaluate(() => document.body.innerText);
    if (/ITEMS TO PACK|Couldn't build the preview|No outfits could be built/.test(text)) break;
  }
  const err = text.match(/(Couldn't build the preview[^\n]*|No outfits could be built[^\n]*)/);
  if (err) throw new Error(`the preview reported an error: ${err[1]}`);
  if (!/ITEMS TO PACK/.test(text)) throw new Error("no day cards rendered after Preview looks");
  // The first and last day default to Travel Day (owner, 2026-09-22); the
  // days between to Casual. Read off the day cards' occasion selects.
  const occ = await page.evaluate(() => [...document.querySelectorAll("select")]
    .filter(s => [...s.options].some(o => o.text === "Travel Day") && !s.closest("label"))
    .map(s => s.value));
  if (occ.length < 3) throw new Error(`expected a look per day with an occasion select, found ${occ.length}`);
  if (occ[0] !== "Travel Day" || occ[occ.length - 1] !== "Travel Day") throw new Error(`the first and last day did not default to Travel Day (${occ[0]} … ${occ[occ.length - 1]})`);
  if (occ.slice(1, -1).some(o => o === "Travel Day")) throw new Error("a day between the ends defaulted to Travel Day");
  // Owner, 2026-09-22: "Nothing is really loading here" — every tile blank.
  // Each piece on a day card must have PAINTED its photo, not merely mounted
  // an <img>. Polls up to 6 s: the crop is real work.
  let tiles = [];
  for (let i = 0; i < 12; i++) {
    tiles = await page.evaluate(() => [...document.querySelectorAll('button[title^="Swap "] img')]
      .map(img => ({ name: img.alt, painted: img.complete && img.naturalWidth > 0 })));
    if (tiles.length && tiles.every(t => t.painted)) break;
    await page.waitForTimeout(500);
  }
  if (!tiles.length) throw new Error("the day cards hold no piece tiles");
  const blank = tiles.filter(t => !t.painted);
  if (blank.length) throw new Error(`${blank.length} of ${tiles.length} tiles never painted their photo (${blank.slice(0, 3).map(t => t.name).join(", ")})`);
});
// Owner, 2026-11-02: "It also selected really ugly outfits! … How can we make
// this smarter?" Preview shows the packer's draft, then Atelier styles the
// whole trip in one pass and its looks replace the draft on every untouched
// day, with its colour story above the cards and a line on each day.
await check("Plan a trip → Atelier's pass replaces the draft, with its story and a line per day", async () => {
  let text = "";
  for (let i = 0; i < 20; i++) {
    text = await page.evaluate(() => document.body.innerText);
    if (/Walk story/.test(text)) break;
    await page.waitForTimeout(300);
  }
  if (!styleTripCalls.length) throw new Error("Preview never asked Atelier to style the trip");
  if (styleTripCalls[0].lines < 3) throw new Error(`the trip prompt carried ${styleTripCalls[0].lines} inventory lines`);
  if (!/Walk story: navy, cream and camel/.test(text)) throw new Error("Atelier's colour story never reached the preview");
  if (!/Walk note for day 2/.test(text)) throw new Error("Atelier's line for a day never reached its card");
  if (/couldn't style the trip/.test(text)) throw new Error("the preview reported the Atelier pass as failed");
  // Day 2's look is now the pieces Atelier picked.
  const want = styleTripCalls[0].names[1] || [];
  if (want.length < 3) throw new Error("the walk's answer for day 2 was not a whole look");
  const titles = await page.evaluate(() => [...document.querySelectorAll('button[title^="Swap "]')].map(b => b.title));
  const missing = want.filter(n => !titles.some(t => t.includes(n)));
  if (missing.length) throw new Error(`Atelier's day-2 pieces are not on the cards: ${missing.join(", ")}`);
});
await check("Plan a trip → a day switched to Vegas gains an Evening look", async () => {
  // The second day card's activity select (the trip-level one sits in a
  // <label>; the day cards' do not). Owner, 2026-11-01: Vegas evenings are a
  // look of their own, so switching a day to it adds one.
  const before = await page.evaluate(() => [...document.querySelectorAll("input")].filter(i => i.value === "Evening").length);
  const switched = await page.evaluate(() => {
    const sel = [...document.querySelectorAll("select")]
      .filter(s => [...s.options].some(o => o.text === "Vegas") && !s.closest("label"))[1];
    if (!sel) return false;
    const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value").set;
    setter.call(sel, "Vegas");
    sel.dispatchEvent(new Event("change", { bubbles: true }));
    return true;
  });
  if (!switched) throw new Error("no per-day activity select offering Vegas");
  await page.waitForTimeout(800);
  const after = await page.evaluate(() => [...document.querySelectorAll("input")].filter(i => i.value === "Evening").length);
  if (after !== before + 1) throw new Error(`expected one Evening look to appear (had ${before}, now ${after})`);
  const occ = await page.evaluate(() => [...document.querySelectorAll("select")]
    .filter(s => [...s.options].some(o => o.text === "Travel Day") && !s.closest("label"))
    .map(s => s.value));
  if (!occ.includes("Dinner")) throw new Error(`the Evening look is not a Dinner look (${occ.join(",")})`);
});
await check("Plan a trip → Save trip opens the new trip", async () => {
  await clickText("button", "Save trip");
  await page.waitForTimeout(1500);
  const text = await page.evaluate(() => document.body.innerText);
  if (/PLAN A TRIP/.test(text)) throw new Error("the sheet is still open after Save trip");
  if (/Couldn't save the trip/.test(text)) throw new Error("Save trip reported a failure");
  // The app lands her IN the trip she just made (the mock returns the row).
  if (!/Packing|Looks|Suitcase|Start trip/i.test(text)) throw new Error("the new trip's screen did not open after Save trip");
  // The trip screen's own Back ("← Back to Calendar"), not the nav's "← Back"
  // to Home, which sorts first in the DOM.
  const backed = await page.evaluate(() => { const b = [...document.querySelectorAll("button")].find(b => /Back to Calendar/.test(b.textContent || "")); if (!b) return false; b.click(); return true; });
  if (!backed) throw new Error("no Back to Calendar on the new trip's screen");
  await page.waitForTimeout(800);
  const after = await page.evaluate(() => document.body.innerText);
  if (!/\b(January|February|March|April|May|June|July|August|September|October|November|December) 20\d\d\b/.test(after)) throw new Error("Back did not return to the month");
});
await check("Planner → open the trip", async () => {
  const opened = await page.evaluate(() => {
    // The trip strip renders a "View →" button. Clicking the strip itself does
    // nothing, which is how an earlier version of this check passed while the
    // trip screen was broken.
    // "View →" is not necessarily a <button>; take the INNERMOST element whose
    // own text is the affordance, so the click lands on the handler and not on
    // a wrapper that swallows it.
    const el = [...document.querySelectorAll("*")]
      .filter(e => /^View\s*→?$/.test((e.textContent || "").trim()))
      .pop();
    if (!el) return false;
    el.click();
    return true;
  });
  if (!opened) throw new Error('no "View →" on the trip strip — the itinerary is stale, not the app');
  await page.waitForTimeout(1200);
  // Prove the trip DETAIL screen actually mounted; a click that navigated
  // nowhere must not read as a pass.
  const onTrip = await page.evaluate(() =>
    /Packing|Looks|Suitcase|Start trip/i.test(document.body.innerText));
  if (!onTrip) throw new Error("the trip detail screen did not mount after View →");
});
// Owner, 2026-11-02: "I clicked into my Vegas trip from the calendar. When I
// click back it takes me to the homepage. I can't get back to the planner."
// Inside a trip the header's Back says "← Planner" and lands on the calendar;
// a trip left for Home does not reopen itself when she comes back.
await check("Trip → the header's ← Planner returns to the calendar, and Home → Planner opens the calendar", async () => {
  const label = await page.evaluate(() => [...document.querySelectorAll("button")].map(b => b.textContent.trim()).find(t => /^← (Planner|Back)$/.test(t)));
  if (label !== "← Planner") throw new Error(`inside a trip the header's back reads "${label}", not "← Planner"`);
  await clickText("button", "← Planner");
  await page.waitForTimeout(800);
  let text = await page.evaluate(() => document.body.innerText);
  if (/Back to Calendar/.test(text)) throw new Error("← Planner left the trip open");
  if (!/PLAN A TRIP|Plan a trip/i.test(text)) throw new Error("← Planner did not land on the planner's calendar");
  // Into the trip again, then out through Home: the planner must not reopen it.
  await page.evaluate(() => [...document.querySelectorAll("*")].filter(e => /^View\s*→?$/.test((e.textContent || "").trim())).pop()?.click());
  await page.waitForTimeout(1000);
  await clickText("button", "← Planner");
  await page.waitForTimeout(500);
  await clickText("button", "← Back");
  await page.waitForTimeout(600);
  await tab("Planner")();
  await page.waitForTimeout(1200);
  text = await page.evaluate(() => document.body.innerText);
  if (/Back to Calendar/.test(text)) throw new Error("the planner reopened the trip after she went Home");
  // Leave the walk inside the trip for the ⊞ Build step below.
  await page.evaluate(() => [...document.querySelectorAll("*")].filter(e => /^View\s*→?$/.test((e.textContent || "").trim())).pop()?.click());
  await page.waitForTimeout(1200);
});
// ★ Bring next time moved off the Packing tab to the closet's Select bar
// (owner, 2026-11-23: "I don't want it there"). The row must carry no ☆; the
// browse step below stars from the bar.
await check("Trip → Packing: rows carry no ☆", async () => {
  await page.evaluate(() => [...document.querySelectorAll("button")].find(b => /^Packing \(\d+\)$/.test(b.textContent.trim()))?.click());
  await page.waitForTimeout(600);
  const stars = await page.evaluate(() => document.querySelectorAll('button[aria-label^="Bring next time: "], button[aria-label^="Starred to bring next time: "]').length);
  if (stars) throw new Error(`${stars} ☆ still on the Packing tab`);
  await page.evaluate(() => [...document.querySelectorAll("button")].find(b => /^Looks \(/.test(b.textContent.trim()))?.click());
  await page.waitForTimeout(400);
});
// ⊞ Build on a trip day hands the builder the DAY'S pool (tripPools.js:
// destination ∪ suitcase ∪ the look's own pieces) and nothing else. The
// canvas must still land the look — a pool that dropped the look's pieces
// would open blank and save back an emptied look (#217's builder bug). The
// fixture's trip day holds two NYC pieces, one of them in the suitcase.
await check("Trip → ⊞ Build opens the builder on the day's look", async () => {
  const clicked = await page.evaluate(() => {
    // The Build beside "↺ Regenerate" is the one on a PLANNED look; the
    // empty days' Build (beside "✦ Generate") sorts first and opens a blank
    // canvas by design.
    const b = [...document.querySelectorAll("button")].find(el => /⊞\s*Build/.test(el.textContent || "")
      && [...(el.parentElement?.querySelectorAll("button") || [])].some(x => /Regenerate/.test(x.textContent || "")));
    if (!b) return false;
    b.click(); return true;
  });
  if (!clicked) throw new Error("no ⊞ Build on the trip's day");
  await page.waitForTimeout(1400);
  const state = await page.evaluate(() => ({
    mounted: /BUILD A LOOK/.test(document.body.innerText),
    onCanvas: document.querySelectorAll("[data-resize]").length,
  }));
  if (!state.mounted) throw new Error("⊞ Build did not open the builder");
  if (state.onCanvas < 2) throw new Error(`the day's look did not land on the canvas (${state.onCanvas} pieces)`);
});

// …and closing the builder puts her back IN the trip (the one round-trip the
// planner's trip memo is for; ⊞ Build is the only way to edit a trip look).
await check("Builder ← Back from a trip day returns to the trip", async () => {
  await clickText("button", "← Back");
  await page.waitForTimeout(1500);
  const text = await page.evaluate(() => document.body.innerText);
  if (!/Back to Calendar/.test(text)) throw new Error("closing the builder did not reopen the trip it came from");
});

// Owner, 2026-11-02: "Did selecting a new outfit on a day that already had
// one planned delete what existed on that day entirely?" It did — a fresh
// builder look scheduled onto a planned day replaced that day's look. A fresh
// build now ADDS a look (outfits.scheduleSlot): the row the app writes for
// iso(3) must carry the fixture's existing look AND the new one.
await check("Builder → a fresh look scheduled onto a planned day adds to it, never replaces", async () => {
  await tab("Style Me")();
  await page.waitForTimeout(600);
  const opened = await page.evaluate(() => {
    const b = [...document.querySelectorAll("button")].find(x => /^(Build a look manually|⊞ Build manually)$/.test((x.textContent || "").trim()));
    if (!b) return false; b.click(); return true;
  });
  if (!opened) throw new Error("no manual-build button on Style Me");
  await page.waitForTimeout(1200);
  for (const slot of ["TOP", "BOTTOM"]) {
    await page.evaluate((label) => [...document.querySelectorAll("button")].find(b => (b.textContent || "").trim().startsWith(label))?.click(), slot);
    await page.waitForTimeout(500);
    const picked = await page.evaluate(() => {
      const sheet = [...document.querySelectorAll("div")].find(d => d.style.height === "68vh");
      const card = sheet && [...sheet.querySelectorAll("button")].find(b => b.querySelector("img") && getComputedStyle(b).backgroundColor === "rgb(255, 255, 255)");
      if (!card) return false; card.click(); return true;
    });
    if (!picked) throw new Error(`no piece to pick in the ${slot} sheet`);
    await page.waitForTimeout(300);
    await clickText("button", "Done");
    await page.waitForTimeout(300);
  }
  await clickText("button", "Schedule");
  await page.waitForTimeout(300);
  await page.fill('input[type="date"]', iso(3));
  await page.waitForTimeout(300);
  const before = restWrites.length;
  const saved = await page.evaluate(() => {
    const btns = [...document.querySelectorAll("button")].filter(b => (b.textContent || "").trim() === "Schedule");
    const save = btns[btns.length - 1];
    if (!save || save.disabled) return false; save.click(); return true;
  });
  if (!saved) throw new Error("the builder's Schedule button was not ready (fewer than two pieces?)");
  let row = null;
  for (let i = 0; i < 20 && !row; i++) {
    await page.waitForTimeout(250);
    row = restWrites.slice(before).map(w => w.row).flat().find(r => r && r.date === iso(3));
  }
  if (!row) throw new Error("scheduling wrote no planner row for the day");
  const looks = row.outfits || [];
  if (looks.length !== 2) throw new Error(`the day holds ${looks.length} look(s) after scheduling onto it, not its old look plus the new one`);
  if (!looks.some(o => o.id === "o1")) throw new Error("the day's existing look was replaced");
});

// The wish list (owner, 2026-11-22: her Wishlists app, moved in). The
// "＋ Atelier" Safari bookmark opens Atelier at #wish=<details>: the app must
// land on the wish list with the sheet filled in, clear the address bar, save
// the wish with its photo, brand and price, and offer Atelier's read on it.
// Last in the walk because it reloads the app.
await check("Safari → #wish= opens the wish list with the sheet filled in; saving keeps every detail", async () => {
  const d = { t: "Twisted Gold Side Handle Clutch | Bloomingdale's", b: "Alexis Bittar", p: "675.00", i: "https://images.example.com/clutch.jpg", u: "https://www.bloomingdales.com/shop/clutch", s: "www.bloomingdales.com" };
  await page.goto("http://localhost:4322/#wish=" + encodeURIComponent(JSON.stringify(d)), { waitUntil: "domcontentloaded" });
  await page.reload({ waitUntil: "domcontentloaded" });
  let sheet = null;
  for (let i = 0; i < 30 && !sheet; i++) {
    await page.waitForTimeout(250);
    sheet = await page.evaluate(() => {
      const dlg = document.querySelector('[role="dialog"][aria-label="Add a wish"]');
      if (!dlg) return null;
      const v = (l) => dlg.querySelector(`input[aria-label="${l}"]`)?.value || "";
      return { name: v("Wish name"), brand: v("Brand"), price: v("Price"), photo: !!dlg.querySelector("img"), hash: location.hash };
    });
  }
  if (!sheet) throw new Error("#wish= did not open the Add-a-wish sheet");
  if (sheet.name !== "Twisted Gold Side Handle Clutch") throw new Error(`the name read "${sheet.name}"`);
  if (sheet.brand !== "Alexis Bittar" || sheet.price !== "675") throw new Error(`brand/price read "${sheet.brand}" / "${sheet.price}"`);
  if (!sheet.photo) throw new Error("the sheet shows no photo");
  if (sheet.hash) throw new Error(`the wish stayed in the address bar (${sheet.hash.slice(0, 20)}…)`);
  const before = restWrites.length;
  await clickText("button", "Add to my wish list");
  await page.waitForTimeout(600);
  const wrote = restWrites.slice(before).map(w => JSON.stringify(w.row || "")).find(r => r.includes("shopping_list"));
  if (!wrote || !wrote.includes("Alexis Bittar") || !wrote.includes("images.example.com")) throw new Error("the wish was not saved with its brand and photo");
  const card = await page.evaluate(() => document.body.innerText);
  if (!/Alexis Bittar · \$675/.test(card)) throw new Error("the card does not show brand and price");
  if (!/What do you think\?/.test(card)) throw new Error("the card does not offer Atelier's read");
  if (!/MY WISH LIST · \d+ open · \$675/i.test(card)) throw new Error("the list header does not total the wish");
});

// ✓ Bought on a wish offers to add it to the closet (owner, 2026-11-22:
// "make it an option to add a wishlist item as something I own when I select
// purchase"): Add Items opens carrying the wish, and Back returns to the list.
await check("Wish → ✓ Bought → Add to my closet opens Add Items carrying the wish", async () => {
  await page.evaluate(() => document.querySelector('button[aria-label="Bought: Twisted Gold Side Handle Clutch"]')?.click());
  await page.waitForTimeout(300);
  await clickText("button", "Add to my closet");
  await page.waitForTimeout(800);
  const text = await page.evaluate(() => document.body.innerText);
  if (!/Add Items/.test(text)) throw new Error("Add Items did not open");
  if (!/Bought: Twisted Gold Side Handle Clutch by Alexis Bittar/.test(text)) throw new Error("Add Items does not carry the wish");
  await clickText("button", "← Back");
  await page.waitForTimeout(600);
  const back = await page.evaluate(() => document.body.innerText);
  if (!/MY WISH LIST/i.test(back)) throw new Error("Back from Add Items did not return to the wish list");
  if (!/Twisted Gold Side Handle Clutch/.test(back)) throw new Error("backing out checked the wish off");
});

// A wish list shared with Mike (owner, 2026-11-22): #list=<token> renders a
// read-only page INSTEAD of the app, before the sign-in gate; a token that is
// off shows that the link is off and nothing else. Last: it leaves the app.
// Looking into the closet she left, mid-trip (owner, 2026-11-23, in Arizona:
// "Can I view my nyc closet?"). With the trip ACTIVE, ▼ › NYC browses NYC in
// the grid — banner, every NYC piece — and ← Trip closet goes back. The pool
// is untouched (browse-closet.test.mjs holds that half). The trip goes back to
// planning afterwards so nothing after this step runs in trip mode.
await check("Trip active → ▼ › NYC browses the NYC closet; ← Trip closet returns", async () => {
  TRIPS[0].status = "active";
  try {
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForTimeout(1500);
    await page.evaluate(() => document.querySelector('button[aria-label="Switch closet"]')?.click());
    await page.waitForTimeout(300);
    await clickText('[role="listbox"] button', "NYC");
    await page.waitForTimeout(500);
    const nycCount = wardrobe.filter(it => it.closet_id === NYC_CLOSET && it.category !== "Misc").length;
    let text = await page.evaluate(() => document.body.innerText);
    if (!/Looking through NYC/.test(text)) throw new Error("the browsing banner did not render");
    if (!/still styling from Arizona/.test(text)) throw new Error("the banner does not say what she styles from");
    const shown = Number((text.match(/All pieces · (\d+)/i) || [])[1]);
    if (shown !== nycCount) throw new Error(`the NYC grid counts ${shown} pieces, NYC holds ${nycCount}`);
    // ★ from the banner (owner, 2026-11-25: "still not seeing where to flag
    // items"): one tap opens Select, pick a piece, star it, and it saves.
    if (!/★ Pick pieces to bring to Arizona/.test(text)) throw new Error("the banner does not offer ★ Pick pieces to bring to Arizona");
    await clickText("button", "★ Pick pieces to bring to Arizona");
    await page.waitForTimeout(500);
    const before = restWrites.length;
    const picked = await page.evaluate(() => { const c = document.querySelector('[role="button"][aria-pressed][aria-label^="Select "]'); c?.click(); return !!c; });
    if (!picked) throw new Error("no selectable card in the NYC grid");
    await page.waitForTimeout(200);
    await clickText("button", "★ Bring to Arizona next time");
    await page.waitForTimeout(500);
    const wrote = restWrites.slice(before).some(w => /user_settings/.test(w.url || w.table || "") && JSON.stringify(w.row || w.body || "").includes("bring_next"));
    if (!wrote) throw new Error("the ★ was not saved (no user_settings bring_next write)");
    text = await page.evaluate(() => document.body.innerText);
    if (!/☆ Unstar for Arizona/.test(text)) throw new Error("the bar does not offer to unstar what it just starred");
    if (!/Select ★ \(1\)/.test(text)) throw new Error('"Select ★ (1)" did not appear');
    await clickText("button", "☆ Unstar for Arizona");
    await page.waitForTimeout(300);
    await clickText("button", "✕ Cancel select");
    await page.waitForTimeout(300);
    await clickText("button", "← Trip closet");
    await page.waitForTimeout(400);
    text = await page.evaluate(() => document.body.innerText);
    if (/Looking through NYC/.test(text)) throw new Error("← Trip closet left the banner up");
  } finally {
    TRIPS[0].status = "planning";
  }
});

// The iPhone widget links to #day=<iso> (owner, 2026-12-24): the Planner opens
// on that day, from a cold start and while Atelier is already open.
await check("Widget → #day= opens the Planner on that day, cold and already open", async () => {
  const opened = async () => {
    for (let i = 0; i < 40; i++) {
      await page.waitForTimeout(250);
      const r = await page.evaluate(() => ({ day: !!document.querySelector('[aria-label="Next outfit"]'), hash: location.hash }));
      if (r.day) return r;
    }
    return null;
  };
  // The query makes this a real load, not a hash change on the open page.
  await page.goto("http://localhost:4322/?cold#day=" + PLANS[0].date, { waitUntil: "domcontentloaded" });
  const cold = await opened();
  if (!cold) throw new Error("#day= did not open the day");
  if (cold.hash) throw new Error("the day stayed in the address bar");
  await page.goto("http://localhost:4322/", { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(1500);
  for (const from of ["Home", "the Planner itself"]) {
    await page.evaluate((d) => { location.hash = "#day=" + d; }, PLANS[0].date);
    await page.waitForTimeout(100);
    if (!(await opened())) throw new Error(`a day link did not open the day from ${from}`);
  }
});

await check("Shared wish list → #list= opens read-only, signed out; a dead link says so", async () => {
  await page.goto("http://localhost:4322/#list=walk-share-token-0123456789abcdef", { waitUntil: "domcontentloaded" });
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForTimeout(1500);
  let text = await page.evaluate(() => document.body.innerText);
  if (!/Wish list/.test(text) || !/Cassia Nodo/.test(text)) throw new Error("the shared list did not render its wish");
  if (!/Christian Louboutin · \$895/.test(text) || !/Size 40/.test(text)) throw new Error("the shared wish lost its brand, price or note");
  if (/Style Me|Planner|MY WISH LIST/.test(text)) throw new Error("the shared page shows the app around the list");
  await page.goto("http://localhost:4322/#list=turned-off-token-0123456789abcdef", { waitUntil: "domcontentloaded" });
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForTimeout(1500);
  text = await page.evaluate(() => document.body.innerText);
  if (!/turned off/.test(text)) throw new Error("a dead link does not say it is off");
  if (/Cassia Nodo/.test(text)) throw new Error("a dead link still shows wishes");
});

await browser.close();
server.close();

if (failed) {
  console.error(`\n❌ RENDER FAIL — ${failed} screen(s) did not render cleanly.\n`);
  process.exit(1);
}
console.log(`\n✅ render OK — every screen rendered, no page errors\n`);
process.exit(0);
