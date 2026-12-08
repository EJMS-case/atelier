// ── F1 — APPLY AI DETECTION TO A QUEUED UPLOAD ───────────────────────────────
// Rule: only overwrite fields that still equal their upload defaults. Any
// field the user has already edited is left alone. This prevents the AI from
// clobbering manual input when detection lands after the user has started
// typing.

import { MISC_CATEGORY, capitalizeWords } from "../../constants/taxonomy.js";
import { formalityFiled, onFormalityScale } from "../../utils/item-helpers.js";

/**
 * @param {Object} queueItem  - the current state of a BulkAddView queue entry
 * @param {Object} detection  - the sanitized result from autoDetectItem()
 * @returns {Object}          - the merged queue entry (same shape as input)
 */
export function applyDetection(queueItem, detection) {
  if (!detection) return queueItem;
  // The Misc holding room is filed by hand and carries no styling metadata —
  // an AI-proposed color/material/pattern on a row she deliberately parked
  // there is noise. (The model can't propose Misc itself: the auto-detect
  // taxonomy is STYLING_TAXONOMY, which omits it.)
  if (queueItem.category === MISC_CATEGORY) return queueItem;
  const next = { ...queueItem };

  // Category: only if still the default "Tops" AND subcategory blank — proxy
  // for "user hasn't touched it yet".
  if (detection.category && queueItem.category === "Tops" && !queueItem.subcategory) {
    next.category = detection.category;
    if (detection.subcategory) next.subcategory = detection.subcategory;
  } else if (detection.subcategory && !queueItem.subcategory && detection.category === queueItem.category) {
    // Same category already picked — still safe to fill the subcategory
    next.subcategory = detection.subcategory;
  }

  // Name defaults to "" on upload (filenames made garbage titles) — the AI's
  // proposed title fills it unless the user already typed one.
  if (detection.name && !queueItem.name) next.name = detection.name;
  // Colour and material land capitalised, the way she types them (the
  // photo read answers lowercase); the pattern stays the stored lowercase.
  if (detection.primary_color && !queueItem.color) next.color = capitalizeWords(detection.primary_color);
  if (detection.brand && !queueItem.brand) next.brand = detection.brand;
  if (detection.material && !queueItem.material) next.material = capitalizeWords(detection.material);
  if (detection.pattern && !queueItem.pattern) next.pattern = String(detection.pattern).toLowerCase();
  // Formality: a proposal on the app's 1–8 scale, shown in the row's select
  // for her to keep or change. Only a value on the scale lands
  // (onFormalityScale), and only where the row is still unfiled
  // (formalityOf: null / "" / undefined).
  const proposedFormality = onFormalityScale(detection.formality);
  if (proposedFormality != null && formalityFiled(queueItem) == null) next.formality = proposedFormality;
  if (typeof detection.confidence === "number") next.detection_confidence = detection.confidence;

  return next;
}
