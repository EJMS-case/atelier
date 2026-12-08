// ── STYLE FINGERPRINT ────────────────────────────────────────────────────────
// Summarizes ALL of the user's worn + planned outfits into a short list of
// observed patterns ("she pairs burgundy with navy in 70% of Work looks").
// The summary is fed back into the stylist prompt as a SOFT preference — it
// biases generation toward her actual habits without becoming a hard rule
// that errors out when an occasion calls for something new.
//
// Source: every row in `outfit_logs` + every row in `planned_outfits`. The
// user explicitly asked for ALL history (not just recent N) — sample size
// matters for trustworthy color/silhouette signal.
//
// Output: a plain-text block of 4–8 short bullet observations.

import { anthropicFetch } from "../../lib/ai/toolUse.js";
import { asArray } from "../../lib/multitag.js";
import { MODEL_STANDARD } from "../../constants/models.js";
import { summarizeLookEdits } from "./lookEdits.js";
import { lookHistory } from "../wear/wearApi.js";
import { sigOf } from "../planner/outfits.js";

// Compact one-line representation of an outfit. Resolves garment_ids to the
// minimum metadata Claude needs to spot patterns: category, color, brand,
// subcategory. Skip image/notes — they'd blow the context for no signal.
// Multi-tagged outfits surface every tag joined with "+", giving the AI
// signal about patterns that span contexts (e.g. "navy column outfit for
// Work + Work Dinner" is one entry, not two).
function compactOutfit({ date, occasionLabel, weatherLabel, garment_ids = [], built = false }, itemMap) {
  const pieces = garment_ids
    .map(id => itemMap[id])
    .filter(Boolean)
    .map(it => {
      const color = it.color || it.color_family || "";
      const sub   = it.subcategory || it.category || "";
      const brand = it.brand ? ` (${it.brand})` : "";
      return `${color ? color + " " : ""}${sub}${brand}`.trim();
    });
  if (pieces.length === 0) return null;
  const meta = [date || "?", occasionLabel || "?", weatherLabel || "", built ? "[built by you]" : ""].filter(Boolean).join(" | ");
  return `${meta} — ${pieces.join(", ")}`;
}

/**
 * Generate the style fingerprint from ALL worn + planned outfits.
 *
 * @param {Object}  params
 * @param {Object[]} params.items   - full wardrobe (used to resolve garment_ids)
 * @param {Object[]} params.logs    - every row from `outfit_logs`
 * @param {Object[]} params.plans   - every row from `planned_outfits`
 * @param {Object[]} params.edits   - `look_edits` rows (her in-place editor
 *                                    corrections) — optional; adds a
 *                                    corrections section to the read
 * @param {string}   params.apiKey  - Anthropic key
 * @returns {Promise<{ text: string, source_count: number, generated_at: string }>}
 */
