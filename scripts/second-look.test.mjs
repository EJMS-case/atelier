// ── THE SECOND LOOK (owner, 2026-12-27) ─────────────────────────────────────
// Style Me reads each look on Evaluate's scale before she sees it and fixes
// one under an 8. The step may improve a look; it may never cost her one.
// Offline: every request is intercepted. Run: npm run test:second-look
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { composeSecondLook, readScore } from "../src/utils/second-look.js";
import { generateValidatedLooks } from "../src/utils/styling-validator.js";
import { SCORE_SCALE as evalScale } from "../src/features/stylist/standard.js";

const ITEMS = [
  { id: "r1", name: "Silk blouse", category: "Tops", subcategory: "Blouses", material: "silk", stylist_line: "long sleeve" },
  { id: "r2", name: "Pleated midi skirt", category: "Bottoms", subcategory: "Midi" },
  { id: "r3", name: "Kitten slingback", category: "Shoes", subcategory: "Heels" },
  { id: "r4", name: "Fine knit", category: "Knits", subcategory: "Pullovers", stylist_line: "long sleeve fine gauge" },
  { id: "r5", name: "Burgundy pump", category: "Shoes", subcategory: "Heels" },
  { id: "r6", name: "Leather skirt", category: "Bottoms", subcategory: "Midi" },
  { id: "r7", name: "Navy pump", category: "Shoes", subcategory: "Heels" },
];
const MAP = Object.fromEntries(ITEMS.map((p, i) => [`W00${i + 1}`, p.id]));
const look = (...ids) => ({ vibe: "Quiet Luxury", items: ids.map(id => ({ id, role: "supporting" })), rationale: `card ${ids.join(" ")}` });

let requests, rows, answers;
const abortError = () => Object.assign(new Error("aborted"), { name: "AbortError" });
globalThis.fetch = async (url, init = {}) => {
  if (!String(url).includes("api.anthropic.com")) {
    try { rows.push(JSON.parse(init.body)); } catch { /* */ }
    return { ok: true, status: 200, json: async () => ({}) };
  }
  const body = JSON.parse(init.body);
  requests.push(body);
  const next = answers.shift();
  if (next?.hang) return new Promise((_, rej) => init.signal.addEventListener("abort", () => rej(abortError()), { once: true }));
  if (next?.status) return { ok: false, status: next.status, json: async () => ({ error: { message: "no" } }), text: async () => "no", headers: { get: () => null } };
  if (body.stream) {
    const f = (e) => `data: ${JSON.stringify(e)}\n\n`;
    const chunks = [f({ type: "content_block_start", index: 0, content_block: { type: "tool_use", name: "return_looks", input: {} } }),
      f({ type: "content_block_delta", index: 0, delta: { type: "input_json_delta", partial_json: next.cut ?? JSON.stringify(next) } }),
      ...(next.cut ? [] : [f({ type: "message_delta", delta: { stop_reason: "tool_use" }, usage: { output_tokens: 9 } }), f({ type: "message_stop" })])];
    return { ok: true, status: 200, body: { getReader: () => ({ read: async () => {
      if (chunks.length) return { value: new TextEncoder().encode(chunks.shift()), done: false };
      if (next.cut) throw new TypeError("Load failed");
      return { value: undefined, done: true };
    } }) } };
  }
  return { ok: true, status: 200, json: async () => ({ stop_reason: "tool_use", usage: { output_tokens: 5 }, content: [{ type: "tool_use", name: "return_looks", input: next }] }) };
};
async function run(list, extra = {}) {
  requests = []; rows = []; answers = [...list];
  const shown = [], steps = [];
  const result = await generateValidatedLooks({
    apiKey: "k", staticPreamble: "PREAMBLE", inventoryText: "INVENTORY", dynamicBody: "BODY", idMap: MAP, allItems: ITEMS,
    occasion: "Dinner", weather: "", contactSheets: ["data:image/jpeg;base64,AAAA"], lookCount: 1,
    secondLook: { facts: (items) => `FACTS ${items.map(i => i.id).join(",")}` },
    onLook: l => shown.push(l), onProgress: s => steps.push(s.step), ...extra,
  });
  const timing = rows.find(r => r.kind === "stylist_outfit:timing").payload;
  return { ids: result.looks.map(l => l.items.map(i => i.id).join(",")), result, shown, steps, timing, verdicts: timing.secondLook };
}
const FIRST = { looks: [look("W001", "W002", "W003")] };

