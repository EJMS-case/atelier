// ── TO BRING NEXT TIME ──────────────────────────────────────────────────────
// Owner, 2026-12-07: "Where do I see / add to the list of things I want to
// bring to Arizona?" The ★ list (bringNext.js) was visible only inside the
// next trip's "Bringing for sure" sheet. This is the list itself, one section
// per place: what she starred, a ☆ to take a piece off, and "+ Add pieces",
// which opens the phone pick sheet (MustIncludePicker, the trip planner's
// "Bringing for sure" sheet) right here. The first version sent her to the
// closet grid in Select mode, where the search and filters sat above the
// fold and a four-row bar covered the bottom third (owner, 2026-12-07:
// "It's not mobile friendly").
//
// A ★ is a committed set, so pieces RESOLVE against `wardrobe` (both
// closets). A starred id that no longer resolves is shown as a count with a
// button she taps herself; nothing is cleared for her.

import Thumb from "../../components/Thumb.jsx";
import { s } from "../../ui/styles.js";
import { PALETTE } from "../../constants/palette.js";
import { bringLists } from "./bringNext.js";
import { closetOf } from "../closet/closets.js";
import { useState } from "react";
import MustIncludePicker from "./MustIncludePicker.jsx";

export default function BringNextView({ map, closets = [], wardrobe = [], defaultClosetId = null, onStar, onBack }) {
  const loading = map == null;
  const [picking, setPicking] = useState(null); // a list's key, or null
  const onUnstar = (key, ids) => onStar?.(key, ids, false);
  const lists = loading ? [] : bringLists({ map, closets, wardrobe, defaultClosetId });
  const closetName = (id) => closets.find(c => c.id === id)?.name || "";

  return (
    <div style={s.page}>
      <div style={s.pageHeader}>
        <button style={s.backBtn} onClick={onBack}>← Back</button>
        <h2 style={{ ...s.pageTitle, fontFamily: "'DM Serif Display',Georgia,serif" }}>To bring next time</h2>
      </div>
      <p style={{ fontSize: 12, color: "var(--color-text-2)", margin: "0 0 14px", lineHeight: 1.5 }}>
        Pieces you starred to take with you. When you plan your next trip there, they lead the "Bringing for sure" sheet with one tap to pin them all.
      </p>

      {loading && <div style={{ fontSize: 12, color: PALETTE.muted }}>Loading…</div>}

      {lists.map(list => {
        return (
          <section key={list.key} style={{ background: PALETTE.cream, border: `1px solid ${PALETTE.soft_line}`, borderRadius: 10, padding: 14, marginBottom: 14 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 10 }}>
              <div style={{ fontSize: 14, fontWeight: 600, color: PALETTE.ink }}>
                ★ {list.name} <span style={{ fontWeight: 400, color: PALETTE.muted, fontSize: 12 }}>· {list.pieces.length} {list.pieces.length === 1 ? "piece" : "pieces"}</span>
              </div>
              <button style={{ ...s.chip, ...s.chipActive, padding: "8px 12px", flexShrink: 0 }} onClick={() => setPicking(list.key)}>
                + Add pieces
              </button>
            </div>

            {list.pieces.length === 0 && (
              <div style={{ fontSize: 12, color: PALETTE.muted, lineHeight: 1.5 }}>
                Nothing starred yet. Tap "+ Add pieces" and tap what you want to take.
              </div>
            )}

            {list.pieces.length > 0 && (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 8 }}>
                {list.pieces.map(it => (
                  <div key={it.id} style={{ position: "relative", background: "#fff", border: `1px solid ${PALETTE.soft_line}`, borderRadius: 8, overflow: "hidden" }}>
                    <div style={{ aspectRatio: "1 / 1", background: "#fff" }}>
                      {it.image
                        ? <Thumb item={it} alt={it.name} style={{ width: "100%", height: "100%", objectFit: "contain" }}/>
                        : <div style={{ display: "flex", alignItems: "center", justifyContent: "center", height: "100%", color: PALETTE.muted }}>{it.category?.[0] || "?"}</div>}
                    </div>
                    <button aria-label={`Take ${it.name} off the ${list.name} list`} title="Take off the list"
                      onClick={() => onUnstar?.(list.key, [it.id])}
                      style={{ position: "absolute", top: 4, right: 4, width: 28, height: 28, borderRadius: "50%", border: `1px solid ${PALETTE.soft_line}`, background: "#fff", color: "var(--color-accent)", fontSize: 15, lineHeight: 1, cursor: "pointer" }}>
                      ☆
                    </button>
                    <div style={{ padding: "6px 7px" }}>
                      <div style={{ fontSize: 11, color: PALETTE.ink, lineHeight: 1.3 }}>{it.name}</div>
                      {closetName(closetOf(it)) && (
                        <div style={{ fontSize: 10, color: PALETTE.muted, marginTop: 2 }}>in {closetName(closetOf(it))}</div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {list.missingIds.length > 0 && (
              <div style={{ marginTop: 10, fontSize: 11, color: PALETTE.muted, display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                {list.missingIds.length} starred {list.missingIds.length === 1 ? "piece is" : "pieces are"} no longer in your closet.
                <button style={{ ...s.chip, padding: "4px 8px" }} onClick={() => onUnstar?.(list.key, list.missingIds)}>Take off the list</button>
              </div>
            )}
          </section>
        );
      })}

      {picking && (() => {
        const list = lists.find(l => l.key === picking);
        if (!list) return null;
        // What she could take there: everything she owns that is not already
        // in that closet (a place with no closet: everything she owns).
        const offer = (wardrobe || []).filter(it => !list.closetId || closetOf(it) !== list.closetId);
        const current = new Set(list.pieces.map(it => it.id));
        return (
          <MustIncludePicker
            items={offer}
            selectedIds={current}
            onChange={(next) => {
              const add = [...next].filter(id => !current.has(id));
              const drop = [...current].filter(id => !next.has(id));
              if (add.length) onStar?.(list.key, add, true);
              if (drop.length) onStar?.(list.key, drop, false);
            }}
            onClose={() => setPicking(null)}
            eyebrow={`TO BRING TO ${list.name.toUpperCase()}`}
            countWord="starred"
            emptyTitle="Tap what you want to take"
            blurb={`Starring a piece packs nothing. Your next ${list.name} trip's "Bringing for sure" sheet leads with these.`}/>
        );
      })()}
    </div>
  );
}
