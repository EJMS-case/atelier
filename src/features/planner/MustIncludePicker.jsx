// ── MUST-INCLUDE PICKER ──────────────────────────────────────────────────────
// "Bringing for sure" — the pre-trip pin sheet. She selects pieces she already
// knows are going in the suitcase; the packer seats each one on a day and
// builds the rest of the capsule around it (tripPacker's mustIncludeIds), and
// the packing list keeps them whatever the outfits do (packingSync).
//
// Shared by the trip setup modal (CalendarView) and an existing trip's Looks
// tab (TripDetailView), so it owns no persistence: the parent holds the id set
// and decides where it lands (trips.must_include_ids in both cases).
//
// Selection is intentionally NOT filtered by the trip's weather or activity.
// Pinning a piece the forecast argues against is a legitimate override — the
// packer honours it and the sheet flags it rather than hiding it, which is the
// same call Style Me makes for an explicitly requested piece.

import { useMemo, useRef, useState } from "react";
import TrimmedImage from "../../components/TrimmedImage.jsx";
import { PALETTE_STRONG as PALETTE } from "../../constants/palette.js";
import { filterByWeather, pieceCaption } from "../../utils/item-helpers.js";
// Categories list in closet order (taxonomy's one order); anything unexpected
// falls to the end rather than disappearing.
import { categoryRank as catRank } from "../../constants/taxonomy.js";