test("an 8 ships exactly as built, and nothing is shown before the read", async () => {
  const r = await run([FIRST, { score: 8, looks: [] }]);
  assert.deepEqual(r.ids, ["r1,r2,r3"]);
  assert.equal(r.shown.length, 0);
  assert.deepEqual(r.steps.slice(-2), ["validating", "judging"]);
  assert.equal(r.verdicts[0].score, 8);
  assert.equal(r.verdicts[0].outcome, "kept");
});

test("under an 8 the fixed look is the one she gets, with its own card text", async () => {
  const r = await run([FIRST, { score: 7, looks: [look("W001", "W002", "W005")] }]);
  assert.deepEqual(r.ids, ["r1,r2,r5"]);
  assert.equal(r.verdicts[0].outcome, "changed");
  assert.equal(requests.length, 2, "one read, no loop");
});

test("the read reuses the cached closet: same model, tools, effort and leading blocks", async () => {
  await run([FIRST, { score: 9, looks: [] }]);
  const [gen, judge] = requests;
  for (const k of ["model", "tools", "output_config", "tool_choice", "system"]) assert.deepEqual(judge[k], gen[k], k);
  const g = gen.messages[0].content, j = judge.messages[0].content;
  const last = g.map((b, i) => (b.cache_control ? i : -1)).filter(i => i >= 0).pop();
  assert.equal(g[last].text, "BODY");
  assert.deepEqual(j.slice(0, last + 1), g.slice(0, last + 1));
  assert.ok(g.filter(b => b.cache_control).length <= 4, "the API takes four breakpoints");
  assert.match(j[last + 1].text, /FACTS r1,r2,r3/);
});

test("a change that isn't sound is refused and the original ships", async () => {
  const cases = [
    ["rejected:same", look("W003", "W002", "W001"), {}],
    ["rejected:unknown_piece", look("W001", "W002", "W099"), {}],
    ["rejected:shoes", look("W001", "W002", "W004"), {}],
    ["rejected:resting", look("W001", "W002", "W005"), { restShortIds: ["W005"] }],
    ["rejected:dropped_her_piece", look("W001", "W002", "W005"), { forceIncludeIds: ["r3"] }],
  ];
  for (const [outcome, fixed, extra] of cases) {
    const r = await run([FIRST, { score: 5, looks: [fixed] }], extra);
    assert.deepEqual(r.ids, ["r1,r2,r3"], outcome);
    assert.equal(r.verdicts[0].outcome, outcome);
  }
});

test("no score, a broken answer, a refused call or a hung one: she still gets her look", async () => {
  for (const [answer, outcome] of [[{ looks: [look("W001", "W002", "W005")] }, "no_verdict"], [{ score: 6, looks: "nonsense" }, "no_fix"], [{ status: 400 }, "error"], [{ hang: true }, "timeout"]]) {
    const r = await run([FIRST, answer], { watchdog: { judgeMs: 30 } });
    assert.deepEqual(r.ids, ["r1,r2,r3"], outcome);
    assert.equal(r.verdicts[0].outcome, outcome);
  }
});

test("two looks never end up sharing a piece", async () => {
  const two = { looks: [look("W001", "W002", "W003"), look("W004", "W006", "W007")] };
  const r = await run([two, { score: 6, looks: [look("W001", "W002", "W005")] }, { score: 6, looks: [look("W004", "W006", "W005")] }], { lookCount: 2 });
  assert.deepEqual(r.ids, ["r1,r2,r5", "r4,r6,r7"]);
  assert.deepEqual(r.verdicts.map(v => v.outcome).sort(), ["changed", "rejected:in_other_look"]);
});

