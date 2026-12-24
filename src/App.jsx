import { useState, useEffect, useLayoutEffect, useCallback, useMemo, useDeferredValue, useRef, lazy, Suspense } from "react";
import { restoreScroll } from "./utils/restoreScroll.js";
// The stylist pipeline is dynamic-imported at its call sites (see
// generateAndAppendLooks) so the AI chunk stays off the cold-start path —
// only the small feedback helpers are imported statically here.
import { saveLookFeedback, fetchItemFeedbackScores, lookHash } from "./features/stylist/feedback.js";
import { dayFromHash } from "./features/planner/dayLink.js";
import { savePlan, deletePlan } from "./features/planner/plannerApi.js";
import { deriveWearStats, applyWearStats, lookHistory, wornLooks, recentlyWornIds } from "./features/wear/wearApi.js";
import { FINGERPRINT_REFRESH_EVERY } from "./features/profile/learningHealth.js";
import { runRecutDrip } from "./features/images/recutDrip.js";
import HomeView from "./features/home/HomeView.jsx";
import ErrorBoundary from "./components/ErrorBoundary.jsx";
import { s, ss } from "./ui/styles.js";
import { icons, Icon } from "./ui/icons.jsx";
import { SET_TAGS, STYLE_ME_OCCASIONS, subcatMatches, MISC_CATEGORY, countCloset } from "./constants/taxonomy.js";
import { defaultSortComparator, matchesColorFilter, mergeItems, slotForItem, formalityFiled, formalityFromLine, onFormalityScale, FORMALITY_SCALE, pieceKindLine } from "./utils/item-helpers.js";
import { computeFilterChips } from "./utils/style-filters.js";
import { resolveRequestedPieces, requestForPiece } from "./utils/free-text-match.js";
import RequestReadBack from "./features/stylist/RequestReadBack.jsx";
import { autoColorPairs } from "./utils/wardrobe-coverage.js";
import {
  RECENT_LOOKS_KEY,
  loadLocalItems, saveLocalItems, loadApiKey, saveApiKey, loadRmbgKey, saveRmbgKey,
  loadSetsMeta, saveSetsMeta, loadStylePrefs, loadAboutMe,
  loadActiveClosetId, saveActiveClosetId, loadClosets, saveClosets,
  migrateLocalStorage,
} from "./utils/storage.js";
import { DEFAULT_CLOSET_ID, SEED_CLOSETS } from "./features/closet/closets.js";
import { warmThumbnails, pruneThumbnails } from "./utils/thumbnail-cache.js";
import { runWhenIdle } from "./utils/idle.js";
import { compareSetsByName, compareSetsByType, setMembers } from "./features/closet/setType.js";
import { resolveVisibleWardrobe, packedItemIds, miscItemsForCloset, withoutMisc, isMiscItem, poolIncluding } from "./features/closet/useVisibleWardrobe.js";
import { sb, wearWriteCount } from "./lib/supabase.js";
import { migrateImages, migrateAndSync } from "./lib/migrate.js";
import { fetchClosetForecast } from "./lib/weather.js";
import { nyToday, todayInTz } from "./lib/time.js";
// The AI layer (stylist.js → prompts / sampler / validator / zod) is imported
// dynamically at the call sites below so its ~170kB of schema + prompt code
// stays out of the initial bundle — it only loads on the first Style Me tap
// (or fingerprint refresh), never on cold start.
// Rotation memory sync: generation-time reads/writes stay inside generateOutfit;
// App only bridges the localStorage state to user_settings for cross-device use.
import { exportRotationState, mergeRemoteRotationState } from "./utils/rotation-tracker.js";
// Inline imports — these render on the default Home/Closet view and would
// trigger a Suspense flash on first paint if lazy.
import FilterBar from "./components/FilterBar.jsx";
import SetCard from "./components/SetCard.jsx";
import ItemCard from "./components/ItemCard.jsx";
import RouteFallback from "./components/RouteFallback.jsx";
import Thumb, { forgetThumb } from "./components/Thumb.jsx";
import LookCard from "./components/LookCard.jsx";
import ClearableInput from "./components/ClearableInput.jsx";
import { diffLookEdits } from "./features/stylist/lookEdits.js";

// Code-split everything else. Each chunk only ships when the matching view
// (or modal) is actually opened — shaves ~150kB off the initial bundle and
// keeps the closet/home cold-start fast.
const SettingsView      = lazy(() => import("./components/SettingsView.jsx"));
const StyleInsightsView = lazy(() => import("./components/StyleInsightsView.jsx"));
const ShoppingView      = lazy(() => import("./components/ShoppingView.jsx"));
const SavedView         = lazy(() => import("./components/SavedView.jsx"));
const CalendarView      = lazy(() => import("./features/planner/CalendarView.jsx"));
const ColorAdvisorView  = lazy(() => import("./components/ColorAdvisorView.jsx"));
const SetEditModal      = lazy(() => import("./components/SetEditModal.jsx"));
const BulkAddView       = lazy(() => import("./components/BulkAddView.jsx"));
const EditItemView      = lazy(() => import("./components/EditItemView.jsx"));
const SilhouetteBuilder = lazy(() => import("./features/builder/SilhouetteBuilder.jsx"));
const VisionPilotView   = lazy(() => import("./components/VisionPilotView.jsx"));
const StyleProfileView  = lazy(() => import("./features/profile/StyleProfileView.jsx"));
const BrandDiscoveryView = lazy(() => import("./features/discovery/BrandDiscoveryView.jsx"));
const BringNextView     = lazy(() => import("./features/planner/BringNextView.jsx"));

import { listInspirations, vibesFor } from "./features/inspiration/inspirationApi.js";
import { unionTags, outfitsOf, planRowOver, newOutfitId, appendOutfit, sigOf, scheduleSlot, editedLookTags } from "./features/planner/outfits.js";
import { tagsFor } from "./lib/multitag.js";
import { fetchPlansBetween } from "./features/planner/plannerApi.js";
import { dueToStart } from "./features/planner/tripStatus.js";
import { browsedClosetId, closetGridPool, moveTargets } from "./features/closet/browseCloset.js";
import { starredFor, setStars, loadBringNext, saveBringNext, starTargets, bringLists } from "./features/planner/bringNext.js";
import { lookEcho, echoLine } from "./features/stylist/lookEcho.js";

// Rename any pre-namespace localStorage keys from older app builds. Runs once
// per browser; no-op afterward. Must fire before any load*() helpers below.
migrateLocalStorage();
// Set once the storage bucket probe has answered on this device (see the mount
// effect). The bucket has existed since the first upload; the probe is a
// formality that used to ride every cold open.
const BUCKET_READY_KEY = "atelier_bucket_ready";



// ── Worn-pin reconcilers ─────────────────────────────────────────────────────
// Marking a look worn (or un-marking it) must NOT clobber a trip/manual plan that
// already lives on that date. Both helpers reconcile against the row's existing
// outfits[] (mirroring the onSchedule path) instead of a bare savePlan/deletePlan
// — the bare versions left a stale outfits[] (so outfitsOf masked the real look)
// and deletePlan wiped the whole day, losing trips.
const sameItemSet = (a = [], b = []) => a.length === b.length && a.every(x => b.includes(x));

async function pinWornToDate({ date, itemIds, occasion }) {
  if (!date || !(itemIds || []).length) return;
  try {
    const rows = await fetchPlansBetween(date, date);
    const existing = (Array.isArray(rows) && rows[0]) || null;
    const current = outfitsOf(existing);
    // Append the worn look as its own outfit unless an identical one is already there.
    const outfits = current.some(o => sameItemSet(o.items, itemIds))
      ? current
      : [...current, { id: newOutfitId(), label: "", occasion: occasion || null, items: itemIds }];
    const merged = planRowOver(existing, {
      date, outfits, source: "worn",
      // The day's occasions derive from its looks (outfits.js dayOccasions).
      weathers:  unionTags(existing?.weathers, existing?.weather),
    });
    await savePlan(merged);
  } catch {
    // No fallback write: the old one saved only the `items` mirror, which a
    // day with looks never reads (2026-12-08). The wear is not lost — its
    // log carries the date, and the wear record reads logs too.
  }
}

async function unpinWornFromDate({ date, itemIds }) {
  if (!date) return;
  try {
    const rows = await fetchPlansBetween(date, date);
    const existing = (Array.isArray(rows) && rows[0]) || null;
    if (!existing) return;
    const current = outfitsOf(existing);
    const remaining = current.filter(o => !sameItemSet(o.items, itemIds));
    if (remaining.length === current.length) return; // nothing matched — leave it
    if (remaining.length === 0) {
      // Only delete the row if this worn look was the ONLY thing on the day.
      await deletePlan(date);
      return;
    }
    const merged = planRowOver(existing, {
      date, outfits: remaining, source: "worn",
      weathers:  unionTags(existing.weathers, existing.weather),
    });
    await savePlan(merged);
  } catch { /* leave the row untouched on failure */ }
}

// ── MAIN APP ──────────────────────────────────────────────────────────────────
// The seconds counter beside Style Me's status line. It ticks on its own so a
// generation re-renders this span once a second, not the whole of App (which
// it did for the 20–60 s of every tap until 2026-10-20).
function StylingElapsed({ startedAt }) {
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!startedAt) return undefined;
    const t = setInterval(() => setTick(x => x + 1), 1000);
    return () => clearInterval(t);
  }, [startedAt]);
  const secs = startedAt ? Math.floor((Date.now() - startedAt) / 1000) : 0;
  if (secs < 8) return null;
  return <>{` ${secs}s`}{secs >= 45 ? " — a big closet takes the stylist a little longer." : ""}</>;
}

