import { lazy, Suspense, useState, useEffect, useMemo } from "react";
import RouteFallback from "./RouteFallback.jsx";
import { s } from "../ui/styles.js";
import { HeartIcon } from "../ui/icons.jsx";
import { toggleWornHeart } from "../features/planner/wornHeart.js";
import { sb } from "../lib/supabase.js";
import SavedLookCard from "./SavedLookCard.jsx";
import SearchInput from "./SearchInput.jsx";
import { tagsFor, joinTags } from "../lib/multitag.js";
import { occasionChipsFor, weatherChipsFor, rowMatchesOccasion, rowMatchesWeather, parseMeta, formatDate, lookMatchesSearch, pieceNamesById } from "../lib/lookFilters.js";
import ShowMore, { LOOKS_PAGE } from "./ShowMore.jsx";
import { fetchAllPlans } from "../features/planner/plannerApi.js";
import { outfitsOf, sigOf } from "../features/planner/outfits.js";
import { nyToday } from "../lib/time.js";
import ConfirmRemove from "./ConfirmRemove.jsx";
import { poolIncluding } from "../features/closet/useVisibleWardrobe.js";
import { countScopes, filterToScope, resolveScope } from "../features/closet/lookScope.js";
import ScopeChips from "./ScopeChips.jsx";

// Code-split the builder (same pattern as App.jsx's lazy views) — a static
// import made the whole builder chunk download as soon as the Saved tab
// opened, even if the user never tapped Edit on a logged outfit.
const SilhouetteBuilder = lazy(() => import("../features/builder/SilhouetteBuilder.jsx"));