test("a connection that drops after the look arrived doesn't build it again", async () => {
  const whole = JSON.stringify(FIRST);
  const r = await run([{ cut: whole.slice(0, -2) }, { score: 9, looks: [] }]);
  assert.deepEqual(r.ids, ["r1,r2,r3"]);
  assert.equal(requests.length, 2);
  assert.equal(r.timing.outcome, "stream_dropped");
});

test("when the rest of the tap fails, a held look reaches her", async () => {
  // Two asked for; one arrived, then every retry was refused.
  requests = []; rows = [];
  answers = [{ cut: JSON.stringify(FIRST).slice(0, -2) }, { status: 400 }];
  const shown = [];
  await assert.rejects(() => generateValidatedLooks({
    apiKey: "k", staticPreamble: "P", dynamicBody: "B", idMap: MAP, allItems: ITEMS, occasion: "Dinner", lookCount: 2,
    secondLook: {}, onLook: l => shown.push(l),
  }));
  assert.deepEqual(shown.map(l => l.items.map(i => i.id).join(",")), ["r1,r2,r3"]);
});

test("without the second look (Lounge, Active, Travel Day) looks stream as before", async () => {
  const r = await run([FIRST], { secondLook: null });
  assert.equal(r.shown.length, 1);
  assert.equal(requests.length, 1);
  assert.match(readFileSync("src/lib/ai/stylist.js", "utf8"), /secondLook: comfortMode \? null : \{\s*facts: \(look\) => readLook\(/);
});

test("the read is on Evaluate's own scale, and the prompt asks for the number alone at an 8", () => {
  const p = composeSecondLook({ pieces: [{ id: "W001", name: "Silk blouse" }], keep: ["W001"], taken: ["W009"] });
  assert.ok(p.includes(evalScale));
  assert.match(p, /8 or higher: return only `score`/);
  assert.match(p, /keep it/);
  assert.match(p, /not available: W009/);
  assert.equal(readScore({ score: "7.5" }), 7.5);
  for (const bad of [{}, { score: null }, { score: "" }, { score: 0 }, { score: 88 }]) assert.equal(readScore(bad), null);
});

// From the second review: a held look passed only the stream gate.
test("a held look that fails the full checks is repaired, never shipped as it stands", async () => {
  const twoShoes = { looks: [look("W001", "W002", "W003", "W005")] };
  const r = await run([twoShoes, { status: 529 }, { status: 529 }, { status: 529 }, { status: 529 }]);
  assert.equal(r.ids.length, 1);
  assert.ok(!(r.ids[0].includes("r3") && r.ids[0].includes("r5")), r.ids[0]);
});

test("a dropped stream whose looks miss the piece she named does not ship them", async () => {
  const two = JSON.stringify({ looks: [look("W001", "W002", "W003"), look("W004", "W006", "W005")] });
  requests = []; rows = []; answers = [{ cut: two.slice(0, -2) }, { status: 400 }];
  await assert.rejects(() => generateValidatedLooks({
    apiKey: "k", staticPreamble: "P", dynamicBody: "B", idMap: MAP, allItems: ITEMS, occasion: "Dinner", lookCount: 2,
    forceIncludeIds: ["r7"], secondLook: {},
  }));
  assert.equal(rows.find(x => x.kind === "stylist_outfit:timing").payload.outcome === "stream_dropped", false);
});

test("a retry that finds nothing still gives her the look already in hand", async () => {
  const bad = { looks: [look("W001", "W002", "W003"), look("W004", "W006")] };
  const r = await run([bad, { looks: [], no_viable_looks: true, stylist_note: "nothing more" }], { lookCount: 2 });
  assert.deepEqual(r.ids, ["r1,r2,r3"]);
});

test("a piece she named for both looks is never listed as unavailable", async () => {
  const two = { looks: [look("W001", "W002", "W003"), look("W004", "W002", "W007")] };
  await run([two, { score: 9, looks: [] }, { score: 9, looks: [] }], { lookCount: 2, forceIncludeIds: ["r2"] });
  for (const q of requests.slice(1)) {
    const t = q.messages[0].content.map(b => b.text || "").join("\n");
    const m = t.match(/not available: ([^\n.]*)/);
    assert.ok(m && !m[1].includes("W002"), m?.[0]);
  }
});
