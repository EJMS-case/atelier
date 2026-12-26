// ── STYLE PROFILE ────────────────────────────────────────────────────────────
// Her stylist's file on her, opened from Home's "Your stylist's file & tools"
// section (owner, 2026-09-17: anything that isn't a true setting lives on
// Home; she first chose "Inside Home" on 2026-08-19). One place that holds —
//   · Style Fingerprint ("your stylist's read") + refresh, now with a
//     freshness line (how many new looks since the last read),
//   · Color pairings editor + SUGGESTED pairs derived from her loved looks
//     (deterministic, zero AI calls — families that co-occur in looks she
//     hearted and aren't already on her list),
//   · Style modes, and About Me (body + context fields).
// Settings keeps only plumbing (account, keys, photo tools, sync). All
// persistence: prefs/About Me in localStorage via storage.js (per-device),
// fingerprint, standing preferences and chat lessons in user_settings.

import { useEffect, useMemo, useState } from "react";
import { s } from "../../ui/styles.js";
import { sb } from "../../lib/supabase.js";
import { loadStylePrefs, saveStylePrefs, loadAboutMe, saveAboutMe } from "../../utils/storage.js";
import { generateStyleFingerprint } from "../stylist/styleFingerprint.js";
import { useSettingCopy } from "../../lib/settingCopy.js";
import {
  loadStandingPreferences, saveStandingPreferences, loadChatLessons, saveChatLessons, STYLE_NOTES_KEY, CHAT_LESSONS_KEY,
} from "../stylist/learning.js";
import { loadTrendBrief, generateTrendBrief, trendBriefIsStale, briefIsVerified } from "../stylist/trendBrief.js";
import { getSleeveType, pieceKindLine } from "../../utils/item-helpers.js";
import { fetchAllPlans } from "../planner/plannerApi.js";
import { familyForColorString } from "../../constants/color.js";
import { resolveItemIds } from "../../utils/item-helpers.js";
import { autoColorPairs, hexForColorLabel } from "../../utils/wardrobe-coverage.js";
import { auditCloset, ISSUE_LABELS, CRITICAL_ISSUES } from "./dataAudit.js";
import { isGarment } from "../../constants/taxonomy.js";
import { PALETTE } from "../../constants/palette.js";
import { learningHealth, readLastStyleMe } from "./learningHealth.js";

// Families that ground a look rather than color-block it — suggestions pair
// the actual colors, so neutrals sit out.
const NEUTRAL_FAMILIES = new Set(["Black", "Gray", "Brown", "Neutrals", "White"]);

// Pairs of non-neutral color families that co-occur inside looks she LOVED,
// most-frequent first, excluding pairs (in either order) already on her list.
function suggestPairsFromLoved(lovedLooks, wardrobe, existingPairs) {
  const existing = new Set(
    (existingPairs || []).map(p =>
      p.toLowerCase().split("+").map(x => x.trim()).sort().join("+")
    )
  );
  const counts = new Map();
  (lovedLooks || []).forEach(ll => {
    const fams = [...new Set(
      // Loved looks are RECORDS — resolve against the wardrobe, not this closet.
      resolveItemIds(wardrobe, ll.garment_ids)
        .map(it => familyForColorString(it.color || ""))
        .filter(f => f && !NEUTRAL_FAMILIES.has(f))
    )].sort();
    for (let i = 0; i < fams.length; i++) {
      for (let j = i + 1; j < fams.length; j++) {
        const key = `${fams[i]}+${fams[j]}`;
        counts.set(key, (counts.get(key) || 0) + 1);
      }
    }
  });
  return [...counts.entries()]
    .filter(([key]) => !existing.has(key.toLowerCase()))
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([key]) => key.replace("+", " + "));
}