export default function MustIncludePicker({
  items,
  selectedIds,
  onChange,
  onClose,
  preferItemIds = null,
  weather = null,
  destClosetName = "",
  // ★ Bring next time (bringNext.js): pieces she starred on a past trip to
  // this place. They lead the grid after what is already pinned, and one tap
  // pins them all. A star never pins anything on its own.
  starredIds = null,
  // The same sheet picks the ★ list (BringNextView, 2026-12-07): its words
  // change, the phone layout does not.
  eyebrow = "BRINGING FOR SURE",
  countWord = "pinned",
  emptyTitle = "Pick your must-haves",
  blurb = "Every piece you pin gets a day of its own. The rest of the suitcase is built around them.",
}) {
  const [query, setQuery] = useState("");
  const [cat, setCat] = useState("All");
  const [sub, setSub] = useState("");

  const selected = selectedIds instanceof Set ? selectedIds : new Set(selectedIds || []);
  // What was pinned when the sheet OPENED leads the grid, and that order holds
  // while she taps. Sorting on the live selection moved every card she picked
  // to the top and everything under it up a slot, so her place in the grid
  // jumped on each tap (owner, 2026-11-22: "when I add them, I don't want the
  // list to scroll up to the top").
  const pinnedAtOpen = useRef(selected).current;
  const starred = starredIds instanceof Set ? starredIds : new Set(starredIds || []);
  // Starring happens on the trip's packing list, not here, so the set only
  // changes when it loads; key the sort on its contents, not its identity.
  const starredKey = [...starred].sort().join(",");
  const itemIds = useMemo(() => new Set((items || []).map(it => it.id)), [items]);
  const starredToPin = [...starred].filter(id => itemIds.has(id) && !selected.has(id));

  // Pieces the trip's climate would normally rule out. Shown, not hidden — the
  // badge is the whole explanation for why a wool coat can be pinned to a
  // 100°F trip and still turn up in the suitcase.
  const offWeatherIds = useMemo(() => {
    if (!weather) return new Set();
    const ok = new Set(filterByWeather(items || [], weather).map(it => it.id));
    return new Set((items || []).filter(it => !ok.has(it.id)).map(it => it.id));
  }, [items, weather]);

  const categories = useMemo(() => {
    const set = new Set((items || []).map(it => it.category).filter(Boolean));
    return ["All", ...[...set].sort((a, b) => catRank(a) - catRank(b) || a.localeCompare(b))];
  }, [items]);

  // The chosen category's subcategories, the second filter row the builder's
  // picker has too (a 70-piece Tops shelf is a long scroll without it).
  const subcategories = useMemo(() => {
    if (cat === "All") return [];
    const set = new Set((items || []).filter(it => it.category === cat).map(it => it.subcategory).filter(Boolean));
    return [...set].sort((a, b) => a.localeCompare(b));
  }, [items, cat]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (items || [])
      .filter(it => cat === "All" || it.category === cat)
      .filter(it => !sub || it.subcategory === sub)
      .filter(it => !q || `${it.name || ""} ${it.brand || ""} ${it.subcategory || ""} ${it.color || ""}`.toLowerCase().includes(q))
      .sort((a, b) =>
        // Pieces pinned before the sheet opened lead, so the selection is
        // visible without hunting for it through a 300-item closet. A tap
        // never reorders the grid (pinnedAtOpen).
        (pinnedAtOpen.has(b.id) ? 1 : 0) - (pinnedAtOpen.has(a.id) ? 1 : 0) ||
        (starred.has(b.id) ? 1 : 0) - (starred.has(a.id) ? 1 : 0) ||
        catRank(a.category) - catRank(b.category) ||
        (a.name || "").localeCompare(b.name || ""));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, query, cat, sub, starredKey]);

  const toggle = (id) => {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id); else next.add(id);
    onChange(next);
  };

  return (
    <div style={backdrop} onClick={onClose}>
      <div style={sheet} onClick={e => e.stopPropagation()}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 10 }}>
          <div>
            <div style={{ fontSize: 9, letterSpacing: "0.18em", color: PALETTE.muted }}>{eyebrow}</div>
            <div style={{ fontSize: 16, fontFamily: "serif", color: PALETTE.ink }}>
              {selected.size ? `${selected.size} piece${selected.size === 1 ? "" : "s"} ${countWord}` : emptyTitle}
            </div>
            <div style={{ fontSize: 11, color: PALETTE.muted, marginTop: 2, lineHeight: 1.5 }}>
              {blurb}
            </div>
          </div>
          <button onClick={onClose} style={closeBtn}>×</button>
        </div>

        {/* Search and filters stay on screen while the grid scrolls under them
            (owner, 2026-11-02: "all the filters are gone" — they scrolled away
            with the first few rows of a 300-piece closet). */}
        <div style={stickyBar}>
        <input
          type="text"
          value={query}
          onChange={e => setQuery(e.target.value)}
          placeholder="Search your closet…"
          style={searchInput}
        />

        {/* Wraps rather than scrolling sideways: on a 390px phone a horizontal
            strip hid most categories off the right edge, so finding "Shoes"
            meant swiping a row you couldn't tell was scrollable. */}
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6, padding: "8px 0 10px" }}>
          {categories.map(c => (
            <button key={c} onClick={() => { setCat(c); setSub(""); }} style={{ ...chip, ...(cat === c ? chipOn : null) }}>
              {c}
            </button>
          ))}
        </div>
        {subcategories.length > 1 && (
          <div style={{ display: "flex", flexWrap: "wrap", gap: 5, padding: "0 0 10px" }}>
            {subcategories.map(sc => (
              <button key={sc} onClick={() => setSub(sub === sc ? "" : sc)}
                style={{ ...chip, ...subChip, ...(sub === sc ? chipOn : null) }}>
                {sc}
              </button>
            ))}
          </div>
        )}
        </div>

        {starredToPin.length > 0 && (
          <button onClick={() => onChange(new Set([...selected, ...starredToPin]))} style={starAllBtn}>
            ★ Pin all {starredToPin.length} you starred for next time
          </button>
        )}
        {/* Always takes its line, so the first pin doesn't push the grid down. */}
        <button onClick={() => onChange(new Set())} disabled={selected.size === 0}
          style={{ ...clearBtn, visibility: selected.size > 0 ? "visible" : "hidden" }}>
          Clear all {selected.size}
        </button>

        {visible.length === 0 ? (
          <div style={{ padding: 28, textAlign: "center", color: PALETTE.muted, fontSize: 12 }}>
            {query.trim() ? <>Nothing matches “{query}”.</> : "Nothing here."}
          </div>
        ) : (
          // minmax(0, 1fr), not 1fr: a 1fr track never shrinks below its
          // content, and a card name that does not wrap made each column as
          // wide as the longest name — the grid ran past the sheet and the
          // picker scrolled sideways (owner, 2026-11-02).
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 8, marginTop: 4 }}>
            {visible.map(it => {
              const on = selected.has(it.id);
              return (
                <button key={it.id} onClick={() => toggle(it.id)}
                  aria-pressed={on}
                  style={{ ...card, ...(on ? cardOn : null) }}>
                  <div style={thumb}>
                    {it.image
                      ? <TrimmedImage item={it} alt={it.name} style={{ width: "100%", height: "100%", objectFit: "contain" }}/>
                      : <span style={{ color: PALETTE.line, fontSize: 18 }}>{it.category?.[0] || "?"}</span>}
                    {on && <div style={tick}>✓</div>}
                  </div>
                  <div style={cardName}>{it.name}</div>
                  <div style={cardSub}>{pieceCaption(it)}</div>
                  {preferItemIds?.has(it.id) && (
                    <div style={{ ...badge, color: PALETTE.soft }}>
                      {destClosetName ? `In ${destClosetName}` : "At destination"}
                    </div>
                  )}
                  {starred.has(it.id) && (
                    <div style={{ ...badge, color: PALETTE.accent }}>★ Bring next time</div>
                  )}
                  {offWeatherIds.has(it.id) && (
                    <div style={{ ...badge, color: PALETTE.accent }}>Off-forecast</div>
                  )}
                </button>
              );
            })}
          </div>
        )}

        <button onClick={onClose} style={doneBtn}>
          {selected.size ? `Done · ${selected.size} ${countWord}` : "Done"}
        </button>
      </div>
    </div>
  );
}

