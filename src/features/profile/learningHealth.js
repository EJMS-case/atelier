// ── WHAT ATELIER IS LEARNING FROM — one line per signal, in Style Profile ────
// Owner, 2026-12-08, after a sweep found three signals quietly frozen for
// months (the worn log stopped in August and froze the fingerprint, the
// anti-repeat and occasion memory; the trend brief said "researched" with no
// sources; 302 pieces had no formality): "How do we ensure this doesn't happen
// again". The class checks in the test suites hold the code; this card holds
// the DATA. Each row says what Atelier is reading right now, in numbers she
// can check, and flags the one that has gone quiet, so a stale signal shows
// on her phone rather than in the next audit.
//
// Pure: every input is handed in (App and Style Profile already hold them);
// the last Style Me tap's numbers come from the validator's local record.

import { isGarment } from "../../constants/taxonomy.js";
import { formalityFiled, formalityFromLine } from "../../utils/item-helpers.js";

// The style read rebuilds itself every this-many new looks (App's mount check).
export const FINGERPRINT_REFRESH_EVERY = 10;
// The validator writes the last tap's numbers here (per device).
export const STYLE_ME_LAST_KEY = "atelier_style_me_last";

const DAY = 86400000;
const daysBetween = (aIso, now) => Math.floor((now.getTime() - Date.parse(aIso)) / DAY);
const shortDate = (iso) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

/**
 * @returns {{ key, label, value, quiet: boolean, hint?: string }[]}
 *   `quiet` = this signal has stopped feeding Atelier and needs a look.
 */
export function learningHealth({
  wornRecord = null,        // wornLooks(plans, logs): newest first
  fingerprint = null,       // { text, source_count, generated_at }
  lookCount = null,         // lookHistory(plans, logs).length (what the read counts)
  trend = null,             // the stored trend brief
  trendVerified = false,    // briefIsVerified(trend)
  trendStale = false,       // trendBriefIsStale(trend)
  lessons = [],             // chat lessons, newest last
  wardrobe = [],
  lastTap = null,           // readLastStyleMe()
  now = new Date(),
} = {}) {
  const rows = [];

  // 1. The worn record — the calendar plus the logs. Everything else learns
  //    from it, so it leads.
  if (Array.isArray(wornRecord)) {
    const since = new Date(now.getTime() - 30 * DAY).toISOString().slice(0, 10);
    const recent = wornRecord.filter(l => (l.date_worn || "") >= since).length;
    const newest = wornRecord[0]?.date_worn || null;
    const age = newest ? daysBetween(newest, now) : null;
    rows.push({
      key: "worn",
      label: "What you wore",
      value: newest
        ? `${recent} look${recent === 1 ? "" : "s"} in the last 30 days · newest ${shortDate(newest)}`
        : "nothing yet",
      quiet: age == null || age > 14,
      hint: "Your planner days are the record. A day you plan and wear teaches Atelier what you reach for.",
    });
  }

  // 2. The style read (fingerprint).
  {
    const have = fingerprint?.source_count || 0;
    const fresh = typeof lookCount === "number" ? Math.max(0, lookCount - have) : null;
    const when = fingerprint?.generated_at ? shortDate(fingerprint.generated_at) : null;
    rows.push({
      key: "fingerprint",
      label: "Your stylist's read",
      value: fingerprint?.text
        ? `from ${have} looks${when ? ` · written ${when}` : ""}${fresh != null ? ` · ${fresh} new since` : ""}`
        : "not written yet",
      // It rebuilds at FINGERPRINT_REFRESH_EVERY new looks; twice that and
      // it has stopped rebuilding (the August freeze read 369 against 72).
      quiet: !fingerprint?.text || (fresh != null && fresh >= FINGERPRINT_REFRESH_EVERY * 2),
      hint: `It rewrites itself every ${FINGERPRINT_REFRESH_EVERY} new looks.`,
    });
  }

  // 3. What reads current.
  rows.push({
    key: "trend",
    label: "What reads current",
    value: !trend?.text
      ? "not researched yet"
      : `${trend.season || "this season"} · ${trendVerified ? "researched" : "written without a live search"}${trend.generated_at ? ` ${shortDate(trend.generated_at)}` : ""}`,
    quiet: !trend?.text || !trendVerified || trendStale,
    hint: trendVerified ? "Refreshes when the season turns." : "Atelier retries the research once a day.",
  });

  // 4. What you've told it in conversation.
  rows.push({
    key: "lessons",
    label: "From your chats",
    value: lessons.length ? `${lessons.length} lesson${lessons.length === 1 ? "" : "s"} kept · newest: "${String(lessons[lessons.length - 1]).slice(0, 60)}${String(lessons[lessons.length - 1]).length > 60 ? "…" : ""}"` : "none yet",
    quiet: false,
  });

  // 5. Formality — filed, read from your line, or unknown.
  {
    const garments = (wardrobe || []).filter(isGarment);
    let filed = 0, read = 0;
    for (const it of garments) {
      if (formalityFiled(it) != null) filed++;
      else if (formalityFromLine(it)) read++;
    }
    const unknown = garments.length - filed - read;
    rows.push({
      key: "formality",
      label: "Formality",
      value: `${filed} of ${garments.length} garments filed · ${read} read from your line · ${unknown} unknown`,
      quiet: unknown > garments.length / 4,
      hint: "Closet › Select › Select unfiled › Formality files many at once.",
    });
  }

  // 6. The last Style Me tap on this device.
  if (lastTap?.at) {
    const total = (lastTap.inputTokens || 0) + (lastTap.cacheRead || 0) + (lastTap.cacheWrite || 0);
    const pct = total ? Math.round(((lastTap.cacheRead || 0) / total) * 100) : 0;
    const secs = lastTap.firstTokenMs != null ? (lastTap.firstTokenMs / 1000).toFixed(1) : null;
    // The second look: the score each look got, and what was done about it.
    const reads = (Array.isArray(lastTap.secondLook) ? lastTap.secondLook : []).map(r =>
      r.score == null ? "didn't finish" : `${r.score}${r.outcome === "changed" ? ", improved before you saw it" : ""}`);
    rows.push({
      key: "styleme",
      label: "Last Style Me tap",
      value: `${shortDate(lastTap.at)} · ${pct}% of your closet read from memory${secs ? ` · stylist started in ${secs}s` : ""}${reads.length ? ` · second look: ${reads.join("; ")}` : ""}${lastTap.rested ? ` · ${lastTap.rested} piece${lastTap.rested === 1 ? "" : "s"} it was asked to rest` : ""}`,
      // A repeat tap in one room should read the closet from memory; a
      // look built from rested pieces means rotation is slipping.
      quiet: (lastTap.rested || 0) >= 2,
      hint: "The first tap in a room writes the closet to memory; the next few read it.",
    });
  }

  return rows;
}

export function readLastStyleMe() {
  try { return JSON.parse(localStorage.getItem(STYLE_ME_LAST_KEY) || "null"); } catch { return null; }
}
