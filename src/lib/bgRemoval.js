// ── BACKGROUND REMOVAL ───────────────────────────────────────────────────────
// Everything runs on her device: no key, no credits, no service that can close.
// (Remove.bg was first in line until its API shut down on 2026-12-01.)
//
//   1. A photo that is already cut out (iPhone's press-and-hold) is left alone.
//   2. utils/flat-backdrop.js cuts a garment off a plain backdrop, the photo a
//      store publishes. Instant, and it declines anything it is unsure of.
//   3. @imgly/background-removal, a model run in the browser, takes the rest.
//      It is an ~88 MB download the first time.
//
// On failure the original comes back with has_bg: true, so callers can treat
// that as "removal didn't happen" and never overwrite the only copy.
//
// QUALITY GATE (2026-08-19, owner screenshot): the model can "succeed" with a
// ghost matte: her brown tote came back with opaque handles and the whole body
// at ~15–20% alpha. Every cutout is assessed (assessCutout → assessAlphaMatte)
// and a ghost is rejected.

import { blobToDataUrl, assessCutout, compressImage, cutPlainBackdrop, PHOTO_MAX_DIM } from "../utils/images.js";
import { logAiError } from "./ai/logError.js";

/**
 * @typedef {Object} BgResult
 * @property {string}  image    - data URL (transparent PNG if stripped, otherwise original)
 * @property {boolean} has_bg   - true if the original background is still present
 * @property {string}  source   - "already" | "backdrop" | "imgly" | "original"
 * @property {string}  [reason] - when has_bg: "bad_matte" | "failed"
 */

/**
 * Strip the background from a clothing photo.
 *
 * @param {string} base64DataUrl
 * @returns {Promise<BgResult>}
 */
export async function stripBackground(base64DataUrl) {
  // Every caller stores at PHOTO_MAX_DIM, so work at it: a 12MP original would
  // only cost the phone memory. PNG, so an existing cutout keeps its alpha.
  const photo = await compressImage(base64DataUrl, PHOTO_MAX_DIM, 0.9, true);

  const before = await assessCutout(photo);
  if (before && before.coverage < 0.98) return { image: photo, has_bg: false, source: "already" };

  const cut = await cutPlainBackdrop(photo);
  if (cut.ok && !(await matteIsBad(cut.image))) {
    return { image: cut.image, has_bg: false, source: "backdrop" };
  }

  let reason, error;
  try {
    const image = await imglyStrip(photo);
    if (!(await matteIsBad(image))) return { image, has_bg: false, source: "imgly" };
    reason = "bad_matte";
    error = "imgly returned a ghosted matte";
  } catch (e) {
    reason = "failed";
    error = e;
  }
  // She sees "couldn't separate it"; the row says which step gave up and why.
  console.warn("[bgRemoval] kept the original:", cut.reason, error);
  logAiError("bg_removal", { reason, backdrop: cut.reason || "ghost" }, error);
  return { image: base64DataUrl, has_bg: true, source: "original", reason };
}

// True only when the cutout is confidently ghosted. An unreadable matte
// (assessCutout → null) fails OPEN — no evidence, no rejection.
async function matteIsBad(image) {
  const verdict = await assessCutout(image);
  return verdict ? !verdict.ok : false;
}

async function imglyStrip(base64DataUrl) {
  // Dynamic import: Vite splits @imgly (and its onnx runtime) into lazy chunks
  // that only fetch when this line runs.
  const mod = await import("@imgly/background-removal");
  const blob = await mod.removeBackground(base64DataUrl);
  return await blobToDataUrl(blob);
}
