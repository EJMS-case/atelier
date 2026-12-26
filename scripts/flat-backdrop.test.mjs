// The plain-backdrop cutter (utils/flat-backdrop.js), which took over from
// Remove.bg when its API closed (owner screenshot, 2026-12-26: "API Sunset").
// Half of what it must do is decline: a wrong cut replaces the only copy of
// her photo, so every case it cannot be sure of answers ok: false.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { cutFlatBackdrop } from "../src/utils/flat-backdrop.js";

const W = 240, H = 300;
// A photo from a colour function, with the small grain a JPEG leaves.
function photo(at) {
  const px = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const c = at(x, y), g = ((x * 7 + y * 13) % 5) - 2, i = (y * W + x) * 4;
    px[i] = c[0] + g; px[i + 1] = c[1] + g; px[i + 2] = c[2] + g; px[i + 3] = 255;
  }
  return px;
}
const box = (x, y, x0, y0, x1, y1) => x >= x0 && x < x1 && y >= y0 && y < y1;
const GREY = [236, 236, 238], WHITE = [253, 253, 253], RED = [190, 30, 50];
const alpha = (r, x, y) => r.data[(y * W + x) * 4 + 3];

test("a red piece on store grey: backdrop gone, piece whole", () => {
  const r = cutFlatBackdrop(photo((x, y) => box(x, y, 60, 50, 180, 250) ? RED : GREY), W, H);
  assert.equal(r.ok, true);
  assert.equal(alpha(r, 5, 5), 0);
  assert.equal(alpha(r, 120, 150), 255);
  assert.ok(alpha(r, 63, 150) > 240, "the edge is not shaved");
});

test("a piece that runs off the frame, over a backdrop that darkens downward", () => {
  const r = cutFlatBackdrop(photo((x, y) => box(x, y, 60, 0, 180, 300) ? RED : [240 - y / 20, 239 - y / 20, 236 - y / 20]), W, H);
  assert.equal(r.ok, true);
  assert.equal(alpha(r, 20, 290), 0);
  assert.equal(alpha(r, 120, 290), 255);
});

test("the gap inside a handle is backdrop, and goes", () => {
  const r = cutFlatBackdrop(photo((x, y) =>
    box(x, y, 90, 80, 150, 140) ? GREY : box(x, y, 70, 60, 170, 260) ? [30, 30, 40] : GREY), W, H);
  assert.equal(r.ok, true);
  assert.equal(alpha(r, 120, 110), 0);
  assert.equal(alpha(r, 120, 200), 255);
});

test("a soft shadow beside the piece goes with the backdrop", () => {
  const r = cutFlatBackdrop(photo((x, y) => {
    if (box(x, y, 60, 50, 160, 250)) return [30, 30, 40];
    const dx = Math.max(0, 60 - x, x - 160), dy = Math.max(0, 50 - y, y - 250);
    const s = Math.max(0, 36 - Math.hypot(dx, dy)); // fades out all round, as a shadow does
    return GREY.map(v => v - s);
  }), W, H);
  assert.equal(r.ok, true);
  assert.equal(alpha(r, 172, 150), 0);
});

test("declines white on white, even with a dark print to hold on to", () => {
  const r = cutFlatBackdrop(photo((x, y) => {
    if (box(x, y, 100, 120, 140, 160)) return [20, 20, 20];
    if (box(x, y, 50, 40, 190, 260)) return (x - 50) % 28 < 3 ? [236, 236, 236] : WHITE; // folds
    return WHITE;
  }), W, H);
  assert.equal(r.ok, false);
});

test("declines a photo that was not taken on a plain backdrop", () => {
  const r = cutFlatBackdrop(photo((x, y) => box(x, y, 60, 50, 180, 250) ? RED : [(x * 3) % 255, (y * 5) % 255, 90]), W, H);
  assert.equal(r.ok, false);
  assert.equal(r.reason, "busy");
});

test("declines an empty backdrop, and never edits the photo it was handed", () => {
  const px = photo(() => GREY), before = px.slice();
  assert.equal(cutFlatBackdrop(px, W, H).ok, false);
  assert.deepEqual(px, before);
});

test("nothing calls Remove.bg any more", () => {
  const walk = (d) => readdirSync(d).flatMap(f => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
  const hits = walk("src").filter(f => /\.jsx?$/.test(f) && /api\.remove\.bg|rmbgKey|RmbgKey/.test(readFileSync(f, "utf8")));
  assert.deepEqual(hits, []);
});