export async function generateStyleFingerprint({ items, logs = [], plans = [], edits = [], lessons = [], apiKey }) {
  if (!apiKey) throw new Error("Anthropic API key required");

  const itemMap = {};
  (items || []).forEach(it => { itemMap[it.id] = it; });

  // Logs + every planner look, each with its own tags, a pin and its log for
  // the same day and pieces once — lookHistory, the same list App counts to
  // decide when this read is stale (a log-only count never caught up with
  // `source_count`, so the read only refreshed by hand, 2026-12-08 sweep).
  // Plus every look she SAVED without wearing it (a builder save, a Style Me
  // ♥): her clearest statement of taste, and the only rows carrying
  // `[built by you]`. lookHistory keeps dated rows only, and reading it alone
  // dropped them (review, 2026-12-08). A saved look she later wore is counted
  // once, as the worn one.
  const dated = lookHistory(plans, logs);
  const datedSigs = new Set(dated.map(r => sigOf(r.garment_ids)));
  const savedOnly = [];
  const savedSigs = new Set();
  for (const l of logs || []) {
    const ids = Array.isArray(l?.garment_ids) ? l.garment_ids : [];
    const sig = sigOf(ids);
    if (l?.date_worn || !sig || datedSigs.has(sig) || savedSigs.has(sig)) continue;
    savedSigs.add(sig);
    savedOnly.push({ date_worn: null, garment_ids: ids, occasion: l.occasion || null, occasions: Array.isArray(l.occasions) ? l.occasions : [],
      weather: l.weather || null, weathers: Array.isArray(l.weathers) ? l.weathers : [], source: l.source || null });
  }
  const rows = [...dated, ...savedOnly].map(r => {
    const occList = r.occasions.length ? r.occasions : asArray(r.occasion);
    const wxList  = r.weathers.length  ? r.weathers  : asArray(r.weather);
    return {
      date: r.date_worn || "saved",
      // Join multi-tagged contexts with "+" so the AI sees "Work+Travel"
      // as one cross-context outfit (vs two duplicates).
      occasionLabel: occList.join("+"),
      weatherLabel:  wxList.join("+"),
      garment_ids:   r.garment_ids,
      // A look she assembled by hand outranks a generated one as taste.
      built: r.source === "builder",
    };
  });

  const lines = rows.map(r => compactOutfit(r, itemMap)).filter(Boolean);
  if (lines.length < 5) {
    throw new Error(`Not enough outfit history yet — log or plan at least 5 outfits first (currently ${lines.length}).`);
  }

  // Her direct corrections to suggested looks — the highest-signal data the
  // app has. Capped tighter than the outfit lines: 12 collapsed lessons is
  // plenty for the model to read a correction pattern.
  const editLines = summarizeLookEdits(edits, items, { maxLines: 12 });
  const editsSection = editLines.length > 0
    ? `\n\nHer direct corrections to suggested looks (swap = what she took out → what she chose instead; ×N = same correction N times):\n${editLines.join("\n")}`
    : "";

  // What she has told her stylist in conversation (learning.js chat lessons):
  // her own words, so they outrank inference. Shown so the read can confirm
  // or qualify a habit against what she has actually said.
  const lessonLines = (Array.isArray(lessons) ? lessons : []).filter(Boolean).slice(-15);
  const lessonsSection = lessonLines.length > 0
    ? `\n\nWhat she has told her stylist in conversation (her own words, distilled — these outrank inference from history):\n${lessonLines.map(l => `• ${l}`).join("\n")}`
    : "";

  const prompt = `You are summarizing this client's personal style patterns from her actual outfit history. She will READ this — write every line TO her, in the second person ("You anchor Work looks in one hue…"), never "she" or "her". Output 4-8 short observations as plain prose — one per line, prefixed with "•". Each observation should be one sentence, ≤22 words. Focus on:

- Color TECHNIQUE she defaults to (tonal layering, monochrome, complementary, color-blocking, neutral-plus-one-pop) — describe the METHOD, not just the pair. Every color in her closet is approved; the signal is HOW she combines them.
- Silhouette / proportion habits per occasion (e.g. "leans column for Work, volume below for Date Night")
- Fabric and texture pairings she gravitates toward (matte × sheen, leather × knit, etc.)
- Finishing choices she repeats (heels vs flats, bag style, belt usage)
- Pieces she returns to often, or sets she always wears together
- Notable absences (what she NEVER pairs)${editLines.length > 0 ? `\n- Corrections she keeps making to suggestions (what she consistently swaps out or in, per occasion) — a repeated correction is a settled preference of yours` : ""}

Do NOT:
- Treat any color as "her favorite" — the whole closet is chosen and approved. Describe pairing technique only.
- Quote specific item names or brands as prescriptive ("always wear the X blazer") — speak in patterns
- List occasions/weathers without a pattern attached
- Pad with generic styling advice
- Use bullets beyond "•" or any numbered list
- Write about her in the third person — every line says "you"

Outfits (${lines.length} total — date | occasion | weather — pieces; a line tagged [built by you] is one she assembled herself, piece by piece — weight those most):
${lines.join("\n")}${editsSection}${lessonsSection}`;

  const res = await anthropicFetch({
    model: MODEL_STANDARD,
    max_tokens: 600,
    messages: [{ role: "user", content: prompt }],
  }, { apiKey });
  const data = await res.json();
  const text = (data.content || []).map(b => b.text || "").join("").trim();
  if (!text) throw new Error("Empty fingerprint");

  return {
    text,
    // The history it read, as App counts it (lookHistory), so the stale
    // check compares like with like.
    // Dated looks only: App's stale check counts lookHistory, so a count
    // that included the undated saves would sit ahead of it and never refresh.
    source_count: dated.length,
    generated_at: new Date().toISOString(),
  };
}
