// ── SAVES THAT CANNOT LOSE HER DATA ──────────────────────────────────────────
// The 2026-12-26 audit: every save path rebuilt the closet from a list it had
// captured before awaiting, a failed read looked like "nothing there", and the
// next save wrote that nothing over her data.
//
//   npm run test:saves
import { test } from "node:test";
import assert from "node:assert/strict";

const store = new Map();
globalThis.localStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) };

let reply = async () => ({ ok: true, status: 200, json: async () => [] });
const calls = [];
globalThis.fetch = async (url, init = {}) => { calls.push({ url: String(url), init }); return reply(String(url), init); };
const failing = async () => ({ ok: false, status: 503, json: async () => ({}), text: async () => "down" });
const rows = (list) => async () => ({ ok: true, status: 200, json: async () => list, text: async () => "" });

const { createRowSaver, patchItem } = await import("../src/features/closet/useClosetItems.js");
const { mergeItems } = await import("../src/utils/item-helpers.js");
const { sb } = await import("../src/lib/supabase.js");

function closet(initial, api) {
  let items = initial;
  const commit = (fn) => { items = fn(items); return items; };
  return { read: () => items, commit, save: createRowSaver({ read: () => items, commit, api }) };
}
const gate = () => { let open; const p = new Promise(r => { open = r; }); return { p, open }; };
const settle = () => new Promise(r => setTimeout(r, 0));

test("a batch of saves keeps every piece's change", async () => {
  const c = closet([{ id: "a" }, { id: "b" }, { id: "c" }], { upsert: async () => settle() });
  await Promise.all(["a", "b", "c"].map(async (id) => {
    c.commit(l => patchItem(l, id, { image: `${id}.png`, pending_sync: true }));
    await c.save(id);
  }));
  assert.deepEqual(c.read().map(i => [i.image, i.pending_sync]), [["a.png", false], ["b.png", false], ["c.png", false]]);
});

test("an edit made while a save is in flight is sent next, and stays flagged until it lands", async () => {
  const g = gate(); const sent = [];
  const c = closet([{ id: "a", name: "one", pending_sync: true }], { upsert: async (row) => { sent.push(row.name); if (sent.length === 1) await g.p; } });
  const first = c.save("a");
  await settle();
  c.commit(l => patchItem(l, "a", { name: "two", pending_sync: true }));
  const second = c.save("a");
  g.open();
  await first;
  assert.equal(c.read()[0].name, "two");
  assert.equal(c.read()[0].pending_sync, true, "her second edit has not landed yet");
  await second;
  assert.deepEqual(sent, ["one", "two"], "in order, each the row as it then was");
  assert.equal(c.read()[0].pending_sync, false);
});

test("a photo that fails to upload saves the words and stays pending", async () => {
  const c = closet([{ id: "a", image: "data:image/png;base64,AA", pending_sync: true }], { uploadImage: async () => { throw new Error("offline"); }, upsert: async () => {} });
  assert.equal((await c.save("a")).photoFailed, true);
  assert.equal(c.read()[0].pending_sync, true);
  assert.match(c.read()[0].image, /^data:/);
});

test("a row that does not save throws, stays pending, and does not block the next save", async () => {
  let n = 0;
  const c = closet([{ id: "a", pending_sync: true }], { upsert: async () => { if (++n === 1) throw new Error("offline"); } });
  await assert.rejects(c.save("a"));
  assert.equal(c.read()[0].pending_sync, true);
  await c.save("a");
  assert.equal(c.read()[0].pending_sync, false);
});

test("a piece deleted while it saves does not come back", async () => {
  const g = gate();
  const c = closet([{ id: "a" }, { id: "b" }], { upsert: () => g.p });
  const p = c.save("a");
  await settle();
  c.commit(l => l.filter(i => i.id !== "a"));
  g.open();
  await p;
  assert.deepEqual(c.read().map(i => i.id), ["b"]);
});

test("a pending edit whose local copy lost its photo keeps the server's", () => {
  const [merged] = mergeItems([{ id: "a", image: "https://x/a.png", name: "old" }], [{ id: "a", image: null, name: "new", pending_sync: true }]);
  assert.equal(merged.name, "new");
  assert.equal(merged.image, "https://x/a.png");
});

