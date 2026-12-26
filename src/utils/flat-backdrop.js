// ── FLAT-BACKDROP CUTTER ────────────────────────────────────────────────────
// Pure, node-testable cutout for the photo a store publishes: one garment on
// one plain backdrop. No model, no key, no download: it reads the backdrop's
// colour off the photo's own border and takes away what matches it, inward
// from the edge. Remove.bg did this job until its API closed on 2026-12-01.
//
// It must know when it is NOT that photo. Every doubt answers { ok: false,
// reason } and the caller moves on (lib/bgRemoval.js), because a wrong cut
// would replace the only copy of her photo:
//   busy        the border is not one plain colour
//   empty       nothing (or nearly nothing) is left, or nothing was removed
//   faint_edge  the garment is too close to the backdrop to see where it ends
//               (white on white); the fill would eat into it
//   detail      what it removed has folds and seams in it, so it was garment
//   ragged      the fill got inside the garment through a gap in its edge
//
// Tuning knobs. Distances are the largest channel difference, 0–255.

export const MATCH = 10;              // this close to the backdrop IS backdrop
export const HOLE_MATCH = 5;          // stricter where the edge can't vouch for it
export const BORDER_PLAIN_MIN = 0.6;  // share of the border that must be plain
export const SHADOW_DROP = 60;        // how much darker a soft shadow may run…
export const SHADOW_STEP = 3;         // …while changing no faster than this
export const DETAIL_STEP = 5;         // a change this sharp is a fold or a seam
export const DETAIL_MAX = 0.008;      // sharp marks allowed in what was removed
export const EDGE_CONTRAST = 24;      // a garment edge this strong is certain
export const FAINT_EDGE_MAX = 0.05;   // share of the outline allowed to be fainter
export const RAGGED_MAX = 0.012;      // backdrop swallowed inside the outline

const no = (reason, stats = {}) => ({ ok: false, reason, ...stats });

const median = (arr) => {
  const s = Float64Array.from(arr).sort();
  return s.length ? s[s.length >> 1] : 0;
};

// Least-squares plane v = a + b·x + c·y (x, y in 0..1).
function fitPlane(xs, ys, vs) {
  const m = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]];
  for (let i = 0; i < xs.length; i++) {
    const r = [1, xs[i], ys[i], vs[i]];
    for (let a = 0; a < 3; a++) for (let b = 0; b < 4; b++) m[a][b] += r[a] * r[b];
  }
  for (let c = 0; c < 3; c++) {
    let p = c;
    for (let r = c + 1; r < 3; r++) if (Math.abs(m[r][c]) > Math.abs(m[p][c])) p = r;
    if (Math.abs(m[p][c]) < 1e-6) return null;
    [m[c], m[p]] = [m[p], m[c]];
    for (let r = 0; r < 3; r++) {
      if (r === c) continue;
      const f = m[r][c] / m[c][c];
      for (let k = c; k < 4; k++) m[r][k] -= f * m[c][k];
    }
  }
  return [m[0][3] / m[0][0], m[1][3] / m[1][1], m[2][3] / m[2][2]];
}

// The backdrop as a plane per channel: studio backdrops fall off a little from
// one side to the other. Fitted on the border pixels nearest the median, so a
// sleeve that runs off the frame does not bend it.
function readBackdrop(px, w, h) {
  const xs = [], ys = [], rgb = [[], [], []];
  const inset = Math.min(2, (Math.min(w, h) - 1) >> 1);
  const take = (x, y) => {
    const i = (y * w + x) * 4;
    xs.push(x / w); ys.push(y / h);
    for (let c = 0; c < 3; c++) rgb[c].push(px[i + c]);
  };
  for (let x = 0; x < w; x++) { take(x, inset); take(x, h - 1 - inset); }
  for (let y = 0; y < h; y++) { take(inset, y); take(w - 1 - inset, y); }
  const mid = rgb.map(median);
  let keep = [];
  for (let i = 0; i < xs.length; i++) {
    if (rgb.every((ch, c) => Math.abs(ch[i] - mid[c]) <= 22)) keep.push(i);
  }
  if (keep.length < xs.length * BORDER_PLAIN_MIN) return { plain: keep.length / xs.length };
  const pick = (a) => keep.map(i => a[i]);
  let planes = null;
  for (let pass = 0; pass < 2; pass++) {
    planes = rgb.map(ch => fitPlane(pick(xs), pick(ys), pick(ch)));
    if (planes.some(p => !p)) return { plain: 0 };
    keep = [];
    for (let i = 0; i < xs.length; i++) {
      if (planes.every((p, c) => Math.abs(p[0] + p[1] * xs[i] + p[2] * ys[i] - rgb[c][i]) <= MATCH)) keep.push(i);
    }
    if (keep.length < xs.length * BORDER_PLAIN_MIN) return { plain: keep.length / xs.length };
  }
  return { plain: keep.length / xs.length, planes };
}

