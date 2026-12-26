// ── BRAND ATLAS — VIEW ───────────────────────────────────────────────────────
// Lesser-known / international brands scouted against her actual closet.
// Renders the cached result instantly; a scouting run (web-search-backed AI
// call) happens ONLY on the explicit button tap and persists cross-device.
// "Not for me" dismisses a brand permanently — it leaves the list and is
// excluded from every future run.

import { useState } from "react";
import { useRun, startRun, RUN_KEYS } from "../../lib/backgroundRun.js";
import { loadBrandFinds } from "../shopping/brandFinds.js";
import { s } from "../../ui/styles.js";
import { sb } from "../../lib/supabase.js";
import { generateBrandDiscovery } from "./discoveryAI.js";
import { PALETTE } from "../../constants/palette.js";

// The dismissals as they are now. She can dismiss a brand, or leave and come
// back, while a scout runs; its result used to land with the list from when it
// started, bringing those brands back.
let latestDismissed = [];

export default function BrandDiscoveryView({ items = [], apiKey, discovery, setDiscovery, onBack }) {
  // The scout is a web-search-backed call that can run a minute; it lives in
  // lib/backgroundRun.js so leaving this screen never loses it. The result
  // itself is persisted to user_settings the moment it lands (below), so the
  // run store only carries the in-flight state.
  const run = useRun(RUN_KEYS.brandScout);
  const running = run.status === "running";
  const [localErr, setLocalErr] = useState("");
  const err = localErr || (run.status === "error" ? run.error : "");

  const dismissed = discovery?.dismissed || [];
  const brands = (discovery?.brands || []).filter(
    b => !dismissed.some(d => d.toLowerCase() === b.name.toLowerCase())
  );

  if (discovery) latestDismissed = dismissed;
  const persist = async (next) => {
    latestDismissed = next.dismissed || [];
    setDiscovery?.(next);
    if (await sb.saveBrandDiscovery(next)) return;
    // Refused or failed: read hers again, keep every brand she dismissed, and
    // try once more. A scout is a paid minute.
    const stored = await sb.getBrandDiscovery();
    const both = { ...next, dismissed: [...new Set([...(stored?.dismissed || []), ...(next.dismissed || [])])] };
    if (await sb.saveBrandDiscovery(both)) { latestDismissed = both.dismissed; setDiscovery?.(both); return; }
    setLocalErr("This didn't save to the cloud, so it will be gone when the app reloads. Check your connection, then dismiss a brand or scout again to save it.");
  };

  const runScout = () => {
    if (!apiKey) { setLocalErr("Add your Anthropic API key in Settings."); return; }
    setLocalErr("");
    startRun(RUN_KEYS.brandScout, async () => {
      // Never re-scout a label she already found herself (Shopping → My brand finds).
      const finds = await loadBrandFinds().catch(() => []);
      const result = await generateBrandDiscovery({ items, apiKey, excludeBrands: [...dismissed, ...finds.map(f => f.name)] });
      await persist({ ...result, dismissed: latestDismissed });
      return true; // the payload lives in user_settings, not the run store
    });
  };

  const dismissBrand = (name) => {
    persist({ ...(discovery || {}), dismissed: [...dismissed, name] });
  };

  return (
    <div style={s.page}>
      <div style={s.pageHeader}>
        <button style={s.backBtn} onClick={onBack}>← Back</button>
        <h2 style={{ ...s.pageTitle, fontFamily: "'DM Serif Display',Georgia,serif" }}>Brand Atlas</h2>
      </div>
      <p style={{ fontSize: 12, color: "var(--color-text-2)", margin: "0 0 14px", lineHeight: 1.5 }}>
        New, independent, and international labels scouted live against your closet — brands you don't already own, in your register. Runs only when you ask; the result is saved, so this page costs nothing to revisit.
      </p>

      <button style={{ ...s.btnPrimary, width: "100%", marginBottom: 6 }} onClick={runScout} disabled={running}>
        {running
          ? <><span style={s.spinnerSmLight}/> Scouting — searching the real fashion world…</>
          : brands.length > 0 ? "✦ Scout a fresh set" : "✦ Scout brands for me"}
      </button>
      {discovery?.generated_at && (
        <div style={{ fontSize: 10, color: "var(--color-text-muted)", marginBottom: 14 }}>
          Last scouted {new Date(discovery.generated_at).toLocaleDateString()}
          {discovery.web === false ? " · without live web search (enable the web search tool on your API key for verified finds)" : " · verified by live web search"}
        </div>
      )}
      {err && <p style={s.err}>{err}</p>}

      {brands.map(b => (
        <div key={b.name} style={{ background: "var(--color-surface)", border: "1px solid var(--color-border)", borderRadius: 8, padding: 14, marginBottom: 10 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8 }}>
            <div style={{ fontSize: 15, fontFamily: "'DM Serif Display',Georgia,serif", color: "var(--color-text)" }}>{b.name}</div>
            <button onClick={() => dismissBrand(b.name)} title="Not for me — never suggest again"
              style={{ background: "none", border: "none", color: "var(--color-border-muted)", cursor: "pointer", fontSize: 13, flexShrink: 0 }}>✕</button>
          </div>
          <div style={{ fontSize: 10, letterSpacing: "0.1em", color: "var(--color-text-muted)", marginBottom: 6 }}>
            {[b.origin, b.priceBand].filter(Boolean).join(" · ")}
          </div>
          {b.why && <div style={{ fontSize: 12, color: "var(--color-text-2)", lineHeight: 1.55, marginBottom: 6 }}>{b.why}</div>}
          {b.startWith && (
            <div style={{ fontSize: 11, color: "var(--color-text)", fontStyle: "italic", marginBottom: 6 }}>
              Start with: {b.startWith}
            </div>
          )}
          {b.url && (
            <a href={b.url} target="_blank" rel="noopener noreferrer"
              style={{ fontSize: 11, color: PALETTE.accent, textDecoration: "none", letterSpacing: "0.04em" }}>
              Visit {(() => { try { return new URL(b.url).hostname.replace(/^www\./, ""); } catch { return "site"; } })()} ↗
            </a>
          )}
        </div>
      ))}

      {brands.length === 0 && !running && (
        <div style={{ fontSize: 12, color: "var(--color-text-muted)", lineHeight: 1.5, padding: "8px 0" }}>
          Nothing scouted yet. One tap sends your taste profile — the brands you buy, your palette, your fingerprint — out to find the labels you'd love but haven't met.
        </div>
      )}
    </div>
  );
}