// ── A failed read is never "nothing there" ──────────────────────────────────
test("the planner, logs and photo reads throw when the server fails", async () => {
  reply = failing;
  await assert.rejects(sb.fetchPlansBetween("2026-12-01", "2026-12-31"));
  await assert.rejects(sb.fetchAllPlans());
  await assert.rejects(sb.fetchTripsBetween("2026-12-01", "2026-12-31"));
  await assert.rejects(sb.fetchOutfitLogs());
  await assert.rejects(sb.listStorageImages());
  await assert.rejects(sb.deletePlan("2026-12-26"));
});

test("a setting that could not be read is not saved over until it has been", async () => {
  reply = failing;
  assert.equal(await sb.getSettingJson("bring_next"), null);
  assert.equal(sb.settingUnread("bring_next"), true);
  calls.length = 0;
  assert.equal(await sb.saveSettingJson("bring_next", ["one"]), false);
  assert.equal(calls.length, 0, "nothing was sent");
  reply = rows([]);
  assert.equal(await sb.getSettingJson("bring_next"), null, "no row: a real empty");
  assert.equal(await sb.saveSettingJson("bring_next", ["one"]), true);
});

test("sharing the wish list again never mints a new link because a read failed", async () => {
  const { startSharing } = await import("../src/features/shopping/wishShare.js");
  reply = async (url, init) => (init.method === "POST" ? rows([])() : failing());
  calls.length = 0;
  await assert.rejects(startSharing());
  assert.ok(!calls.some(c => c.init.method === "POST"));
});

test("a photo listing past 1,000 is read to the end, folders aside", async () => {
  reply = async (_url, init) => {
    const { offset = 0 } = JSON.parse(init.body);
    const page = Array.from({ length: offset === 0 ? 1000 : 3 }, (_, i) => ({ name: `p${offset + i}`, id: "x" }));
    return rows(offset === 0 ? page : [...page, { name: "thumbs", id: null }])();
  };
  assert.equal((await sb.listStorageImages()).length, 1003);
});

// ── A list a screen loads, changes and saves whole ──────────────────────────
const { createSettingCopy } = await import("../src/lib/settingCopy.js");
function listCopy({ cloud, down }) {
  const net = { cloud, down, saves: 0 };
  const copy = createSettingCopy({
    key: "k", initial: [], api: { settingUnread: () => net.unread },
    load: async () => { net.unread = net.down; return net.down ? [] : net.cloud; },
    save: async (v) => { if (net.down) return false; net.saves++; net.cloud = v; },
  });
  return { net, copy };
}

test("changes made after a failed read are replayed on her stored list, never saved over it", async () => {
  const { net, copy } = listCopy({ cloud: ["a", "b"], down: true });
  await copy.start();
  assert.equal(await copy.update(l => [...l, "c"]), false);
  net.unread = false; // another screen read the key successfully since
  net.down = false;
  assert.equal(await copy.update(l => [...l, "d"]), true);
  assert.deepEqual(net.cloud, ["a", "b", "c", "d"]);
  assert.deepEqual(copy.value(), ["a", "b", "c", "d"]);
});

test("a tap before the list has loaded is kept", async () => {
  const { net, copy } = listCopy({ cloud: ["a"], down: false });
  copy.start();
  assert.equal(await copy.update(l => [...l, "b"]), true);
  assert.deepEqual(net.cloud, ["a", "b"]);
});

test("a save that fails keeps the change and the next one sends both", async () => {
  const { net, copy } = listCopy({ cloud: ["a"], down: false });
  await copy.start();
  net.down = true;
  assert.equal(await copy.update(l => [...l, "b"]), false);
  net.down = false;
  await copy.update(l => [...l, "c"]);
  assert.deepEqual(net.cloud, ["a", "b", "c"]);
});

test("a replaced photo drops the old small picture, on a retry too", async () => {
  const dropped = []; let up = 0;
  const c = closet([{ id: "a", image: "data:image/png;base64,AA" }], { uploadImage: async () => { if (++up === 1) throw new Error("offline"); return "https://x/a.png?v=2"; }, upsert: async () => {}, photoReplaced: async (id) => dropped.push(id) });
  await c.save("a");
  assert.deepEqual(dropped, []);
  await c.save("a");
  assert.deepEqual(dropped, ["a"]);
});
