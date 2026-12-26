// ── IMAGE HELPERS ────────────────────────────────────────────────────────────
// Canvas-based compression, data-URL conversion, alpha-bbox helpers. Use
// `stripBackground` in lib/bgRemoval.js for background removal: it runs the
// plain-backdrop cutter below, then the model, and rejects a bad result.

import { assessAlphaMatte } from "./alpha-matte.js";
import { cutFlatBackdrop } from "./flat-backdrop.js";

// Longest edge kept for a stored garment cutout. Every write path (bulk add,
// the Settings trim/re-cut passes, the background drip) uses this ONE value —
// they must agree, because a re-trim at a smaller cap would silently downscale
// a sharper photo the upload path had just saved.
//
// Raised 600 → 1000 (2026-08-02): once builder boxes hugged the garment instead
// of its padding, pieces rendered up to ~2x larger and 600px cutouts visibly
// softened. compressImage never upscales, so this only sharpens NEW photos —
// the detail already discarded from existing items can't be recovered.
export const PHOTO_MAX_DIM = 1000;

export function compressImage(dataUrl, maxDim = 400, quality = 0.6, transparent = false) {
  return new Promise((resolve) => {
    if (!dataUrl) { resolve(null); return; }
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      let w = img.width, h = img.height;
      if (w > maxDim || h > maxDim) {
        if (w > h) { h = Math.round(h * maxDim / w); w = maxDim; }
        else       { w = Math.round(w * maxDim / h); h = maxDim; }
      }
      canvas.width = w; canvas.height = h;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(img, 0, 0, w, h);
      const out = transparent ? canvas.toDataURL("image/png") : canvas.toDataURL("image/jpeg", quality);
      releaseCanvas(canvas);
      // A canvas the phone could not back answers "data:," — keep the input.
      resolve(isEncodedImage(out) ? out : dataUrl);
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

// Blob → data URL. Shared by imageToBase64, bgRemoval, and Settings so the
// FileReader plumbing (with its error path) exists exactly once.
export function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

export async function imageToBase64(src) {
  if (!src) return null;
  if (src.startsWith("data:")) return src;
  const res = await fetch(src);
  // A dead photo (404/403 from an old host) must fail here, not become a
  // thumbnail: the error page's bytes made a 0-byte thumb that drew a "?"
  // over the Black cardigan Top for five months (2026-11-22).
  if (!res.ok) throw new Error(`Image fetch failed (HTTP ${res.status})`);
  const blob = await res.blob();
  if (!blob.size || !String(blob.type || "image/").startsWith("image/")) throw new Error("Not an image");
  return blobToDataUrl(blob);
}

// Compute the alpha bounding box of an image — the smallest rectangle that
// contains every non-transparent pixel. Used to tightly crop transparent
// PNGs so the surrounding empty space doesn't leak into collages and the
// builder canvas.
//
// Returns { x, y, w, h } in pixel coordinates relative to img.naturalWidth/Height,
// or null when the image is fully opaque or can't be sampled (CORS-tainted).
// `alphaThreshold` defaults to 12 (≈5% alpha) — anti-aliased fringe still
// counts as "content" so we don't shave letterforms off a printed tee.
// Hand a scratch canvas's backing store back now rather than at GC. iOS Safari
// caps the canvas memory a page may hold; past the cap it does not throw — a
// new canvas silently gets no buffer and toDataURL answers "data:,". A day
// sheet that scanned a dozen 1000px photos and kept every canvas alive drew
// its two largest pieces as broken "?" images (2026-10-21).
export function releaseCanvas(canvas) {
  if (!canvas) return;
  canvas.width = 0; canvas.height = 0;
}

// A data URL a canvas really encoded. "data:," is WebKit's answer for a canvas
// with no backing store; caching it would draw a broken image all session.
export function isEncodedImage(url) {
  return typeof url === "string" && /^data:image\/[a-z]+;base64,./.test(url);
}

export function getAlphaBbox(img, alphaThreshold = 12) {
  let canvas = null;
  try {
    const w = img.naturalWidth, h = img.naturalHeight;
    if (!w || !h) return null;
    canvas = document.createElement("canvas");
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(img, 0, 0);
    const data = ctx.getImageData(0, 0, w, h).data;
    let minX = w, minY = h, maxX = -1, maxY = -1;
    // Scan strides — full pixel walk is ~1ms per 100k pixels, fine for
    // 1000x1000 PNGs and runs once per item per session (cached by caller).
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const alpha = data[(y * w + x) * 4 + 3];
        if (alpha > alphaThreshold) {
          if (x < minX) minX = x;
          if (y < minY) minY = y;
          if (x > maxX) maxX = x;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (maxX < 0) return null; // fully transparent — nothing to crop
    // If the bbox already covers ~the whole canvas, return null so callers
    // can skip the crop overhead entirely.
    const tight = (maxX - minX + 1) * (maxY - minY + 1);
    const full  = w * h;
    if (tight / full > 0.95) return null;
    return { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 };
  } catch {
    // Tainted canvas (CORS) — caller falls back to rendering the full image.
    return null;
  } finally {
    releaseCanvas(canvas);
  }
}

// Trim transparent borders off an image data URL. Returns a new data URL with
// the visible content centered in a tightly-fit canvas. Used at upload time
// so saved photos don't carry transparent padding forward. Falls back to the
// original URL when no bbox is found (e.g. opaque JPEG, fully transparent).
export async function trimTransparentBorders(dataUrl) {
  if (!dataUrl) return dataUrl;
  return new Promise((resolve) => {
    const img = new Image();
    // Enable pixel reads when handed a same-CORS URL directly (callers usually
    // pass a data: URL, for which this is a harmless no-op). Without it, a
    // cross-origin URL taints the canvas and the crop is silently skipped.
    img.crossOrigin = "anonymous";
    img.onload = () => {
      const bbox = getAlphaBbox(img);
      if (!bbox) { resolve(dataUrl); return; }
      // Add a 2% margin so the trimmed item doesn't render edge-to-edge in
      // the closet grid; looks tidier next to other tiles.
      const margin = Math.round(Math.max(bbox.w, bbox.h) * 0.02);
      const outW = bbox.w + margin * 2;
      const outH = bbox.h + margin * 2;
      const c = document.createElement("canvas");
      c.width = outW; c.height = outH;
      const ctx = c.getContext("2d");
      ctx.drawImage(img, bbox.x, bbox.y, bbox.w, bbox.h, margin, margin, bbox.w, bbox.h);
      const out = c.toDataURL("image/png");
      releaseCanvas(c);
      resolve(isEncodedImage(out) ? out : dataUrl);
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

// Load a data URL and run the pure alpha-matte assessor over its pixels.
// Returns the assessment object, or null when the pixels can't be read
// (decode failure, CORS taint) — callers must FAIL OPEN on null: an
// unreadable matte is not evidence of a bad one.
export function assessCutout(dataUrl) {
  return new Promise((resolve) => {
    if (!dataUrl) { resolve(null); return; }
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      try {
        const w = img.naturalWidth, h = img.naturalHeight;
        if (!w || !h) { resolve(null); return; }
        const canvas = document.createElement("canvas");
        canvas.width = w; canvas.height = h;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0);
        const data = ctx.getImageData(0, 0, w, h).data;
        releaseCanvas(canvas);
        resolve(assessAlphaMatte(data, w, h));
      } catch {
        resolve(null); // tainted canvas / OOM — can't judge, fail open
      }
    };
    img.onerror = () => resolve(null);
    img.src = dataUrl;
  });
}

// Run the plain-backdrop cutter (flat-backdrop.js) over a data URL. Answers
// { ok: true, image } or { ok: false, reason }; never throws.
export function cutPlainBackdrop(dataUrl) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      try {
        const w = canvas.width = img.naturalWidth, h = canvas.height = img.naturalHeight;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0);
        const cut = cutFlatBackdrop(ctx.getImageData(0, 0, w, h).data, w, h);
        if (!cut.ok) { resolve({ ok: false, reason: cut.reason }); return; }
        const done = ctx.createImageData(w, h);
        done.data.set(cut.data);
        ctx.putImageData(done, 0, 0);
        const out = canvas.toDataURL("image/png");
        resolve(isEncodedImage(out) ? { ok: true, image: out } : { ok: false, reason: "canvas" });
      } catch {
        resolve({ ok: false, reason: "canvas" });
      } finally {
        releaseCanvas(canvas);
      }
    };
    img.onerror = () => resolve({ ok: false, reason: "unreadable" });
    img.src = dataUrl;
  });
}

// Sample the four corner pixels of an image; if any alpha < 250 we treat it as
// already transparent. Used to backfill the has_bg flag for legacy items that
// were uploaded before the flag existed.
// Returns: true (transparent) | false (opaque) | null (CORS / fetch fail).
export function detectTransparency(imgUrl) {
  return new Promise((resolve) => {
    if (!imgUrl) { resolve(null); return; }
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        const w = canvas.width = img.width;
        const h = canvas.height = img.height;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0);
        const corners = [
          ctx.getImageData(0, 0, 1, 1).data,
          ctx.getImageData(w - 1, 0, 1, 1).data,
          ctx.getImageData(0, h - 1, 1, 1).data,
          ctx.getImageData(w - 1, h - 1, 1, 1).data,
        ];
        releaseCanvas(canvas);
        const anyTransparent = corners.some(p => p[3] < 250);
        resolve(anyTransparent);
      } catch {
        // Tainted canvas (CORS) — can't read pixels. Caller leaves flag alone.
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = imgUrl;
  });
}