// Grow (or shrink) a mask by r in a square window, two passes.
function dilate(mask, w, h, r) {
  const pass = (src, len, lines, step, lineStep) => {
    const out = new Uint8Array(src.length);
    for (let l = 0; l < lines; l++) {
      let last = -Infinity;
      for (let i = 0; i < len; i++) { const p = l * lineStep + i * step; if (src[p]) last = i; if (i - last <= r) out[p] = 1; }
      last = Infinity;
      for (let i = len - 1; i >= 0; i--) { const p = l * lineStep + i * step; if (src[p]) last = i; if (last - i <= r) out[p] = 1; }
    }
    return out;
  };
  return pass(pass(mask, w, h, 1, w), h, w, w, 1);
}

/**
 * Cut a garment off a plain backdrop.
 *
 * @param {Uint8ClampedArray} px - RGBA bytes (ImageData.data), not modified
 * @param {number} w
 * @param {number} h
 * @returns {{ ok: true, data: Uint8ClampedArray } & Object
 *          | { ok: false, reason: "busy"|"empty"|"faint_edge"|"detail"|"ragged" } & Object}
 */
export function cutFlatBackdrop(px, w, h) {
  const n = w * h;
  if (w < 16 || h < 16) return no("empty");
  const { plain, planes } = readBackdrop(px, w, h);
  if (!planes) return no("busy", { plain });

  // Signed difference from the backdrop, and its size.
  const dist = new Uint8Array(n);
  const drop = new Int16Array(n);   // how much darker, evenly in all channels
  const tint = new Uint8Array(n);   // how far from an even darkening
  const back = (c, x, y) => planes[c][0] + planes[c][1] * (x / w) + planes[c][2] * (y / h);
  for (let y = 0, p = 0; y < h; y++) {
    for (let x = 0; x < w; x++, p++) {
      const d0 = back(0, x, y) - px[p * 4], d1 = back(1, x, y) - px[p * 4 + 1], d2 = back(2, x, y) - px[p * 4 + 2];
      dist[p] = Math.min(255, Math.max(Math.abs(d0), Math.abs(d1), Math.abs(d2)));
      drop[p] = (d0 + d1 + d2) / 3;
      tint[p] = Math.min(255, Math.max(d0, d1, d2) - Math.min(d0, d1, d2));
    }
  }

  // The same darkening with the JPEG grain averaged out, for the two reads that
  // ask how fast it changes.
  const calm = new Float32Array(n);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      let t = 0;
      for (let dy = -w; dy <= w; dy += w) for (let dx = -1; dx <= 1; dx++) t += drop[y * w + x + dy + dx];
      calm[y * w + x] = t / 9;
    }
  }

  // Fill inward from the border. A pixel joins when it matches the backdrop, or
  // when it is the soft shadow beside one: an even darkening, changing slowly.
  const bg = new Uint8Array(n);
  const queue = new Int32Array(n);
  let head = 0, tail = 0;
  const add = (p) => { if (!bg[p]) { bg[p] = 1; queue[tail++] = p; } };
  const soft = (p, from) => drop[p] > 0 && drop[p] <= SHADOW_DROP && tint[p] <= 12
    && Math.abs(calm[p] - calm[from]) <= SHADOW_STEP;
  for (let x = 0; x < w; x++) for (const p of [x, (h - 1) * w + x]) if (dist[p] <= MATCH) add(p);
  for (let y = 0; y < h; y++) for (const p of [y * w, y * w + w - 1]) if (dist[p] <= MATCH) add(p);
  while (head < tail) {
    const p = queue[head++], x = p % w;
    const step = (q) => { if (!bg[q] && (dist[q] <= MATCH || soft(q, p))) add(q); };
    if (x > 0) step(p - 1);
    if (x < w - 1) step(p + 1);
    if (p >= w) step(p - w);
    if (p < n - w) step(p + w);
  }

  // What the border cannot reach: the gap inside a bag's handle, between a
  // sleeve and a body that both run off the frame. Taken only when it is the
  // backdrop exactly, big enough not to be a button, and walled in by a certain
  // edge all round: a white panel shades off into its garment, a gap does not.
  const seen = Uint8Array.from(bg);
  const minHole = Math.max(40, n * 0.0006);
  let holes = 0;
  for (let s = 0; s < n; s++) {
    if (seen[s] || dist[s] > HOLE_MATCH) continue;
    let exact = 0;
    head = 0; tail = 0; queue[tail++] = s; seen[s] = 1;
    while (head < tail) {
      const p = queue[head++], x = p % w;
      if (dist[p] <= HOLE_MATCH) exact++;
      const step = (q) => { if (!seen[q] && (dist[q] <= MATCH || soft(q, p))) { seen[q] = 1; queue[tail++] = q; } };
      if (x > 0) step(p - 1);
      if (x < w - 1) step(p + 1);
      if (p >= w) step(p - w);
      if (p < n - w) step(p + w);
    }
    if (tail < minHole || exact < tail * 0.5) continue;
    const inHole = new Uint8Array(n);
    for (let i = 0; i < tail; i++) inHole[queue[i]] = 1;
    let rim = 0, wall = 0;
    for (let i = 0; i < tail; i++) {
      const p = queue[i], x = p % w, y = (p - x) / w;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h || inHole[ny * w + nx]) continue;
        rim++;
        for (let k = 1; k <= 4; k++) {
          const xx = x + dx * k, yy = y + dy * k;
          if (xx < 0 || yy < 0 || xx >= w || yy >= h) break;
          if (dist[yy * w + xx] >= EDGE_CONTRAST) { wall++; break; }
        }
      }
    }
    if (wall >= rim * 0.9) { holes++; for (let i = 0; i < tail; i++) bg[queue[i]] = 1; }
  }

  // Keep the garment, drop specks: any island under 0.05% of the photo.
  const label = new Uint8Array(n);
  let kept = 0;
  for (let s = 0; s < n; s++) {
    if (bg[s] || label[s]) continue;
    head = 0; tail = 0; queue[tail++] = s; label[s] = 1;
    while (head < tail) {
      const p = queue[head++], x = p % w;
      const step = (q) => { if (!bg[q] && !label[q]) { label[q] = 1; queue[tail++] = q; } };
      if (x > 0) step(p - 1);
      if (x < w - 1) step(p + 1);
      if (p >= w) step(p - w);
      if (p < n - w) step(p + w);
    }
    if (tail < n * 0.0005) for (let i = 0; i < tail; i++) bg[queue[i]] = 1;
    else kept += tail;
  }
  const coverage = kept / n;
  if (coverage < 0.02 || coverage > 0.97) return no("empty", { plain, coverage });

  // Is the outline certain? Walk it and look just inside for real contrast.
  let edge = 0, faint = 0;
  for (let y = 0, p = 0; y < h; y++) {
    for (let x = 0; x < w; x++, p++) {
      if (bg[p]) continue;
      const dx = x > 0 && bg[p - 1] ? 1 : x < w - 1 && bg[p + 1] ? -1 : 0;
      const dy = y > 0 && bg[p - w] ? 1 : y < h - 1 && bg[p + w] ? -1 : 0;
      if (!dx && !dy) continue;
      edge++;
      let best = 0;
      for (let k = 0; k <= 3; k++) {
        const xx = x + dx * k, yy = y + dy * k;
        if (xx < 0 || yy < 0 || xx >= w || yy >= h) break;
        best = Math.max(best, dist[yy * w + xx]);
      }
      if (best < EDGE_CONTRAST) faint++;
    }
  }
  const faintShare = edge ? faint / edge : 1;
  if (faintShare > FAINT_EDGE_MAX) return no("faint_edge", { plain, coverage, faint: faintShare });

  // Was what it removed really backdrop? A backdrop and its shadow are smooth.
  // Folds, seams and hems are not, and a white shirt on white is nothing but.
  // Looked for clear of the garment, where JPEG ringing would read as detail.
  const fg = Uint8Array.from(bg, v => 1 - v);
  const near = dilate(fg, w, h, 9);
  let marks = 0;
  for (let y = 2; y < h - 2; y++) {
    for (let x = 2; x < w - 2; x++) {
      const p = y * w + x;
      if (near[p]) continue;
      if (Math.abs(calm[p + 1] - calm[p - 1]) >= DETAIL_STEP || Math.abs(calm[p + w] - calm[p - w]) >= DETAIL_STEP) marks++;
    }
  }
  const detail = marks / edge;
  if (detail > DETAIL_MAX) return no("detail", { plain, coverage, faint: faintShare, detail });

  // Did the fill get inside? Close the garment over small gaps; backdrop that
  // disappears was threaded through it.
  const r = Math.max(2, Math.round(Math.min(w, h) * 0.008));
  const grown = dilate(fg, w, h, r);
  const shrunk = dilate(Uint8Array.from(grown, v => 1 - v), w, h, r);
  let swallowed = 0;
  for (let p = 0; p < n; p++) if (bg[p] && !shrunk[p]) swallowed++;
  const ragged = swallowed / kept;
  if (ragged > RAGGED_MAX) return no("ragged", { plain, coverage, faint: faintShare, ragged });

  // Soft edge. The outermost pixels are a blend of garment and backdrop: read
  // the garment's colour a few pixels in, solve for the blend, and paint the
  // pixel in the garment's colour so no halo of backdrop comes along.
  const out = new Uint8ClampedArray(px);
  const inner = dilate(bg, w, h, 2);
  const deep = dilate(bg, w, h, 3);
  for (let y = 0, p = 0; y < h; y++) {
    for (let x = 0; x < w; x++, p++) {
      if (bg[p]) { out[p * 4 + 3] = 0; continue; }
      if (!inner[p]) continue;
      let sr = 0, sg = 0, sb = 0, sw = 0;
      for (let dy = -5; dy <= 5; dy++) {
        for (let dx = -5; dx <= 5; dx++) {
          const xx = x + dx, yy = y + dy;
          if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
          const q = yy * w + xx;
          if (deep[q]) continue;
          const k = 1 / (dx * dx + dy * dy);
          sr += px[q * 4] * k; sg += px[q * 4 + 1] * k; sb += px[q * 4 + 2] * k; sw += k;
        }
      }
      if (!sw) continue; // a strap too thin to have an inside: keep it whole
      const f = [sr / sw, sg / sw, sb / sw];
      let dot = 0, len = 0;
      for (let c = 0; c < 3; c++) {
        const b = back(c, x, y);
        dot += (px[p * 4 + c] - b) * (f[c] - b);
        len += (f[c] - b) ** 2;
      }
      if (len < 24 * 24) continue;
      const a = Math.max(0, Math.min(1, dot / len));
      if (a > 0.95) continue;
      out[p * 4 + 3] = Math.round(a * 255);
      for (let c = 0; c < 3; c++) {
        const b = back(c, x, y);
        // Un-blend where the blend is readable, else the garment's own colour.
        out[p * 4 + c] = a > 0.35 ? b + (px[p * 4 + c] - b) / a : f[c];
      }
    }
  }
  return { ok: true, data: out, plain, coverage, faint: faintShare, detail, ragged, holes };
}