export default function StyleProfileView({
  items = [], wardrobe = [], apiKey, styleFingerprint, setStyleFingerprint,
  lovedLooks = [], logCount = null, wornRecord = null, onBack, onEditItem, onNavigate, onLineWritten,
}) {
  const [prefs, setPrefs] = useState(() => loadStylePrefs());
  const [newPair, setNewPair] = useState("");
  const [aboutMe, setAboutMe] = useState(() => loadAboutMe());
  const [fpRunning, setFpRunning] = useState(false);
  const [fpError, setFpError] = useState("");

  const updatePrefs = (updated) => { setPrefs(updated); saveStylePrefs(updated); };

  // How I wear things (standing preferences) + what she has told her stylist
  // in conversation (chat lessons). Both cross-device (user_settings) and both
  // read by EVERY AI surface as preferences, never rules (owner, 2026-09-10).
  const [standing, updateStanding, { problem: standingProblem }] = useSettingCopy({ key: STYLE_NOTES_KEY, load: loadStandingPreferences, save: saveStandingPreferences, initial: [], what: "preferences" });
  const [lessons, updateLessons, { problem: lessonsProblem }] = useSettingCopy({ key: CHAT_LESSONS_KEY, load: loadChatLessons, save: saveChatLessons, initial: [], what: "list" });
  const [newStanding, setNewStanding] = useState("");
  const addStanding = () => {
    const v = newStanding.trim();
    if (!v) return;
    updateStanding(cur => [...cur, v]);
    setNewStanding("");
  };

  // What reads current this season — the researched trend brief
  // (features/stylist/trendBrief.js). Refreshes itself on app load when the
  // season turns; the button here is for "refresh it now".
  const [trend, setTrend] = useState(null);
  const [trendRunning, setTrendRunning] = useState(false);
  const [trendError, setTrendError] = useState("");
  useEffect(() => {
    let alive = true;
    loadTrendBrief().then(b => { if (alive) setTrend(b); }).catch(() => {});
    return () => { alive = false; };
  }, []);
  const handleRefreshTrend = async () => {
    if (!apiKey) { setTrendError("Add your Anthropic API key in Settings first."); return; }
    setTrendRunning(true); setTrendError("");
    try { setTrend(await generateTrendBrief({ apiKey })); }
    catch (e) { setTrendError(e.message || "Couldn't research the brief."); }
    finally { setTrendRunning(false); }
  };

  const updateAboutMe = (updated) => { setAboutMe(updated); saveAboutMe(updated); };
  const removePair = (i) => updatePrefs({ ...prefs, colorPairs: prefs.colorPairs.filter((_, idx) => idx !== i) });
  const addPair = (pair) => {
    const v = (pair ?? newPair).trim();
    if (!v) return;
    updatePrefs({ ...prefs, colorPairs: [...prefs.colorPairs, v] });
    setNewPair("");
  };

  // What Atelier is learning from — one line per signal, the quiet one
  // flagged (features/profile/learningHealth.js; 2026-12-08: "How do we
  // ensure this doesn't happen again").
  const health = useMemo(() => learningHealth({
    wornRecord, fingerprint: styleFingerprint, lookCount: logCount,
    trend, trendVerified: briefIsVerified(trend), trendStale: trend ? trendBriefIsStale(trend) : false,
    lessons, wardrobe: wardrobe.length ? wardrobe : items, lastTap: readLastStyleMe(),
  }), [wornRecord, styleFingerprint, logCount, trend, lessons, wardrobe, items]);

  const suggestions = useMemo(
    () => suggestPairsFromLoved(lovedLooks, wardrobe.length ? wardrobe : items, prefs.colorPairs),
    [lovedLooks, wardrobe, items, prefs.colorPairs],
  );

  // In-fashion pairs her closet already supports (auto-derived — she never
  // has to invent a color pairing again). Style Me, Evaluate, the builder
  // chat, and trips already read these automatically; adding one here just
  // promotes it to her standing hand-picked list.
  const fashionSuggestions = useMemo(
    () => autoColorPairs(items, { exclude: prefs.colorPairs, max: 4 }),
    [items, prefs.colorPairs],
  );

  // AI readiness — which rows the stylist can't fully read, and why. Read
  // over the WARDROBE (everything she owns, both rooms), not the closet she
  // is standing in: the stylist reads the Arizona pieces on every trip day,
  // and a flag she cannot see is a flag she cannot act on. (The first sweep
  // ran on `items` and left the 21 Arizona pieces without a line, 2026-09-11.)
  // Garments only (owner, 2026-10-10: "I don't want shoes belts or
  // accessories to appear on my style profile page") — shoes, bags, belts and
  // accessories are off this page's count, flag list and line button
  // (isGarment, the one list). The stylist still reads them everywhere else.
  const readable = useMemo(() => (wardrobe.length ? wardrobe : items).filter(isGarment), [wardrobe, items]);
  const audit = useMemo(() => auditCloset(readable), [readable]);
  // The photo-readable field her office dress code turns on. Visual AI fills
  // vision_data.sleeve for every photographed top it reads. (Declared AFTER
  // `readable`: a const read before its line throws, and this memo sat above
  // the declaration for a session — the screen errored on open, 2026-09-17.)
  const unreadTops = useMemo(
    () => readable.filter(it => it.category === "Tops" && getSleeveType(it) === "unknown" && it.image && !it.vision_data).length,
    [readable],
  );
  const [auditOpen, setAuditOpen] = useState(false);

  // "Write stylist lines" — fills the line the stylist reads for every piece
  // that has none, from her fields, her notes, and the photo (features/
  // profile/stylistLines.js). Resumable: only pieces without a line are
  // written, and a line she wrote herself is never touched. The module is
  // imported on tap so the stylist/zod bundle stays off this screen's chunk.
  const linesMissing = useMemo(() => readable.filter(it => it.category !== "Misc" && !String(it.stylist_line || "").trim()), [readable]);
  const [linesRun, setLinesRun] = useState({ running: false, done: 0, total: 0, errors: 0, msg: "" });
  const handleWriteLines = async () => {
    if (!apiKey) { setLinesRun(r => ({ ...r, msg: "Add your Anthropic API key in Settings first." })); return; }
    const queue = linesMissing.slice();
    if (!queue.length) { setLinesRun(r => ({ ...r, msg: "Every piece already has a stylist line. ✦" })); return; }
    setLinesRun({ running: true, done: 0, total: queue.length, errors: 0, msg: "" });
    const { writeAndPersistStylistLine } = await import("./stylistLines.js");
    let completed = 0, failed = 0;
    const worker = async () => {
      while (queue.length) {
        const item = queue.shift();
        try {
          const line = await writeAndPersistStylistLine({ item, apiKey });
          onLineWritten?.(item.id, line);
        } catch {
          failed += 1;
        }
        completed += 1;
        setLinesRun(r => ({ ...r, done: completed, errors: failed }));
      }
    };
    await Promise.all([worker(), worker(), worker()]);
    setLinesRun(r => ({
      ...r, running: false,
      msg: failed === 0
        ? `Wrote ${completed} stylist lines. Every piece now reads through its own line.`
        : `Wrote ${completed - failed} lines; ${failed} didn't come back — tap again to retry just those.`,
    }));
  };

  // "What changed since the last read": outfits logged beyond the count the
  // fingerprint was generated from. The auto-refresh on app load fires at
  // 10+ — this line makes the drift visible before that.
  const newSinceRead = (typeof logCount === "number" && styleFingerprint?.source_count)
    ? Math.max(0, logCount - styleFingerprint.source_count)
    : null;

  const handleRefreshFingerprint = async () => {
    if (!apiKey) { setFpError("Add your Anthropic API key in Settings first."); return; }
    setFpRunning(true); setFpError("");
    try {
      const [logs, plans, edits] = await Promise.all([
        sb.fetchOutfitLogs(),
        fetchAllPlans(),
        sb.fetchLookEdits().catch(() => []),
      ]);
      const fp = await generateStyleFingerprint({ items: wardrobe.length ? wardrobe : items, logs, plans, edits, lessons, apiKey });
      await sb.saveStyleFingerprint(fp);
      setStyleFingerprint?.(fp);
    } catch (e) {
      setFpError(e.message || "Couldn't generate fingerprint.");
    } finally { setFpRunning(false); }
  };

  return (
    <div style={s.page}>
      <div style={s.pageHeader}>
        <button style={s.backBtn} onClick={onBack}>← Back</button>
        <h2 style={s.pageTitle}>Style Profile</h2>
      </div>
      <p style={{ fontSize: 12, color: "var(--color-text-2)", margin: "0 0 16px", lineHeight: 1.5 }}>
        Your stylist's file on you. Everything here quietly shapes every look Style Me builds.
      </p>

      {/* ── What Atelier is learning from ── */}
      <div style={s.settingsCard}>
        <div style={s.settingsTitle}>✦ What Atelier Is Learning From</div>
        <p style={s.settingsSub}>What every look is built on right now. A line marked ◦ has gone quiet.</p>
        {health.map(r => (
          <div key={r.key} style={{ padding: "6px 0", borderTop: `1px solid ${PALETTE.soft_line}` }}>
            <div style={{ fontSize: 12, color: "var(--color-text)" }}>
              <span style={{ color: r.quiet ? "var(--color-accent-strong)" : PALETTE.muted, marginRight: 6 }}>{r.quiet ? "◦" : "·"}</span>
              <strong style={{ fontWeight: 600 }}>{r.label}</strong> — {r.value}
            </div>
            {r.quiet && r.hint && <div style={{ fontSize: 11, color: "var(--color-text-2)", margin: "2px 0 0 14px" }}>{r.hint}</div>}
          </div>
        ))}
      </div>

      {/* ── Your stylist's read (fingerprint) ── */}
      <div style={s.settingsCard}>
        <div style={s.settingsTitle}>✦ Your Stylist's Read</div>
        <p style={s.settingsSub}>
          Patterns observed across every outfit you've worn or planned — read by Style Me as a soft bias, never a hard rule.
        </p>
        {styleFingerprint?.text ? (
          <div style={{
            background: "var(--color-bg)", border: "1px solid var(--color-border)",
            borderRadius: 6, padding: 12, fontSize: 12, color: "var(--color-text)",
            lineHeight: 1.55, whiteSpace: "pre-wrap", marginBottom: 10,
          }}>
            {styleFingerprint.text}
          </div>
        ) : (
          <div style={{ fontSize: 12, color: "var(--color-text-muted)", marginBottom: 10 }}>
            No read yet — log a few outfits, then generate one.
          </div>
        )}
        {styleFingerprint?.generated_at && (
          <div style={{ fontSize: 11, color: "var(--color-text-muted)", marginBottom: 8 }}>
            Last read {new Date(styleFingerprint.generated_at).toLocaleDateString()}
            {styleFingerprint.source_count ? ` · based on ${styleFingerprint.source_count} outfit${styleFingerprint.source_count === 1 ? "" : "s"}` : ""}
            {newSinceRead > 0 && (
              <span style={{ color: PALETTE?.accent || "var(--color-text)" }}>
                {` · ${newSinceRead} new look${newSinceRead === 1 ? "" : "s"} since`}
              </span>
            )}
          </div>
        )}
        <button style={{ ...s.btnPrimary, width: "100%" }}
          onClick={handleRefreshFingerprint}
          disabled={fpRunning || !apiKey}>
          {fpRunning
            ? "Reading your history…"
            : !apiKey
              ? "Add Anthropic key in Settings first"
              : styleFingerprint
                ? "Refresh the Read"
                : "Generate the Read"}
        </button>
        {fpError && (
          <div style={{ fontSize: 11, color: "var(--color-danger)", marginTop: 6 }}>{fpError}</div>
        )}
      </div>

      {/* ── What reads current — the researched seasonal brief ── */}
      <div style={s.settingsCard}>
        <div style={s.settingsTitle}>✦ What Reads Current</div>
        <p style={s.settingsSub}>
          Researched with web search once a season and read by every stylist surface as taste guidance — your closet and your preferences always win over a trend.
        </p>
        {trend?.text ? (
          <div style={{
            background: "var(--color-bg)", border: "1px solid var(--color-border)",
            borderRadius: 6, padding: 12, fontSize: 12, color: "var(--color-text)",
            lineHeight: 1.55, whiteSpace: "pre-wrap", marginBottom: 8,
          }}>
            {trend.text}
          </div>
        ) : (
          <div style={{ fontSize: 12, color: "var(--color-text-muted)", marginBottom: 8 }}>
            No brief yet — it researches itself the next time the app opens with your key, or tap below.
          </div>
        )}
        {trend?.generated_at && (
          <div style={{ fontSize: 11, color: "var(--color-text-muted)", marginBottom: 8 }}>
            {trend.season} · {briefIsVerified(trend) ? "researched" : "written without a live search"} {new Date(trend.generated_at).toLocaleDateString()}
            {trendBriefIsStale(trend) ? " · due for a refresh" : ""}
          </div>
        )}
        <button style={{ ...s.btnSecondary, width: "100%" }} onClick={handleRefreshTrend} disabled={trendRunning || !apiKey}>
          {trendRunning ? "Researching this season…" : !apiKey ? "Add Anthropic key in Settings first" : trend ? "Refresh the brief" : "Research this season"}
        </button>
        {trendError && <div style={{ fontSize: 11, color: "var(--color-danger)", marginTop: 6 }}>{trendError}</div>}
      </div>

      {/* ── How I wear things — her standing preferences, in her words ── */}
      <div style={s.settingsCard}>
        <div style={s.settingsTitle}>✦ How I Wear Things</div>
        <p style={s.settingsSub}>
          Your standing preferences, in your own words. Every stylist surface — Style Me, the builder chat, Evaluate look, trips — reads these as preferences, never rules: a look that departs from one has to earn it. Synced across your devices.
        </p>
        {standingProblem && <p style={s.err}>{standingProblem}</p>}
        {standing.map((line, i) => (
          <div key={i} style={{ display: "flex", alignItems: "flex-start", gap: 8, marginBottom: 6 }}>
            <span style={{ flex: 1, fontSize: 12, color: "var(--color-text)", lineHeight: 1.45 }}>{line}</span>
            <button onClick={() => updateStanding(cur => cur.filter(l => l !== line))}
              style={{ background: "none", border: "none", color: "var(--color-border-muted)", cursor: "pointer", fontSize: 13 }}>✕</button>
          </div>
        ))}
        <div style={{ display: "flex", gap: 8, marginTop: 6 }}>
          <input style={{ ...s.input, flex: 1, fontSize: 12 }} placeholder="e.g. I never wear a belt over a knit"
            value={newStanding} onChange={e => setNewStanding(e.target.value)}
            onKeyDown={e => e.key === "Enter" && addStanding()}/>
          <button style={s.btnPrimary} onClick={addStanding}>Add</button>
        </div>
      </div>

      {/* ── Learned from your chats ── */}
      <div style={s.settingsCard}>
        <div style={s.settingsTitle}>✦ Learned From Our Chats</div>
        <p style={s.settingsSub}>
          Preferences the app picked up from what you told your stylist in the builder. They shape every look from then on. Remove anything it got wrong.
        </p>
        {lessonsProblem && <p style={s.err}>{lessonsProblem}</p>}
        {lessons.length === 0 ? (
          <div style={{ fontSize: 12, color: "var(--color-text-muted)" }}>Nothing yet — say what you like and don't like in the builder chat, and it lands here.</div>
        ) : lessons.slice().reverse().map((line, ri) => {
          const i = lessons.length - 1 - ri;
          return (
            <div key={i} style={{ display: "flex", alignItems: "flex-start", gap: 8, marginBottom: 6 }}>
              <span style={{ flex: 1, fontSize: 12, color: "var(--color-text)", lineHeight: 1.45 }}>{line}</span>
              <button onClick={() => updateLessons(cur => cur.filter(l => l !== line))}
                style={{ background: "none", border: "none", color: "var(--color-border-muted)", cursor: "pointer", fontSize: 13 }}>✕</button>
            </div>
          );
        })}
      </div>

      {/* ── Color pairings ── */}
      <div style={s.settingsCard}>
        <div style={s.settingsTitle}>✦ Color Pairings</div>
        <p style={s.settingsSub}>Hand-picked color-blocking pairs the stylist puts to work in your looks.</p>
        {prefs.colorPairs.map((pair, i) => (
          <div key={i} style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
            <span style={{ flex: 1, fontSize: 12, color: "var(--color-text)" }}>{pair}</span>
            <button onClick={() => removePair(i)} style={{ background: "none", border: "none", color: "var(--color-border-muted)", cursor: "pointer", fontSize: 13 }}>✕</button>
          </div>
        ))}
        <div style={{ display: "flex", gap: 8, marginTop: 6 }}>
          <input style={{ ...s.input, flex: 1, fontSize: 12 }} placeholder="e.g. Navy + Cool Red"
            value={newPair} onChange={e => setNewPair(e.target.value)}
            onKeyDown={e => e.key === "Enter" && addPair()}/>
          <button style={s.btnPrimary} onClick={() => addPair()}>Add</button>
        </div>
        {suggestions.length > 0 && (
          <div style={{ marginTop: 12 }}>
            <div style={s.fieldLabel}>From looks you've loved</div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
              {suggestions.map(pair => (
                <button key={pair} onClick={() => addPair(pair)}
                  style={{ ...s.btnSecondary, fontSize: 11, padding: "5px 10px" }}>
                  ＋ {pair}
                </button>
              ))}
            </div>
          </div>
        )}
        {fashionSuggestions.length > 0 && (
          <div style={{ marginTop: 12 }}>
            <div style={s.fieldLabel}>In fashion now — your closet supports these</div>
            <p style={{ fontSize: 11, color: "var(--color-text-muted)", margin: "0 0 6px", lineHeight: 1.4 }}>
              The stylist already uses these automatically. Add one to make it a standing favorite.
            </p>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
              {fashionSuggestions.map(fs => (
                <button key={fs.label} onClick={() => addPair(fs.label)} title={fs.note}
                  style={{ ...s.btnSecondary, fontSize: 11, padding: "5px 10px", display: "inline-flex", alignItems: "center", gap: 6 }}>
                  <span style={{ display: "inline-flex" }}>
                    {fs.sides.map((side, i) => (
                      <span key={side} style={{
                        width: 12, height: 12, borderRadius: "50%", display: "inline-block",
                        background: hexForColorLabel(side),
                        marginLeft: i > 0 ? -4 : 0,
                        border: "1px solid rgba(255,255,255,0.7)",
                      }}/>
                    ))}
                  </span>
                  ＋ {fs.label}
                </button>
              ))}
            </div>
          </div>
        )}

        <div style={{ ...s.fieldLabel, marginTop: 14 }}>Style modes</div>
        {[["monochromaticMode", "Monochromatic looks"], ["tonalPairing", "Tonal pairing (e.g. navy + powder blue)"]].map(([key, label]) => (
          <label key={key} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12, color: "var(--color-text)", cursor: "pointer", marginBottom: 8 }}>
            <input type="checkbox" checked={prefs[key]}
              onChange={e => updatePrefs({ ...prefs, [key]: e.target.checked })}/>
            {label}
          </label>
        ))}
      </div>

      {/* ── AI Readiness — the color & category audit ── */}
      <div style={s.settingsCard}>
        <div style={s.settingsTitle}>✦ AI Readiness</div>
        <p style={s.settingsSub}>
          How much of your clothing — both closets, shoes and accessories aside — the stylist can fully read. A piece with an unreadable color or an off-taxonomy subcategory gets styled generically — fix the flagged fields and every AI surface gets sharper.
        </p>
        <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginBottom: 8 }}>
          <div style={{ fontSize: 26, fontFamily: "'DM Serif Display',Georgia,serif", color: "var(--color-text)" }}>
            {audit.readinessPct === null ? "—" : `${audit.readinessPct}%`}
          </div>
          <div style={{ fontSize: 11, color: "var(--color-text-muted)" }}>
            {audit.criticalClean} of {audit.total} garments read clearly · both closets
          </div>
        </div>
        {Object.keys(audit.counts).length > 0 && (
          <div style={{ fontSize: 11, color: "var(--color-text-2)", lineHeight: 1.6, marginBottom: 8 }}>
            {Object.entries(audit.counts)
              .sort((a, b) => (CRITICAL_ISSUES.has(b[0]) - CRITICAL_ISSUES.has(a[0])) || (b[1] - a[1]))
              .map(([issue, n]) => (
                <div key={issue}>
                  {CRITICAL_ISSUES.has(issue) ? "● " : "○ "}{n} × {ISSUE_LABELS[issue] || issue}
                </div>
              ))}
          </div>
        )}
        {unreadTops > 0 && onNavigate && (
          <div style={{ marginBottom: 10 }}>
            <p style={{ fontSize: 11, color: "var(--color-text-2)", margin: "0 0 6px", lineHeight: 1.45 }}>
              {unreadTops} top{unreadTops === 1 ? "" : "s"} carry no sleeve length your stylist can read — and your office dress code turns on that. Visual AI reads it off the photo, no typing.
            </p>
            <button style={{ ...s.btnSecondary, width: "100%", fontSize: 12 }} onClick={() => onNavigate("visionpilot")}>
              ✦ Read sleeves &amp; fabrics from photos
            </button>
          </div>
        )}
        {(linesMissing.length > 0 || linesRun.msg) && (
          <div style={{ marginBottom: 8 }}>
            <button style={{ ...s.btnPrimary, width: "100%", fontSize: 12 }} disabled={linesRun.running || linesMissing.length === 0} onClick={handleWriteLines}>
              {linesRun.running
                ? `Writing stylist lines… ${linesRun.done} / ${linesRun.total}${linesRun.errors ? ` (${linesRun.errors} failed)` : ""}`
                : `Write stylist lines for ${linesMissing.length} piece${linesMissing.length === 1 ? "" : "s"}`}
            </button>
            <div style={{ fontSize: 10, color: "var(--color-text-muted)", marginTop: 4, lineHeight: 1.5 }}>
              {linesRun.msg || "The stylist line is what the app reads for a piece. Each one is written only from your fields, your notes (carried word for word), and the photo — never a guess. Lines you wrote yourself are left alone."}
            </div>
          </div>
        )}
        {audit.flagged.length > 0 && (
          <>
            <button style={{ ...s.btnSecondary, width: "100%", fontSize: 12 }} onClick={() => setAuditOpen(o => !o)}>
              {auditOpen ? "Hide pieces with something to add" : `Show pieces with something to add (${audit.flagged.length})`}
            </button>
            {auditOpen && (
              <div style={{ marginTop: 8, maxHeight: 320, overflowY: "auto" }}>
                {audit.flagged.slice(0, 60).map(({ item, issues, critical }) => (
                  <button key={item.id} onClick={() => onEditItem?.(item)}
                    style={{ display: "block", width: "100%", textAlign: "left", padding: "7px 8px", marginBottom: 4, background: "var(--color-bg)", border: "1px solid var(--color-border)", borderRadius: 6, cursor: onEditItem ? "pointer" : "default" }}>
                    <div style={{ fontSize: 12, color: "var(--color-text)" }}>
                      {critical ? "● " : "○ "}{item.name || "(unnamed)"}
                      <span style={{ color: "var(--color-text-muted)" }}> · {pieceKindLine(item, " > ")}</span>
                    </div>
                    <div style={{ fontSize: 10, color: "var(--color-text-muted)", marginTop: 2 }}>
                      {issues.map(i => ISSUE_LABELS[i] || i).join(" · ")}
                    </div>
                  </button>
                ))}
                {audit.flagged.length > 60 && (
                  <div style={{ fontSize: 10, color: "var(--color-text-muted)", padding: "4px 2px" }}>
                    and {audit.flagged.length - 60} more — the worst offenders are listed first
                  </div>
                )}
              </div>
            )}
          </>
        )}
        {audit.flagged.length === 0 && audit.total > 0 && (
          <div style={{ fontSize: 12, color: "var(--color-success)" }}>Every piece of clothing is fully readable. The stylist sees all of it.</div>
        )}
      </div>

      {/* ── About Me ── */}
      <div style={s.settingsCard}>
        <div style={s.settingsTitle}>✦ About Me &amp; Measurements</div>
        <p style={s.settingsSub}>
          Measurements, body descriptors + life context, translated into dress-to-flatter guidance in every generation. Optional — add what's relevant. Stored on this device.
        </p>
        {[
          ["height", "Height", "e.g. 5'7\""],
          ["torsoLength", "Torso length", "e.g. Long torso, short legs"],
          ["fitNotes", "Fit notes", "e.g. Prefer relaxed shoulders, avoid cropped"],
          ["proportions", "Proportions", "e.g. Narrow shoulders, fuller hips"],
          ["ageRange", "Age range", "e.g. Late 30s"],
          ["professionalContext", "Professional context", "e.g. Creative director, client-facing, WFH 3 days/week"],
        ].map(([key, label, placeholder]) => (
          <div key={key}>
            <div style={s.fieldLabel}>{label}</div>
            <input style={{ ...s.input, width: "100%", marginBottom: 10 }} placeholder={placeholder}
              value={aboutMe[key] || ""} onChange={e => updateAboutMe({ ...aboutMe, [key]: e.target.value })}/>
          </div>
        ))}
      </div>
    </div>
  );
}