export default function OutfitHistory({ wardrobe, available, setsMeta, onWearAgain, onDelete, onUnlog, isFav, toggleFav, nested, onEditItem, apiKey, onSaveLook, onFavoriteLook, onSchedule }) {
  const [logs,       setLogs]       = useState([]);
  const [plans,      setPlans]      = useState([]);
  const [heartingId, setHeartingId] = useState(null);
  const [heartErr,   setHeartErr]   = useState(null);
  const [loading,    setLoading]    = useState(true);
  const [filterOcc,  setFilterOcc]  = useState("All");
  const [filterWx,   setFilterWx]   = useState("All");
  const [searchQ,    setSearchQ]    = useState("");
  const [wearingId,  setWearingId]  = useState(null);
  const [deleteId,   setDeleteId]   = useState(null);
  const [unloggingId, setUnloggingId] = useState(null);
  // Editing flow: when set, render SilhouetteBuilder pre-populated with the
  // chosen log so the user can change pieces and save updates in place.
  const [editingLog, setEditingLog] = useState(null);
  // Scope chip, null until she taps one. History is a RECORD, so it starts on
  // "All looks" and never narrows itself — see resolveScope(). The chip is
  // still offered, because "which of these could I wear again today?" is a
  // real question and every card here carries a "Wear again" button.
  const [filterScope, setFilterScope] = useState(null);
  // Cards on screen, twelve at a time — see ShowMore.jsx.
  const [shown, setShown] = useState(LOOKS_PAGE);

  const loadLogs = () => {
    sb.fetchOutfitLogs({ withCollageMeta: true })
      .then(data => { setLogs(data.filter(l => l.date_worn)); setLoading(false); })
      .catch(() => setLoading(false));
    // Also pull the planner: most looks get worn by pinning them to a calendar
    // day, not by tapping "Log as worn" — so without this, History showed only
    // the handful of hand-logged looks and missed everything worn on the planner.
    fetchAllPlans().then(setPlans).catch(() => {});
  };
  useEffect(() => { loadLogs(); }, []);

  const today = nyToday(); // NYC date — the past/future merge boundary must not shift at 8pm ET

  // Merge real wear logs with past/today planner outfits into one history. A log
  // and a planner pin for the same day + same pieces are the same wear, so we
  // dedupe (keeping the richer log). Planner-only entries render read-only —
  // they're managed on the calendar, so they don't carry the log-only actions.
  const logSigs = new Set(logs.map(l => `${l.date_worn}|${sigOf(l.garment_ids)}`));
  const plannerEntries = [];
  (plans || []).forEach(p => {
    const date = (p.date || "").slice(0, 10);
    if (!date || date > today) return; // future plans aren't worn yet
    outfitsOf(p).forEach((o, idx) => {
      const ids = o.items || [];
      if (!ids.length) return;
      if (logSigs.has(`${date}|${sigOf(ids)}`)) return; // already a real log
      plannerEntries.push({
        id: `plan:${p.id || date}:${idx}`,
        garment_ids: ids,
        date_worn: date,
        occasion: o.occasion || p.occasion || null,
        notes: p.notes || null,
        collage_url: null,
        __planner: true,
        __plan: p,
        __idx: idx,
      });
    });
  });
  const allWorn = [...logs, ...plannerEntries];

  // Free-text search across item names, occasion tags, and notes — AND'd with
  // the chip filters below so search narrows within the selected occasion/weather.
  // The reader is lookMatchesSearch, the same one Saved → All runs.
  const nameById = useMemo(() => pieceNamesById(wardrobe), [wardrobe]);
  const q = searchQ.trim().toLowerCase();
  const matchesSearch = (log) => lookMatchesSearch(log, nameById, q);

  // Sort merged logs + planner entries by wear date DESC before grouping —
  // the two sources arrive independently ordered, so without this the month
  // groups (insertion-ordered) rendered out of order.
  const sortDateOf = (l) => l.date_worn || l.created_at?.slice(0, 10) || "";
  const beforeScope = allWorn
    .filter(l => rowMatchesOccasion(l, filterOcc) && rowMatchesWeather(l, filterWx) && matchesSearch(l))
    .sort((a, b) => String(sortDateOf(b)).localeCompare(String(sortDateOf(a))));
  const availableIds = useMemo(() => new Set((available || []).map(it => it.id)), [available]);
  const scopeCounts = countScopes(beforeScope, availableIds);
  const scope = resolveScope(filterScope, scopeCounts.outOfScope, { autoNarrow: false });
  const filtered = filterToScope(beforeScope, scope, availableIds);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { setShown(LOOKS_PAGE); }, [filterOcc, filterWx, scope, q]);
  const grouped = {};
  filtered.slice(0, shown).forEach(log => {
    const d = log.date_worn || log.created_at?.slice(0, 10) || "Unknown";
    const month = d.slice(0, 7);
    if (!grouped[month]) grouped[month] = [];
    grouped[month].push(log);
  });

  const formatMonth = (ym) => {
    try { const [y, m] = ym.split("-"); return new Date(y, m - 1).toLocaleDateString("en-US", { month:"long", year:"numeric" }); }
    catch { return ym; }
  };
  const handleHeartWorn = async (entry) => {
    setHeartingId(entry.id); setHeartErr(null);
    try {
      const { log, created } = await toggleWornHeart({
        date: entry.date_worn,
        outfit: { items: entry.garment_ids, occasion: entry.occasion },
        idx: entry.__idx,
        plan: entry.__plan,
        layout: entry.__idx === 0 ? entry.__plan?.layout_data : null,
        logs, isFav, toggleFav,
      });
      if (created) setLogs(prev => [log, ...prev]);
    } catch (e) {
      setHeartErr({ id: entry.id, msg: e?.message || "Couldn't save the heart — try again." });
    } finally { setHeartingId(null); }
  };
  const handleWearAgain = async (log) => {
    setWearingId(log.id);
    try { await onWearAgain(log); const fresh = await sb.fetchOutfitLogs({ withCollageMeta: true }); setLogs(fresh.filter(l => l.date_worn)); }
    catch (e) { console.error(e); }
    finally { setWearingId(null); }
  };
  const handleDelete = async (id) => {
    try { await onDelete(id); setLogs(prev => prev.filter(l => l.id !== id)); setDeleteId(null); }
    catch (e) { console.error(e); }
  };
  const handleUnlog = async (log) => {
    setUnloggingId(log.id);
    try { await onUnlog(log); setLogs(prev => prev.filter(l => l.id !== log.id)); }
    catch (e) { console.error(e); }
    finally { setUnloggingId(null); }
  };

  // Flatten multi-tagged occasions so the filter chip row shows every value
  // that appears anywhere across logs (a look tagged [Work, Casual] surfaces
  // under both filters).
  const occasions = occasionChipsFor(allWorn);
  const weathers  = weatherChipsFor(allWorn);
  const wrapStyle = nested ? {} : s.page;

  // What the builder may hold and offer while she edits this logged outfit:
  // `available` (the closet she is standing in — on a trip, the destination
  // closet plus what she is carrying) widened by the ids this log already
  // commits to, so an out-of-closet piece is neither hidden from the canvas
  // nor dropped when she saves. Same pool LooksView and App.jsx build.
  const builderPool = useMemo(
    () => poolIncluding(available, wardrobe, editingLog?.garment_ids || []),
    [available, wardrobe, editingLog],
  );

  // Editing a logged outfit replaces it via the parent's onSaveLook path
  // (which routes to sb.updateOutfitLog when editing_log_id is set).
  if (editingLog && onSaveLook) {
    return (
      <Suspense fallback={<RouteFallback/>}>
        <SilhouetteBuilder
          wardrobe={wardrobe}
          builderPool={builderPool}
          setsMeta={setsMeta}
          apiKey={apiKey}
          initialLook={editingLog}
          onSave={async (log) => {
            const saved = await onSaveLook(log);
            setEditingLog(null);
            loadLogs();
            return saved;
          }}
          onFavoriteLook={onFavoriteLook}
          onSchedule={onSchedule}
          onClose={() => setEditingLog(null)}
        />
      </Suspense>
    );
  }

  return (
    <div style={wrapStyle}>
      {!nested && <h2 style={{...s.pageTitle, fontFamily:"'DM Serif Display',Georgia,serif"}}>Outfit History</h2>}
      {allWorn.length > 0 && (
        <SearchInput value={searchQ} onChange={setSearchQ} placeholder="Search wardrobe, occasion, notes…"/>
      )}
      {allWorn.length > 0 && (
        <ScopeChips scope={scope} counts={scopeCounts} onChange={setFilterScope}/>
      )}
      {allWorn.length > 0 && occasions.length > 1 && (
        <div style={s.filterRow}>
          {occasions.map(o => (
            <button key={o} onClick={() => setFilterOcc(o)}
              style={{...s.chip, ...(filterOcc === o ? s.chipActive : {})}}>{o}</button>
          ))}
        </div>
      )}
      {allWorn.length > 0 && weathers.length > 1 && (
        <div style={s.filterRow}>
          {weathers.map(w => (
            <button key={w} onClick={() => setFilterWx(w)}
              style={{...s.chip, ...(filterWx === w ? s.chipActive : {})}}>{w}</button>
          ))}
        </div>
      )}
      {!loading && q && (
        <div style={{ fontSize:11, color:"var(--color-text-muted)", marginBottom:8 }}>
          {filtered.length} result{filtered.length !== 1 ? "s" : ""} for "{searchQ.trim()}"
        </div>
      )}
      {loading && <div style={s.empty}><span style={s.spinner}/><p style={s.emptyText}>Loading outfit history…</p></div>}
      {!loading && allWorn.length === 0 && (
        <div style={s.empty}><div style={s.emptyMark}>✦</div><p style={s.emptyText}>No outfits worn yet — log a look as worn or pin one to a Planner day.</p></div>
      )}
      {!loading && Object.keys(grouped).map(month => (
        <div key={month} style={{ marginBottom:28 }}>
          <div style={s.histMonthLabel}>{formatMonth(month)}</div>
          {grouped[month].map(log => {
            const meta = parseMeta(log.collage_url);
            const occLabel = joinTags(tagsFor(log, "occasions", "occasion"));
            const subtitle = (
              <>
                {formatDate(log.date_worn)}
                {occLabel && <span style={s.histOcc}> · {occLabel}</span>}
                {meta.mood && <span style={s.histMood}> · {meta.mood}</span>}
                {log.__planner && <span style={s.histMood}> · from your calendar</span>}
              </>
            );
            return (
              <SavedLookCard key={log.id} log={log} wardrobe={wardrobe} subtitle={subtitle} notes={log.notes} onEditItem={onEditItem}
                actions={log.__planner ? (
                  // Planner-worn entry: it's managed on the calendar (edit/remove
                  // it there), so History keeps the log-only actions off it. The
                  // heart is the exception (owner, 2026-10-25): loving it saves
                  // it as a look and hearts it (wornHeart.js), and the saved
                  // look then takes this row's place, heart filled.
                  <div style={{ display:"flex", gap:8, alignItems:"center" }}>
                    <button style={s.heartBtn} disabled={heartingId === log.id} onClick={() => handleHeartWorn(log)} aria-label="Love this look">
                      <HeartIcon filled={false} size={15} stroke="var(--color-border-muted)"/>
                    </button>
                    <div style={{ fontSize:11, color:"var(--color-text-muted)" }}>
                      {heartErr && heartingId === null && heartErr.id === log.id ? heartErr.msg : "Worn — pinned on the Planner"}
                    </div>
                  </div>
                ) : (
                  <>
                    <div style={{ display:"flex", gap:8, alignItems:"center" }}>
                      <button style={s.heartBtn} onClick={() => toggleFav("outfit", log.id)} aria-label="Favorite this outfit">
                        <HeartIcon filled={isFav("outfit", log.id)} size={15} stroke="var(--color-border-muted)"/>
                      </button>
                      <button style={s.histWearBtn} onClick={() => handleWearAgain(log)} disabled={wearingId === log.id}>
                        {wearingId === log.id ? <><span style={s.spinnerSm}/> Logging…</> : "Wear this again"}
                      </button>
                      <button style={s.histDeleteBtn} onClick={() => handleUnlog(log)} disabled={unloggingId === log.id}
                        title="Move back to Looks (clears the wear date)">
                        {unloggingId === log.id ? "…" : "Unlog"}
                      </button>
                    </div>
                    {deleteId === log.id ? (
                      <ConfirmRemove onConfirm={() => handleDelete(log.id)} onCancel={() => setDeleteId(null)} />
                    ) : (
                      <div style={{ display:"flex", gap:6 }}>
                        {onSaveLook && (
                          <button style={s.histDeleteBtn} onClick={() => setEditingLog(log)}>Edit</button>
                        )}
                        <button style={s.histDeleteBtn} onClick={() => setDeleteId(log.id)}>Remove</button>
                      </div>
                    )}
                  </>
                )}
              />
            );
          })}
        </div>
      ))}
      {!loading && <ShowMore total={filtered.length} shown={shown} onMore={() => setShown(n => n + LOOKS_PAGE)}/>}
    </div>
  );
}