export default function App() {
  const [items,      setItems]      = useState(() => loadLocalItems());
  // ── Multi-closet (Phase A) ──
  // `closets` is the cached list of closet rows (seed pair until the fetch
  // lands); `activeClosetId` is the device-persisted mode switch.
  const [closets, setClosets] = useState(() => loadClosets());
  const [activeClosetId, setActiveClosetId] = useState(() => loadActiveClosetId());
  const [closetMenuOpen, setClosetMenuOpen] = useState(false);
  // ── Trip mode (Phase B) ──
  // The single status='active' trip row (null when none) + its trip_items.
  // While a trip is active the visible pool is destination closet ∪ packed
  // items — see the available memo below.
  const [activeTrip, setActiveTrip] = useState(null);
  const [activeTripItems, setActiveTripItems] = useState([]);
  // During a trip, the closet she is LOOKING INTO from the ▼ switcher (owner,
  // 2026-11-23: "Can I view my nyc closet?"). The grid only, never the pool;
  // see features/closet/browseCloset.js. null = the trip grid.
  const [browseClosetId, setBrowseClosetId] = useState(null);
  // A trip she is ON that still says planning (dueToStart): Home and the trip
  // screen say so, because until she starts it what she brought is out of
  // styling. Read only when no trip is active, cleared the moment one is.
  const [dueTrip, setDueTrip] = useState(null);
  // Select mode on the closet grid: bulk "move to closet" and, since
  // 2026-10-07, bulk filing of formality ("is there a way to bulk edit
  // quickly?" — 376 pieces had no formality and the Edit screen files one
  // at a time). `bulkFormality` is the value the bar's select holds.
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState([]);
  const [moveBusy, setMoveBusy] = useState(false);
  const [bulkFormality, setBulkFormality] = useState("");
  // A wish the "＋ Atelier" Safari bookmark sent (features/shopping/
  // wishCapture.js) arrives as #wish=<details>: open on the wish list with
  // the sheet filled in, and take the details out of the address bar.
  // A wish she bought, on its way into Add Items (WishList → BulkAddView).
  const [addSeed, setAddSeed] = useState(null);
  const [pendingWish, setPendingWish] = useState(() =>
    typeof window !== "undefined" && window.location.hash.startsWith("#wish=") ? window.location.hash : null);
  // The iPhone widget opens Atelier at #day=<iso> (features/planner/dayLink.js):
  // the Planner, on that day.
  const [linkedDay] = useState(() => typeof window !== "undefined" ? dayFromHash(window.location.hash) : null);
  useEffect(() => {
    if (pendingWish || linkedDay) window.history.replaceState(null, "", window.location.pathname + window.location.search);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [view,       setViewRaw]    = useState(() => pendingWish ? "shop" : linkedDay ? "planner" : "home");
  const closetScrollRef = useRef(0);
  const viewRef = useRef(pendingWish ? "shop" : linkedDay ? "planner" : "home");
  const cancelClosetRestoreRef = useRef(null);
  const setView = useCallback((v) => {
    // Save scroll position when leaving closet. Read here, in the click
    // handler, while the grid is still mounted and scrollY still means
    // something — not in an effect cleanup, which runs after the browser has
    // already clamped the offset against the shorter page.
    if (viewRef.current === "closet" && v !== "closet") {
      closetScrollRef.current = window.scrollY;
    }
    viewRef.current = v;
    setViewRaw(v);
    // Restore it on the way back. One requestAnimationFrame is NOT enough: the
    // grid remounts short and grows as every photo decodes and is trimmed, so a
    // single scrollTo clamps against a nearly-empty page and lands at the top —
    // owner report, "when I delete or edit a garment and hit save, it snaps
    // back up to the top again". restoreScroll converges instead; see the notes
    // in utils/restoreScroll.js for the two traps it handles.
    cancelClosetRestoreRef.current?.();
    cancelClosetRestoreRef.current = null;
    if (v === "closet") {
      cancelClosetRestoreRef.current = restoreScroll(closetScrollRef.current);
    }
  }, []);
  const [activeFilters, setActiveFilters] = useState({ category: [], subcategory: [], color: [], brand: [], sleeveLength: "", sets: "", lastWorn: "" });
  const [outfits,    setOutfits]    = useState(null);
  const [allLooks,   setAllLooks]   = useState(() => {
    // Lazy-init from localStorage so anti-repeat history persists across sessions
    try {
      const raw = localStorage.getItem(RECENT_LOOKS_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch { return []; }
  }); // history of all generated looks for anti-repeat
  const [styling,    setStyling]    = useState(false);
  const [styleErr,   setStyleErr]   = useState("");
  const [occasion,   setOccasion]   = useState("Work");
  // Weather is a Set (one temp chip at a time). Empty Set === "Any". Stored
  // as Set in state, joined to a string when passed downstream.
  const [weather,    setWeather]    = useState(() => new Set());
  const [request,    setRequest]    = useState("");
  const [styleExcludes, setStyleExcludes] = useState(new Set()); // user-toggled exclusions
  const [stylePanelOpen, setStylePanelOpen] = useState(false);
  const [manualBuilderOpen, setManualBuilderOpen] = useState(false);
  // Set when Edit on a Style Me result opens the builder pre-filled with that
  // look's pieces (2026-08-13 — replaced LookCard's in-place editor). Shape:
  // synthetic log for SilhouetteBuilder's initialSelections, plus the original
  // id list so onSave can diff the result into A1 look_edits lessons.
  const [builderSeed, setBuilderSeed] = useState(null);
  // Every other screen opens at its top (owner, 2026-11-02: "every time I
  // open an item in my closet … it starts at the bottom of the page"). No
  // view reset the offset, so a screen opened from far down the closet
  // inherited that scrollY and the browser clamped it to the new page's
  // bottom. A layout effect runs after the new view commits and before it
  // paints; a screen that scrolls itself to a target (Saved's focus look,
  // the planner's preview) does it in a passive effect, which runs after
  // this and still wins. The closet keeps its own restore (restoreScroll
  // above); opening the builder from Style Me is a screen change too.
  useLayoutEffect(() => {
    if (view === "closet") return;
    window.scrollTo(0, 0);
  }, [view, manualBuilderOpen]);
  // When the user taps Edit on a planner day, we open the SilhouetteBuilder
  // pre-populated with that plan. Schedule mode + the original date are
  // pre-selected so hitting Save updates the same pin in place.
  const [editingPlan, setEditingPlan] = useState(null); // { iso, plan }
  const [feedbackScores, setFeedbackScores] = useState({});    // F2 — aggregate item scores
  const [apiKey,     setApiKey]     = useState(() => loadApiKey());
  const [rmbgKey,    setRmbgKey]    = useState(() => loadRmbgKey());
  const [syncStatus, setSyncStatus] = useState("idle"); // idle | syncing | synced | error
  const [editItem,   setEditItem]   = useState(null);
  // Where an "In Your Looks" row sends her (owner, 2026-09-18): the Planner
  // opened ON that day, or Saved scrolled TO that look. Each screen consumes
  // its focus on mount so a later plain open of Planner/Saved starts clean.
  const [plannerFocusDay, setPlannerFocusDay] = useState(linkedDay); // iso date
  // A day link that lands while Atelier is already open in that tab. The
  // Planner reads its focus day on mount, so the key remounts it.
  const [plannerLinkKey, setPlannerLinkKey] = useState(0);
  useEffect(() => {
    const onHash = () => {
      const day = dayFromHash(window.location.hash);
      if (!day) return;
      window.history.replaceState(null, "", window.location.pathname + window.location.search);
      setPlannerFocusDay(day);
      setPlannerLinkKey(k => k + 1);
      setView("planner");
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, [setView]);
  const [plannerFocusTrip, setPlannerFocusTrip] = useState(null); // trips row — Home's "your trip started" card opens it
  const [savedFocusLook, setSavedFocusLook] = useState(null);   // outfit_logs id
  // Remember which view launched the EditItem flow so Save/Back/Delete
  // return the user there instead of dumping them on the closet/home.
  // Editing a piece from Style Me used to land back on Home — annoying when
  // you wanted to keep flipping through the same look set.
  const [editReturnView, setEditReturnView] = useState("closet");
  // Where to send the user when the SilhouetteBuilder closes. Mirrors
  // editReturnView for the item-edit screen: capture the caller's view on
  // open, restore it on close — otherwise saving a planner edit dumps you
  // on the empty Style Me screen instead of the page you came from.
  const [builderReturnView, setBuilderReturnView] = useState(null);
  // Whether the Planner has a trip open, and how to close it — the header's
  // Back returns to the calendar while one is (CalendarView reports both).
  const [plannerTripOpen, setPlannerTripOpen] = useState(false);
  const closePlannerTripRef = useRef(null);
  const [closetSearch, setClosetSearch] = useState("");  // global closet search
  const [favorites,  setFavorites]  = useState([]);
  // Hearted outfits, resolved to {garment_ids, occasion} — fed to the stylist
  // as elevated exemplars ("the bar"). Text-only in the prompt, so no W-IDs.
  const [lovedLooks, setLovedLooks] = useState([]);
  const [dislikedLooks, setDislikedLooks] = useState([]);
  // Raw look_feedback rating=1 rows (item_ids/occasion/created_at) — feeds
  // summarizeOccasionMemory in the stylist alongside the raw outfit logs.
  // Distinct from lovedLooks above (hearted outfit_logs, a different table).
  const [lovedFeedback, setLovedFeedback] = useState([]);
  // Her in-place editor corrections (look_edits rows, newest first) — fed to
  // the stylist as the SWAP LESSONS block and folded into the fingerprint.
  const [lookEdits, setLookEdits] = useState([]);
  // Record what she changed in a look (diffLookEdits — the one diff) as
  // look_edits rows, and fold them into the state Style Me reads. Called by
  // the builder's save over a Style Me look and by a rebuilt planner / trip
  // day. Fire-and-forget: a save never waits on its lesson.
  const recordLookEdits = (beforeIds, afterIds, occasion, weather) => {
    try {
      const byId = new Map(wardrobe.map(it => [String(it.id), it]));
      const edits = diffLookEdits(beforeIds, afterIds, byId);
      if (!edits.length) return;
      const at = new Date().toISOString();
      for (const e of edits) sb.saveLookEdit({ ...e, occasion, weather });
      setLookEdits(prev => [...edits.map(e => ({
        action: e.action, occasion, weather,
        out_item_id: e.outItemId, in_item_id: e.inItemId, created_at: at,
      })), ...prev].slice(0, 120));
      import("./features/stylist/learning.js").then(m => m.invalidateLearning()).catch(() => {});
    } catch { /* a missed lesson costs nothing */ }
  };
  const [inspirations, setInspirations] = useState([]);
  // { text, source_count, generated_at } | null — loaded from user_settings
  // and refreshed via Style Profile → Refresh the Read (Home → Style Profile).
  const [styleFingerprint, setStyleFingerprint] = useState(null);
  // Lazy-load inspirations + fingerprint on first render. They live in their
  // own table/key and never block the closet boot — failures here shouldn't
  // break Style Me.
  // Cached Brand Atlas result (cross-device, user_settings) — Home renders it
  // with zero AI calls; scouting runs only on the explicit tap in the view.
  const [brandDiscovery, setBrandDiscovery] = useState(null);
  // The boot's one read of the fingerprint row — the refresh check below
  // reuses it instead of a second GET of the same key.
  const fingerprintReadRef = useRef(null);
  useEffect(() => {
    listInspirations().then(setInspirations).catch(() => setInspirations([]));
    fingerprintReadRef.current = sb.getStyleFingerprint().catch(() => null);
    fingerprintReadRef.current.then(setStyleFingerprint);
    sb.getBrandDiscovery().then(setBrandDiscovery).catch(() => setBrandDiscovery(null));
    // Pull the other devices' anti-repeat memory so this one doesn't re-suggest
    // pieces the stylist just offered elsewhere, then push the merged union
    // back so the remote copy is the superset (cheap single-row write).
    // Written back only when this device holds something the remote copy
    // lacks — it used to write the row on every boot.
    sb.getRotationState().then(remote => {
      mergeRemoteRotationState(remote);
      const merged = exportRotationState();
      const rc = remote?.counts || {};
      const mc = merged.counts || {};
      const differs = Object.keys(mc).length !== Object.keys(rc).length
        || Object.keys(mc).some(k => mc[k] !== rc[k])
        || (merged.looks || []).length !== (remote?.looks || []).length
        || (merged.looks?.at(-1)?.at || 0) !== (remote?.looks?.at?.(-1)?.at || 0);
      if (differs) sb.saveRotationState(merged);
    }).catch(() => {});
  }, []);
  // ── Sets metadata ──
  const [setsMeta,       setSetsMeta]       = useState(() => loadSetsMeta());
  const [setsSearch,     setSetsSearch]     = useState("");
  const [setsTagFilter,  setSetsTagFilter]  = useState("");
  const [setsSort,       setSetsSort]       = useState("type"); // type | recent | alpha | count
  const [editingSet,     setEditingSet]     = useState(null); // null or set_id for modal
  const syncTimer = useRef(null);
  const recutRan = useRef(false);
  // True calendar-derived wear stats (plans + logs), computed on mount. Used to
  // overlay accurate last_worn onto items before the stylist samples, so the
  // "[RESTING]" rediscovery tag reflects real wear — the stored last_worn column
  // went stale once wear moved to the calendar.
  const wearStatsRef = useRef(null);
  // Planner rows + derived wear stats, fetched ONCE here and shared down the
  // tree. HomeView and LookBackCard used to each re-fetch the same
  // planned_outfits / outfit_logs tables on every Home visit (three
  // overlapping fetches); App now owns the single fetch and passes rows +
  // stats down as props. HomeView still asks for a refresh on every mount —
  // so a just-logged outfit or freshly saved plan shows up when returning
  // Home — but concurrent callers share one in-flight request.
  const [wearData, setWearData] = useState({ plans: null, logs: null, stats: null });
  const wearFetchRef = useRef(null);
  // True while a Style Me generation is in flight — see generateAndAppendLooks.
  const generationBusyRef = useRef(false);
  // What the generation is doing right now, for the waiting screen. A tap on
  // the 460-piece closet is 20–60 s of real work (sheets, an Opus call, a
  // validation pass, sometimes a second pass) and a bare spinner for a minute
  // reads as "not styling" — which is exactly what she reported. The stage
  // comes from generateOutfit's onProgress; the clock is kept here so the
  // text can show honest elapsed seconds without the stylist module knowing
  // about React.
  const [stylingStage, setStylingStage] = useState(null); // { step, detail } | null
  const [stylingStartedAt, setStylingStartedAt] = useState(0);
  // How much of the closet the last Style Me tap actually handed the
  // stylist — { read, total, occasion } — shown over the looks so she can
  // see it (owner, 2026-10-04: "How do I know that the code is reading my
  // whole relevant wardrobe when I am in style me?"). `read` is the
  // sampler's inventory count (every piece that survived the room's bans,
  // her own vetoes, the chips and the weather gates — there is no cap);
  // `total` is the closet she styled from.
  const [poolRead, setPoolRead] = useState(null);
  // `ifFresh` (Home's mount): skip the download when the record was read in
  // the last five minutes and nothing has written to it since — every return
  // to Home used to re-download every planned day and every log.
  const wearReadRef = useRef({ at: 0, writes: -1 });
  const refreshWearData = useCallback(({ ifFresh = false } = {}) => {
    if (wearFetchRef.current) return wearFetchRef.current;
    const last = wearReadRef.current;
    if (ifFresh && last.writes === wearWriteCount() && Date.now() - last.at < 5 * 60 * 1000) {
      return Promise.resolve(null);
    }
    wearReadRef.current = { at: Date.now(), writes: wearWriteCount() };
    const p = Promise.all([
      sb.fetchAllPlans().catch(() => []),
      sb.fetchOutfitLogs().catch(() => []),
    ]).then(([plans, logs]) => {
      const stats = deriveWearStats(plans || [], logs || []);
      wearStatsRef.current = stats;
      // Raw logs ride along in state so the stylist's occasion-memory block
      // (summarizeOccasionMemory) reads already-fetched rows — never a
      // per-tap network call. Refreshes with every Home-mount refresh.
      setWearData({ plans: plans || [], logs: logs || [], stats });
      return { plans: plans || [], logs: logs || [] };
    }).finally(() => { wearFetchRef.current = null; });
    wearFetchRef.current = p;
    return p;
  }, []);

  // ── Multi-closet plumbing (Phase A) ─────────────────────────────────────
  // Refresh the closets list from Supabase once on mount; the cached copy
  // (seed pair by default) keeps everything rendering offline/pre-migration.
  useEffect(() => {
    sb.fetchClosets().then(rows => {
      if (Array.isArray(rows) && rows.length > 0) {
        setClosets(rows);
        saveClosets(rows);
      }
    }).catch(() => { /* offline / table not migrated yet — cached list stands */ });
  }, []);

  // Trip mode (Phase B): pull the active trip + its trip_items on mount.
  // Passed down to the planner — wave 2's activation / suitcase-close flows
  // call it after flipping trip status so the pool updates app-wide.
  const refreshActiveTrip = useCallback(async () => {
    const trip = await sb.fetchActiveTrip();   // soft-fails to null
    setActiveTrip(trip);
    const rows = trip ? await sb.fetchTripItems(trip.id).catch(() => []) : [];
    setActiveTripItems(rows || []);
    if (trip) { setDueTrip(null); return; }
    const today = nyToday();
    const covering = await sb.fetchTripsBetween(today, today).catch(() => []);
    setDueTrip(dueToStart(covering, today));
  }, []);
  useEffect(() => { refreshActiveTrip().catch(() => {}); }, [refreshActiveTrip]);

  const activeCloset =
    closets.find(c => c.id === activeClosetId) ||
    closets.find(c => c.id === DEFAULT_CLOSET_ID) ||
    closets[0] || SEED_CLOSETS[0];

  const switchCloset = useCallback((id) => {
    setActiveClosetId(id);
    saveActiveClosetId(id);
    setClosetMenuOpen(false);
    // Leaving a closet ends any in-progress bulk selection, and clearing the
    // weather chip lets the effect below re-fill it from the NEW location.
    setSelectMode(false);
    setSelectedIds([]);
    setWeather(new Set());
    // The holding-room chip is closet-local: carrying a stale "Misc" selection
    // into a closet that has no Misc items would leave a Misc pill sitting in
    // a room the category doesn't exist in.
    setActiveFilters(f => (f.category?.includes(MISC_CATEGORY)
      ? { ...f, category: [], subcategory: [], sleeveLength: "" }
      : f));
  }, []);

  // During a trip the ▼ switcher looks into a closet instead of switching to
  // it (owner, 2026-11-23). The destination closet is the trip grid itself.
  const browseCloset = useCallback((id) => {
    setBrowseClosetId(id);
    setClosetMenuOpen(false);
    setSelectMode(false);
    setSelectedIds([]);
    setActiveFilters(f => (f.category?.includes(MISC_CATEGORY)
      ? { ...f, category: [], subcategory: [], sleeveLength: "" }
      : f));
    setView("closet");
  }, []);
  // Browsing ends when she leaves the closet (Edit is part of it: she opens a
  // piece and comes back to the same grid) or the trip ends.
  useEffect(() => {
    if (browseClosetId && (!activeTrip || (view !== "closet" && view !== "edit"))) setBrowseClosetId(null);
  }, [browseClosetId, activeTrip, view]);

  // ── THE THREE ARRAYS ───────────────────────────────────────────────────────
  // The whole app's garment vocabulary is defined here, and it is only three
  // things. The full statement of the rule lives in the header of
  // features/closet/useVisibleWardrobe.js — read that before adding a fourth.
  //
  //   items      RAW persisted rows, Misc included. App-internal ONLY: the sync
  //              machinery (persistItems / mergeItems / forceSyncAll) and
  //              SettingsView's closet-agnostic orphan scan. Styles nothing.
  //   wardrobe   Everything she OWNS that can be styled. Answers "does she own
  //              this?" — so it resolves anything already committed: a saved
  //              look's ids, a suitcase, a set's members, wear history.
  //   available  What she may PICK from, here and now. Answers "may she choose
  //              this?" — so it feeds pickers, the grid, Style Me, generators.
  //
  // RESOLVE against `wardrobe`. OFFER from `available`. Handing a committed set
  // of ids to `available` is the bug family that cost the week of 2026-08-29:
  // it silently drops what it cannot see, and the caller cannot tell that from
  // the piece having been deleted.

  // Everything she owns, minus the holding room. Misc is stripped here so no
  // styling surface can ever reach it — the only door back in is `miscItems`.
  const wardrobe = useMemo(() => withoutMisc(items), [items]);

  // THE one place closet/trip scoping happens, so every scoped consumer follows
  // the pool rule automatically. resolveVisibleWardrobe: the active closet
  // normally; during a trip the destination closet ∪ what she is carrying
  // (packed ∪ pinned), with the active closet deliberately ignored. Missing
  // closet_id counts as NYC.
  //
  // Scope by the RESOLVED closet, not the raw persisted id: a stale
  // localStorage id would render every surface empty while the chip and the
  // weather still claim NYC.
  const available = useMemo(
    () => resolveVisibleWardrobe({ items, activeClosetId: activeCloset.id, activeTrip, tripItems: activeTripItems }),
    [items, activeCloset.id, activeTrip, activeTripItems],
  );
  // The one count of the closet she is in — header badge and Home read it
  // (countCloset: pieces / garments / finishing, the same words everywhere).
  const availableCount = useMemo(() => countCloset(available), [available]);

  // The closet GRID's pieces: `available`, or during a trip the closet she is
  // browsing from the ▼ switcher. Only the grid's own surfaces read this
  // (FilterBar, shelves, Sets, Select); every stylist keeps `available`.
  const browsedId = browsedClosetId({ activeTrip, browseClosetId });
  const browsedCloset = browsedId ? closets.find(c => c.id === browsedId) : null;
  const closetGrid = useMemo(
    () => closetGridPool({ wardrobe: items, available, browsedId }),
    [items, available, browsedId],
  );
  const closetGridCount = useMemo(() => countCloset(closetGrid), [closetGrid]);

  // ★ Bring next time, from the Select bar (bringNext.js). On a trip: while
  // she looks through the closet she left (owner, 2026-11-23: "I want to
  // bring more to Arizona to keep here next time I come"). Between trips: for
  // any closet but the one she is in (owner, 2026-12-07: "Where do I see /
  // add to the list of things I want to bring to Arizona?" — with no trip on
  // there was no ★ anywhere). Keyed like every trip to the place
  // (bringNextKey), so the next trip's "Bringing for sure" sheet leads with
  // them, and the "To bring next time" list (view "bring") shows them.
  // The map is one small settings row, read once at mount: Home's row and
  // the list both show it.
  const [bringNextMap, setBringNextMap] = useState(null);
  useEffect(() => { loadBringNext().then(setBringNextMap).catch(() => setBringNextMap({})); }, []);
  const tripPlaceName = activeTrip
    ? (closets.find(c => c.id === activeTrip.destination_closet_id)?.name || activeTrip.destination || activeTrip.destination_city || "this trip")
    : "";
  const starTargetList = useMemo(
    () => starTargets({ closets, activeTrip, browsedId, activeClosetId: activeCloset.id, tripPlaceName }),
    [closets, activeTrip, browsedId, activeCloset.id, tripPlaceName],
  );
  // Which place the bar stars for when there is more than one (a third
  // closet); the list's "Pick pieces" sets it.
  const [starTargetKey, setStarTargetKey] = useState("");
  const starTarget = starTargetList.find(t => t.key === starTargetKey) || starTargetList[0] || null;
  const starKey = starTarget?.key || "";
  const starPlaceName = starTarget?.name || "";
  const starredHere = useMemo(() => starredFor(bringNextMap || {}, starKey), [bringNextMap, starKey]);
  const updateStars = useCallback((key, ids, on) => {
    setBringNextMap(prev => {
      const next = setStars(prev || {}, key, ids, on);
      saveBringNext(next).catch(() => alert("⚠️ Couldn't save your ★ — check your connection and try again."));
      return next;
    });
  }, []);
  const starSelected = useCallback(() => {
    if (!starKey || selectedIds.length === 0) return;
    const allStarred = selectedIds.every(id => starredHere.has(id));
    updateStars(starKey, selectedIds, !allStarred);
  }, [starKey, selectedIds, starredHere, updateStars]);
  // Home's row under "To bring next time": what is on each list, or how to
  // start one.
  const bringNextSub = useMemo(() => {
    if (!bringNextMap) return "";
    const lists = bringLists({ map: bringNextMap, closets, wardrobe, defaultClosetId: DEFAULT_CLOSET_ID });
    const full = lists.filter(l => l.pieces.length > 0);
    if (full.length) return full.map(l => `${l.name} · ${l.pieces.length} ${l.pieces.length === 1 ? "piece" : "pieces"}`).join("  ·  ");
    const place = lists[0]?.name;
    return place ? `Star pieces you want to take to ${place} next time.` : "";
  }, [bringNextMap, closets, wardrobe]);
  const availableWithWear = useMemo(() => applyWearStats(available, wearData.stats), [available, wearData.stats]);
  // The same overlay on everything she owns: a wear count she reads anywhere
  // (the wish read's "worn 14 times") comes from the wear record, never the
  // stored wear_count column, which drifted from it.
  const wardrobeWithWear = useMemo(() => applyWearStats(wardrobe, wearData.stats), [wardrobe, wearData.stats]);
  // What she has worn, calendar and logs alone, newest first — the record
  // Style Me's occasion memory reads (lookHistory in wearApi).
  const wornRecord = useMemo(
    () => (wearData.plans || wearData.logs ? wornLooks(wearData.plans || [], wearData.logs || []) : []),
    [wearData.plans, wearData.logs],
  );
  // The look echo reads every past look she saved, wore or hearted (owner,
  // 2026-11-22): the worn record above plus the saved looks that carry no
  // wear date. The logs alone missed every calendar day since August.
  const echoRecord = useMemo(
    () => [...wornRecord, ...(wearData.logs || []).filter(l => !l.date_worn)],
    [wornRecord, wearData.logs],
  );

  // ── MISC — the holding room ────────────────────────────────────────────────
  // Neither `wardrobe` nor `available` ever contains a Misc piece. This memo is
  // the single door back in, and it leads to the closet GRID only, and only
  // while the Misc chip is selected. Never to a stylist.
  const miscItems = useMemo(
    () => miscItemsForCloset(items, browsedId || activeCloset.id),
    [items, browsedId, activeCloset.id],
  );

  // ── builderPool — `available`, widened for one surface ─────────────────────
  // SilhouetteBuilder slots initialLook.garment_ids by LOOKING EACH ID UP IN
  // ITS POOL, and Save writes back only the ids that survived. So handing it a
  // narrow pool does not merely hide an out-of-closet piece while she edits —
  // it deletes the piece the moment she saves. Every trip day mixes rooms by
  // design, so opening one from the wrong closet used to strip half the outfit.
  //
  // The look being edited therefore brings its own pieces in, and a trip look
  // brings the trip's pool. This widens what the canvas can HOLD; it is still
  // an "available", so it also decides what the swap sheet may offer.
  //
  // A TRIP day hands the builder its whole pool (`poolIds`, from
  // features/planner/tripPools.js: destination ∪ suitcase ∪ the look's own
  // pieces, or the home closet on a first/last Travel Day) and the active
  // closet is NOT unioned in — editing an Arizona day from the NYC chip used
  // to offer every NYC piece as if it were coming along (owner, 2026-09-22).
  const builderPool = useMemo(() => {
    const editedIds = editingPlan ? (editingPlan.plan?.items || []) : (builderSeed?.garment_ids || []);
    const own = editedIds.map(it => (typeof it === "object" && it !== null ? it.id : it));
    if (editingPlan?.poolIds) return poolIncluding([], wardrobe, [...own, ...editingPlan.poolIds]);
    return poolIncluding(available, wardrobe, own);
  }, [available, wardrobe, editingPlan, builderSeed]);

  // Suitcase pieces during an ACTIVE trip (wave 2 — packed-item marker). The
  // closet grid badges these 🧳 so packed pieces read apart from destination-
  // closet ones at a glance. null when no trip → no markers anywhere.
  const packedIds = useMemo(
    () => (activeTrip ? packedItemIds(activeTripItems) : null),
    [activeTrip, activeTripItems],
  );

  // Coord sets split across closets (wave 2 — B6). Computed over the FULL
  // wardrobe (a split is invisible from inside one closet by definition);
  // missing closet_id counts as the default/NYC closet, same as everywhere.
  const splitSetIds = useMemo(() => {
    const closetsBySet = new Map();
    for (const it of items) {
      if (!it.set_id) continue;
      const c = it.closet_id || DEFAULT_CLOSET_ID;
      if (!closetsBySet.has(it.set_id)) closetsBySet.set(it.set_id, new Set());
      closetsBySet.get(it.set_id).add(c);
    }
    return new Set([...closetsBySet].filter(([, cs]) => cs.size > 1).map(([id]) => id));
  }, [items]);

  // B5 trip-complete hygiene: after left-behind pieces are reassigned on the
  // server (sb.setClosetBulk in TripDetailView), mirror the closet change into
  // App's local items so the grids agree without a full reload.
  const applyItemsClosetChange = useCallback((ids, closetId) => {
    const idSet = new Set(ids);
    setItems(prev => {
      const next = prev.map(it => idSet.has(it.id) ? { ...it, closet_id: closetId } : it);
      saveLocalItems(next);
      return next;
    });
  }, []);

  // ── Auto-populate today's weather from the active closet's forecast.
  // Weather stays editable — the user can override any chip at any time.
  // Only fires when the Set is empty (fresh load, after user clears to "Any",
  // or right after a closet switch — switchCloset empties it on purpose).
  useEffect(() => {
    fetchClosetForecast(activeCloset).then(forecast => {
      if (!forecast) return;
      // The forecast map is keyed by the closet's LOCAL dates — index it with
      // the closet's "today", not NY's (NY rolls past midnight ~2-3h early
      // for Arizona evenings).
      const today = todayInTz(activeCloset.timezone);
      const bucket = forecast[today]?.bucket;
      const BUCKET_TO_CHIP = {
        "Hot":  "Hot (85°F+)",
        "Warm": "Warm (70-84°F)",
        "Mild": "Mild (55-69°F)",
        "Cool": "Cool (40-54°F)",
        "Cold": "Cold (below 40°F)",
      };
      const chip = BUCKET_TO_CHIP[bucket];
      if (chip) setWeather(prev => prev.size === 0 ? new Set([chip]) : prev);
    }).catch(() => { /* best-effort; weather stays "Any" on failure */ });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeCloset.id]);

  // ── Persist allLooks to localStorage so anti-repeat history survives reloads
  useEffect(() => {
    try { localStorage.setItem(RECENT_LOOKS_KEY, JSON.stringify(allLooks)); } catch {}
  }, [allLooks]);

  // ── Flash sync status briefly
  const flashSync = (status) => {
    setSyncStatus(status);
    if (syncTimer.current) clearTimeout(syncTimer.current);
    syncTimer.current = setTimeout(() => setSyncStatus("idle"), 3000);
  };

  // ── Pull from Supabase and merge — callable on mount AND as a manual retry
  const reloadFromSupabase = useCallback(() => {
    setSyncStatus("syncing");
    sb.fetchAll()
      .then(async sbItems => {
        // Remove test placeholder items (t1-t10) that were never real wardrobe entries
        const testIds = sbItems.filter(it => /^t\d+$/.test(it.id)).map(it => it.id);
        if (testIds.length > 0) {
          await Promise.all(testIds.map(id => sb.remove(id).catch(() => {})));
          sbItems = sbItems.filter(it => !/^t\d+$/.test(it.id));
        }

        const freshLocal = loadLocalItems();
        if (!sbItems || sbItems.length === 0) {
          if (freshLocal.length > 0) {
            setItems(freshLocal);
            migrateAndSync(freshLocal, setItems, flashSync);
          } else {
            setSyncStatus("idle");
          }
          return;
        }
        const merged = mergeItems(sbItems, freshLocal);
        setItems(merged);
        saveLocalItems(merged);

        // Push up local-only NEW items still flagged pending_sync.
        // Without this filter, an aggressive "sync everything local" would
        // re-create items that another device legitimately deleted.
        const sbIds = new Set(sbItems.map(it => it.id));
        const pendingLocalOnly = freshLocal.filter(it => !sbIds.has(it.id) && it.pending_sync);
        if (pendingLocalOnly.length > 0) {
          migrateAndSync(pendingLocalOnly, setItems, flashSync);
        }
        // Push up EDITED items still flagged pending_sync — these exist on
        // Supabase, but their latest edit never reached the server (network
        // blip, tab closed mid-save). The merged copy already has the local
        // values; retry the upsert here so other devices see them.
        const pendingEdits = merged.filter(it => sbIds.has(it.id) && it.pending_sync);
        for (const it of pendingEdits) {
          sb.upsert(it).then(() => {
            const cleared = loadLocalItems().map(x => x.id === it.id ? { ...x, pending_sync: false } : x);
            saveLocalItems(cleared);
            setItems(prev => prev.map(x => x.id === it.id ? { ...x, pending_sync: false } : x));
          }).catch(err => console.warn("[Atelier] Retry edit-sync failed for", it.id, err));
        }

        // Migrate any base64 images in the merged set to Storage
        const needsMigration = merged.filter(it => it.image?.startsWith("data:"));
        if (needsMigration.length > 0) {
          migrateImages(needsMigration, setItems, saveLocalItems);
        }

        flashSync("synced");
      })
      .catch(() => setSyncStatus("error"));
  }, []);

  // ── On mount: ensure Storage bucket exists, pull from Supabase, merge with local
  // (initial items came from the lazy useState init above, no need to re-read).
  useEffect(() => {
    // The bucket exists since 2026-03; this POST answered "already exists" on
    // every cold open and the reply was discarded. Once per device is plenty.
    if (!localStorage.getItem(BUCKET_READY_KEY)) {
      sb.ensureBucket().then(() => localStorage.setItem(BUCKET_READY_KEY, "1")).catch(() => {});
    }
    // F2 — load aggregate feedback scores so sampler can weight future picks
    fetchItemFeedbackScores().then(setFeedbackScores).catch(() => {});

    // Background refresh of the style fingerprint when history has grown enough
    // since it was last generated. It used to refresh ONLY from a Settings
    // button, so it silently went stale; this keeps "personal patterns" current
    // without the user doing anything. Fully best-effort.
    const maybeRefreshFingerprint = async (logs, plans) => {
      if (!apiKey) return;
      // The same list the read is built from and counts (lookHistory): a log
      // count (72 rows, 10 since August) never caught up with the 369 looks
      // the read had counted, so it never refreshed on its own.
      const count = lookHistory(plans || [], logs || []).length;
      if (count < 5) return;
      try {
        const fp = await (fingerprintReadRef.current || sb.getStyleFingerprint().catch(() => null));
        const have = fp?.source_count || 0;
        // A read still written ABOUT her ("she pairs…") regenerates once into
        // the second person (2026-09-10: "speaking to me as if it isn't me").
        // Every read generated since then says "you", so this fires one time.
        const thirdPerson = !!fp?.text && /\b(she|her)\b/i.test(fp.text) && !/\byou\b/i.test(fp.text);
        if (fp && count - have < FINGERPRINT_REFRESH_EVERY && !thirdPerson) return;   // still fresh enough
        const { generateStyleFingerprint } = await import("./features/stylist/styleFingerprint.js");
        const edits = await sb.fetchLookEdits().catch(() => []);
        // What she has told her stylist in conversation — her own words, so
        // the read can confirm or qualify a habit against them.
        const { loadChatLessons } = await import("./features/stylist/learning.js");
        const lessons = await loadChatLessons().catch(() => []);
        const fresh = await generateStyleFingerprint({ items: wardrobe, logs, plans, edits, lessons, apiKey });
        if (fresh?.text) { setStyleFingerprint(fresh); sb.saveStyleFingerprint(fresh).catch(() => {}); }
      } catch { /* non-fatal — regenerate next session */ }
    };

    // Favorites + outfit history together → recently-worn (anti-repeat) and
    // loved looks (elevation exemplars for the stylist), plus the fingerprint
    // refresh above. Logs + plans come through refreshWearData, the shared
    // fetch that also derives wear stats (stylist RESTING tag + Home metrics).
    Promise.all([sb.fetchFavorites(), refreshWearData()]).then(([favs, { plans, logs }]) => {
      setFavorites(favs || []);

      // The 3-day anti-repeat is read at each Style Me tap from the record
      // (recentlyWornIds), so a look logged after mount counts at once.

      // Loved looks = hearted outfit_logs (newest first, capped).
      const lovedIds = new Set((favs || []).filter(f => f.type === "outfit").map(f => f.reference_id));
      setLovedLooks(
        (logs || [])
          .filter(l => lovedIds.has(l.id) && (l.garment_ids || []).length >= 2)
          .slice(0, 6)
          .map(l => ({ garment_ids: l.garment_ids, occasion: l.occasion }))
      );

      // Disliked looks = thumbs-down look_feedback rows (newest first, capped).
      sb.fetchDislikedLooks().then(rows => setDislikedLooks(rows || [])).catch(() => {});

      // Editor corrections → SWAP LESSONS (newest first, capped in the client).
      sb.fetchLookEdits().then(rows => setLookEdits(rows || [])).catch(() => {});

      // Loved look_feedback rows → OCCASION MEMORY (with the raw logs above).
      // Fetched once here alongside the wearData refresh so generation never
      // pays a per-tap network call.
      sb.fetchLovedLooks().then(rows => setLovedFeedback(rows || [])).catch(() => {});

      maybeRefreshFingerprint(logs || [], plans || []);

      // What reads current this season — researched with web search once per
      // season (or ~5 weeks), cached cross-device, read by every AI surface.
      // Best-effort: no key or a failed search just leaves the last brief.
      // Deferred off the boot path: when it does run it is a 30–60 s call
      // with web searches, and at mount it competed with the wardrobe fetch,
      // the grid's images and her first tap. It now waits for the app to go
      // idle (≥ 20 s after load), and trendBrief.js attempts at most once per
      // device per half-day, so a stale brief never costs every cold open.
      if (apiKey) {
        runWhenIdle(() => {
          import("./features/stylist/trendBrief.js")
            .then(({ maybeRefreshTrendBrief }) => maybeRefreshTrendBrief({ apiKey }))
            .catch(() => {});
        }, { afterMs: 20000 });
      }
    }).catch(() => {});

    // Load sets metadata from Supabase and backfill any local-only sets.
    // fetchSets() returns null if the `sets` table is missing — in that case
    // we leave local meta alone so nothing is lost until the migration runs.
    sb.fetchSets().then(sbSets => {
      if (sbSets == null) return;
      const localMeta = loadSetsMeta();
      const merged = { ...localMeta };
      const remoteIds = new Set();
      sbSets.forEach(s => {
        remoteIds.add(s.id);
        merged[s.id] = { name: s.name, tags: s.tags || [], created_at: s.created_at };
      });
      // One-way backfill: push any local-only sets up to Supabase. This is
      // what propagates device-local set names across devices the first time
      // the table is available.
      Object.entries(localMeta).forEach(([id, meta]) => {
        if (!remoteIds.has(id)) {
          sb.upsertSet({ id, name: meta?.name || "", tags: meta?.tags || [] }).catch(() => {});
        }
      });
      setSetsMeta(merged);
      saveSetsMeta(merged);
    }).catch(() => {});

    // API keys are per-device (localStorage) and deliberately never fetched
    // from Supabase — that table is readable with the anon key, which ships in
    // the client bundle. See lib/supabase.js and migration 0026.

    reloadFromSupabase();
  }, [reloadFromSupabase, refreshWearData]);

  // ── Persist to both localStorage and Supabase
  const persistItems = useCallback((updated) => {
    saveLocalItems(updated);
    setItems(updated);
  }, []);

  // ── Sets metadata helpers ──
  const updateSetMeta = useCallback((setId, data) => {
    setSetsMeta(prev => {
      const next = { ...prev, [setId]: { ...(prev[setId] || {}), ...data } };
      saveSetsMeta(next);
      sb.upsertSet({ id: setId, name: next[setId].name || "", tags: next[setId].tags || [] }).catch(() => {});
      return next;
    });
  }, []);

  const deleteSetMeta = useCallback((setId) => {
    setSetsMeta(prev => {
      const next = { ...prev };
      delete next[setId];
      saveSetsMeta(next);
      sb.deleteSet(setId).catch(() => {});
      return next;
    });
    // Unlink all items from this set
    const updated = items.map(it => it.set_id === setId ? { ...it, set_id: null, is_separable: false } : it);
    persistItems(updated);
    updated.filter(it => it.set_id === null && items.find(o => o.id === it.id)?.set_id === setId)
      .forEach(it => sb.upsert(it).catch(() => {}));
  }, [items, persistItems]);

  const addItems = useCallback(async (newItems) => {
    // Mark every new item pending_sync until Supabase confirms it. The merge
    // logic uses this flag to preserve local-only items on reload — without
    // it, an item uploaded optimistically could be dropped as "deleted
    // elsewhere" if the user reloads before upsert finishes.
    // New items land in the ACTIVE closet unless they already carry one
    // (e.g. server rows re-added by the Settings recovery flow).
    const pendingNew = newItems.map(it => ({ ...it, closet_id: it.closet_id || activeCloset.id, pending_sync: true }));
    const optimistic = [...items, ...pendingNew];
    setItems(optimistic);
    saveLocalItems(optimistic);
    flashSync("syncing");

    const BATCH = 5;
    const saved = [...items];
    let failedImages = [];
    let anyFailed = false;

    for (let i = 0; i < pendingNew.length; i += BATCH) {
      const batch = pendingNew.slice(i, i + BATCH);
      await Promise.all(batch.map(async (item) => {
        try {
          let toSave = item;
          if (item.image?.startsWith("data:")) {
            try {
              const url = await sb.uploadImage(item.id, item.image);
              toSave = { ...item, image: url };
            } catch (imgErr) {
              console.error("Image upload failed for", item.name, imgErr);
              failedImages.push(item.name);
              // Keep base64 in localStorage so it survives reload and can be retried
              toSave = item;
            }
          }
          await sb.upsert(toSave);
          // Upsert confirmed — strip the pending flag so future merges treat
          // the item as "lives in Supabase" rather than "local-only retry".
          const { pending_sync, ...confirmed } = toSave;
          void pending_sync;
          saved.push(confirmed);
          setItems(prev => prev.map(it => it.id === toSave.id ? confirmed : it));
        } catch(e) {
          console.error("Failed to save item to Supabase:", item.name, e);
          saved.push(item); // keep pending_sync: true; retry on next reload
          anyFailed = true;
        }
      }));
      if (i + BATCH < pendingNew.length) await new Promise(r => setTimeout(r, 300));
    }

    saveLocalItems(saved);
    if (failedImages.length > 0) {
      flashSync("error");
      setTimeout(() => alert(`⚠️ Photos failed to upload for ${failedImages.length} item(s):\n\n${failedImages.join("\n")}\n\nThe items were saved but without photos. Go to Settings → Force Sync to retry, or re-upload photos by editing each item.`), 300);
    } else {
      anyFailed ? flashSync("error") : flashSync("synced");
    }
    // Every save teaches: a new piece that answers an entry on her shopping
    // list checks it off, with the piece as the evidence, and every AI surface
    // reads the bought piece on its next tap. Off the save path — a list
    // failure can never fail an add.
    // Loaded on call so the matcher (and verifyGaps behind it) stays out of
    // the boot chunk — an add is the only time App needs it.
    import("./features/shopping/shoppingList.js").then(async ({ answerShoppingList }) => {
      const answered = await answerShoppingList(pendingNew);
      if (!answered.length) return;
      const { invalidateLearning } = await import("./features/stylist/learning.js");
      invalidateLearning();
    }).catch(() => {});
  }, [items, activeCloset.id]);

  // Returns { ok, error, imageUploadFailed }. Callers can choose to await and
  // surface failure to the user (the EditItemView keeps the form open on
  // failure so unsynced edits aren't lost). Edits are tagged pending_sync so
  // mergeItems retains the local copy across reloads until the upsert lands.
  const updateItem = useCallback(async (id, fields) => {
    let resolvedFields = { ...fields };
    let imageUploadFailed = false;
    if (fields.image?.startsWith("data:")) {
      try {
        const url = await sb.uploadImage(id, fields.image);
        resolvedFields = { ...fields, image: url };
      } catch (imgErr) {
        console.error("Image upload failed during edit:", imgErr);
        imageUploadFailed = true;
      }
    }
    // Tag as pending so a refresh mid-sync doesn't wipe the change.
    const pendingUpdate = items.map(it => it.id === id ? {...it, ...resolvedFields, pending_sync: true} : it);
    persistItems(pendingUpdate);
    // Image replaced → invalidate the derived server thumbnail so every device
    // rebuilds it from the new image (a stale thumb otherwise outlives the
    // swap forever; Thumb.jsx falls back to the full image on the 404).
    const prevItem = items.find(it => it.id === id);
    if (resolvedFields.image && prevItem?.image && resolvedFields.image !== prevItem.image) {
      sb.removeThumb(id).catch(() => {});
      // Belt-and-braces: also drop this device's "thumb exists" memory. If the
      // DELETE above fails, the derived thumb URL still 200s with stale bytes
      // (no onError), so the local forget is the only reliable invalidation.
      forgetThumb(id);
    }
    flashSync("syncing");
    try {
      const item = pendingUpdate.find(it => it.id === id);
      await sb.upsert(item);
      // Clear the flag now that Supabase has the change.
      const cleared = pendingUpdate.map(it => it.id === id ? {...it, pending_sync: false} : it);
      persistItems(cleared);
      if (imageUploadFailed) {
        flashSync("error");
        alert("⚠️ Your changes were saved, but the photo failed to upload. The photo is stored locally — try editing the item again or use Settings → Force Sync.");
        return { ok: false, error: "Photo upload failed (text changes saved).", imageUploadFailed: true };
      }
      flashSync("synced");
      return { ok: true };
    } catch(e) {
      console.error("Failed to update item in Supabase:", e);
      flashSync("error");
      // Leave pending_sync: true on the local row so mergeItems + the
      // reloadFromSupabase retry path can recover it on the next reload.
      return { ok: false, error: e.message || "Couldn't save to cloud — your edit is kept locally and will retry on next reload." };
    }
  }, [items, persistItems]);

  // Background cutout re-cut: once per session, a few seconds after the closet
  // has settled, quietly re-crop a handful of items whose transparent padding
  // was never actually trimmed. Pure image cropping (no AI, no cost); converges
  // over sessions via the is_recut flag so it never redoes work. Guarded to run
  // a single time per mount so item-state updates don't retrigger it.
  useEffect(() => {
    if (recutRan.current || !items?.length) return;
    if (!items.some(it => it.image && it.is_recut !== true)) return;
    recutRan.current = true;
    const t = setTimeout(() => {
      runRecutDrip({ items, updateItem, limit: 12 }).catch(() => {});
    }, 8000);
    return () => clearTimeout(t);
  }, [items, updateItem]);

  // Background thumbnail pre-warm: the Style Me contact sheets draw every
  // sampled piece as a 90 px thumb (utils/contact-sheet.js). Those thumbs now
  // persist per photo URL (utils/thumbnail-cache.js), so the sheet step costs
  // network only for photos this device has never thumbed. Warming the closet
  // she is standing in first, then the other room, a few seconds after the
  // grid has settled, means even the FIRST tap after a reload draws sheets
  // from disk instead of pulling 200–336 photos on the tap.
  //
  // Speed audit, 2026-11-22 ("extremely slow to load since being on this
  // trip"): the old warm started 4 s after boot, walked BOTH closets three at
  // a time, and its cleanup cancelled it on every wardrobe change, so it never
  // finished. Every boot started over: 378 thumbs (19.5 MB) in the first 35 s,
  // competing with the boot's own REST reads. Now it waits 20 s, warms only
  // the closet she is in, one image at a time, and runs to the end (it reads
  // the latest list from a ref and stops only when App unmounts), so a device
  // that has warmed once skips it.
  const thumbWarmRan = useRef(false);
  const warmListRef = useRef([]);
  warmListRef.current = available;
  const wardrobeRef = useRef([]);
  wardrobeRef.current = wardrobe;
  const warmHandleRef = useRef({ timer: null, handle: null });
  useEffect(() => {
    if (thumbWarmRan.current || !available.length) return;
    thumbWarmRan.current = true;
    warmHandleRef.current.timer = setTimeout(() => {
      const handle = warmThumbnails(warmListRef.current, { concurrency: 1 });
      warmHandleRef.current.handle = handle;
      // Once warm, drop records for photos that no longer exist (replaced or
      // deleted pieces leave a ~4 kB orphan each). Pruned against the whole
      // wardrobe, so the other closet's records are kept.
      handle.done?.then(() => pruneThumbnails(wardrobeRef.current)).catch(() => {});
    }, 20000);
  }, [available.length]);
  useEffect(() => () => {
    clearTimeout(warmHandleRef.current.timer);
    warmHandleRef.current.handle?.cancel?.();
  }, []);

  // Force-sync ALL items currently in React state to Supabase — used after bulk upload failures
  // Reads from live state (has base64 images), uploads them, saves URLs back
  const forceSyncAll = useCallback(async (onProgress) => {
    // Only sync items that have changed since the last successful upload.
    // Items get pending_sync: true on add or edit and have the flag cleared
    // once Supabase confirms. Walking the whole closet was wasteful — a
    // 393-item wardrobe took ~60s to re-upload every photo on every sync.
    const toSync = items.filter(it => it.pending_sync === true);
    if (toSync.length === 0) {
      flashSync("synced");
      return { done: 0, failed: 0, skipped: items.length, nothingToSync: true };
    }
    flashSync("syncing");
    let done = 0, failed = 0, imgFailed = 0;
    const updated = [...items];
    // Index for in-place replacement (toSync items may not be at the same
    // indices as the working `updated` array).
    const indexById = new Map(updated.map((it, i) => [it.id, i]));
    for (let i = 0; i < toSync.length; i++) {
      const item = toSync[i];
      try {
        let toSave = item;
        if (item.image?.startsWith("data:")) {
          try {
            const url = await sb.uploadImage(item.id, item.image);
            toSave = { ...item, image: url };
            const idx = indexById.get(toSave.id);
            if (idx != null) updated[idx] = toSave;
            setItems(prev => prev.map(it => it.id === toSave.id ? toSave : it));
          } catch (imgErr) {
            console.error("Force sync image upload failed for", item.name, imgErr);
            imgFailed++;
          }
        }
        await sb.upsert(toSave);
        // Clear the pending flag now that Supabase has it.
        const cleared = { ...toSave, pending_sync: false };
        const idx = indexById.get(cleared.id);
        if (idx != null) updated[idx] = cleared;
        setItems(prev => prev.map(it => it.id === cleared.id ? cleared : it));
        done++;
      } catch { failed++; }
      if (onProgress) onProgress(i + 1, toSync.length, failed);
      await new Promise(r => setTimeout(r, 150));
    }
    saveLocalItems(updated);
    const anyProblems = failed > 0 || imgFailed > 0;
    anyProblems ? flashSync("error") : flashSync("synced");
    if (imgFailed > 0) {
      setTimeout(() => alert(`⚠️ ${imgFailed} photo(s) failed to upload to cloud storage. Item data was saved but those photos are only stored locally.`), 300);
    }
    return { done, failed, skipped: items.length - toSync.length };
  }, [items]);

  const deleteItem = useCallback(async (id) => {
    const updated = items.filter(it => it.id !== id);
    persistItems(updated);
    flashSync("syncing");
    try {
      await sb.remove(id);
      // Cascade cleanup: remove the deleted item from garment_ids / items /
      // item_ids arrays across outfit_logs, planned_outfits, and look_feedback.
      // Fire-and-forget — partial cleanup is fine; never block the delete UX.
      sb.cascadeItemDelete(id).catch(() => {});
      sb.removeImage(id).catch(() => {}); // best-effort Storage cleanup
      flashSync("synced");
    } catch { flashSync("error"); }
  }, [items, persistItems]);

  // ── Bulk "move to closet" (Phase A §6) ──
  const toggleSelected = useCallback((id) => {
    setSelectedIds(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  }, []);

  const moveSelectedToCloset = useCallback(async (closetId) => {
    const ids = selectedIds;
    if (ids.length === 0 || moveBusy) return;
    const idSet = new Set(ids);
    // Remember each moved row's original closet so a failed PATCH can revert
    // JUST closet_id — restoring a whole-array snapshot could clobber
    // unrelated item updates that land while the request is in flight.
    const prevClosetById = new Map(
      items.filter(it => idSet.has(it.id)).map(it => [it.id, it.closet_id || null]),
    );
    const moved = items.map(it => idSet.has(it.id) ? { ...it, closet_id: closetId } : it);
    setMoveBusy(true);
    // Optimistic: the rows leave the active closet's grid immediately.
    persistItems(moved);
    flashSync("syncing");
    try {
      await sb.setClosetBulk(ids, closetId);
      setSelectMode(false);
      setSelectedIds([]);
      flashSync("synced");
    } catch (e) {
      console.error("Bulk closet move failed:", e);
      setItems(prev => {
        const reverted = prev.map(it =>
          prevClosetById.has(it.id) ? { ...it, closet_id: prevClosetById.get(it.id) } : it);
        saveLocalItems(reverted);
        return reverted;
      });
      flashSync("error");
      alert("⚠️ Couldn't move those items to the other closet — check your connection and try again.");
    } finally {
      setMoveBusy(false);
    }
  }, [selectedIds, moveBusy, items, persistItems]);

  // File one formality across every selected piece. Same shape as the
  // closet move: optimistic, one PATCH, revert JUST the column on failure.
  // The selection clears and select mode stays on, so the next shelf is a
  // filter chip and "Select unfiled" away; the cards show the new "f5".
  const fileFormalityBulk = useCallback(async (proposed) => {
    const ids = selectedIds;
    const value = onFormalityScale(proposed);
    if (ids.length === 0 || moveBusy || value == null) return;
    const idSet = new Set(ids);
    const prevById = new Map(items.filter(it => idSet.has(it.id)).map(it => [it.id, formalityFiled(it)]));
    const filed = items.map(it => idSet.has(it.id) ? { ...it, formality: value } : it);
    setMoveBusy(true);
    persistItems(filed);
    flashSync("syncing");
    try {
      await sb.patchItems(ids, { formality: value }, "Bulk formality");
      setSelectedIds([]);
      flashSync("synced");
    } catch (e) {
      console.error("Bulk formality failed:", e);
      setItems(prev => {
        const reverted = prev.map(it => prevById.has(it.id) ? { ...it, formality: prevById.get(it.id) } : it);
        saveLocalItems(reverted);
        return reverted;
      });
      flashSync("error");
      alert("⚠️ Couldn't file those pieces — check your connection and try again.");
    } finally {
      setMoveBusy(false);
    }
  }, [selectedIds, moveBusy, items, persistItems]);

  // Pre-fill the Style Me request with a phrasing the sampler / validator
  // can recognize, then jump to the panel. Used by ItemCard's spark button.
  const styleWithItem = useCallback((it) => {
    setRequest(requestForPiece(it));
    setView("style");
    setStylePanelOpen(true);
  }, [setView]);

  // What the sampler will read the request as — the same reader it uses
  // (resolveRequestedPieces), over the same pool (`available`), so the line
  // under the request box is the truth, not a paraphrase. When it resolves
  // to several pieces for one slot (two Theory dresses), she taps the one she
  // means and the request becomes that piece's name (owner, 2026-09-24: "it
  // keeps showing the wrong one"). ~350 pieces × string tests per keystroke.
  const requestReadAs = useMemo(
    () => (request.trim() ? resolveRequestedPieces(available, request) : null),
    [available, request],
  );

  // "Build a similar look" from a saved log. Seeds Style Me with the original
  // look's silhouette description + its occasion / weather, then opens
  // the panel. The free-text prompt nudges the AI to keep the silhouette shape
  // (e.g. midi-skirt + silk-blouse + heels) while varying colors and specific
  // pieces — not regenerate the same outfit.
  const buildSimilarLook = useCallback((log) => {
    const ids = log?.garment_ids || [];
    const wear = ids.map(id => wardrobe.find(it => it.id === id)).filter(Boolean);
    const silhouetteParts = wear.map(it => {
      const sub = (it.subcategory || it.category || "").toLowerCase().trim();
      const color = (it.color || "").toLowerCase().trim();
      const composed = [color, sub].filter(Boolean).join(" ");
      return composed || it.name?.toLowerCase() || "";
    }).filter(Boolean);
    const silhouette = silhouetteParts.join(" + ");
    if (silhouette) {
      setRequest(`Build a similar silhouette to: ${silhouette}. Keep the shape and category mix but vary the specific pieces and color story — different items, different palette, same overall vibe.`);
    } else {
      setRequest("");
    }
    // Pre-fill occasion / weather from the original look so the user doesn't
    // have to re-set them. Multi-tag aware (legacy logs use the singular
    // field, newer ones use the plural array). Saved logs may still carry a
    // legacy meta.mood in collage_url — the mood feature was removed by owner
    // request, so it's displayed in history but no longer pre-filled here.
    const occ = (Array.isArray(log?.occasions) ? log.occasions[0] : null) || log?.occasion;
    if (occ) setOccasion(occ);
    const wx = (Array.isArray(log?.weathers) ? log.weathers[0] : null) || log?.weather;
    if (wx) setWeather(new Set([wx]));
    setView("style");
    setStylePanelOpen(true);
  }, [wardrobe, setView]);

  const isFav = useCallback((type, refId) =>
    favorites.some(f => f.type === type && f.reference_id === refId),
  [favorites]);

  // Set-backed piece-favorite test for the closet grids — isFav is O(favorites)
  // and the grids call it once per card per render (~470 cards on the landing
  // view). Same answer, O(1) per card.
  const favPieceIds = useMemo(
    () => new Set(favorites.filter(f => f.type === "piece").map(f => f.reference_id)),
    [favorites],
  );
  // For a Style Me card's "Echoes your … look" line (lookEcho.js): hearted
  // looks, and the wardrobe by id.
  const heartedLookIds = useMemo(
    () => new Set(favorites.filter(f => f.type === "outfit").map(f => f.reference_id)),
    [favorites],
  );
  const wardrobeById = useMemo(() => new Map(wardrobe.map(it => [it.id, it])), [wardrobe]);

  // Landing-view sections, memoized: these ran inside the render JSX on every
  // App state tick (sync flash, weather chips, Style Me streaming), filtering
  // + date-sorting the whole closet each time. Date.parse is hoisted so the
  // sort doesn't allocate two Date objects per comparison.
  const { recentItems, uncategorized } = useMemo(() => {
    const now = Date.now();
    const TWO_WEEKS = 14 * 24 * 60 * 60 * 1000;
    const stamped = closetGrid
      .map(it => ({ it, t: it.created_at ? Date.parse(it.created_at) : NaN }))
      .filter(x => Number.isFinite(x.t) && now - x.t < TWO_WEEKS)
      .sort((a, b) => b.t - a.t);
    return {
      recentItems: stamped.map(x => x.it),
      // True uncategorized = missing top-level category. Subcategory is not
      // always available (Belts/Jumpsuits have no subcategory list in
      // taxonomy.js, so checking !it.subcategory left them stranded).
      uncategorized: closetGrid.filter(it => !it.category),
    };
  }, [closetGrid]);

  const toggleFav = useCallback(async (type, refId) => {
    const existing = favorites.find(f => f.type === type && f.reference_id === refId);
    if (existing) {
      setFavorites(prev => prev.filter(f => f.id !== existing.id));
      await sb.removeFavorite(type, refId);
    } else {
      const result = await sb.addFavorite(type, refId);
      setFavorites(prev => [...result, ...prev]);
    }
  }, [favorites]);

  // Stable handlers for the memo'd ItemCard grid (see ItemCard.jsx). Declared
  // AFTER toggleFav so their dep arrays don't reference it in the temporal dead
  // zone — that ordering bug (#100) crashed every render with a blank screen.
  const handleEditItemCard = useCallback((item) => {
    setEditItem(item); setEditReturnView(viewRef.current); setView("edit");
  }, [setView]);
  const handleToggleFavPiece = useCallback((item) => toggleFav("piece", item.id), [toggleFav]);

  const normalizeLooks = (looks, fallbackOccasion) => looks.map(look => {
    const aiLayout = (() => {
      const ok = (c) =>
        typeof c.x === "number" && c.x >= 0 && c.x <= 85 &&
        typeof c.y === "number" && c.y >= 0 && c.y <= 88 &&
        typeof c.w === "number" && c.w >= 8 && c.w <= 65 &&
        typeof c.h === "number" && c.h >= 8 && c.h <= 88;
      const coords = (look.items || []).filter(item =>
        typeof item === "object" && item.id && ok(item)
      );
      // Only trust AI layout if every item has valid coordinates.
      const wardrobe = (look.items || []).filter(i => typeof i === "object" && i.id);
      if (coords.length < wardrobe.length || coords.length < 2) return null;
      return coords.map(item => ({ id: item.id, x: item.x, y: item.y, w: item.w, h: item.h }));
    })();
    return {
      ...look,
      // Stable identity for the rendered card. The list key used to be the
      // joined item ids, but the in-place editor (swap/remove/add) changes
      // those — an id-based key would remount the card mid-edit and close
      // the editor after every swap. Edits preserve _uid via spread.
      _uid: look._uid || Math.random().toString(36).slice(2),
      items: (look.items || []).map(item =>
        typeof item === "object" ? item.id : String(item).replace(/^ID:/i, "").trim()
      ),
      layout_data: look.layout_data || aiLayout || undefined,
      mood: look.vibe || look.mood || "",
      occasion: look.occasion || fallbackOccasion,
      // Stamp the weather the look was generated under so saving it to History
      // captures weather too (the manual builder already did; Style Me didn't).
      // outfit_logs has weather + weathers columns, so this round-trips.
      weather: look.weather || ([...weather].join(" + ") || null),
      weathers: look.weathers || [...weather],
      styling: look.rationale || look.styling || "",
    };
  });

  // Join the multi-weather Set into a single label the downstream code
  // already understands ("Hot (85°F+) + Rainy"). The filter / prompt parse
  // each word independently, so this is the cleanest bridge.
  const weatherLabel = [...weather].join(" + ");

  // Style Me uses single-look generation by default — the first look arrives
  // in ~20s instead of waiting ~60s for all three. "Style 2 more" generates
  // additional looks sequentially in the background; the App-level outfits
  // state means the user can navigate away while it runs and come back to
  // find new looks waiting.
  const generateAndAppendLooks = async (count, mode) => {
    // mode === "fresh" replaces outfits; mode === "append" keeps existing
    // looks and adds new ones (used by "Style 2 more").
    // Synchronous re-entrancy guard (a ref, because `styling` state lags a
    // render): two overlapping generations sample the SAME rotation snapshot
    // and re-suggest the same pieces — the production 2026-08-08 repetition
    // window shows exactly that burst signature. One generation at a time.
    if (generationBusyRef.current) return;
    generationBusyRef.current = true;
    let streamedAny = false;
    let streamedCount = 0; // looks streamed in THIS batch — the final splice below trims exactly these
    setStylingStage({ step: "sampling" });
    setStylingStartedAt(Date.now());
    try {
      const onProgress = (stage) => {
        setStylingStage(stage || null);
        if (stage?.step === "sheets" && Number.isFinite(stage.detail?.items)) {
          setPoolRead({ read: stage.detail.items, total: itemsForStyling.length, occasion });
        }
      };
      const onLook = (look) => {
        const normalized = normalizeLooks([look], occasion);
        streamedCount += normalized.length;
        setStylingStage(null); // a look is on screen — the stage line has done its job
        // Both modes append here: "fresh" starts from a nulled outfits state
        // (handleStyle clears it), so appending builds the new set in order.
        setOutfits(prev => [...(prev || []), ...normalized]);
        if (!streamedAny) {
          streamedAny = true;
          if (mode === "fresh") setView("style");
          setStyling("partial");
        }
      };
      const inspirationVibes = vibesFor(inspirations, occasion, [...weather][0] || "")
        .map(r => r.vibe_text)
        .filter(Boolean);
      const fingerprintText = styleFingerprint?.text || "";
      // The wear record drives rotation: the 3-day anti-repeat, the resting
      // tag, occasion memory. A tap before the mount fetch lands waits for it
      // rather than styling from no record (review, 2026-12-08) — the fetch is
      // shared, so this costs nothing when it is already in flight.
      let wear = { plans: wearData.plans, logs: wearData.logs, stats: wearStatsRef.current };
      if (!wear.stats) {
        const fresh = await refreshWearData().catch(() => null);
        if (fresh) wear = { ...fresh, stats: wearStatsRef.current };
      }
      const record = wear.plans || wear.logs ? wornLooks(wear.plans || [], wear.logs || []) : [];
      const recentlyWornItems = recentlyWornIds(record);
      const itemsForStyling = applyWearStats(available, wear.stats);
      // Auto color pairs — in-fashion pairs her closet already supports,
      // merged alongside her hand-picked list (deterministic, zero AI calls).
      // She asked to stop having to type her own colors; this is that.
      const basePrefs = loadStylePrefs();
      const stylePrefsWithAuto = {
        ...basePrefs,
        autoPairs: autoColorPairs(itemsForStyling, { exclude: basePrefs?.colorPairs || [], max: 3 }).map(p => p.label),
      };
      const { generateOutfit } = await import("./lib/ai/stylist.js");
      const result = await generateOutfit(
        itemsForStyling, occasion, weatherLabel, request, apiKey, allLooks,
        stylePrefsWithAuto, loadAboutMe(), styleExcludes,
        { wardrobe, feedbackScores, recentlyWornItems, onLook, onProgress, inspirationVibes, inspirations, styleFingerprint: fingerprintText, lovedLooks, dislikedLooks, lookEdits,
          // Occasion memory inputs (roadmap A4) — raw rows already in state,
          // summarized to text lines inside generateOutfit (occasionMemory.js).
          outfitLogs: wear.logs || [], wornRecord: record, lovedFeedback,
          // Hearted pieces — a tiny within-band sampler tiebreaker (see closet-sampler.js).
          favoriteItemIds: favorites.filter(f => f.type === "piece").map(f => f.reference_id),
          count }
      );
      if (result?.no_viable_looks) {
        throw new Error(result.stylist_note || "The stylist couldn't build a suitable look from your current wardrobe for this combination.");
      }
      const looks = result?.looks;
      if (!looks || !Array.isArray(looks) || looks.length === 0) {
        throw new Error("AI returned no looks — try again.");
      }
      const normalizedLooks = normalizeLooks(looks, occasion);
      // Replace the streamed slice for THIS generation with the validated
      // final set. For "fresh", normalizedLooks is the whole thing; for
      // "append", we need to keep prior looks and replace only the tail.
      setOutfits(prev => {
        // For "append", only the streamed tail of THIS batch is replaced —
        // trim by the count actually streamed, since salvage can make the
        // final set larger or smaller than what streamed, and trimming by
        // final size would eat prior looks. Reconciliation below must only
        // see that tail, or an edited PRIOR look would be re-adopted into
        // the new batch and rendered twice.
        const priorCount = mode === "append" ? Math.max(0, (prev?.length || 0) - streamedCount) : 0;
        const head = (prev || []).slice(0, priorCount);
        const tail = (prev || []).slice(priorCount);
        // The final set gets fresh _uids from normalizeLooks, but the streamed
        // version of the same look is already on screen (possibly hearted).
        // Re-adopt the prior _uid when the item set is unchanged so the card
        // doesn't remount. (The in-place mid-stream edit path was removed
        // 2026-08-13 — Edit now opens the builder, which saves to Looks and
        // never mutates the on-screen results.)
        const tailByIds = new Map(tail.map(lk => [(lk.items || []).join(","), lk]));
        const consumed = new Set();
        const reconciled = normalizedLooks.map(lk => {
          const match = tailByIds.get((lk.items || []).join(","));
          if (match && !consumed.has(match._uid)) {
            consumed.add(match._uid);
            return { ...lk, _uid: match._uid };
          }
          return lk;
        });
        return [...head, ...reconciled];
      });
      setAllLooks(prev => [...prev, ...normalizedLooks].slice(-30));
    } catch(e) {
      console.error("Generation error:", e);
      if (streamedAny) {
        // Some looks already surfaced and are valid — a stricter final pass just
        // couldn't land the *rest*. Keep what's shown; never replace real looks
        // with an error wall.
        setStyleErr("");
      } else if (e.name === "ValidationError") {
        // Never show the validator's rulebook to the user — that's debug text.
        setStyleErr("Couldn't quite land a full set this time — tap Style Me to try again.");
      } else {
        // API/network errors already carry a friendly message from the AI layer.
        setStyleErr(e.message || "Styling failed — try again in a moment.");
      }
    } finally {
      generationBusyRef.current = false;
      setStylingStage(null);
      setStylingStartedAt(0);
      // Fire-and-forget: mirror this device's updated anti-repeat memory to
      // user_settings so her other devices rotate around these looks too.
      // Merge the remote copy first — a blind push was last-writer-wins, so
      // two devices styling in the same window clobbered each other's memory.
      (async () => {
        try {
          const remote = await sb.getRotationState();
          mergeRemoteRotationState(remote);
        } catch { /* offline — push local as-is */ }
        sb.saveRotationState(exportRotationState());
      })();
    }
  };

  const handleStyle = async () => {
    if (!apiKey) { setStyleErr("Add your Anthropic API key in Settings first."); return; }
    if (available.length < 3) { setStyleErr(`Add at least 3 items to this closet first (you have ${available.length}).`); return; }
    // A tap that lands while the previous generation is still running must
    // not wipe the screen and drop the spinner (which is what `setOutfits(null)`
    // + the early return inside generateAndAppendLooks did — the running
    // generation then finished into a screen that said nothing was happening).
    if (generationBusyRef.current) { setStyleErr("Still styling your last tap — give it a moment."); return; }
    setStyling(true); setStyleErr(""); setOutfits(null);
    await generateAndAppendLooks(1, "fresh");
    setStyling(false);
  };

  // The waiting line under the spinner: what the generation is doing, and for
  // how long. Written to her, no rule/violation words (a retry is "one more
  // pass"). Elapsed seconds are shown from 8 s on — a fast tap never sees them.
  const stylingStatusText = (() => {
    const st = stylingStage;
    const d = st?.detail || {};
    let text;
    switch (st?.step) {
      case "sampling":    text = "Reading your closet…"; break;
      case "sheets":      text = `Laying out ${d.items || "your"} pieces for the stylist…`; break;
      case "stylist":     text = d.attempt > 0 ? "One more pass with the stylist…" : "Asking the stylist…"; break;
      case "first-token": text = "The stylist is composing…"; break;
      case "validating":  text = "Checking the look…"; break;
      case "retry":       text = "Almost — refining the look…"; break;
      case "stalled":     text = "The connection stalled — trying again…"; break;
      default:            text = "Styling your wardrobe…";
    }
    return text;
  })();

  // "Style 2 more" — appends two additional looks to the existing set without
  // clearing what's already there. Runs after the first look has arrived.
  const handleStyleMore = async () => {
    if (!apiKey) { setStyleErr("Add your Anthropic API key in Settings first."); return; }
    if (styling) return; // a generation is already in flight
    setStyling("partial"); setStyleErr("");
    await generateAndAppendLooks(2, "append");
    setStyling(false);
  };

  // Apply multi-select filters
  const isSetView = activeFilters.category?.includes("Sets");
  // The holding room is showing only while its chip is selected AND this
  // closet actually holds Misc items — otherwise the chip isn't even rendered.
  const isMiscView = !!activeFilters.category?.includes(MISC_CATEGORY) && miscItems.length > 0;

  // Bulk-select mode only makes sense over the item grids on the closet view;
  // entering the Sets view (or navigating away) hides those grids AND the
  // Select toggle, so without this the sticky move bar would linger over a
  // view that can't see the selection.
  useEffect(() => {
    if (selectMode && (isSetView || view !== "closet")) {
      setSelectMode(false);
      setSelectedIds([]);
    }
  }, [selectMode, isSetView, view]);
  const setGroupsRaw = isSetView ? (() => {
    const groups = {};
    closetGrid.filter(it => it.set_id).forEach(it => {
      if (!groups[it.set_id]) groups[it.set_id] = [];
      groups[it.set_id].push(it);
    });
    return Object.entries(groups).map(([setId, groupItems]) => ({
      setId,
      items: groupItems,
      name: setsMeta[setId]?.name || "",
      tags: setsMeta[setId]?.tags || [],
      created_at: setsMeta[setId]?.created_at || groupItems[0]?.created_at || "",
    }));
  })() : null;

  // Filter + sort sets
  const setGroups = setGroupsRaw ? (() => {
    let result = [...setGroupsRaw];
    // Search filter
    if (setsSearch.trim()) {
      const q = setsSearch.toLowerCase().trim();
      result = result.filter(g =>
        g.name.toLowerCase().includes(q) ||
        g.items.some(it => it.name.toLowerCase().includes(q) || (it.brand || "").toLowerCase().includes(q))
      );
    }
    // Tag filter
    if (setsTagFilter) {
      result = result.filter(g => g.tags.includes(setsTagFilter));
    }
    // Color filter — the FilterBar chips stay visible in the Sets view, so they
    // have to do something here: a set matches when ANY member item matches,
    // through the same predicate the item grid uses.
    if (activeFilters.color?.length) {
      result = result.filter(g => g.items.some(it => matchesColorFilter(it, activeFilters.color)));
    }
    // Sort
    if (setsSort === "type") {
      result.sort(compareSetsByType);
    } else if (setsSort === "alpha") {
      result.sort(compareSetsByName);
    } else if (setsSort === "count") {
      result.sort((a, b) => b.items.length - a.items.length);
    } else {
      result.sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));
    }
    return result;
  })() : null;

  // Defer the search term so typing stays responsive — the 400-item filter+sort
  // runs against the deferred value while the input updates immediately. Memoize
  // so it only recomputes when the inputs actually change (not on every render,
  // e.g. the sync-status flash timer).
  const deferredSearch = useDeferredValue(closetSearch);
  const filtered = useMemo(() => {
    // Holding room: the ONE place Misc items re-enter the app. They carry no
    // color/brand/set/wear metadata, so the rest of the filter stack has
    // nothing to say about them — the view is simply the closet's Misc items,
    // A→Z by name (miscItemsForCloset already sorts).
    if (isMiscView) return miscItems;
    let base = closetGrid;
    const cats = activeFilters.category?.filter(c => c !== "Sets") || [];
    if (cats.length)  base = base.filter(it => cats.includes(it.category));
    // subcatMatches is L2-aware (2026-08-13): selecting "Hosiery"/"Skirts"
    // shows every row filed under their L3 children too — literal equality
    // matched nothing for parents whose rows all carry L3 labels.
    if (activeFilters.subcategory?.length) base = base.filter(it => activeFilters.subcategory.some(v => subcatMatches(it, v)));
    // Sleeve length filter — maps Tops subcategories to a sleeve length.
    if (activeFilters.sleeveLength) {
      const sl = activeFilters.sleeveLength;
      const TOPS_SLEEVE_MAP = {
        "Tanks": "Sleeveless",
        "T-Shirts": "Short Sleeve", "Polos": "Short Sleeve", "Short Sleeve": "Short Sleeve",
        "Blouses": "Long Sleeve", "Shirts": "Long Sleeve", "Tops": "Long Sleeve",
        "Light Knit Tops": "Long Sleeve",
      };
      base = base.filter(it => {
        if (it.category === "Tops") return TOPS_SLEEVE_MAP[it.subcategory] === sl;
        return true;   // sleeve filter applies to Tops only
      });
    }
    if (activeFilters.brand?.length)  base = base.filter(it => activeFilters.brand.includes(it.brand));
    // Color chips (families + the denim wash chips) — see matchesColorFilter,
    // shared with the Sets view so the two never drift apart.
    if (activeFilters.color?.length) {
      base = base.filter(it => matchesColorFilter(it, activeFilters.color));
    }
    // Sets filter
    if (activeFilters.sets === "Sets Only") base = base.filter(it => it.set_id);
    if (activeFilters.sets === "Separates Only") base = base.filter(it => !it.set_id);
    if (activeFilters.sets === "Part of a Set") base = base.filter(it => it.set_id && it.is_separable);
    // Last Worn filter
    if (activeFilters.lastWorn) {
      const now = new Date();
      const days = parseInt(activeFilters.lastWorn);
      if (days > 0) {
        const cutoff = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
        // The wear record, not the stored column (an archive since 2026-12-08).
        base = base.filter(it => { const lw = wearData.stats?.[it.id]?.lastWorn; return !lw || new Date(lw) < cutoff; });
      }
    }
    // Global search filter — matches name, brand, color, subcategory, notes,
    // tags, material, pattern, category. Multi-word queries are AND'd: every
    // whitespace-separated term must match somewhere ("black silk blouse"
    // finds items matching all three terms, not any one of them).
    if (deferredSearch.trim()) {
      const terms = deferredSearch.toLowerCase().trim().split(/\s+/).filter(Boolean);
      base = base.filter(it => {
        const haystack = [
          it.name, it.brand, it.color, it.color_family, it.subcategory,
          it.category, it.stylist_line, it.notes, it.pattern, it.material,
          Array.isArray(it.tags) ? it.tags.join(" ") : it.tags,
        ].filter(Boolean).join(" ").toLowerCase();
        return terms.every(t => haystack.includes(t));
      });
    }
    return isSetView ? [] : [...base].sort(defaultSortComparator);
  }, [closetGrid, activeFilters, deferredSearch, isSetView, isMiscView, miscItems, wearData.stats]);

  // Sync status indicator
  const syncLabel = syncStatus === "syncing" ? "⟳ syncing"
    : syncStatus === "synced"  ? "✓ saved"
    : syncStatus === "error"   ? "⚠ offline"
    : null;
  const syncColor = syncStatus === "error" ? "var(--color-danger)"
    : syncStatus === "synced" ? "var(--color-success)" : "var(--color-accent)";

  // Filter chips reflect the actual wardrobe: types she owns none of are
  // hidden (a "No Sneakers" chip with zero sneakers is noise), and within
  // each group the most-worn types lead. Falls back to the full static list
  // until items load. activeKeys keeps a toggled chip visible regardless.
  const filterChips = useMemo(
    () => computeFilterChips(available, wearData.stats || {}, styleExcludes),
    [available, wearData.stats, styleExcludes],
  );

  // Style Me generator — rendered on both Closet and Style views via
  // `{stylePanelNode}` below. Position:fixed, so DOM location doesn't
  // matter. Extracted so the Style view has a panel to open (previously
  // the nav chip would land on an empty "go back and try again" state).
  const stylePanelNode = (
    <div style={s.stylePanel}>
      {!stylePanelOpen ? (
        /* ── Collapsed: one-tap button ── */
        <button style={{...s.btnPrimary, width:"100%", padding:"14px 20px"}}
          onClick={() => setStylePanelOpen(true)}>
          <Icon path={icons.sparkle} size={15}/> Style Me
        </button>
      ) : (
        /* ── Expanded: full controls ── */
        <>
          <div style={{display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:10}}>
            <div style={s.panelLabel}>✦ STYLE ME</div>
            <button onClick={() => setStylePanelOpen(false)}
              style={{background:"none", border:"none", color:"var(--color-text-muted)", fontSize:18, cursor:"pointer", padding:"0 4px", lineHeight:1}}>✕</button>
          </div>

          {/* WHERE ARE YOU GOING? — occasion pills.
              No auto-override of styleExcludes anymore — clicking an occasion
              changes the occasion only. Her exclusion toggles below are HER
              decision and stay sticky across occasion changes.
              STYLE_ME_OCCASIONS is the trimmed six-chip set — Active / Travel
              Day / Vacation still exist app-wide (planner, history) but are
              intentionally absent from this picker per the owner. */}
          <div style={{fontSize:9, letterSpacing:"0.18em", color:"var(--color-text-muted)", marginBottom:6}}>WHERE ARE YOU GOING?</div>
          <div style={{display:"flex", flexWrap:"wrap", gap:6, marginBottom:12}}>
            {STYLE_ME_OCCASIONS.map(o => (
              <button key={o}
                style={occasion === o
                  ? {...s.chip, ...s.chipActive, fontSize:11, padding:"6px 12px"}
                  : {...s.chip, fontSize:11, padding:"6px 12px"}}
                onClick={() => setOccasion(o)}>
                {o}
              </button>
            ))}
          </div>

          {/* WHAT'S THE WEATHER? — one temperature chip at a time. Empty = Any. */}
          <div style={{fontSize:9, letterSpacing:"0.18em", color:"var(--color-text-muted)", marginBottom:6}}>WHAT'S THE WEATHER?</div>
          <div style={{display:"flex", flexWrap:"wrap", gap:6, marginBottom:12}}>
            {(() => {
              const TEMP_CHIPS = [
                ["Hot (85°F+)","Hot"],
                ["Warm (70-84°F)","Warm"],
                ["Mild (55-69°F)","Mild"],
                ["Cool (40-54°F)","Cool"],
                ["Cold (below 40°F)","Cold"],
              ];
              const isAny = weather.size === 0;
              const toggleTemp = (val) => setWeather(prev => {
                const next = new Set(prev);
                if (next.has(val)) { next.delete(val); return next; }
                // Drop any other temperature chip — only one temp at a time.
                TEMP_CHIPS.forEach(([v]) => next.delete(v));
                next.add(val);
                return next;
              });
              return (
                <>
                  <button
                    style={isAny
                      ? {...s.chip, ...s.chipActive, fontSize:11, padding:"5px 11px"}
                      : {...s.chip, fontSize:11, padding:"5px 11px"}}
                    onClick={() => setWeather(new Set())}>Any</button>
                  {TEMP_CHIPS.map(([val,label]) => (
                    <button key={val}
                      style={weather.has(val)
                        ? {...s.chip, ...s.chipActive, fontSize:11, padding:"5px 11px"}
                        : {...s.chip, fontSize:11, padding:"5px 11px"}}
                      onClick={() => toggleTemp(val)}>
                      {label}
                    </button>
                  ))}
                </>
              );
            })()}
          </div>

          {/* FILTERS — tri-state garment-type chips. Each cycles
              off → NO (never use it, red) → ONLY (build around it, green) → off.
              "Only" within a group is a union (Only Jeans + Only Skirts = the
              lower half must be jeans OR a skirt); per-type tri-state makes a
              No/Only contradiction on the same type impossible. Matching logic
              lives in utils/style-filters.js, shared with sampler + validator.
              Chips are wardrobe-aware (computeFilterChips): unowned types are
              hidden, most-worn types lead within their group. */}
          <div style={{fontSize:9, letterSpacing:"0.18em", color:"var(--color-text-muted)", marginBottom:3}}>FILTERS</div>
          <div style={{fontSize:9, color:"var(--color-text-muted)", marginBottom:6, fontStyle:"italic"}}>
            tap once = never &nbsp;·&nbsp; tap twice = only &nbsp;·&nbsp; tap again = off
          </div>
          <div style={{display:"flex", flexWrap:"wrap", gap:6, marginBottom:12}}>
            {filterChips.map(({key, label, mode}) => {
              const noKey = `no-${key}`, onlyKey = `only-${key}`;
              const state = styleExcludes.has(noKey) ? "no" : styleExcludes.has(onlyKey) ? "only" : "off";
              const chipStyle = state === "no"
                ? {...s.chip, background:"var(--color-danger)", borderColor:"var(--color-danger)", color:"#fff", fontSize:11, padding:"5px 11px", fontWeight:500}
                : state === "only"
                  ? {...s.chip, background:"var(--color-success)", borderColor:"var(--color-success)", color:"#fff", fontSize:11, padding:"5px 11px", fontWeight:500}
                  : {...s.chip, fontSize:11, padding:"5px 11px"};
              return (
                <button key={key} style={chipStyle}
                  onClick={() => setStyleExcludes(prev => {
                    const next = new Set(prev);
                    if (next.has(noKey)) { next.delete(noKey); next.add(onlyKey); }
                    else if (next.has(onlyKey)) { next.delete(onlyKey); }
                    else { next.add(noKey); }
                    return next;
                  })}>
                  {/* Layer chips (blazers/knits/stockings) are include-mode:
                      the third state is a positive "work one in" ask, not an
                      exclusive Only — label it honestly. */}
                  {state === "no" ? `✕ No ${label}` : state === "only" ? (mode === "include" ? `✚ Include ${label}` : `✓ Only ${label}`) : label}
                </button>
              );
            })}
          </div>

          {/* ANYTHING SPECIFIC? */}
          <ClearableInput placeholder="Anything specific? (e.g. 'include my red blazer', 'all black', 'navy and brown')"
            aria-label="Anything specific?" clearLabel="Clear request"
            value={request} onChange={setRequest}
            wrapStyle={{marginBottom:8}}
            style={{...s.input, width:"100%", fontSize:12}}/>
          {request && (
            <RequestReadBack read={requestReadAs} chipStyle={s.chip}
              onPick={(p) => setRequest(requestForPiece(p))}/>
          )}

          {styleErr && <p style={s.err}>{styleErr}</p>}
          <button style={{...s.btnPrimary, width:"100%"}}
            onClick={() => { handleStyle(); }}
            disabled={styling}>
            {styling
              ? <><span style={s.spinnerSmLight}/> Styling…</>
              : <><Icon path={icons.sparkle} size={15}/> Style Me</>}
          </button>
        </>
      )}
    </div>
  );

  // One closet-grid card renderer for all three grid sections. In select
  // mode the card becomes a tap-to-toggle target with a ✓ badge (same
  // pattern as ShoppingView's "Complete a Look" picker) and the per-item
  // action buttons are suppressed; otherwise it's the normal ItemCard.
  const renderClosetGridItem = (item) => {
    if (!selectMode) {
      // A holding-room card is inert: no "style around this piece" (it would
      // put a pyjama name into a stylist prompt for a piece the pool doesn't
      // even contain) and no favouriting (loved pieces bias generation). Edit
      // and delete stay — renaming it, or moving it out of Arizona, is the
      // whole point of tracking it.
      const misc = isMiscItem(item);
      return (
        <ItemCard key={item.id} item={item} wardrobe={wardrobe}
          onDelete={deleteItem}
          onEdit={handleEditItemCard}
          isFavorited={favPieceIds.has(item.id)}
          isPacked={!!packedIds?.has(item.id)}
          onToggleFav={misc ? undefined : handleToggleFavPiece}
          onStyleItem={misc ? undefined : styleWithItem}/>
      );
    }
    const isSelected = selectedIds.includes(item.id);
    return (
      <div key={item.id} role="button" aria-pressed={isSelected} aria-label={`Select ${item.name}`}
        style={{...s.card, border: isSelected ? "2px solid var(--color-ink)" : "1px solid var(--color-border)", cursor:"pointer"}}
        onClick={() => toggleSelected(item.id)}>
        <div style={s.cardImg}>
          {item.image
            ? <Thumb item={item} alt={item.name} style={s.cardPhoto}/>
            : <div style={s.cardPlaceholder}>{item.category?.[0] || "?"}</div>}
          {isSelected && <div style={s.selectBadge}>✓</div>}
          {starKey && starredHere.has(item.id) && (
            <div title={`Bringing to ${starPlaceName} next time`} aria-label={`Starred for ${starPlaceName}: ${item.name}`}
              style={{ position:"absolute", top:6, left:6, fontSize:15, lineHeight:1, color:"var(--color-accent)", textShadow:"0 0 3px #fff" }}>★</div>
          )}
        </div>
        <div style={s.cardBody}>
          <div style={s.cardCat}>{pieceKindLine(item)}</div>
          <div style={s.cardName}>{item.name}</div>
          {/* Where the piece is filed, so a shelf's gaps show while she selects. */}
          {(() => { const f = formalityFiled(item); return (
            <div style={{ fontSize: 10, color: f == null ? "var(--color-accent-strong)" : "var(--color-text-muted)", marginTop: 2 }}>
              {f == null
                ? (formalityFromLine(item) ? `formality not filed · reads ${formalityFromLine(item).value} from your line` : "formality not filed")
                : `formality ${f} · ${FORMALITY_SCALE.find(([v]) => v === f)?.[1] || ""}`}
            </div>
          ); })()}
        </div>
      </div>
    );
  };

  // What the grid is showing right now — the bar's "Select all" / "Select
  // unfiled" read it, so a category chip + one tap selects a whole shelf.
  const closetFilterActive = !!(closetSearch.trim() || activeFilters.category?.length || activeFilters.subcategory?.length || activeFilters.color?.length || activeFilters.brand?.length || activeFilters.sets || activeFilters.lastWorn);
  const shownForSelect = isSetView ? [] : filtered;
  const unfiledShown = shownForSelect.filter(it => formalityFiled(it) == null);
  const starredShown = starKey ? shownForSelect.filter(it => starredHere.has(it.id)) : [];

  return (
    <div style={s.app}>
      {/* GLOBAL KEYFRAMES */}
      <style>{`
        @keyframes spin { to { transform: rotate(360deg); } }
        @keyframes pulse { 0%,100%{opacity:1} 50%{opacity:0.35} }
        @keyframes fadeIn { from{opacity:0;transform:translateY(6px)} to{opacity:1;transform:translateY(0)} }
        * { box-sizing: border-box; }
        input, select, button { font-family: inherit; }
        /* Hide horizontal scrollbar on the nav (Chrome/Safari) — the row
           still scrolls, just without the always-visible track. */
        nav::-webkit-scrollbar { display: none; }
        /* iPhone-class widths: tighten the header so all chips fit before
           overflow-scroll kicks in. */
        @media (max-width: 480px) {
          header > div { padding: 0 12px !important; }
          nav button { padding: 6px 6px !important; font-size: 11px !important; letter-spacing: 0.04em !important; }
        }
      `}</style>

      {/* ── HEADER ── */}
      <header style={s.header}>
        <div style={s.headerInner}>
          {/* ATELIER is the way home. Owner, 2026-09-17: "When I exit out of
              the page that opens when I open the app, how do I get back
              there? … I'd rather click 'atelier' to get there and have the
              closets clickable with the dropdown beside it." */}
          <button
            onClick={() => setView("home")}
            style={{ ...s.brand, background: "none", border: "none", padding: 0, cursor: "pointer", color: "inherit", font: "inherit" }}
            aria-label="Go home"
            title="Home"
          >
            <span style={s.brandMark}>✦</span>
            <span style={s.brandName}>ATELIER</span>
            {availableCount.garments > 0 && (
              <span style={s.badge} title={`${availableCount.garments} garments in ${activeTrip ? "your trip pool" : activeCloset.name || "this closet"}`}>{availableCount.garments}</span>
            )}
            {syncLabel && (
              <span
                style={{...s.savedPill, background: syncColor, cursor: syncStatus === "error" ? "pointer" : "default"}}
                title={syncStatus === "error" ? "Tap to retry loading your wardrobe" : undefined}
                onClick={(e) => { if (syncStatus === "error") { e.stopPropagation(); reloadFromSupabase(); } }}
              >{syncStatus === "error" ? "⚠ offline — tap to retry" : syncLabel}</span>
            )}
          </button>
          {/* Active-closet chip — two taps in one chip. The NAME opens the
              closet grid (the brand no longer does); the ▼ beside it opens a
              small popover listing every closet (✓ on the active one) — a
              mode switch, not a filter. During an active trip the chip reads
              as trip mode: the pool is destination closet + packed items, and
              switching closets only takes effect once the trip ends (the
              popover says so). */}
          <div style={{ ...s.closetChip, position:"relative", zIndex:2, padding:0 }}>
            <button
              style={s.closetChipName}
              onClick={() => setView("closet")}
              aria-label="Go to closet"
              title={activeTrip
                ? `Trip mode: ${activeTrip.destination || activeTrip.destination_city || "trip"} — tap to open the closet`
                : `Closet: ${activeCloset.name} — tap to open it`}
            >
              {activeTrip ? `✈ ${activeTrip.destination || activeTrip.destination_city || "Trip"}` : activeCloset.name}
            </button>
            <button
              style={s.closetChipArrow}
              onClick={() => setClosetMenuOpen(v => !v)}
              aria-haspopup="listbox"
              aria-expanded={closetMenuOpen}
              aria-label="Switch closet"
              title="Switch closet"
            >▼</button>
            {closetMenuOpen && (
              <>
                {/* Invisible backdrop: any outside tap closes the popover. */}
                <div style={{ position:"fixed", inset:0, zIndex:-1 }} onClick={() => setClosetMenuOpen(false)}/>
                <div style={s.closetMenu} role="listbox" aria-label="Switch closet">
                  {activeTrip && (
                    <div style={{ ...s.closetMenuItem, cursor:"default", borderBottom:"1px solid var(--color-border)", borderRadius:0, marginBottom:4 }}>
                      <span style={{ fontWeight:600 }}>
                        ✈ Styling from {closets.find(c => c.id === activeTrip.destination_closet_id)?.name || "your suitcase"}{activeTrip.destination_closet_id ? " + what you packed" : ""}
                      </span>
                      <span style={s.closetMenuCity}>Tap a closet to look through it. What you style from stays the same until the trip ends.</span>
                    </div>
                  )}
                  {/* During a trip a tap BROWSES (the grid only — browseCloset.js);
                      the ✓ marks the closet the grid is showing. Out of a trip it
                      switches the active closet, as it always has. */}
                  {closets.map(c => {
                    const shown = activeTrip
                      ? (browsedId ? c.id === browsedId : c.id === activeTrip.destination_closet_id)
                      : c.id === activeCloset.id;
                    return (
                      <button
                        key={c.id}
                        role="option"
                        aria-selected={shown}
                        style={shown ? {...s.closetMenuItem, ...s.closetMenuItemActive} : s.closetMenuItem}
                        onClick={() => (activeTrip ? browseCloset(c.id) : switchCloset(c.id))}
                      >
                        <span>{shown ? "✓ " : ""}{c.name}{activeTrip && c.id === activeTrip.destination_closet_id ? " · trip" : ""}</span>
                        {c.city && <span style={s.closetMenuCity}>{c.city}</span>}
                      </button>
                    );
                  })}
                  {/* The ★ list (BringNextView) — reachable from the closet as
                      well as Home: this is where she thinks about what to take. */}
                  {closets.length > 1 && (
                    <button style={{ ...s.closetMenuItem, borderTop:"1px solid var(--color-border)", borderRadius:0, marginTop:4 }}
                      onClick={() => { setClosetMenuOpen(false); setView("bring"); }}>
                      <span>★ To bring next time</span>
                      <span style={s.closetMenuCity}>What you starred to take with you</span>
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
          <nav style={s.nav}>
            {/* No Home or Closet chip: ATELIER is home and the closet chip
                opens the grid, so the row holds only the destinations. */}
            {[["style","Style Me"],["planner","Planner"],["favorites","Saved"]].map(([v,label], i) => (
              <button key={v} onClick={() => {
                setView(v);
                // Clicking the Style Me nav always opens the generator
                // panel — matches the home CTA behavior so there's no
                // dead-end landing on the Style view with no panel open.
                if (v === "style") setStylePanelOpen(true);
              }}
                style={{...s.navBtn, ...(i === 0 ? s.navFirst : {}), ...(view===v ? s.navActive : {})}}>
                {label}
                {v === "style" && styling && (
                  <span
                    style={{
                      display: "inline-block",
                      marginLeft: 6,
                      width: 8,
                      height: 8,
                      borderRadius: "50%",
                      background: "var(--color-accent)",
                      animation: "pulse 1.4s ease-in-out infinite",
                      verticalAlign: "middle",
                    }}
                    title="Styling in background"
                  />
                )}
              </button>
            ))}
            <button onClick={() => setView("settings")}
              style={{...s.navBtn, ...(view==="settings" ? s.navActive : {})}}>
              <Icon path={icons.settings} size={15}/>
            </button>
          </nav>
        </div>
      </header>

      <Suspense fallback={<RouteFallback/>}>
      <ErrorBoundary scope="view" view={view} key={view} onReset={() => setView("home")}>
      {/* ── CLOSET ── */}
      {view === "home" && (
        <div style={s.page}>
          <div style={{ ...s.pageHeader, justifyContent: "center" }}>
            <h2 style={{...s.pageTitle, fontFamily:"'DM Serif Display',Georgia,serif"}}>Atelier</h2>
          </div>
          <HomeView
            items={available}
            wardrobe={wardrobe}
            activeCloset={activeCloset}
            favorites={favorites}
            apiKey={apiKey}
            plans={wearData.plans}
            wearStats={wearData.stats}
            onRefreshWearData={refreshWearData}
            onOpenPlanner={() => setView("planner")}
            dueTrip={dueTrip}
            onOpenTrip={(trip) => { setPlannerFocusTrip(trip); setView("planner"); }}
            onOpenDay={(iso) => { setPlannerFocusDay(iso); setView("planner"); }}
            onOpenStyle={() => { setView("style"); setStylePanelOpen(true); }}
            onStyleRequest={(req) => { setRequest(req); setView("style"); setStylePanelOpen(true); }}
            brandDiscovery={brandDiscovery}
            onOpenDiscovery={() => setView("discovery")}
            onOpenShop={() => setView("shop")}
            onOpenBringNext={closets.length > 1 ? () => setView("bring") : null}
            bringNextSub={bringNextSub}
            onNavigate={setView}
            onEditItem={(item) => { setEditItem(item); setEditReturnView(viewRef.current); setView("edit"); }}
            onStyleItem={(item) => {
              setRequest(`Style around my ${item.name}`);
              setView("style");
              setStylePanelOpen(true);
            }}
          />
        </div>
      )}

      {view === "closet" && (
        <div style={s.page}>
          {browsedCloset && (
            <div role="status" style={{ display:"flex", alignItems:"center", gap:10, padding:"10px 12px", marginBottom:12, background:"var(--color-surface-2, #F4EFEA)", borderLeft:"3px solid var(--color-accent)", borderRadius:"0 8px 8px 0" }}>
              <div style={{ flex:1, minWidth:0 }}>
                <div style={{ fontSize:13, fontWeight:500, color:"var(--color-text)" }}>Looking through {browsedCloset.name}</div>
                <div style={{ fontSize:12, color:"var(--color-text-2)", marginTop:2, lineHeight:1.4 }}>
                  You’re still styling from {closets.find(c => c.id === activeTrip?.destination_closet_id)?.name || "your suitcase"}{activeTrip?.destination_closet_id ? " and what you packed" : ""}. Star what to bring to {tripPlaceName} next time, or move a piece to where it is now.
                </div>
                {/* ★ is the reason she browses the closet she left (owner,
                    2026-11-25: "still not seeing where to flag items to bring
                    to Arizona"), so the banner opens it in one tap rather than
                    leaving it at the end of the Select bar. */}
                {!selectMode && starKey && (
                  <button style={{...s.chip, ...s.chipActive, marginTop:8}}
                    onClick={() => { setSelectMode(true); setSelectedIds([]); setBulkFormality(""); }}>
                    ★ Pick pieces to bring to {tripPlaceName}
                  </button>
                )}
              </div>
              <button style={{...s.chip, flexShrink:0}} onClick={() => setBrowseClosetId(null)}>
                ← Trip closet
              </button>
            </div>
          )}
          <FilterBar items={closetGrid} activeFilters={activeFilters} onChange={setActiveFilters}
            showMisc={miscItems.length > 0}/>

          {/* Global search bar */}
          <div style={{ position:"relative", marginBottom: 12 }}>
            <input
              type="text"
              placeholder="Search name, brand, color, stylist line…"
              value={closetSearch}
              onChange={e => setClosetSearch(e.target.value)}
              style={{
                width:"100%", padding:"10px 14px 10px 36px", boxSizing:"border-box",
                border:"1px solid var(--color-border)", borderRadius:8, fontSize:13,
                fontFamily:"'DM Sans',Inter,system-ui,sans-serif",
                background:"#FDFBF9", color:"#2C2420", outline:"none",
              }}
            />
            <svg width={16} height={16} viewBox="0 0 24 24" fill="none"
              stroke="var(--color-text-muted)" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"
              style={{ position:"absolute", left:12, top:"50%", transform:"translateY(-50%)", pointerEvents:"none" }}>
              <circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>
            </svg>
            {closetSearch && (
              <button onClick={() => setClosetSearch("")}
                style={{ position:"absolute", right:10, top:"50%", transform:"translateY(-50%)",
                  background:"none", border:"none", color:"var(--color-text-muted)", cursor:"pointer", fontSize:16, padding:"0 4px" }}>
                ✕
              </button>
            )}
          </div>
          {closetSearch.trim() && (
            <div style={{ fontSize:11, color:"var(--color-text-muted)", marginBottom:8 }}>
              {filtered.length} result{filtered.length !== 1 ? "s" : ""} for "{closetSearch.trim()}"
            </div>
          )}

          {/* Select toggles a multi-select mode on the grids below; the
              sticky bottom bar files a formality across the selection and,
              with a second closet, moves pieces to it. Shown for any closet
              with a grid — filing needs no second closet. */}
          {!isSetView && closetGrid.length > 0 && (
            <div style={{ display:"flex", justifyContent:"flex-end", marginBottom:10 }}>
              <button
                style={selectMode ? {...s.chip, ...s.chipActive} : s.chip}
                onClick={() => { setSelectMode(v => !v); setSelectedIds([]); setBulkFormality(""); }}>
                {selectMode ? "✕ Cancel select" : "Select"}
              </button>
            </div>
          )}

          {/* Sets visual grid view */}
          {isSetView && (<>
            {/* Sets search + filter bar */}
            <div style={ss.filterBar}>
              <div style={ss.searchRow}>
                <input
                  style={ss.searchInput}
                  placeholder="Search sets…"
                  value={setsSearch}
                  onChange={e => setSetsSearch(e.target.value)}
                />
                <select style={ss.sortSelect} value={setsSort} onChange={e => setSetsSort(e.target.value)}>
                  <option value="type">By Type</option>
                  <option value="recent">Recently Created</option>
                  <option value="alpha">A – Z</option>
                  <option value="count">Most Items</option>
                </select>
              </div>
              <div style={ss.tagRow}>
                {SET_TAGS.map(tag => (
                  <button key={tag}
                    style={setsTagFilter === tag ? {...s.chip,...s.chipActive} : s.chip}
                    onClick={() => setSetsTagFilter(prev => prev === tag ? "" : tag)}>
                    {tag}
                  </button>
                ))}
              </div>
            </div>

            {/* Sets grid */}
            {setGroups?.length === 0 ? (
              <div style={s.empty}>
                <div style={s.emptyMark}>✦</div>
                <p style={s.emptyText}>
                  {setsSearch || setsTagFilter || activeFilters.color?.length
                    ? "No sets match your search."
                    : "No coord sets yet. Link pieces as a set in Edit Item."}
                </p>
              </div>
            ) : (
              <>
                <div style={ss.countLabel}>{setGroups.length} set{setGroups.length !== 1 ? "s" : ""}</div>
                <div style={ss.grid}>
                  {setGroups.map((group, gi) => (
                    <SetCard
                      key={group.setId}
                      group={group}
                      index={gi}
                      isSplit={splitSetIds.has(group.setId)}
                      onEdit={() => setEditingSet(group.setId)}
                    />
                  ))}
                </div>
              </>
            )}

            {/* Set Edit Modal */}
            {editingSet && (
              <SetEditModal
                setId={editingSet}
                meta={setsMeta[editingSet] || { name: "", tags: [] }}
                groupItems={setMembers(wardrobe, editingSet, browsedId || activeCloset.id)}
                wardrobe={available}
                onSave={(data) => { updateSetMeta(editingSet, data); setEditingSet(null); }}
                onDelete={() => { deleteSetMeta(editingSet); setEditingSet(null); }}
                onClose={() => setEditingSet(null)}
                onEditItem={(item) => { setEditItem(item); setEditReturnView(viewRef.current); setView("edit"); setEditingSet(null); }}
                onAddItem={(item) => updateItem(item.id, { set_id: editingSet, is_separable: true })}
              />
            )}
          </>)}

          {/* Landing view: Recently Added + uncategorized when no filters active
              AND no search is running (else it stacks above search results). */}
          {!isSetView && !closetSearch.trim() && !activeFilters.category?.length && !activeFilters.subcategory?.length && !activeFilters.color?.length && !activeFilters.brand?.length && !activeFilters.sets && !activeFilters.lastWorn && (() => {
            const showRecent = recentItems.length > 0;
            const showUncat = uncategorized.length > 0;
            if (!showRecent && !showUncat) return null;
            return (
              <div>
                {showRecent && (
                  <div style={{ marginBottom: 24 }}>
                    <div style={{ fontSize: 13, fontWeight: 500, letterSpacing: "0.06em", color: "var(--color-text-2)", marginBottom: 10, textTransform: "uppercase" }}>
                      Recently Added
                    </div>
                    <div style={s.grid}>
                      {recentItems.map(renderClosetGridItem)}
                    </div>
                  </div>
                )}
                {showUncat && (
                  <div style={{ marginBottom: 24 }}>
                    <div style={{ fontSize: 13, fontWeight: 500, letterSpacing: "0.06em", color: "var(--color-text-2)", marginBottom: 10, textTransform: "uppercase" }}>
                      Needs Categorizing
                    </div>
                    <div style={s.grid}>
                      {uncategorized.map(renderClosetGridItem)}
                    </div>
                  </div>
                )}
              </div>
            );
          })()}

          {/* The grid. "All" (no chip, no search) is the whole closet she is
              in, under the two landing shelves — it used to show only the
              shelves, so a closet with nothing added in two weeks read as
              empty under "All" (owner, 2026-11-22: "I can't view my whole
              Arizona closet under all"). */}
          {!isSetView && (closetGrid.length > 0 || isMiscView) && (filtered.length === 0 ? (
            <div style={s.empty}>
              <div style={s.emptyMark}>✦</div>
              <p style={s.emptyText}>No items match your filters.</p>
            </div>
          ) : (<>
            {!closetFilterActive && !isMiscView && (
              <div style={{ fontSize: 13, fontWeight: 500, letterSpacing: "0.06em", color: "var(--color-text-2)", marginBottom: 10, textTransform: "uppercase" }}>
                All pieces · {closetGridCount.pieces}
              </div>
            )}
            <div style={s.grid}>
              {filtered.map(renderClosetGridItem)}
            </div>
          </>))}

          {/* Empty closet state — a closet holding nothing but Misc items is
              not "empty" while she's standing in the holding room. */}
          {closetGrid.length === 0 && !isMiscView && (
            <div style={s.empty}>
              <div style={s.emptyMark}>✦</div>
              <p style={s.emptyText}>This closet is empty — add your first piece.</p>
              <button style={s.btnPrimary} onClick={() => setView("add")}>
                <Icon path={icons.plus} size={15}/> Add Items
              </button>
            </div>
          )}

          {/* Select mode swaps the bottom chrome (Style Me panel + FAB) for
              the sticky move bar so the two never overlap. */}
          {!selectMode && stylePanelNode}

          {selectMode && (
            <div style={s.bulkBar}>
              <span style={{ fontSize:12, color:"var(--color-text-2)", flexShrink:0 }}>
                {selectedIds.length} selected
              </span>
              {/* ★ Bring next time (starTargets). Browsing the closet she
                  left on a trip, it is what she came for: first and primary.
                  Between trips it stars for another closet, as a quieter chip
                  beside the bar's other tools — with a place picker when
                  there is more than one closet to bring to. */}
              {starKey && !isMiscView && (() => {
                const allStarred = selectedIds.length > 0 && selectedIds.every(id => starredHere.has(id));
                const off = selectedIds.length === 0 || !bringNextMap;
                const primary = !!browsedId;
                return (
                  <>
                    {starTargetList.length > 1 && (
                      <select aria-label="Bring to" value={starKey} onChange={e => setStarTargetKey(e.target.value)}
                        style={{ ...s.chip, padding:"6px 8px" }}>
                        {starTargetList.map(t => <option key={t.key} value={t.key}>★ for {t.name}</option>)}
                      </select>
                    )}
                    <button
                      style={primary
                        ? {...s.btnPrimary, padding:"8px 14px", flex:"1 1 100%", opacity: off ? 0.5 : 1}
                        : {...s.chip, ...s.chipActive, padding:"6px 10px", opacity: off ? 0.5 : 1}}
                      disabled={off}
                      onClick={starSelected}>
                      {allStarred ? `☆ Unstar for ${starPlaceName}` : `★ Bring to ${starPlaceName} next time`}
                    </button>
                  </>
                );
              })()}
              {/* Whole-shelf selection: everything the grid shows, or just the
                  pieces with no formality yet — a category chip narrows both. */}
              {shownForSelect.length > 0 && (
                <button style={{...s.chip, padding:"6px 10px"}}
                  onClick={() => setSelectedIds(shownForSelect.map(it => it.id))}>
                  Select all ({shownForSelect.length})
                </button>
              )}
              {starredShown.length > 0 && (
                <button style={{...s.chip, padding:"6px 10px"}}
                  onClick={() => setSelectedIds(starredShown.map(it => it.id))}>
                  Select ★ ({starredShown.length})
                </button>
              )}
              {unfiledShown.length > 0 && !isMiscView && (
                <button style={{...s.chip, padding:"6px 10px"}}
                  onClick={() => setSelectedIds(unfiledShown.map(it => it.id))}>
                  Select unfiled ({unfiledShown.length})
                </button>
              )}
              {/* Formality across the selection — the Edit screen's scale, one
                  PATCH. Hidden in the holding room (a Misc piece is never styled). */}
              {!isMiscView && (
                // width 0 + minWidth 0: a <select> otherwise sizes to its
                // longest option and pushed "File" off a 390px screen.
                <div style={{ display:"flex", gap:6, alignItems:"center", flex:"1 1 100%", minWidth:0 }}>
                  <select aria-label="Formality for the selected pieces"
                    style={{...s.select, flex:1, width:0, minWidth:0, fontSize:12, padding:"8px 10px"}}
                    value={bulkFormality}
                    onChange={e => setBulkFormality(e.target.value)}>
                    <option value="">Formality for the selection…</option>
                    {FORMALITY_SCALE.map(([v,label]) => <option key={v} value={v}>{v} · {label}</option>)}
                  </select>
                  <button
                    style={{...s.btnPrimary, padding:"8px 14px", flexShrink:0, opacity: selectedIds.length === 0 || bulkFormality === "" || moveBusy ? 0.5 : 1}}
                    disabled={selectedIds.length === 0 || bulkFormality === "" || moveBusy}
                    onClick={() => fileFormalityBulk(Number(bulkFormality))}>
                    {moveBusy ? <><span style={s.spinnerSmLight}/> Filing…</> : `File ${selectedIds.length}`}
                  </button>
                </div>
              )}
              {moveTargets({ closets, activeTrip, browsedId, activeClosetId: activeCloset.id }).map(c => (
                <button key={c.id}
                  style={{...s.btnPrimary, padding:"8px 14px", opacity: selectedIds.length === 0 || moveBusy ? 0.5 : 1}}
                  disabled={selectedIds.length === 0 || moveBusy}
                  onClick={() => moveSelectedToCloset(c.id)}>
                  {moveBusy ? <><span style={s.spinnerSmLight}/> Moving…</> : `Move to ${c.name}`}
                </button>
              ))}
              <button
                style={{...s.btnSecondary, padding:"8px 14px", marginLeft:"auto"}}
                onClick={() => { setSelectMode(false); setSelectedIds([]); }}>
                Cancel
              </button>
            </div>
          )}

          {/* FAB */}
          {!selectMode && (
            <button style={s.fab} onClick={() => setView("add")}>
              <Icon path={icons.plus} size={22}/>
            </button>
          )}
        </div>
      )}

      {/* ── ADD ── */}
      {view === "add" && (
        <BulkAddView key={addSeed?.wishId || "add"} seed={addSeed} rmbgKey={rmbgKey} apiKey={apiKey}
          onBack={() => { const back = addSeed ? "shop" : "closet"; setAddSeed(null); setView(back); }}
          onAdd={async (newItems) => {
            // A bought wish: check it off with the new piece named BEFORE the
            // add's own list matcher runs, so the two never race on the list.
            const wishId = addSeed?.wishId;
            if (wishId && newItems[0]) {
              try {
                const { loadShoppingList, saveShoppingList, setDone } = await import("./features/shopping/shoppingList.js");
                const list = await loadShoppingList();
                await saveShoppingList(setDone(list, wishId, true, { bought: newItems[0] }));
              } catch { /* the add itself must not fail on the list */ }
            }
            return addItems(newItems);
          }}/>
      )}

      {/* ── INSPIRATION ── */}

      {/* ── EDIT ── */}
      {view === "edit" && editItem && (
        <EditItemView
          key={editItem.id}
          item={editItem}
          wardrobe={wardrobe}
          closets={closets}
          setsMeta={setsMeta}
          onSaveSetMeta={updateSetMeta}
          logs={wearData.logs}
          plans={wearData.plans}
          wearStats={wearData.stats}
          rmbgKey={rmbgKey}
          onSave={async (fields) => {
            const result = await updateItem(editItem.id, fields);
            if (result?.ok) setView(editReturnView || "closet");
            return result;
          }}
          onDelete={() => { deleteItem(editItem.id); setView(editReturnView || "closet"); }}
          onBack={() => setView(editReturnView || "closet")}
          onStyleAround={(it) => { styleWithItem(it); setEditItem(null); }}
          onOpenDay={(iso) => { setPlannerFocusDay(iso); setView("planner"); }}
          onOpenLook={(id) => { setSavedFocusLook(id); setView("favorites"); }}/>
      )}

      {/* ── LOOKS ── */}
      {view === "style" && manualBuilderOpen && (
        <SilhouetteBuilder
          builderPool={builderPool}
          setsMeta={setsMeta}
          apiKey={apiKey}
          initialLook={editingPlan ? {
            // Synthetic "log shape" so SilhouetteBuilder's initialSelections
            // distribution picks the right slots. We carry the plan's
            // occasion/weather + saved canvas layout so the user's manual
            // arrangement isn't lost between edits.
            garment_ids: editingPlan.plan?.items || [],
            // The edited LOOK's occasions, not the day's (editedLookTags).
            occasion:    editedLookTags(editingPlan)[0] ?? null,
            weather:     editingPlan.plan?.weather,
            occasions:   editedLookTags(editingPlan),
            weathers:    editingPlan.plan?.weathers,
            notes:       editingPlan.plan?.notes,
            layout_data: editingPlan.plan?.layout_data,
          } : builderSeed}
          initialSaveMode={editingPlan ? "schedule" : "looks"}
          initialScheduleDate={editingPlan?.iso || null}
          onSave={async (log) => {
            // Mirror SavedView's onSave: when SilhouetteBuilder set
            // editing_log_id (user opened an existing log via the Edit
            // affordance), PATCH that row rather than INSERTing — and either
            // way strip editing_log_id, which isn't a real column.
            const { editing_log_id, ...patch } = log;
            // Edit-from-results (builderSeed): diff her final pick against
            // the generated look and record the changes as A1 look_edits
            // lessons — same signal the old in-place editor produced, now
            // derived instead of hand-instrumented. Pair a removal with an
            // addition in the same slot as a swap; leftovers log as
            // remove/add. Fire-and-forget.
            if (builderSeed?.garment_ids?.length) {
              recordLookEdits(builderSeed.garment_ids, log.garment_ids || [], log.occasion || null, log.weather || null);
            }
            const result = editing_log_id
              ? await sb.updateOutfitLog(editing_log_id, patch)
              : await sb.saveOutfitLog(patch);
            if (log.date_worn) {
              pinWornToDate({ date: log.date_worn, itemIds: log.garment_ids || [], occasion: log.occasion }).then(() => refreshWearData()).catch(() => {});
            }
            return Array.isArray(result) ? result[0] : result;
          }}
          onFavoriteLook={async (savedLog) => {
            const result = await sb.addFavorite("outfit", savedLog.id);
            setFavorites(prev => [...(Array.isArray(result) ? result : [result]), ...prev]);
          }}
          onSchedule={async (plan) => {
            // A planner/trip day stores its looks in the `outfits` JSONB array;
            // the calendar grid reads the legacy top-level `items` mirror.
            // Supabase's merge-duplicates upsert only writes the columns we
            // send, so a bare savePlan({date, items}) updates `items` but
            // leaves a STALE `outfits[]` behind — which made trip days keep
            // showing the previously generated look (read from outfits[]) even
            // though the calendar (read from items) updated. So we ALWAYS
            // reconcile against the existing row's outfits[] and write a
            // consistent payload, updating just the target outfit slot.
            try {
              const rows = await fetchPlansBetween(plan.date, plan.date);
              const existing = (Array.isArray(rows) && rows[0]) || null;
              const current = outfitsOf(existing);
              // tripOutfitIdx identifies which outfit on a multi-look day is
              // being edited; a plain planner-day edit targets the primary (#0).
              // An idx past the end APPENDS — that's the calendar's
              // "build another look for this day" path, which carries the
              // picked daypart in newOutfitLabel (appendOutfit back-labels the
              // existing lone look "Day" when an Evening one joins it).
              // Only an EDIT of this very day replaces a look on it. A fresh
              // build, a Style Me look opened in the builder, or an edit moved
              // to another date ADDS a look to that day (owner, 2026-11-02:
              // "Did selecting a new outfit on a day that already had one
              // planned delete what existed on that day entirely?" — it did:
              // with no edit in progress this indexed look #0 and replaced it).
              const idx = scheduleSlot(editingPlan, plan.date, current);
              // The occasion chips she set in the builder belong to THIS look
              // (outfits.js occasionsOfLook) — an edit takes them, replacing
              // the look's old ones (until 2026-11-12 an edit kept the old
              // occasion and her pick only reached the day's shared tags).
              const lookTags = tagsFor(plan, "occasions", "occasion");
              const tagged = lookTags.length ? { occasion: lookTags[0], occasions: lookTags } : {};
              let outfits;
              if (current.length === 0) {
                outfits = [{ id: newOutfitId(), label: "", occasion: null, ...tagged, items: plan.items || [] }];
              } else if (current[idx]) {
                outfits = current.map((o, i) => i === idx
                  ? { ...o, items: plan.items || [], ...tagged }
                  : o);
              } else {
                outfits = appendOutfit(current, { id: newOutfitId(), label: editingPlan?.newOutfitLabel || "", occasion: null, ...tagged, items: plan.items || [] });
              }
              // A look she REBUILT on a planner or trip day teaches like any
              // other edit (owner, 2026-11-12: "make sure it learns from what
              // I'm choosing to wear on that trip"): what she took out of
              // Atelier's day look and what she wore instead. Only an edit of
              // a look already on this day — a fresh build or an added look
              // has nothing to diff against.
              if (editingPlan && editingPlan.iso === plan.date && current[idx]?.items?.length) {
                recordLookEdits(current[idx].items, plan.items || [], current[idx].occasion || plan.occasion || null, plan.weather || null);
              }
              const isTrip = editingPlan?.tripOutfitIdx != null || existing?.source === "trip";
              const merged = planRowOver(existing, {
                date: plan.date,
                outfits,
                source: (isTrip ? "trip" : plan.source) || "planner",
                notes: plan.notes ?? null,
                weather: plan.weather ?? null,
                // Occasions ride on the look (above); the day's list derives
                // from its looks. Weathers are still the day's.
                weathers: plan.weathers,
                // Persist the manual canvas arrangement for the primary outfit
                // (the only slot whose layout currently round-trips at the row).
                layoutData: idx === 0 && plan.layout_data ? plan.layout_data : undefined,
              });
              await savePlan(merged);
            } catch {
              // The old fallback saved the bare payload: only the `items`
              // mirror, which a day with looks never reads, so the look
              // vanished silently. Say so instead (2026-12-08).
              throw new Error("Couldn't reach your planner, so the day wasn't saved. Try again.");
            }
          }}
          onClose={() => {
            setManualBuilderOpen(false);
            setEditingPlan(null);
            setBuilderSeed(null);
            // Return to whatever view opened the builder (Saved, Planner,
            // etc.). Clear the saved return so the next opener can set it.
            if (builderReturnView && builderReturnView !== "style") {
              setView(builderReturnView);
            }
            setBuilderReturnView(null);
          }}
        />
      )}

      {view === "style" && !manualBuilderOpen && (
        <div style={s.page}>
          <div style={s.pageHeader}>
            <button style={s.backBtn} onClick={() => setView("home")}>← Back</button>
            <h2 style={s.pageTitle}>Your Looks</h2>
            {/* Manual-builder entry for the loading + results states. The
                empty state renders its own (single) button below, so this
                only appears when that one can't — keeping exactly one
                manual-build affordance on the page in every state
                (regression 2026-08-08: with results on screen there was
                no way back into the manual builder without force-quitting). */}
            {(outfits || styling) && (
              <button
                style={{...s.backBtn, marginLeft:"auto", fontSize:12, letterSpacing:"0.04em"}}
                onClick={() => setManualBuilderOpen(true)}>
                ⊞ Build manually
              </button>
            )}
          </div>
          {styling === true && (
            <div style={s.empty}>
              <span style={s.spinner}/>
              <p style={s.emptyText}>{stylingStatusText}<StylingElapsed startedAt={stylingStartedAt}/></p>
            </div>
          )}
          {styling === "partial" && (
            <div style={{display:"flex", alignItems:"center", gap:8, padding:"6px 16px 2px", fontSize:12, color:"var(--color-text-muted)"}}>
              <span style={s.spinner}/>
              Generating more looks…
            </div>
          )}
          {outfits?.length > 0 && poolRead && styling !== true && (
            <div style={{ padding: "4px 16px 2px", fontSize: 11, color: "var(--color-text-muted)" }}>
              Styled from {poolRead.read} of the {poolRead.total} pieces {activeTrip ? "in your trip pool" : `in ${activeCloset.name || "this closet"}`}
              {poolRead.read < poolRead.total ? ` — the rest sit outside ${poolRead.occasion || "this room"}, your chips, or this weather.` : "."}
            </div>
          )}
          {outfits && outfits.map((look, i) => (
            <LookCard key={look._uid || `${i}:${(look.items || []).map(it => (typeof it === "object" ? it.id : it)).join(",")}`} look={look} wardrobe={wardrobe}
              echo={echoLine(lookEcho((look.items || []).map(it => (typeof it === "object" ? it.id : it)), echoRecord, { byId: wardrobeById, hearted: heartedLookIds }))}
              onEditItem={handleEditItemCard}
              onEditInBuilder={(lk) => {
                const ids = (lk.items || []).map(it => typeof it === "object" ? it.id : it);
                setBuilderSeed({
                  garment_ids: ids,
                  occasions: [lk.occasion || occasion].filter(Boolean),
                  weathers: lk.weather ? [lk.weather] : [...weather],
                  notes: null,
                  layout_data: Array.isArray(lk.layout_data) ? lk.layout_data : null,
                  // Style Me's own card for the look — Evaluate reads it as
                  // its own earlier word (evaluateLook.originBlock), so the
                  // two speak as one stylist.
                  stylist_read: [
                    lk.styling || lk.rationale,
                    lk.color_strategy && `Colour: ${lk.color_strategy}`,
                    lk.silhouette && `Silhouette: ${lk.silhouette}`,
                    lk.texture_story && `Texture: ${lk.texture_story}`,
                    lk.focal_point && `Focal point: ${lk.focal_point}`,
                  ].filter(Boolean).join("\n") || null,
                });
                setManualBuilderOpen(true);
              }}
              onRate={async (lk, rating) => {
                const itemIds = (lk.items || []).map(it => typeof it === "object" ? it.id : it);
                try {
                  // Mood feature removed — lookHash treats a missing mood as ""
                  // so new hashes stay stable, and legacy hashes (which baked a
                  // mood in) simply never collide with new ones.
                  await saveLookFeedback({
                    lookHash: lookHash({ occasion: lk.occasion || occasion, itemIds }),
                    rating,
                    itemIds,
                    occasion: lk.occasion || occasion,
                  });
                  // refresh aggregate scores so next generation reflects the new rating
                  const scores = await fetchItemFeedbackScores().catch(() => null);
                  if (scores) setFeedbackScores(scores);
                } catch (err) {
                  console.warn("[F2] saveLookFeedback failed:", err);
                }
                if (rating !== 1) return;
                // A love is a save (owner, 2026-10-01: "Why can't I edit
                // favorites?"). The loves used to live only as feedback rows
                // — a list of ids with no layout, no date, nothing to edit —
                // so the ♥ now saves the look the way the Save button does
                // (source style_me) and hearts it; the feedback row above
                // still teaches. A look she already saved with the same
                // pieces is hearted, not saved twice.
                try {
                  const sig = sigOf(itemIds);
                  let log = (wearData.logs || []).find(l => sigOf(l.garment_ids) === sig);
                  if (!log) {
                    const result = await sb.saveOutfitLog({
                      source: "style_me",
                      garment_ids: itemIds,
                      occasion: lk.occasion || occasion,
                      weather: lk.weather || null,
                      weathers: lk.weathers || null,
                      layout_data: Array.isArray(lk.layout_data) ? lk.layout_data : null,
                      collage_url: JSON.stringify({ mood: lk.mood, styling: lk.styling || lk.why }),
                    });
                    log = Array.isArray(result) ? result[0] : result;
                    refreshWearData();
                  }
                  if (log?.id && !isFav("outfit", log.id)) await toggleFav("outfit", log.id);
                  flashSync("synced");
                } catch (err) {
                  console.warn("[Atelier] love → save failed:", err);
                }
              }}
              onSaveLook={async (log) => {
                // Provenance (migration 0036): a look Style Me generated,
                // as opposed to one she built herself in the builder.
                await sb.saveOutfitLog({ source: "style_me", ...log });
                const dateWorn = log.date_worn;
                const ids = log.garment_ids || [];
                // A wear is counted from the record (applyWearStats), never
                // written to the piece: the stored copy drifted (2026-12-08).
                if (dateWorn) refreshWearData();
                flashSync("synced");
              }}
              onStyleItem={(it) => {
                setRequest(`use my ${it.color ? it.color + " " : ""}${it.subcategory || it.category} "${it.name}"`);
                setStylePanelOpen(true);
              }}/>
          ))}
          {/* "Style 2 more" — show once we have at least one look but fewer
              than 3, and no generation is in flight. Lets the user stretch
              the first-look-fast flow into the full 3-up when they want it. */}
          {outfits && outfits.length > 0 && outfits.length < 3 && !styling && (
            <button
              onClick={handleStyleMore}
              style={{
                ...s.btnSecondary,
                width: "100%",
                padding: "12px 16px",
                marginTop: 12,
                fontSize: 13,
                letterSpacing: "0.06em",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 8,
              }}>
              <Icon path={icons.sparkle} size={14}/> Style {3 - outfits.length} more
            </button>
          )}
          {/* Empty state: the Style Me panel is already open (or one tap away
              via the fixed collapsed button), so the only affordance needed
              here is the single manual-build entry (owner request 2026-08-08:
              one manual build on this page, no redundant copy or buttons). */}
          {!outfits && !styling && (
            <div style={s.empty}>
              <div style={s.emptyMark}>✦</div>
              <button style={{...s.btnSecondary, padding:"10px 20px", marginTop:10}}
                onClick={() => setManualBuilderOpen(true)}>
                Build a look manually
              </button>
            </div>
          )}
          {stylePanelNode}
        </div>
      )}

      {/* ── COLOR ADVISOR ── */}
      {view === "color" && (
        <ColorAdvisorView items={available} apiKey={apiKey} onBack={() => setView("home")}/>
      )}

      {/* ── PLANNER (F3) ── */}
      {view === "planner" && (
        <div style={s.page}>
          <div style={s.pageHeader}>
            {/* Inside a trip, Back returns to the calendar, not Home (owner,
                2026-11-02: "When I click back it takes me to the homepage. I
                can't get back to the planner."). */}
            <button style={s.backBtn}
              onClick={() => plannerTripOpen && closePlannerTripRef.current ? closePlannerTripRef.current() : setView("home")}>
              {plannerTripOpen ? "← Planner" : "← Back"}
            </button>
            <h2 style={s.pageTitle}>Planner</h2>
          </div>
          <CalendarView
            key={plannerLinkKey}
            available={available}
            wardrobe={wardrobe}
            closets={closets}
            activeCloset={activeCloset}
            onRefreshActiveTrip={refreshActiveTrip}
            onItemsClosetChanged={applyItemsClosetChange}
            apiKey={apiKey}
            isFav={isFav}
            toggleFav={toggleFav}
            onGoToStyleMe={() => setView("style")}
            focusDay={plannerFocusDay}
            onFocusDayConsumed={() => setPlannerFocusDay(null)}
            focusTrip={plannerFocusTrip}
            onFocusTripConsumed={() => setPlannerFocusTrip(null)}
            onTripOpenChange={setPlannerTripOpen}
            closeTripRef={closePlannerTripRef}
            onEditItem={(item) => { setEditItem(item); setEditReturnView(viewRef.current); setView("edit"); }}
            onEditPlan={(iso, plan) => {
              setEditingPlan({ iso, plan });
              setBuilderReturnView(viewRef.current);
              setManualBuilderOpen(true);
              setView("style");
            }}
            onBuildDay={(iso, existingIds, tripOutfitIdx = null, newOutfitLabel = null, poolIds = null, lookOccasions = null) => {
              // tripOutfitIdx is set when Build is opened from a specific
              // outfit on a trip-detail day. We carry it through editingPlan
              // so the save path can update outfits[idx] in the JSONB array
              // instead of overwriting the legacy `items` column (which the
              // trip view doesn't read from when outfits[] is present).
              // newOutfitLabel rides along when the calendar appends a fresh
              // look ("Day"/"Evening") so the save path can stamp it.
              // poolIds rides along from the trip detail view and IS the
              // builder's pool for that day (tripPools.js): destination ∪
              // suitcase ∪ the look's own pieces, or home on a first/last
              // Travel Day. Not widened by the active closet — see builderPool.
              // lookOccasions: the edited look's own occasion tags, so the
              // builder opens on them rather than the day's.
              setEditingPlan({ iso, plan: { date: iso, items: existingIds }, tripOutfitIdx, newOutfitLabel, poolIds, lookOccasions });
              setBuilderReturnView(viewRef.current);
              setManualBuilderOpen(true);
              setView("style");
            }}
          />
        </div>
      )}

      {/* ── SAVED (All / History / Inspo) ── */}
      {view === "favorites" && (
        <SavedView
          wardrobe={wardrobe}
          available={available}
          setsMeta={setsMeta}
          apiKey={apiKey}
          inspirations={inspirations}
          setInspirations={setInspirations}
          toggleFav={toggleFav}
          isFav={isFav}
          focusLookId={savedFocusLook}
          onFocusLookConsumed={() => setSavedFocusLook(null)}
          onEditItem={(item) => { setEditItem(item); setEditReturnView(viewRef.current); setView("edit"); }}
          onDeleteLog={async (id) => { await sb.deleteOutfitLog(id); }}
          onUnlog={async (log) => {
            // F6 — decrement wear counts when unlogging. Callers pass the
            // full log object so we don't have to refetch the entire table
            // to find garment_ids / date_worn for a single row.
            const ids = log?.garment_ids || [];
            const dateWorn = log?.date_worn;
            await sb.updateOutfitLog(log.id, { date_worn: null });
            // Clear the matching planner pin (if it was created by the
            // wear-log auto-pin and hasn't been overwritten manually). The
            // wear counts follow the record.
            if (dateWorn) await unpinWornFromDate({ date: dateWorn, itemIds: ids }).catch(() => {});
            refreshWearData();
          }}
          onLogAsWorn={async (log, date) => {
            await sb.updateOutfitLog(log.id, { date_worn: date });
            const ids = log?.garment_ids || [];
            // Pin this look to the planner on the date worn so the calendar
            // reflects what she actually wore (user request: "items I mark
            // as worn, put them on the calendar on the date that I wore them").
            await pinWornToDate({ date, itemIds: ids, occasion: log?.occasion }).catch(() => {});
            refreshWearData();
            flashSync("synced");
          }}
          onWearAgain={async (log) => {
            const today = nyToday();
            const newLog = {
              garment_ids: log.garment_ids,
              date_worn: today,
              occasion: log.occasion,
              notes: null,
              collage_url: log.collage_url,
              // A re-wear keeps the original's provenance.
              source: log.source || null,
            };
            await sb.saveOutfitLog(newLog);
            const ids = log.garment_ids || [];
            // Mirror the wear onto the planner calendar.
            await pinWornToDate({ date: today, itemIds: ids, occasion: log.occasion }).catch(() => {});
            refreshWearData();
            flashSync("synced");
          }}
          onSaveLook={async (log) => {
            // Update path — SilhouetteBuilder set editing_log_id when the
            // user opened an existing saved look via the Edit affordance.
            if (log.editing_log_id) {
              const { editing_log_id, ...patch } = log;
              const result = await sb.updateOutfitLog(editing_log_id, patch);
              return Array.isArray(result) ? result[0] : result;
            }
            const result = await sb.saveOutfitLog(log);
            // A save with a worn date pins the planner; the counts follow the record.
            if (log.date_worn) {
              pinWornToDate({ date: log.date_worn, itemIds: log.garment_ids || [], occasion: log.occasion }).then(() => refreshWearData()).catch(() => {});
            }
            return Array.isArray(result) ? result[0] : result;
          }}
          onFavoriteLook={async (savedLog) => {
            const result = await sb.addFavorite("outfit", savedLog.id);
            setFavorites(prev => [...(Array.isArray(result) ? result : [result]), ...prev]);
          }}
          onSchedule={async (plan) => {
            // Always reconcile against the existing row so scheduling a saved
            // look onto an already-planned day appends an outfit rather than
            // clobbering the existing one.
            try {
              const rows = await fetchPlansBetween(plan.date, plan.date);
              const existing = (Array.isArray(rows) && rows[0]) || null;
              const current = outfitsOf(existing);
              const lookTags = tagsFor(plan, "occasions", "occasion");
              const newOutfit = { id: newOutfitId(), label: "", occasion: lookTags[0] || null, occasions: lookTags, items: plan.items || [] };
              const outfits = current.length === 0 ? [newOutfit] : [...current, newOutfit];
              const merged = planRowOver(existing, {
                date: plan.date, outfits,
                source: plan.source || "saved",
                notes: plan.notes ?? null,
                weather: plan.weather ?? null,
                // The look carries its own occasions (above).
                weathers: plan.weathers,
                // Persist the builder's canvas arrangement when this look becomes
                // the day's primary outfit (#0 is the only slot whose layout
                // round-trips at the row) — this handler used to keep only the
                // EXISTING row's layout, so scheduling a manual build onto an
                // empty day silently dropped the arrangement and the planner
                // review fell back to the auto collage (owner report 2026-08-05).
                layoutData: current.length === 0 && plan.layout_data ? plan.layout_data : undefined,
              });
              await savePlan(merged);
            } catch {
              throw new Error("Couldn't reach your planner, so the day wasn't saved. Try again.");
            }
          }}
          onBuildSimilar={buildSimilarLook}
        />
      )}

      {/* ── INSIGHTS ── */}
      {view === "insights" && (
        <StyleInsightsView items={availableWithWear} wardrobe={wardrobe} plans={wearData.plans} logs={wearData.logs} apiKey={apiKey} onBack={() => setView("home")}/>
      )}

      {/* ── SHOPPING ── */}
      {view === "shop" && (
        <ShoppingView items={available} wardrobe={wardrobeWithWear} logs={wornRecord} apiKey={apiKey} onBack={() => setView("home")}
          pendingWish={pendingWish} onPendingWishConsumed={() => setPendingWish(null)}
          onAddWishToCloset={(w) => {
            setAddSeed({ wishId: w.id, name: w.text, brand: w.brand, price: w.price, category: w.category, image: w.image });
            setView("add");
          }}/>
      )}

      {/* ── SETTINGS ── */}
      {view === "settings" && (
        <SettingsView
          apiKey={apiKey}
          rmbgKey={rmbgKey}
          items={items}
          onUpdateItem={updateItem}
          onSave={(k, rk, opts = {}) => {
            saveApiKey(k);  setApiKey(k);
            saveRmbgKey(rk); setRmbgKey(rk);
            // Auto-save (silent) doesn't navigate; only the explicit
            // Save Settings button bounces back home.
            if (!opts.silent) setView("home");
          }}
          onAddItems={addItems}
          onForceSync={forceSyncAll}
          onBack={() => setView("home")}/>
      )}

      {/* ── STYLE PROFILE — her stylist's file. Opened from Home's tools
             section (owner, 2026-09-17: anything that isn't a true setting
             lives on Home). ── */}
      {view === "profile" && (
        <StyleProfileView
          items={available}
          wardrobe={wardrobe}
          apiKey={apiKey}
          styleFingerprint={styleFingerprint}
          setStyleFingerprint={setStyleFingerprint}
          lovedLooks={lovedLooks}
          logCount={wearData.logs ? lookHistory(wearData.plans || [], wearData.logs).length : null}
          wornRecord={wearData.logs ? wornRecord : null}
          onBack={() => setView("home")}
          onEditItem={(item) => { setEditItem(item); setEditReturnView("profile"); setView("edit"); }}
          onNavigate={setView}
          onLineWritten={(id, line) => setItems(prev => prev.map(it => it.id === id ? { ...it, stylist_line: line } : it))}
        />
      )}

      {/* ── Brand Atlas — lesser-known brand discovery (cached; scouting only
             on explicit tap inside the view) ── */}
      {view === "bring" && (
        <BringNextView
          map={bringNextMap}
          closets={closets}
          wardrobe={wardrobe}
          defaultClosetId={DEFAULT_CLOSET_ID}
          onStar={updateStars}
          onBack={() => setView("home")}/>
      )}

      {view === "discovery" && (
        <BrandDiscoveryView
          items={available}
          apiKey={apiKey}
          discovery={brandDiscovery}
          setDiscovery={setBrandDiscovery}
          onBack={() => setView("home")}
        />
      )}

      {view === "visionpilot" && (
        <VisionPilotView
          items={wardrobe}
          apiKey={apiKey}
          onBack={() => setView("home")}
          onEnriched={(id, vd) => setItems(prev => prev.map(it => it.id === id ? { ...it, vision_data: vd } : it))}
        />
      )}
      </ErrorBoundary>
      </Suspense>
    </div>
  );
}