// ── Styles ───────────────────────────────────────────────────────────────────
const backdrop = {
  position: "fixed", inset: 0, background: "rgba(28, 24, 20, 0.5)",
  display: "flex", alignItems: "flex-end", justifyContent: "center", zIndex: 1100,
};
const sheet = {
  background: PALETTE.bg, width: "100%", maxWidth: 520, maxHeight: "90vh",
  overflowY: "auto", overflowX: "hidden", borderRadius: "14px 14px 0 0", padding: 20,
  boxShadow: "0 -4px 20px rgba(0,0,0,0.15)",
};
const closeBtn = {
  background: "none", border: "none", color: PALETTE.muted,
  fontSize: 22, cursor: "pointer", lineHeight: 1,
};
const searchInput = {
  width: "100%", padding: "8px 10px", border: `1px solid ${PALETTE.line}`,
  borderRadius: 6, fontSize: 13, color: PALETTE.ink, background: "#fff",
  boxSizing: "border-box",
};
const chip = {
  flexShrink: 0, padding: "5px 10px", background: "#fff",
  border: `1px solid ${PALETTE.line}`, borderRadius: 999,
  fontSize: 11, color: PALETTE.soft, cursor: "pointer", whiteSpace: "nowrap",
};
const subChip = { padding: "3px 8px", fontSize: 10, borderStyle: "dashed" };
// Pinned under the sheet's top padding (20) so nothing shows above it.
const stickyBar = {
  position: "sticky", top: -20, zIndex: 2, background: PALETTE.bg,
  margin: "0 -20px", padding: "10px 20px 0",
};
const chipOn = { background: PALETTE.ink, color: PALETTE.bg, borderColor: PALETTE.ink };
const clearBtn = {
  background: "none", border: "none", color: PALETTE.accent,
  fontSize: 11, cursor: "pointer", padding: "0 0 8px", textDecoration: "underline",
};
const starAllBtn = {
  display: "block", width: "100%", margin: "0 0 8px", padding: "8px 10px",
  background: "#fff", border: `1px solid ${PALETTE.accent}`, borderRadius: 6,
  color: PALETTE.accent, fontSize: 12, cursor: "pointer", textAlign: "left",
};
const card = {
  minWidth: 0, padding: 6, background: "#fff", border: `1px solid ${PALETTE.line}`,
  borderRadius: 6, cursor: "pointer", textAlign: "left", position: "relative",
};
const cardOn = { borderColor: PALETTE.ink, boxShadow: `0 0 0 1px ${PALETTE.ink}` };
const thumb = {
  aspectRatio: "1", background: PALETTE.cream, borderRadius: 4,
  overflow: "hidden", marginBottom: 4, position: "relative",
  display: "flex", alignItems: "center", justifyContent: "center",
};
const tick = {
  position: "absolute", top: 4, right: 4, width: 18, height: 18,
  borderRadius: 999, background: PALETTE.ink, color: PALETTE.bg,
  fontSize: 11, display: "flex", alignItems: "center", justifyContent: "center",
};
const cardName = {
  fontSize: 10, color: PALETTE.ink, fontWeight: 500,
  whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis",
};
const cardSub = { fontSize: 9, color: PALETTE.muted, marginTop: 1 };
const badge = { fontSize: 8, letterSpacing: "0.08em", marginTop: 2, textTransform: "uppercase" };
const doneBtn = {
  width: "100%", marginTop: 14, padding: "10px 14px",
  background: PALETTE.ink, color: PALETTE.bg, border: "none",
  borderRadius: 6, fontSize: 13, cursor: "pointer",
};
