// ── THE SECOND LOOK ──────────────────────────────────────────────────────────
// Owner, 2026-12-27: "Why doesn't 'style me' use the same rules as
// 'evaluator'?" It read the same standard, but nothing scored what it built:
// a look went to the screen on the generator's own word. Now each look is read
// once more, cold, on Evaluate's scale (SCORE_SCALE) with the same LOOK FACTS
// Evaluate reads, before she sees it. An 8 or higher ships as it is; under 8,
// the stylist changes as few pieces as it takes. One read, never a loop.
//
// The call reuses the generation's cached prefix (preamble, inventory, photos,
// request), so it must keep the same model, tool and effort: a different tool
// or effort re-sends the whole closet. An answer of 8+ carries no look, only
// the number, which is what keeps the common case short.
//
// Pure: the call and the checks on a changed look live in styling-validator.js.

import { SCORE_SCALE } from "../features/stylist/standardLines.js";

export const SECOND_LOOK_BAR = 8;
// She is waiting on this read. Past this the look ships as it was.
export const SECOND_LOOK_MS = 15000;

/**
 * @param {Object} a
 * @param {{ id: string, name: string }[]} a.pieces  the look, by W-ID
 * @param {string}   [a.rationale]  the card's text
 * @param {string}   [a.facts]      readLook().text for this look
 * @param {string[]} [a.taken]      W-IDs in the other looks of this answer
 * @param {string[]} [a.keep]       W-IDs she asked for that this look carries
 */
export function composeSecondLook({ pieces, rationale = "", facts = "", taken = [], keep = [] }) {
  return [
    `SECOND LOOK. The request above has been answered; do not build a new set of looks. This is one look from that answer. Read it cold, as if someone else styled it, against the photos and THE STANDARD, for the same room and forecast.`,
    `THE LOOK:\n${pieces.map(p => `${p.id} | ${p.name}`).join("\n")}${rationale ? `\nThe card says: ${rationale}` : ""}`,
    facts,
    `Give it the score you would give on her Evaluate screen, in the tool's \`score\` field. ${SCORE_SCALE}`,
    `- ${SECOND_LOOK_BAR} or higher: return only \`score\`, with \`looks\` as an empty array. Do not repeat the look.
- Under ${SECOND_LOOK_BAR}: \`score\` is the look as it stands, and \`looks\` holds exactly one look: this one, fixed. Change as few pieces as it takes to be an ${SECOND_LOOK_BAR} or better, only for pieces in the inventory above, never one listed as resting. List every piece of the finished look, and write its card text fresh for what she will now see, with no mention of a score, a change or an earlier version.${keep.length ? ` She asked for ${keep.join(", ")}: keep ${keep.length > 1 ? "them" : "it"}.` : ""}${taken.length ? ` Already in her other look, so not available: ${taken.join(", ")}.` : ""}`,
    `Be as honest as you would be in the fitting room: a correct, quiet look can be an 8, a merely safe one is not.`,
  ].filter(Boolean).join("\n\n");
}

/** The number off the tool call, or null when it carries none. */
export function readScore(input) {
  const n = Number(input?.score);
  return input?.score != null && input.score !== "" && n >= 1 && n <= 10 ? n : null;
}
