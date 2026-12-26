// ── F3 — PLANNER CALENDAR VIEW ───────────────────────────────────────────────
// Mobile-first month grid. Tap a day to assign/clear a planned look. The
// Trip modal lives in this file too.

import { lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { fetchPlansBetween, fetchAllPlans, fetchOutfitLogLayouts, savePlan, deletePlan, saveTrip, fetchTripsBetween, replaceTripItems } from "./plannerApi.js";
import { DEFAULT_CLOSET_ID, closetOf } from "../closet/closets.js";
import { buildDailyOutfits, TRIP_ACTIVITIES, tripDayOccasions, isRelaxedDestinationCloset, alternativesFor, eveningForDay } from "./tripPacker.js";
import { unionTags, newOutfitId, buildPlanPayload, planRowOver, outfitsOf, outfitCoverageGaps, appendOutfit, daypartGlyph, DAYPART_DAY, DAYPART_EVENING, occasionsOfLook } from "./outfits.js";
import { nyToday, todayInTz, dayPart, friendlyDate, shortDayLabel, isoDate, addDaysIso, SEASONAL_HIGHS, CITY } from "../../lib/time.js";
import { startOfMonth, endOfMonth, addMonths, addDays, monthGridDays } from "./monthGrid.js";
import { fetchClosetForecast, fetchTripForecast, bucketFromHigh, isNotableCondition, WEATHER_HIGH } from "../../lib/weather.js";
import { geocodeDestination } from "../../lib/geocode.js";
import { tagsFor, joinTags, rowMatchesTag } from "../../lib/multitag.js";
import { analyzeTripDestination, generateTripDayLook, tempToBucket } from "../../lib/ai/tripAdvisor.js";
import { OCCASIONS, WEATHER_SHORTS, PACKING_ORDER, categoryRank } from "../../constants/taxonomy.js";
import { NO_FILTERS, hasActiveFilters, planMatchesFilters, matchingDays, matchingDaysBetween } from "./planFilters.js";
import EditorialCollage from "../../components/EditorialCollage.jsx";
import TrimmedImage from "../../components/TrimmedImage.jsx";
import RouteFallback from "../../components/RouteFallback.jsx";
import { sb } from "../../lib/supabase.js";
import MustIncludePicker from "./MustIncludePicker.jsx";
import { earlierThisWeekIds, withoutWeekRepeats } from "./weekRepeats.js";
import { bringNextKey, starredFor, loadBringNext } from "./bringNext.js";
import { wearWriteCount } from "../../lib/supabase.js";
import { displacedLogRows } from "./displaced.js";
import { RUN_KEYS, startRun, useRun } from "../../lib/backgroundRun.js";
import { PALETTE_STRONG } from "../../constants/palette.js";
import { resolveItemIds, pieceCaption } from "../../utils/item-helpers.js";
import { restoreScroll } from "../../utils/restoreScroll.js";
import { poolIncluding } from "../closet/useVisibleWardrobe.js";
import { logAiError } from "../../lib/ai/logError.js";
import { homeClosetFor, poolForTripDay, destinationClosetFor, pinPoolFor } from "./tripPools.js";

// The trip screen is a second tap from the month grid, and it is half the
// planner's bytes (TripDetailView + its packing tabs). It loads when a trip
// opens, so the calendar she asked for paints first (2026-10-04).
const TripDetailView = lazy(() => import("./TripDetailView.jsx"));
import Thumb from "../../components/Thumb.jsx";
import { HeartIcon } from "../../ui/icons.jsx";
import { toggleWornHeart, wornLookHearted } from "./wornHeart.js";

const WEEK_HEADER = ["S","M","T","W","T","F","S"];
// Accent stays a literal hex (matches --color-accent-strong): this view builds
// alpha variants by string concatenation (`${PALETTE.accent}12`), which a
// var() reference can't do.
const PALETTE = PALETTE_STRONG;

// A square is the date and, under it, the day's look at the builder's 3:4 —
// her saved arrangement when the row carries one, the portrait recipe when it
// doesn't (owner, 2026-10-04: "that shows the outfit as an outfit rather than
// individual items"). The grid's rows take the tallest cell, so an empty day
// keeps the same box and the month stays a grid.
const cellStyle = {
  position: "relative",
  border: `1px solid ${PALETTE.line}`,
  borderRadius: 6,
  display: "flex",
  flexDirection: "column",
  padding: 3,
  fontSize: 12,
  color: PALETTE.soft,
  background: "#fff",
  cursor: "pointer",
  overflow: "hidden",
};

const btnPrimary = {
  background: PALETTE.ink,
  color: PALETTE.bg,
  border: "none",
  borderRadius: 6,
  padding: "10px 18px",
  fontSize: 12,
  letterSpacing: "0.1em",
  cursor: "pointer",
  fontWeight: 500,
};

const btnSecondary = {
  background: "transparent",
  color: PALETTE.soft,
  border: `1px solid ${PALETTE.line}`,
  borderRadius: 6,
  padding: "10px 18px",
  fontSize: 12,
  cursor: "pointer",
};

/**
 * @param {Object} props
 * @param {Object[]} props.items
 * @param {() => void} props.onGoToStyleMe
 */
// Remember the month the user was viewing so returning to the planner — after
// opening a day, Style Me, editing an item, etc. all remount CalendarView —
// restores that month instead of snapping back to the current one. Session-
// scoped (a full page reload sensibly starts back at today).
let lastAnchorTime = null;

// The occasion / weather she is browsing by, and every planned day the
// planner has loaded, kept across the remounts a day → builder → back
// round-trip causes. A visit loads what the grid SHOWS — the month and the
// spill-over days of its neighbours in the 42-cell grid — and keeps it; a
// month she has not opened is not fetched until she opens it, or until ‹ ›
// in the day view walks into it (owner, 2026-10-04: "I don't need the whole
// history to load until I select that month … when I hit the next button,
// I'd like it to go into the next month without having to close it out").
// The month BEFORE the visible one is warmed quietly once the visible month
// has landed (owner, 2026-10-04: "just the month I'm on and, if it doesn't
// cost too much, the month prior so I can toggle in the early weeks of the
// month" — the first week of October against the last week of September).
// The one time the whole history lands is a filter: "every Work look" is a
// question about every month. A write updates the store in place; focus
// re-pulls the visible range, so cross-device edits still show up.
let lastFilters = NO_FILTERS;
let planStore = null; // { byIso, trips, monthsLoaded: Set<"YYYY-MM">, allAt, writes }
const PLAN_STORE_TTL_MS = 10 * 60 * 1000;
const monthKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;

// Same idea for the OPEN TRIP, and for one thing lastAnchorTime doesn't need:
// where you were scrolled inside it.
//
// ⊞ Build routes through App's `view` state (setView("style")), which unmounts
// the whole planner — so `activeTrip` was lost and closing the builder dropped
// you on the month grid at scroll 0, several taps from the outfit you were
// editing. Since the builder is the only place to remove individual pieces
// from a trip look, "remove a piece" read as "the app threw me back to the
// top". These two module-level values survive the remount and put you back.
//
// Session-scoped like lastAnchorTime, and cleared by an explicit
// "← Back to Calendar" — leaving the trip on purpose should not be undone the
// next time the planner mounts.
let lastTripId = null;
let lastTripScrollY = 0;
// Set ONLY by ⊞ Build from inside a trip — the one round-trip the memo is for.
// Owner, 2026-11-02: "I clicked into my Vegas trip from the calendar. When I
// click back it takes me to the homepage. I can't get back to the planner."
// The memo used to reopen the trip on EVERY planner mount, so after the
// header's ← Back went Home, Planner dropped her straight back in the trip.
let resumeTripOnMount = false;

// `wardrobe` (the FULL wardrobe) + `closets` feed trip planning across both
// closets; `onRefreshActiveTrip` re-syncs App's trip-mode pool — wave 2's
// activation / suitcase-close flows call it after flipping trip status.
// `onItemsClosetChanged` patches App's local items after the trip-complete
// flow reassigns left-behind pieces to the destination closet (B5).
export default function CalendarView({ available, wardrobe: wardrobeProp, closets, activeCloset, onRefreshActiveTrip, onItemsClosetChanged, apiKey, isFav, toggleFav, onGoToStyleMe, onEditItem, onEditPlan, onBuildDay, focusDay, onFocusDayConsumed, focusTrip, onFocusTripConsumed, onTripOpenChange, closeTripRef }) {
  // `focusDay` (iso) opens the planner ON that day — the way in from a
  // garment's "In Your Looks" row. It wins over the remembered month and the
  // remembered trip, is consumed once on mount (so a later plain open of the
  // Planner starts clean), and the day modal waits for that month's plans to
  // land so it never opens on an empty day that is about to fill in.
  const pendingFocusRef = useRef(focusDay || null);
  const [anchor, setAnchor] = useState(() => focusDay
    ? startOfMonth(new Date(focusDay + "T12:00:00"))
    : (lastAnchorTime != null ? new Date(lastAnchorTime) : startOfMonth(new Date())));
  useEffect(() => {
    if (!focusDay) return;
    lastTripId = null;
    onFocusDayConsumed?.();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { lastAnchorTime = anchor.getTime(); }, [anchor]);
  const [plans, setPlans] = useState(() => planStore?.byIso || {});     // { iso: plan } — every loaded month
  const [trips, setTrips] = useState(() => planStore?.trips || []);     // every loaded trip
  const monthsLoadedRef = useRef(planStore?.monthsLoaded || new Set());
  const allLoadedAtRef = useRef(planStore?.allAt || 0);
  // Read before the effect below stamps the store with today's count.
  const storeWritesRef = useRef(planStore?.writes);
  useEffect(() => {
    planStore = { byIso: plans, trips, monthsLoaded: monthsLoadedRef.current, allAt: allLoadedAtRef.current, writes: wearWriteCount() };
  }, [plans, trips]);
  const [filters, setFilters] = useState(() => lastFilters);
  useEffect(() => { lastFilters = filters; }, [filters]);
  // The saved arrangement behind a plan that points at a saved look rather
  // than carrying its own layout — fetched slim (id + layout) for just those
  // ids, so every square can draw the look as she built it.
  const [logLayouts, setLogLayouts] = useState({});
  const layoutFor = (plan) => plan?.layout_data || (plan?.outfit_log_id && logLayouts[plan.outfit_log_id]) || null;
  useEffect(() => {
    const need = Object.values(plans)
      .filter(p => p && !p.layout_data && p.outfit_log_id && !(p.outfit_log_id in logLayouts))
      .map(p => p.outfit_log_id);
    if (need.length === 0) return;
    let cancelled = false;
    fetchOutfitLogLayouts(need).then(rows => {
      if (cancelled) return;
      setLogLayouts(prev => {
        const next = { ...prev };
        for (const id of need) next[id] = null; // asked once, even when the log is gone
        for (const r of rows || []) next[r.id] = r.layout_data || null;
        return next;
      });
    }).catch(() => {});
    return () => { cancelled = true; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plans]);
  const [activeDay, setActiveDay] = useState(null); // iso string
  // Her saved looks, for the day modal's "pick a saved look" tab. Fetched the
  // first time a day opens, not at mount: the month grid needs plans and
  // trips, and the 150-row logs request was riding the same first paint
  // (2026-10-04, "the planner runs extremely slow"). `null` = not asked yet;
  // the modal reads [] until then. A plan that points at a saved look's
  // LAYOUT reads it through `logLayouts` below, slim, so the squares never
  // wait on this.
  const [outfitLogs, setOutfitLogs] = useState(null);
  useEffect(() => {
    if (!activeDay || outfitLogs !== null) return;
    let cancelled = false;
    sb.fetchOutfitLogs().then(rows => { if (!cancelled) setOutfitLogs(rows || []); }).catch(() => { if (!cancelled) setOutfitLogs([]); });
    return () => { cancelled = true; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeDay]);
  const [showTrip, setShowTrip] = useState(false);
  // Saved plans and outfit logs name their pieces by id, and those ids don't
  // belong to the active closet — a look pinned to a day can hold a piece that
  // lives in another room, and every trip day does by construction. So DISPLAY
  // resolves against the full wardrobe; only pickers stay scoped to `items`.
  // App always passes `wardrobe`; the fallback only protects a caller that
  // predates the prop (or a test), and it degrades to the scoped pool rather
  // than to nothing.
  const wardrobe = (Array.isArray(wardrobeProp) && wardrobeProp.length) ? wardrobeProp : available;

  const [activeTrip, setActiveTripRaw] = useState(null); // trip object → show TripDetailView
  // Open/close the trip through here so the module-level memo above always
  // matches what's on screen.
  const setActiveTrip = (t) => {
    lastTripId = t?.id || null;
    if (!t) lastTripScrollY = 0;
    setActiveTripRaw(t);
  };
  const [syncError, setSyncError] = useState("");
  // What a write did with her looks, said once (displaced.js: looks a trip
  // displaced went to Saved).
  const [dayNotice, setDayNotice] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  // Active-closet daily-high forecast for the next ~16 days, keyed by iso
  // date (falls back to NYC when the closet lacks coords). Used to (a) auto-
  // suggest a weather bucket when assigning a plan, and (b) show today's
  // temp + weather pill at the top of the planner.
  const [forecast, setForecast] = useState(null);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { fetchClosetForecast(activeCloset).then(setForecast); }, [activeCloset?.id]);

  // Merge one grid's rows into the store: the range's old entries go, the
  // fresh ones land, everything outside the range stays.
  const mergeRange = (monthStart, startIso, endIso, rows, tripRows) => {
    setPlans(prev => {
      const next = {};
      for (const iso of Object.keys(prev)) if (iso < startIso || iso > endIso) next[iso] = prev[iso];
      for (const r of rows || []) next[r.date] = r;
      return next;
    });
    if (tripRows) {
      setTrips(prev => {
        const overlaps = (t) => t.start_date <= endIso && t.end_date >= startIso;
        const kept = prev.filter(t => !overlaps(t));
        return [...kept, ...tripRows].sort((a, b) => (a.start_date < b.start_date ? -1 : 1));
      });
    }
    monthsLoadedRef.current.add(monthKey(monthStart));
  };

  // One month's GRID, from the cloud — the month plus the neighbouring days
  // the 42-cell grid shows, so a September page draws its three August days
  // and two October days as looks, not blanks. `quiet` keeps the spinner off
  // when the range is already painted from the store and this is a
  // background re-pull; `soft` keeps the error line off too, for a warm-up
  // of a month she is not looking at (the visible month's own pull reports).
  // Resolves to the rows it merged (the ‹ › probe reads them before the
  // store has re-rendered); null on failure.
  // One request per range at a time: returning to the app fires both
  // `focus` and `visibilitychange`, and her logs showed the same plans +
  // trips pair three times at once on every resume (speed audit, 2026-11-22).
  const monthInflightRef = useRef(new Map());
  const loadMonth = async (monthStart, { quiet = false, soft = false } = {}) => {
    const grid = monthGridDays(monthStart);
    const startIso = isoDate(grid[0]);
    const endIso = isoDate(grid[grid.length - 1]);
    const rangeKey = `${startIso}|${endIso}`;
    const pending = monthInflightRef.current.get(rangeKey);
    if (pending) return pending;
    const run = loadMonthRange(monthStart, startIso, endIso, { quiet, soft });
    monthInflightRef.current.set(rangeKey, run);
    run.finally(() => monthInflightRef.current.delete(rangeKey));
    return run;
  };
  const loadMonthRange = async (monthStart, startIso, endIso, { quiet, soft }) => {
    if (!quiet) setRefreshing(true);
    try {
      const [rows, tripRows] = await Promise.all([
        fetchPlansBetween(startIso, endIso),
        fetchTripsBetween(startIso, endIso).catch(() => null),
      ]);
      mergeRange(monthStart, startIso, endIso, rows, tripRows);
      if (!soft) setSyncError("");
      return rows || [];
    } catch (e) {
      if (!soft) setSyncError("Couldn't pull the latest plans from the cloud — tap Refresh to retry.");
      return null;
    } finally {
      if (!quiet) setRefreshing(false);
    }
  };

  // The month before the visible one, warmed after the visible month has
  // landed so it never competes with the paint: the flip back she makes in
  // the first week of a month ("do this week's work outfits mirror the last
  // week of September?") is then instant, and ‹ in the day view walks back
  // without a fetch. One grid request (~35 rows), once per session per
  // month; skipped while a filter holds the whole history. Not the next
  // month: its first week already draws in this grid's spill-over row, and
  // › fetches the rest on the way (`stepBeyond`).
  const warmPriorMonth = (monthStart) => {
    if (Date.now() - allLoadedAtRef.current < PLAN_STORE_TTL_MS) return;
    const prev = new Date(monthStart.getFullYear(), monthStart.getMonth() - 1, 1);
    if (monthsLoadedRef.current.has(monthKey(prev))) return;
    loadMonth(prev, { quiet: true, soft: true });
  };

  // The whole history, once per TTL — only while a filter is on, because a
  // filter is a question about every month ("every Work look"). Trips come
  // as one wide range for the same reason. `historyAt` tells the count line
  // when "in all" is the truth rather than the loaded months alone.
  const [historyAt, setHistoryAt] = useState(() => planStore?.allAt || 0);
  const loadEverything = async () => {
    if (Date.now() - allLoadedAtRef.current < PLAN_STORE_TTL_MS) return;
    allLoadedAtRef.current = Date.now(); // claimed; a failure below lets the next try retry
    try {
      const [rows, tripRows] = await Promise.all([
        fetchAllPlans(),
        fetchTripsBetween("2000-01-01", "2100-01-01").catch(() => null),
      ]);
      if (!Array.isArray(rows)) throw new Error("no rows");
      setPlans(() => {
        const next = {};
        for (const r of rows) next[r.date] = r;
        return next;
      });
      if (Array.isArray(tripRows)) setTrips(tripRows);
      for (const r of rows) monthsLoadedRef.current.add(r.date.slice(0, 7));
      setHistoryAt(allLoadedAtRef.current);
    } catch {
      allLoadedAtRef.current = 0;
    }
  };

  const refreshPlans = async () => {
    await loadMonth(anchor);
    // The day she came for opens once the month has settled — after the
    // plans land, or after the fetch fails (the modal then shows the empty
    // day and the sync error says why), never on a day about to fill in.
    if (pendingFocusRef.current) {
      setActiveDay(pendingFocusRef.current);
      pendingFocusRef.current = null;
    }
  };

  // The visible month: painted from the store at once when it is there, and
  // fetched (with the spinner) when it is not; the month before it warmed
  // once that has landed. The tab regaining focus re-pulls the visible
  // range so cross-device edits show up without a manual reload.
  const mountedRef = useRef(false);
  useEffect(() => {
    const known = monthsLoadedRef.current.has(monthKey(anchor));
    const mounting = !mountedRef.current;
    mountedRef.current = true;
    if (mounting) {
      // Something was written to the planner while it was closed (a look
      // scheduled from Saved or the builder): every month is fetched again
      // when she opens it, painted from the store until it lands.
      if (storeWritesRef.current !== undefined && storeWritesRef.current !== wearWriteCount()) {
        monthsLoadedRef.current = new Set();
        allLoadedAtRef.current = 0;
      }
      // A mount re-pulls the visible month even when the store has it — a
      // look scheduled from the builder lands through App, not through here —
      // quietly when the month is already painted.
      (known ? loadMonth(anchor, { quiet: true }) : refreshPlans()).then(() => warmPriorMonth(anchor));
      if (known && pendingFocusRef.current) { setActiveDay(pendingFocusRef.current); pendingFocusRef.current = null; }
    } else if (!known) {
      refreshPlans().then(() => warmPriorMonth(anchor));
    } else {
      warmPriorMonth(anchor);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [anchor]);
  // A filter asks about every month: the whole history lands once it is on.
  useEffect(() => {
    if (hasActiveFilters(filters)) loadEverything();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters]);
  useEffect(() => {
    // Only refresh when the tab becomes visible / focused — don't fire on
    // the visibilitychange that signals the tab going *hidden* (previously
    // we re-fetched in both directions, doubling the request count).
    const onVisible = () => {
      if (document.visibilityState === "visible") loadMonth(anchor, { quiet: true });
    };
    window.addEventListener("focus", onVisible);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.removeEventListener("focus", onVisible);
      document.removeEventListener("visibilitychange", onVisible);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [anchor]);

  // Re-open the trip the user was in when the planner was last unmounted (the
  // ⊞ Build round-trip). Runs once per trips fetch and only while nothing is
  // open, so it can never fight a deliberate navigation.
  useEffect(() => {
    if (activeTrip || !lastTripId || !resumeTripOnMount) return;
    const again = trips.find(t => t.id === lastTripId);
    if (again) { resumeTripOnMount = false; setActiveTripRaw(again); }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trips]);
  // `focusTrip` (a trips row) opens the planner ON that trip — Home's "your
  // trip started" card. Opened once on mount and consumed, so a later plain
  // open of the Planner starts clean.
  useEffect(() => {
    if (!focusTrip?.id) return;
    resumeTripOnMount = false;
    setActiveTrip(focusTrip);
    onFocusTripConsumed?.();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Any other way out of the planner (Home, another tab) forgets the trip.
  useEffect(() => () => { if (!resumeTripOnMount) { lastTripId = null; lastTripScrollY = 0; } }, []);

  // App's header Back closes an open trip (back to the calendar) instead of
  // leaving the planner; it reads whether one is open, and calls this.
  const closeTrip = () => {
    setActiveTrip(null);
    monthsLoadedRef.current = new Set(); // the trip may have changed days in any month
    refreshPlans();
  };
  useEffect(() => { onTripOpenChange?.(!!activeTrip); }, [activeTrip, onTripOpenChange]);
  useEffect(() => () => onTripOpenChange?.(false), [onTripOpenChange]);
  if (closeTripRef) closeTripRef.current = closeTrip;

  // Remember where she was inside the trip, recorded as the trip view is torn
  // down. This MUST be a layout effect: a passive (useEffect) cleanup runs
  // after paint, by which point the browser has already clamped the offset to 0
  // against the much shorter page that replaced the trip — so it recorded 0
  // every time. A layout cleanup runs synchronously inside the commit, while
  // the document is still full height.
  useLayoutEffect(() => {
    if (!activeTrip) return;
    // Only for the ⊞ Build round-trip: a trip left any other way opens at its top next time.
    return () => { if (resumeTripOnMount) lastTripScrollY = window.scrollY; };
  }, [activeTrip]);

  // …and put her back there. The converge/cancel logic lives in
  // utils/restoreScroll.js — shared with the closet grid, which had the same
  // "snaps back to the top" failure for the same two reasons (the page is
  // still short on the first frame; scroll anchoring looks like a gesture).
  useEffect(() => {
    if (!activeTrip || !lastTripScrollY) return;
    return restoreScroll(lastTripScrollY);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTrip?.id]);

  const days = useMemo(() => monthGridDays(anchor), [anchor]);
  const monthLabel = anchor.toLocaleDateString(undefined, { month: "long", year: "numeric" });
  const monthStartIso = isoDate(startOfMonth(anchor));
  const monthEndIso = isoDate(endOfMonth(anchor));
  const monthTrips = useMemo(
    () => trips.filter(t => t.start_date <= monthEndIso && t.end_date >= monthStartIso),
    [trips, monthStartIso, monthEndIso],
  );
  const filtering = hasActiveFilters(filters);
  const allMatches = useMemo(() => matchingDays(plans, filters), [plans, filters]);
  const monthMatches = useMemo(() => matchingDaysBetween(plans, filters, monthStartIso, monthEndIso), [plans, filters, monthStartIso, monthEndIso]);

  // Open a day and bring the grid to its month.
  const goTo = (iso) => {
    setActiveDay(iso);
    const m = startOfMonth(new Date(iso + "T12:00:00"));
    if (m.getTime() !== anchor.getTime()) setAnchor(m);
  };
  // ‹ › past what is loaded: pull the next month's grid (and the one after,
  // up to three) and step into the first planned day there, so a walk
  // through September runs on into October without closing the day view.
  // A probe that finds nothing marks that day's arrow so it greys out.
  const noMoreRef = useRef(new Set());
  const [, bumpEdges] = useState(0);
  const stepBeyond = async (dir) => {
    const from = activeDay;
    const base = startOfMonth(new Date(from + "T12:00:00"));
    const pool = { ...plans };
    for (let k = 1; k <= 3; k++) {
      const m = new Date(base.getFullYear(), base.getMonth() + dir * k, 1);
      if (!monthsLoadedRef.current.has(monthKey(m))) {
        const rows = await loadMonth(m, { quiet: true });
        if (!rows) break;
        for (const r of rows) pool[r.date] = r;
      }
      const matches = matchingDays(pool, filters);
      const hit = dir > 0 ? matches.find(d => d > from) : [...matches].reverse().find(d => d < from);
      if (hit) { goTo(hit); return; }
    }
    noMoreRef.current.add(`${from}:${dir}`);
    bumpEdges(n => n + 1);
  };

  // Swipe the grid to flip the month — the gesture a phone expects of a
  // calendar. Mostly-horizontal and long enough to be deliberate.
  const swipeRef = useRef(null);
  const onSwipeStart = (e) => { const t = e.touches?.[0]; swipeRef.current = t ? { x: t.clientX, y: t.clientY } : null; };
  const onSwipeEnd = (e) => {
    const start = swipeRef.current; swipeRef.current = null;
    const t = e.changedTouches?.[0];
    if (!start || !t) return;
    const dx = t.clientX - start.x, dy = t.clientY - start.y;
    if (Math.abs(dx) >= 48 && Math.abs(dx) > Math.abs(dy) * 1.5) setAnchor(a => addMonths(a, dx < 0 ? 1 : -1));
  };

  // The day's row as it is in the cloud. Always read, never the store: the
  // whole row is about to be written, and a look added from Saved, the
  // builder or another device since the month loaded would be erased. Throws
  // when it can't be read, so nothing is written over an unknown day.
  async function existingPlanFor(iso) {
    return (await fetchPlansBetween(iso, iso))?.[0] || null;
  }

  async function handleAssignSaved(iso, log, overrides = {}) {
    const logOcc = tagsFor(log, "occasions", "occasion");
    const logWx  = tagsFor(log, "weathers",  "weather");
    const planOccasion = overrides.occasion || logOcc[0] || null;
    const pickedWx = overrides.weather || logWx[0] || null;
    try {
      // Reconcile against whatever the day already holds — savePlan upserts
      // the whole row, so writing a fresh single-outfit payload here used to
      // clobber a multi-outfit day (trip daytime + dinner). Append instead,
      // preserving the row's source / activity / day_label, same as the
      // saved-look onSchedule path in App.jsx.
      const existing = await existingPlanFor(iso);
      const current = outfitsOf(existing);
      const outfits = appendOutfit(current, {
        id: newOutfitId(),
        // Daypart chosen in the DayModal ("Day" / "Evening") when the day
        // already holds a look — appendOutfit back-labels the first look "Day"
        // when an Evening one joins it.
        label: overrides.label || "",
        occasion: planOccasion,
        // The saved look's own tags travel with it — the day's list is
        // derived from its looks (outfits.js dayOccasions).
        occasions: overrides.occasion ? [overrides.occasion] : logOcc,
        items: log.garment_ids || [],
      });
      const merged = planRowOver(existing, {
        date: iso,
        outfits,
        source: "saved",
        weather: pickedWx,
        weathers:  unionTags(existing?.weathers,  overrides.weather  ? [overrides.weather]  : logWx),
        // Only link the saved look's layout when it becomes the day's primary
        // outfit — the linked-log layout only round-trips for outfit #0.
        outfitLogId: current.length === 0 ? log.id : undefined,
      });
      const saved = await savePlan(merged);
      setPlans(p => ({ ...p, [iso]: { ...merged, id: saved[0]?.id ?? existing?.id } }));
      setSyncError("");
    } catch (e) {
      setSyncError(`Couldn't save that look to ${iso}. Nothing on the day changed. Try again.`);
    }
    setActiveDay(null);
  }

  // Inline AI generation for a calendar day. Lets the user pin a fresh
  // look straight from the DayModal instead of bouncing through Style Me +
  // Save + come-back-to-pin. Uses the same generateTripDayLook the trip
  // detail view does, with destination null (NYC default).
  async function handleGenerateForDay(iso, occasion, label = "") {
    if (!apiKey) throw new Error("Add your Anthropic API key in Settings first.");
    const wxBucket = forecast?.[iso]?.bucket || "";
    // Not the garments she wears earlier this week (weekRepeats.js; the
    // grid's 42 cells always hold the whole week). Later days don't count.
    const pool = withoutWeekRepeats(available, earlierThisWeekIds(plans, iso));
    const look = await generateTripDayLook(pool, occasion, wxBucket, null, apiKey, { wardrobe });
    if (!look) throw new Error("Couldn't generate a look — try again.");
    // Same reconcile-and-append as handleAssignSaved — never overwrite a
    // multi-outfit day with a fresh single-outfit row.
    const existing = await existingPlanFor(iso);
    const current = outfitsOf(existing);
    const outfits = appendOutfit(current, {
      id: newOutfitId(),
      label,
      occasion,
      items: look.items || [],
    });
    const merged = planRowOver(existing, {
      date: iso,
      outfits,
      source: "generated",
      weather: wxBucket || null,
      weathers:  unionTags(existing?.weathers, existing?.weather ?? wxBucket),
    });
    const saved = await savePlan(merged);
    setPlans(p => ({ ...p, [iso]: { ...merged, id: saved[0]?.id ?? existing?.id } }));
    setSyncError("");
    setActiveDay(null);
  }

  async function handleClear(iso) {
    try {
      await deletePlan(iso);
      setPlans(p => { const n = { ...p }; delete n[iso]; return n; });
      setSyncError("");
    } catch (e) {
      setSyncError(`Couldn't clear the ${iso} plan — try again.`);
    }
    setActiveDay(null);
  }

  // Remove ONE look from a multi-look day, keeping the rest. Removing the last
  // look falls through to handleClear (delete the whole row). The modal stays
  // open so the remaining look(s) are visible right away.
  async function handleRemoveOutfit(iso, outfitId) {
    try {
      const existing = await existingPlanFor(iso);
      const current = outfitsOf(existing);
      const removedIdx = current.findIndex(o => o.id === outfitId);
      const remaining = current.filter(o => o.id !== outfitId);
      if (remaining.length === 0) return handleClear(iso);
      // A lone survivor doesn't need its "Day" tag any more.
      if (remaining.length === 1 && (remaining[0].label === DAYPART_DAY || remaining[0].label === DAYPART_EVENING)) {
        remaining[0] = { ...remaining[0], label: "" };
      }
      const merged = planRowOver(existing, {
        date: iso,
        outfits: remaining,
        source: "planner",
        weathers: existing?.weathers,
        // The day's occasions derive from the remaining looks, so the
        // removed look's occasion leaves with it.
        // The linked-log layout only describes outfit #0 — drop both when the
        // primary look is the one being removed.
        ...(removedIdx === 0 ? { layoutData: null, outfitLogId: null } : {}),
      });
      const saved = await savePlan(merged);
      setPlans(p => ({ ...p, [iso]: { ...merged, id: saved[0]?.id ?? existing?.id } }));
      setSyncError("");
    } catch (e) {
      setSyncError(`Couldn't remove that look from ${iso} — try again.`);
    }
  }

  const todayIso = nyToday();
  // The forecast map is keyed by the active closet's LOCAL dates, so the
  // "Today X°F" pill looks up the closet's today; the calendar grid itself
  // stays NY-anchored like every other date in the app.
  const forecastTodayIso = todayInTz(activeCloset?.timezone);

  // When a trip chip is tapped, render TripDetailView instead of the calendar
  if (activeTrip) {
    return (
      <Suspense fallback={<RouteFallback/>}>
        {dayNotice && <div style={{ padding: "12px 16px 0" }}><DayNotice text={dayNotice} onDismiss={() => setDayNotice("")}/></div>}
        <TripDetailView
          trip={activeTrip}
          available={available}
          wardrobe={wardrobe}
          closets={closets}
          apiKey={apiKey}
          onBack={closeTrip}
          onTripPatched={(id, patch) => {
            const apply = (t) => (t?.id === id ? { ...t, ...patch } : t);
            setTrips(prev => prev.map(apply));
            setActiveTripRaw(apply);
          }}
          onBuildDay={onBuildDay && ((...args) => { resumeTripOnMount = true; onBuildDay(...args); })}
          onRefreshActiveTrip={onRefreshActiveTrip}
          onItemsClosetChanged={onItemsClosetChanged}
        />
      </Suspense>
    );
  }

  return (
    <div style={{ padding: "16px 16px 120px" }}>
      {/* NYC location + today + forecast pill — anchors the planner to the
          user's actual locale (rather than the browser's timezone). */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14, fontSize: 11, color: PALETTE.muted, letterSpacing: "0.06em" }}>
        <span>📍 {activeCloset?.city || CITY} · {friendlyDate(todayIso)}</span>
        {forecast?.[forecastTodayIso] && (
          <span>
            Today {forecast[forecastTodayIso].high}°F · {forecast[forecastTodayIso].bucket}
            {isNotableCondition(forecast[forecastTodayIso].condition) && ` · ${forecast[forecastTodayIso].condition}`}
          </span>
        )}
      </div>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
        <button onClick={() => setAnchor(a => addMonths(a, -1))} style={iconButtonStyle} aria-label="Previous month">‹</button>
        <div style={{ fontSize: 18, fontFamily: "serif", color: PALETTE.ink, letterSpacing: "0.02em" }}>{monthLabel}</div>
        <button onClick={() => setAnchor(a => addMonths(a, 1))} style={iconButtonStyle} aria-label="Next month">›</button>
      </div>
      {/* Browse by room and weather. A day outside the pick fades; ‹ › in the
          day view step through the days inside it, across every month. */}
      <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 10 }}>
        <label style={{ flex: 1, minWidth: 0, display: "flex" }}>
          <select value={filters.occasion} onChange={e => setFilters(f => ({ ...f, occasion: e.target.value }))} aria-label="Filter by occasion"
            style={{ ...filterSelectStyle, color: filters.occasion ? PALETTE.ink : PALETTE.muted, borderColor: filters.occasion ? PALETTE.ink : PALETTE.line }}>
            <option value="">Any occasion</option>
            {OCCASIONS.map(o => <option key={o} value={o}>{o}</option>)}
          </select>
        </label>
        <label style={{ flex: 1, minWidth: 0, display: "flex" }}>
          <select value={filters.weather} onChange={e => setFilters(f => ({ ...f, weather: e.target.value }))} aria-label="Filter by weather"
            style={{ ...filterSelectStyle, color: filters.weather ? PALETTE.ink : PALETTE.muted, borderColor: filters.weather ? PALETTE.ink : PALETTE.line }}>
            <option value="">Any weather</option>
            {WEATHER_SHORTS.map(w => <option key={w} value={w}>{w}</option>)}
          </select>
        </label>
        <button onClick={refreshPlans} disabled={refreshing} aria-label="Refresh plans"
          style={{ background: "none", border: "none", fontSize: 11, color: PALETTE.muted, cursor: refreshing ? "default" : "pointer", letterSpacing: "0.06em", padding: "0 2px", flexShrink: 0 }}>
          {refreshing ? "…" : "⟳"}
        </button>
      </div>
      {filtering && (
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10, fontSize: 11, color: PALETTE.muted }}>
          <span>
            {monthMatches.length === 0 ? "No" : monthMatches.length} {[filters.occasion, filters.weather].filter(Boolean).join(" · ")} look{monthMatches.length === 1 ? "" : "s"} this month
            {historyAt ? (allMatches.length > monthMatches.length ? ` · ${allMatches.length} in all` : "") : " · counting the other months…"}
          </span>
          <button onClick={() => setFilters(NO_FILTERS)}
            style={{ background: "none", border: "none", fontSize: 11, color: PALETTE.ink, cursor: "pointer", textDecoration: "underline", padding: 0 }}>
            Clear
          </button>
        </div>
      )}
      {dayNotice && <DayNotice text={dayNotice} onDismiss={() => setDayNotice("")}/>}
      {syncError && (
        <div style={{ background: "#FBE9E7", border: `1px solid ${PALETTE.accent}`, color: PALETTE.accent, padding: "8px 12px", borderRadius: 6, marginBottom: 12, fontSize: 11, lineHeight: 1.5 }}>
          {syncError}
          <button onClick={refreshPlans} style={{ marginLeft: 8, background: "none", border: "none", color: PALETTE.accent, textDecoration: "underline", cursor: "pointer", fontSize: 11 }}>Refresh</button>
        </div>
      )}

      {/* Trip span bars — one chip per trip overlapping the visible month */}
      {monthTrips.length > 0 && (
        <div style={{ marginBottom: 10 }}>
          {monthTrips.map(trip => (
            <button key={trip.id} onClick={() => setActiveTrip(trip)} style={{
              display: "flex", alignItems: "center", gap: 6, width: "100%",
              padding: "5px 10px", marginBottom: 4,
              background: `${PALETTE.accent}12`,
              borderLeft: `3px solid ${PALETTE.accent}`,
              borderRight: "none", borderTop: "none", borderBottom: "none",
              borderRadius: "0 6px 6px 0",
              fontSize: 11, color: PALETTE.ink, cursor: "pointer", textAlign: "left",
            }}>
              <span style={{ fontWeight: 600 }}>
                {/* Status glyph (wave 2): ✈ active · ✓ complete · nothing for planning */}
                {trip.status === "active" ? "✈ " : trip.status === "complete" ? "✓ " : ""}
                {trip.destination || "Trip"}
              </span>
              <span style={{ color: PALETTE.muted }}>·</span>
              <span style={{ color: PALETTE.muted }}>{formatTripRange(trip.start_date, trip.end_date)}</span>
              <span style={{ marginLeft: "auto", color: PALETTE.muted, fontSize: 10 }}>View →</span>
            </button>
          ))}
        </div>
      )}

      <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 4, marginBottom: 4 }}>
        {WEEK_HEADER.map((h, i) => (
          <div key={i} style={{ textAlign: "center", fontSize: 9, letterSpacing: "0.18em", color: PALETTE.muted, padding: "4px 0" }}>{h}</div>
        ))}
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 4 }}
        onTouchStart={onSwipeStart} onTouchEnd={onSwipeEnd}>
        {days.map(d => {
          const iso = isoDate(d);
          const inMonth = d.getMonth() === anchor.getMonth();
          const plan = plans[iso];
          const outside = filtering && plan && !planMatchesFilters(plan, filters);
          const tripForDay = trips.find(t => iso >= t.start_date && iso <= t.end_date);
          const isFirstTripDay = tripForDay && (
            iso === tripForDay.start_date ||
            (iso < tripForDay.start_date === false && isoDate(startOfMonth(anchor)) === iso)
          );
          const planOutfits = outfitsOf(plan);
          // The square draws the day's first look — from `outfits`, the one
          // copy (the `items` mirror is gone, 2026-12-08).
          const planItems = resolveItemIds(wardrobe, planOutfits[0]?.items);
          const isToday = iso === todayIso;
          return (
            <button key={iso}
              onClick={() => setActiveDay(iso)}
              aria-label={`${iso}${planOutfits.length ? `, ${planOutfits.length} look${planOutfits.length === 1 ? "" : "s"}` : ""}`}
              style={{
                ...cellStyle,
                opacity: outside ? 0.22 : inMonth ? 1 : 0.35,
                borderColor: isToday ? PALETTE.ink : tripForDay ? PALETTE.accent : PALETTE.line,
                borderWidth: isToday ? 2 : 1,
                background: tripForDay ? `${PALETTE.accent}08` : "#fff",
                boxShadow: plan ? `inset 0 0 0 2px ${PALETTE.accent}20` : "none",
              }}>
              <div style={{ fontWeight: isToday ? 600 : 400, color: isToday ? PALETTE.ink : PALETTE.soft, position: "relative", zIndex: 2 }}>
                {d.getDate()}
                {isFirstTripDay && tripForDay.destination && (
                  <span style={{ display: "block", fontSize: 7, color: PALETTE.accent, fontWeight: 500, letterSpacing: "0.04em", lineHeight: 1.1, marginTop: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: "100%" }}>
                    {tripForDay.destination.split(",")[0]}
                  </span>
                )}
              </div>
              {/* Multi-look badge — the collage below only shows the primary
                  look, so surface the extras. A Day+Evening pair gets the
                  sun/moon glyphs; anything else a plain +N count. */}
              {planOutfits.length > 1 && (
                <span style={{
                  position: "absolute", top: 3, right: 3, zIndex: 2,
                  background: PALETTE.ink, color: "#fff", borderRadius: 8,
                  padding: "1px 5px", fontSize: 8, fontWeight: 600, letterSpacing: "0.04em",
                  lineHeight: 1.4,
                }}>
                  {planOutfits.length === 2 && planOutfits.some(o => o.label === DAYPART_EVENING)
                    ? "☀ ☾"
                    : `+${planOutfits.length - 1}`}
                </span>
              )}
              <div style={{ position: "relative", width: "100%", aspectRatio: "3 / 4", marginTop: 2 }}>
                {planItems.length > 0 && (
                  <EditorialCollage lookItems={planItems} layoutOverride={layoutFor(plan)} tile/>
                )}
              </div>
            </button>
          );
        })}
      </div>

      <button onClick={() => setShowTrip(true)}
        style={{ ...btnPrimary, width: "100%", marginTop: 20 }}>
        ✦ Plan a trip
      </button>

      {activeDay && (() => {
        // ‹ › step through every planned day the store holds, inside the
        // filters she picked, and across month ends; the grid follows, so
        // closing lands on the month she reached. A day outside the filter
        // (she tapped it) still steps to the nearest day inside. Past the
        // loaded range the arrow stays live and FETCHES the next month on
        // the way (stepBeyond), up to three months out; only a probe that
        // finds nothing greys it, for that day.
        const prevDay = [...allMatches].reverse().find(d => d < activeDay) || null;
        const nextDay = allMatches.find(d => d > activeDay) || null;
        const prevEdge = noMoreRef.current.has(`${activeDay}:-1`);
        const nextEdge = noMoreRef.current.has(`${activeDay}:1`);
        return (
        <DayModal
          key={activeDay}
          iso={activeDay}
          plan={plans[activeDay]}
          layout={layoutFor(plans[activeDay])}
          available={available}
          wardrobe={wardrobe}
          outfitLogs={outfitLogs}
          isFav={isFav}
          onHeartWorn={toggleFav ? async (outfit, idx) => {
            // A heart on a worn look saves it as a look and hearts it
            // (wornHeart.js). The day's saved looks load with the sheet;
            // wait for them so a look that is already saved is reused.
            const logs = outfitLogs?.length ? outfitLogs : await sb.fetchOutfitLogs();
            const p = plans[activeDay];
            const { log, created, hearted } = await toggleWornHeart({
              date: activeDay, outfit, idx, plan: p, layout: layoutFor(p), logs, isFav, toggleFav,
            });
            setOutfitLogs(prev => created ? [log, ...(prev ?? logs)] : (prev ?? logs));
            if (hearted && idx === 0 && p && !p.outfit_log_id) {
              setPlans(cur => ({ ...cur, [activeDay]: { ...cur[activeDay], outfit_log_id: log.id } }));
            }
          } : undefined}
          forecast={forecast}
          forecastLabel={`${activeCloset?.name || "NYC"} forecast`}
          hasApiKey={!!apiKey}
          onPrev={prevDay ? () => goTo(prevDay) : prevEdge ? undefined : () => stepBeyond(-1)}
          onNext={nextDay ? () => goTo(nextDay) : nextEdge ? undefined : () => stepBeyond(1)}
          onClose={() => setActiveDay(null)}
          onPickSaved={(log, overrides) => handleAssignSaved(activeDay, log, overrides)}
          onGenerate={(occasion, label) => handleGenerateForDay(activeDay, occasion, label)}
          onGoToStyleMe={() => { setActiveDay(null); onGoToStyleMe?.(); }}
          onClear={() => handleClear(activeDay)}
          onRemoveOutfit={(outfitId) => handleRemoveOutfit(activeDay, outfitId)}
          onEditItem={onEditItem ? (it) => { setActiveDay(null); onEditItem(it); } : undefined}
          onEditOutfit={(onEditPlan || onBuildDay) ? (outfit, idx) => {
            const p = plans[activeDay];
            setActiveDay(null);
            // Outfit #0 goes through the plan editor (keeps the row's saved
            // layout); every other slot opens the builder targeted at its
            // index in outfits[] — same path trip-day edits use.
            // The editor reads `items` as the look being edited: hand it this
            // look's pieces, never the row's old top-level mirror (which
            // drifted, and is no longer written — 2026-12-08).
            if (idx === 0 && onEditPlan) onEditPlan(activeDay, { ...p, items: outfit.items || [] });
            else if (onBuildDay) onBuildDay(activeDay, outfit.items || [], idx, null, null, occasionsOfLook(outfit));
          } : undefined}
          onBuildDay={onBuildDay ? (label) => {
            // "Build manually" — on an empty day it starts the day's first
            // look; on a planned day it APPENDS a new look (with the picked
            // daypart) instead of silently editing the primary one.
            const current = outfitsOf(plans[activeDay]);
            setActiveDay(null);
            if (current.length === 0) onBuildDay(activeDay, []);
            else onBuildDay(activeDay, [], current.length, label || "");
          } : undefined}
        />
        );
      })()}

      {showTrip && (
        <TripModal
          available={available}
          wardrobe={wardrobe}
          closets={closets}
          activeCloset={activeCloset}
          apiKey={apiKey}
          onClose={() => setShowTrip(false)}
          onAssign={async (rangePlans, savedTrip) => {
            // A trip landing on days that already hold her looks keeps them:
            // each look a day gives up goes to Saved first (displaced.js).
            const dates = rangePlans.map(p => p.date).sort();
            let moved = 0;
            const missed = new Set();
            if (dates.length) {
              try {
                const [rows, logs] = await Promise.all([
                  fetchPlansBetween(dates[0], dates[dates.length - 1]),
                  sb.fetchOutfitLogs(),
                ]);
                const nextByDate = Object.fromEntries(rangePlans.map(p => [p.date, p.outfits || []]));
                for (const { date, log } of displacedLogRows(rows, nextByDate, logs, { byTrip: true })) {
                  // A day whose look could not be kept is not written over.
                  try { await sb.saveOutfitLog(log); moved++; } catch { missed.add(date); }
                }
              } catch { dates.forEach(d => missed.add(d)); }
            }
            for (const p of rangePlans) {
              if (missed.has(p.date)) continue;
              try { await savePlan(p); } catch { missed.add(p.date); }
            }
            setDayNotice(moved
              ? `${moved} look${moved === 1 ? "" : "s"} already planned on these days ${moved === 1 ? "was" : "were"} moved to Saved, so nothing was lost.`
              : "");
            setShowTrip(false);
            await refreshPlans();
            if (missed.size) {
              setDayNotice(`Your trip is saved, but ${missed.size === dates.length ? "its looks didn't" : `${missed.size} day${missed.size === 1 ? "" : "s"} (${[...missed].sort().map(d => d.slice(5)).join(", ")}) didn't`} reach the calendar, and what was planned there is unchanged. Open the trip and generate the empty days when you're back online.`);
            }
            // Navigate directly into the trip detail view after creation
            if (savedTrip) setActiveTrip(savedTrip);
          }}
        />
      )}
    </div>
  );
}

function DayNotice({ text, onDismiss }) {
  return (
    <div role="status" style={{ background: "#fff", border: `1px solid ${PALETTE.line}`, color: PALETTE.soft, padding: "8px 12px", borderRadius: 6, marginBottom: 12, fontSize: 11, lineHeight: 1.5 }}>
      {text}
      <button onClick={onDismiss} style={{ marginLeft: 8, background: "none", border: "none", color: PALETTE.muted, cursor: "pointer", fontSize: 11 }}>✕</button>
    </div>
  );
}

// ── Day Assignment Modal ─────────────────────────────────────────────────────
// Inline generator inside the DayModal — replaces the old dead-end that
// kicked the user out to Style Me. Pick an occasion, hit Generate; on
// success the modal closes and the new look is pinned to the day.
// Build manually opens SilhouetteBuilder pre-loaded with the day so the
// user can save → schedule from there.
function GenerateForDay({ iso, isPast, hasExisting, forecast, hasApiKey, onGenerate, onGoToStyleMe, onBuildDay }) {
  // A second look on a planned day is usually the dinner/evening one.
  const [occasion, setOccasion] = useState(hasExisting ? "Dinner" : "Casual");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const wxBucket = forecast?.[iso]?.bucket || "";

  async function runGenerate() {
    if (!onGenerate) return;
    setBusy(true);
    setErr("");
    try { await onGenerate(occasion); }
    catch (e) { setErr(e.message || "Couldn't generate."); }
    finally { setBusy(false); }
  }

  return (
    <div style={{ padding: "8px 4px" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
        <span style={{ fontSize: 10, letterSpacing: "0.14em", color: PALETTE.muted }}>OCCASION</span>
        <select value={occasion} onChange={e => setOccasion(e.target.value)}
          style={{ flex: 1, padding: "6px 10px", border: `1px solid ${PALETTE.line}`, borderRadius: 6, background: "#fff", fontSize: 12 }}>
          {OCCASIONS.map(o => <option key={o}>{o}</option>)}
        </select>
        {wxBucket && (
          <span style={{ fontSize: 10, color: PALETTE.muted }}>{wxBucket}</span>
        )}
      </div>

      {err && (
        <div style={{ padding: "6px 10px", background: "#FBE9E7", border: `1px solid ${PALETTE.accent}`, borderRadius: 6, fontSize: 11, color: PALETTE.accent, marginBottom: 8 }}>
          {err}
        </div>
      )}

      <button onClick={runGenerate} disabled={busy || !onGenerate || !hasApiKey}
        style={{ ...btnPrimary, width: "100%", opacity: busy || !hasApiKey ? 0.6 : 1, cursor: (busy || !hasApiKey) ? "default" : "pointer" }}>
        {busy
          ? <><span style={{ marginRight: 8, animation: "spin 1s linear infinite", display: "inline-block" }}>◌</span>Styling…</>
          : isPast ? `✦ Generate ${occasion} look for this day`
          : hasExisting ? `✦ Generate & add to this day`
          : `✦ Generate & pin to this day`}
      </button>

      {onBuildDay && (
        <button onClick={onBuildDay}
          style={{ ...btnSecondary, width: "100%", marginTop: 8 }}>
          ⊞ Build manually
        </button>
      )}

      <button onClick={onGoToStyleMe}
        style={{ background: "none", border: "none", color: PALETTE.muted, fontSize: 11, marginTop: 12, cursor: "pointer", display: "block", margin: "12px auto 0" }}>
        Or open Style Me to see 3 options →
      </button>

      {!hasApiKey && (
        <div style={{ fontSize: 11, color: PALETTE.muted, textAlign: "center", marginTop: 10, fontStyle: "italic" }}>
          Add your Anthropic API key in Settings to enable AI generation.
        </div>
      )}
    </div>
  );
}

// The ♥ on a worn look in the day sheet. Busy while the save lands so a
// double tap cannot save the look twice; says so when the save fails.
function WornHeartButton({ hearted, loading, onToggle }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const tap = async () => {
    if (busy || loading) return;
    setBusy(true); setErr("");
    try { await onToggle(); }
    catch (e) { setErr(e?.message || "Couldn't save the heart — try again."); }
    finally { setBusy(false); }
  };
  return (
    <button onClick={tap} disabled={busy || loading}
      aria-label={hearted ? "Remove from favorites" : "Love this look"} title={err || undefined}
      style={{ ...btnSecondary, fontSize: 11, padding: "6px 12px", display: "inline-flex", alignItems: "center", gap: 6, opacity: busy || loading ? 0.6 : 1 }}>
      <HeartIcon filled={hearted} size={13} stroke="var(--color-border-muted)"/>
      {err ? "Try again" : hearted ? "Loved" : "Love"}
    </button>
  );
}

function DayModal({ iso, plan, layout, available, wardrobe: wardrobeProp, outfitLogs, isFav, onHeartWorn, forecast, forecastLabel, hasApiKey, onPrev, onNext, onClose, onPickSaved, onGenerate, onGoToStyleMe, onClear, onRemoveOutfit, onEditItem, onEditOutfit, onBuildDay }) {
  // Saved looks RESOLVE against the wardrobe, never against what's available —
  // see the vocabulary in features/closet/useVisibleWardrobe.js. `available`
  // stays the picker scope; this is only read to render what a day holds.
  // App always passes `wardrobe`; the fallback only protects a caller that
  // predates the prop (or a test), and it degrades to the scoped pool rather
  // than to nothing.
  const wardrobe = (Array.isArray(wardrobeProp) && wardrobeProp.length) ? wardrobeProp : available;
  // Language adapts to past/today/future. Past = "What you wore" (a log, not
  // a plan). Today = neutral. Future = "Plan". Keeps the wording honest —
  // you can't "plan" a day that's already happened.
  const part = dayPart(iso);
  const isPast    = part === "past";
  const isToday   = part === "today";

  const [tab, setTab] = useState("saved");
  // Auto-suggest a weather bucket from the NYC forecast (for future + today),
  // falling back to whatever the plan/log already had. The user can still
  // override via the dropdown.
  const suggested = forecast?.[iso]?.bucket || "";
  const [pickedWeather, setPickedWeather] = useState(plan?.weather || suggested);

  const friendly = friendlyDate(iso); // "Today" / "Tomorrow" / weekday-month-day
  // Noon UTC, like time.js's friendlyDate: a local-midnight parse rendered
  // the previous calendar day for any browser east of New York.
  const fullLabel = new Date(iso + "T12:00:00Z").toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: "America/New_York" });
  const headerEyebrow = isPast ? "WORN" : isToday ? "TODAY" : "PLAN";
  // Every look on the day — not just the legacy `items` mirror (outfit #0).
  const planOutfits = outfitsOf(plan);
  const hasLooks = planOutfits.length > 0;
  // Daypart for the NEXT look added — only offered once the day already has
  // one (the second look is usually the evening one, so default there).
  const [daypart, setDaypart] = useState(DAYPART_EVENING);
  // The day's saved arrangement — the row's own, or the saved look's it
  // points at — resolved by the grid, which draws the same one on the square.
  const planLayout = layout || null;

  // Eyebrow for one look's card: "PLANNED LOOK · ☾ EVENING". The daypart /
  // occasion tag only appears when it distinguishes (multiple looks, or a
  // single look that carries an explicit label like a trip "Pool" look).
  const cardHeading = (o, idx) => {
    const base = isPast ? "WHAT YOU WORE" : isToday ? "TODAY'S LOOK" : "PLANNED LOOK";
    if (planOutfits.length === 1 && !o.label) return base;
    const glyph = daypartGlyph(o.label);
    const tag = o.label
      ? `${glyph ? `${glyph} ` : ""}${o.label.toUpperCase()}`
      : (o.occasion ? o.occasion.toUpperCase() : `LOOK ${idx + 1}`);
    return `${base} · ${tag}`;
  };

  return (
    <div style={backdropStyle} onClick={onClose}>
      <div style={sheetStyle} onClick={e => e.stopPropagation()}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 12 }}>
          <div>
            <div style={{ fontSize: 9, letterSpacing: "0.18em", color: PALETTE.muted }}>{headerEyebrow}</div>
            <div style={{ fontSize: 18, fontFamily: "serif", color: PALETTE.ink }}>
              {friendly}
              {friendly !== fullLabel && <span style={{ fontSize: 12, color: PALETTE.muted, fontWeight: 400 }}> · {fullLabel}</span>}
            </div>
            {forecast?.[iso] && (
              <div style={{ fontSize: 11, color: PALETTE.muted, marginTop: 2 }}>
                {forecast[iso].high}°F / {forecast[iso].low}°F · {forecast[iso].bucket}
                {isNotableCondition(forecast[iso].condition) &&
                  ` · ${forecast[iso].condition}${forecast[iso].precip != null ? ` ${forecast[iso].precip}%` : ""}`}
              </div>
            )}
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 2 }}>
            {(onPrev || onNext) && (
              <>
                <button onClick={onPrev} disabled={!onPrev} aria-label="Previous outfit"
                  style={{ background: "none", border: "none", color: PALETTE.ink, fontSize: 24, lineHeight: 1, padding: "0 4px", cursor: onPrev ? "pointer" : "default", opacity: onPrev ? 1 : 0.25 }}>‹</button>
                <button onClick={onNext} disabled={!onNext} aria-label="Next outfit"
                  style={{ background: "none", border: "none", color: PALETTE.ink, fontSize: 24, lineHeight: 1, padding: "0 4px", cursor: onNext ? "pointer" : "default", opacity: onNext ? 1 : 0.25 }}>›</button>
              </>
            )}
            <button onClick={onClose} style={{ background: "none", border: "none", color: PALETTE.muted, fontSize: 22, cursor: "pointer", padding: "0 4px" }}>×</button>
          </div>
        </div>

        {planOutfits.map((o, idx) => {
          const outfitItems = resolveItemIds(wardrobe, o.items);
          if (outfitItems.length === 0) return null;
          return (
            <div key={o.id || idx} style={{ marginBottom: 12, padding: 12, background: PALETTE.cream, borderRadius: 6 }}>
              <div style={{ fontSize: 10, letterSpacing: "0.1em", color: PALETTE.muted, marginBottom: 6 }}>
                {cardHeading(o, idx)}
              </div>
              <EditorialCollage
                lookItems={outfitItems}
                layoutOverride={idx === 0 ? planLayout : null}
                onItemClick={onEditItem ? (it) => onEditItem(it) : undefined}/>
              <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
                {/* A look she wore can be loved from the day itself (owner,
                    2026-10-25) — it becomes a saved look with a heart. */}
                {(isPast || isToday) && onHeartWorn && (
                  <WornHeartButton
                    hearted={wornLookHearted({ logs: outfitLogs, date: iso, ids: o.items, isFav })}
                    loading={outfitLogs === null}
                    onToggle={() => onHeartWorn(o, idx)}/>
                )}
                {onEditOutfit && (
                  <button onClick={() => onEditOutfit(o, idx)} style={{ ...btnSecondary, fontSize: 11, padding: "6px 12px" }}>
                    ✎ Edit
                  </button>
                )}
                {planOutfits.length > 1 ? (
                  <button onClick={() => onRemoveOutfit?.(o.id)} style={{ ...btnSecondary, fontSize: 11, padding: "6px 12px" }}>
                    ✕ Remove this look
                  </button>
                ) : (
                  <button onClick={onClear} style={{ ...btnSecondary, fontSize: 11, padding: "6px 12px" }}>
                    {isPast ? "Remove this log" : "Clear this day"}
                  </button>
                )}
              </div>
            </div>
          );
        })}
        {planOutfits.length > 1 && (
          <button onClick={onClear}
            style={{ background: "none", border: "none", color: PALETTE.muted, fontSize: 11, cursor: "pointer", display: "block", margin: "0 0 14px auto", textDecoration: "underline" }}>
            {isPast ? "Remove all logs for this day" : "Clear this day"}
          </button>
        )}

        {/* Adding to an already-planned (or already-logged) day → let the user
            tag the new look Day or Evening. Applies to both tabs below
            (saved + generate) and to Build manually. */}
        {hasLooks && (
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
            <span style={{ fontSize: 10, letterSpacing: "0.14em", color: PALETTE.muted }}>{isPast ? "LOG A LOOK FOR" : "ADD A LOOK FOR"}</span>
            {[DAYPART_DAY, DAYPART_EVENING].map(dp => (
              <button key={dp} onClick={() => setDaypart(dp)}
                style={{
                  ...btnSecondary, padding: "5px 12px", fontSize: 11,
                  borderColor: daypart === dp ? PALETTE.ink : PALETTE.line,
                  color: daypart === dp ? PALETTE.ink : PALETTE.muted,
                  fontWeight: daypart === dp ? 600 : 400,
                }}>
                {daypartGlyph(dp)} {dp}
              </button>
            ))}
          </div>
        )}

        <div style={{ display: "flex", gap: 8, marginBottom: 8 }}>
          <button onClick={() => setTab("saved")}
            style={{ ...tabBtn, ...(tab === "saved" ? tabActive : {}) }}>
            {isPast ? "Log a saved look" : "From saved looks"}
          </button>
          <button onClick={() => setTab("generate")}
            style={{ ...tabBtn, ...(tab === "generate" ? tabActive : {}) }}>
            {isPast ? "Log a new outfit" : "Generate new"}
          </button>
        </div>
        {tab === "saved" && (
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
            <span style={{ fontSize: 10, letterSpacing: "0.14em", color: PALETTE.muted }}>WEATHER</span>
            <select value={pickedWeather} onChange={e => setPickedWeather(e.target.value)}
              style={{ flex: 1, padding: "6px 10px", border: `1px solid ${PALETTE.line}`, borderRadius: 6, background: "#fff", fontSize: 12 }}>
              <option value="">Any / unspecified</option>
              {["Hot","Warm","Mild","Cool","Cold"].map(w => <option key={w}>{w}</option>)}
            </select>
            {suggested && pickedWeather === suggested && (
              <span style={{ fontSize: 10, color: PALETTE.muted }}>{forecastLabel || "NYC forecast"}</span>
            )}
          </div>
        )}

        {tab === "saved" && (() => {
          // Surface looks that match the user's picked weather (if any). A
          // look tagged for multiple weathers passes when ANY tag matches.
          // No selection → show every saved look.
          const matching = (outfitLogs || []).filter(l =>
            rowMatchesTag(l, "weathers", "weather", pickedWeather)
          );
          return (
          <div style={{ maxHeight: 360, overflowY: "auto" }}>
            {matching.length === 0 && (
              <div style={{ padding: 24, textAlign: "center", color: PALETTE.muted }}>
                {outfitLogs === null ? "Loading your looks…" : (outfitLogs || []).length === 0 ? "No saved looks yet." : `No saved looks tagged ${pickedWeather}.`}
              </div>
            )}
            {matching.map(log => {
              const logItems = resolveItemIds(wardrobe, log.garment_ids).slice(0, 4);
              return (
                <button key={log.id} onClick={() => onPickSaved(log, { weather: pickedWeather, label: hasLooks ? daypart : "" })}
                  style={{ display: "flex", gap: 10, width: "100%", padding: 10, background: "#fff", border: `1px solid ${PALETTE.line}`, borderRadius: 6, marginBottom: 8, cursor: "pointer", alignItems: "center", textAlign: "left" }}>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 1, width: 56, height: 56, flexShrink: 0 }}>
                    {logItems.map(it => (
                      <div key={it.id} style={{ background: PALETTE.cream, overflow: "hidden", borderRadius: 2 }}>
                        {it.image && <Thumb item={it} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }}/>}
                      </div>
                    ))}
                  </div>
                  <div>
                    <div style={{ fontSize: 12, color: PALETTE.ink, fontWeight: 500 }}>{joinTags(tagsFor(log, "occasions", "occasion")) || "Saved look"}</div>
                    <div style={{ fontSize: 10, color: PALETTE.muted }}>
                      {logItems.length} piece{logItems.length === 1 ? "" : "s"}
                      {log.date_worn && ` · worn ${log.date_worn}`}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
          );
        })()}

        {tab === "generate" && (
          <GenerateForDay
            iso={iso}
            isPast={isPast}
            hasExisting={hasLooks}
            forecast={forecast}
            hasApiKey={hasApiKey}
            onGenerate={onGenerate ? (occasion) => onGenerate(occasion, hasLooks ? daypart : "") : undefined}
            onGoToStyleMe={onGoToStyleMe}
            onBuildDay={onBuildDay ? () => onBuildDay(hasLooks ? daypart : "") : undefined}
          />
        )}
      </div>
    </div>
  );
}

// ── Trip Packing Modal ───────────────────────────────────────────────────────
// Editable trip preview. The user can:
//   • set destination, dates, trip vibe (drives default per-day occasion)
//   • override climate (or let an AI-fetched brief auto-fill it)
//   • change each day's occasion individually
//   • shuffle a day's outfit, swap any single item, or remove an item
// All edits stay local until "Pin to calendar".

function TripModal({ available, wardrobe: wardrobeProp, closets, activeCloset, apiKey, onClose, onAssign }) {
  // The wardrobe is what a committed choice RESOLVES against (a pin, a piece
  // already at the destination); `available` is the fallback, exactly as
  // CalendarView, DayModal and TripDetailView do it. #217 renamed the prop
  // here and dropped this line, so the sheet threw a ReferenceError the
  // moment it opened — "My trip planner stopped working!" (owner, 2026-09-22).
  const wardrobe = (Array.isArray(wardrobeProp) && wardrobeProp.length) ? wardrobeProp : available;
  const [start, setStart] = useState(isoDate(new Date()));
  const [end, setEnd] = useState(isoDate(addDays(new Date(), 6)));
  const [destination, setDestination] = useState("");
  // ★ Bring next time: starred on a past trip to this place (bringNext.js).
  const [bringNextMap, setBringNextMap] = useState({});
  useEffect(() => { loadBringNext().then(setBringNextMap).catch(() => {}); }, []);
  // Closet at the destination (Phase B). "" = none. Auto-preselected from the
  // typed destination (see the effect below) until the user picks manually.
  const [destClosetId, setDestClosetId] = useState("");
  const [destClosetTouched, setDestClosetTouched] = useState(false);
  // Geocode hit for the destination — its `name` is the canonical city we
  // persist as trips.destination_city.
  const [geo, setGeo] = useState(null);
  // Trip-level Activity is the DEFAULT applied to every day at preview time.
  // Each day's card can override it. Persisted on the trip row so the
  // AI generation in TripDetailView can honor it later.
  const [activity, setActivity] = useState("Sightseeing");
  const [dayActivities, setDayActivities] = useState(null); // string[] | null
  // Per-day Open-Meteo forecast at the destination, keyed by iso. Used to
  // show day-high / night-low on each day card AND to pick a per-day
  // weather bucket that's accurate to the actual forecast rather than a
  // single trip-level estimate.
  const [perDayForecast, setPerDayForecast] = useState(null);
  // "auto" means: use the AI-fetched brief if present, else the seasonal estimate
  const [weather, setWeather] = useState("auto");
  // Climate brief (temp range + notes + packing tip) — populated by analyzeTripDestination.
  const [brief, setBrief] = useState(null);
  const [briefLoading, setBriefLoading] = useState(false);
  // "Bringing for sure" — pieces she pinned before generating. The packer
  // seats each one on a day (tripPacker's mustIncludeIds) and the packing list
  // keeps them regardless of what the outfits end up doing. Persisted as
  // trips.must_include_ids so the trip's own Looks tab can regenerate against
  // the same pins.
  const [mustIncludeIds, setMustIncludeIds] = useState(() => new Set());
  const [showPinPicker, setShowPinPicker] = useState(false);
  // Local working copy of per-day looks. Each day is an ordered array of
  // outfit drafts so a single day can hold a daytime look + a dinner look,
  // etc. Shape: { id, label, occasion, items: Item[] }. Activity stays
  // per-day (line above) because activity = what you're doing today, while
  // occasion = which look within the day. Edits land here and never touch
  // the database until Save trip.
  const [dayLooks, setDayLooks] = useState(null); // Array<Array<OutfitDraft>>
  // Atelier's pass over the whole trip (tripStylist.js). Preview shows the
  // packer's draft at once and starts this in the background; when it lands,
  // every day she has not touched takes Atelier's look. `previewIdRef` names
  // the preview a run belongs to, so a run for an earlier preview (she changed
  // the dates, or previewed again) never paints over this one.
  const styleRun = useRun(RUN_KEYS.tripStyle);
  const previewIdRef = useRef(null);
  const touchedDaysRef = useRef(new Set());
  const [dayNotes, setDayNotes] = useState(null);   // string[] | null — Atelier's line per day
  const [tripStory, setTripStory] = useState("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  // { dayIdx, outfitIdx, item } when picking a replacement
  const [swapTarget, setSwapTarget] = useState(null);
  // Error string from handlePreview — surfaces buildDailyOutfits exceptions or
  // empty-result cases that would otherwise look like the button did nothing.
  const [previewError, setPreviewError] = useState("");
  // Save trip failed (no trip row came back). Shown beside the Save button —
  // a message at the top of the sheet is off-screen when she taps Save at the
  // bottom. Owner, 2026-09-22: a save that wrote three calendar days and no
  // trip row, silently, left her with days under a name and no trip to open.
  const [saveError, setSaveError] = useState("");
  // Ref to the preview section so we can scroll it into view after generation —
  // on mobile the bottom-sheet button sits at the viewport edge and the per-day
  // cards render below it, off-screen. Without auto-scroll users tap Preview
  // and see no reaction, even though state updated correctly.
  const previewRef = useRef(null);
  // Fires ONCE, when the preview first appears. The dependency is `dayLooks`,
  // which every edit replaces — remove a piece, swap one, shuffle a day, change
  // an occasion — so this used to yank the sheet back to the top of the preview
  // on every single tap. Owner report: "when I remove things from an outfit on
  // this screen, it scrolls me back up to the top." The scroll is only there to
  // show her the result of tapping Preview; after that she is reading and
  // editing, and the view must stay where she left it.
  const previewScrolledRef = useRef(false);
  useEffect(() => {
    if (!dayLooks) { previewScrolledRef.current = false; return; }  // re-arm for the next Preview
    if (previewScrolledRef.current) return;
    previewScrolledRef.current = true;
    previewRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [dayLooks]);

  // Geocode the destination + pull per-day Open-Meteo forecast. Same path
  // TripDetailView uses (PR #54). Trips beyond the 16-day forecast horizon
  // get null entries — those days fall back to the trip-level brief temp.
  useEffect(() => {
    if (!destination.trim()) { setPerDayForecast(null); setGeo(null); return; }
    let cancelled = false;
    // Clear the previous hit up front so a failed lookup for the NEW text
    // can't leave a stale city on the saved trip.
    setGeo(null);
    (async () => {
      const g = await geocodeDestination(destination.trim());
      if (!g || cancelled) return;
      setGeo(g);
      const fc = await fetchTripForecast(g.lat, g.lon, g.timezone);
      if (!cancelled) setPerDayForecast(fc);
    })();
    return () => { cancelled = true; };
  }, [destination]);

  // Auto-preselect the destination closet when the typed destination mentions
  // a closet's city or name ("Scottsdale" / "Arizona" → the Arizona closet).
  // Matching tokens: the city up to its comma (not the literal first word —
  // "New" would make "New Orleans" light up the New York closet) plus the
  // closet name's first word, min 3 chars. A manual pick always wins.
  useEffect(() => {
    if (destClosetTouched) return;
    const q = destination.trim().toLowerCase();
    if (!q) { setDestClosetId(""); return; }
    const match = (closets || []).find(c => {
      const tokens = [
        (c.city || "").split(",")[0].trim(),
        ((c.name || "").split(/\s+/)[0] || "").replace(/[^\w]/g, ""),
      ].filter(t => t.length >= 3);
      return tokens.some(t => q.includes(t.toLowerCase()));
    });
    setDestClosetId(destinationClosetFor(closets, match?.id) || "");
  }, [destination, closets, destClosetTouched]);

  const dayCount = Math.max(1, Math.round((new Date(end) - new Date(start)) / (24 * 60 * 60 * 1000)) + 1);

  // ── Generation pool (Phase B) ──────────────────────────────────────────
  // With a destination closet: generate from destination-closet ∪ ACTIVE
  // (home) closet items, preferring pieces already at the destination —
  // packing cost zero (tripPacker's preferItemIds). Without one: the scoped
  // `items` prop, no preference (pre-Phase-B behavior).
  // With a destination, home is the closet she leaves from — the one that is
  // NOT the destination (planning an Arizona trip from the Arizona chip still
  // packs from NYC). Without one, wherever she is standing.
  const homeClosetId = destClosetId ? homeClosetFor(closets, destClosetId) : (activeCloset?.id || DEFAULT_CLOSET_ID);
  // Pins ride INSIDE the pool, not alongside it. A pinned piece that the
  // closet scoping leaves out (she pinned from a different closet, or switched
  // the destination after pinning) would otherwise be invisible in the sheet —
  // and therefore un-unpinnable — while tripPacker, which seats pins by
  // filtering the pool it was handed, silently ignored it. Folding the union
  // in here makes one pool that both surfaces agree on.
  const { tripPool, preferItemIds, destRelaxed } = useMemo(() => {
    const source = Array.isArray(wardrobe) && wardrobe.length ? wardrobe : available;
    if (!destClosetId) {
      return {
        tripPool: poolIncluding(available, source, mustIncludeIds),
        preferItemIds: null,
        destRelaxed: false,
      };
    }
    const scoped = source.filter(it => closetOf(it) === destClosetId || closetOf(it) === homeClosetId);
    const pool = poolIncluding(scoped, source, mustIncludeIds);
    const atDest = pool.filter(it => closetOf(it) === destClosetId);
    return {
      tripPool: pool,
      preferItemIds: new Set(atDest.map(it => it.id)),
      // A predominantly athleisure/loungewear closet marks a relaxed
      // destination — the trip is Casual days plus a few dinners, not a week
      // of outfits. See isRelaxedDestinationCloset in tripPacker.js.
      destRelaxed: isRelaxedDestinationCloset(atDest),
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [destClosetId, wardrobe, available, homeClosetId, mustIncludeIds]);

  // What the pin sheet offers. "Bringing for sure" means CARRYING it, so a piece
  // that already lives at the destination has nothing to pin — it's there. The
  // packer still reaches for those pieces on their own merits (that's what the
  // destination closet is for); they just don't belong in a packing decision.
  // Owner report: the sheet listed her whole Arizona closet.
  //
  // Anything already pinned stays listed even if it drops out of the pool (she
  // switched the destination closet after pinning), otherwise a pin could go
  // invisible and therefore un-unpinnable while still driving the packer.
  // One reader with the trip screen's sheet: tripPools pinPoolFor.
  const pinPool = useMemo(
    () => pinPoolFor({
      wardrobe: Array.isArray(wardrobe) && wardrobe.length ? wardrobe : available,
      destClosetId, homeClosetId, pinnedIds: [...mustIncludeIds],
    }),
    [wardrobe, available, destClosetId, homeClosetId, mustIncludeIds],
  );

  const pinnedItems = useMemo(
    () => tripPool.filter(it => mustIncludeIds.has(it.id)),
    [tripPool, mustIncludeIds],
  );

  // If user re-runs Preview the working copy is rebuilt — but vibe/weather
  // edits made in the preview don't auto-clear it.
  const invalidatePreview = () => { setDayLooks(null); setDayNotes(null); setTripStory(""); previewIdRef.current = null; };

  // Pick the effective weather bucket: explicit override > AI brief > seasonal
  // `b` is the climate brief: Preview passes the one it has just fetched,
  // because this render's `brief` is still the empty one from before the tap.
  function effectiveWeather(b = brief) {
    if (weather !== "auto") return weather;
    if (b?.tempHighF != null) return tempToBucket(b.tempHighF);
    const month = new Date(start + "T12:00:00Z").getUTCMonth();
    return tempToBucket(SEASONAL_HIGHS[month]);
  }
  function effectiveHigh(b = brief) {
    // In Auto, trust the destination brief's real typical high (82–105° in
    // Arizona reads very differently from the generic 88° "Hot" stand-in).
    // A manual override maps to its representative bucket temperature.
    if (weather === "auto" && b?.tempHighF != null) return b.tempHighF;
    const w = effectiveWeather(b);
    return WEATHER_HIGH[w] ?? 60;
  }

  // Fetch the climate brief when the user clicks Preview — also good for
  // showing temp + packing tip inline before they pin.
  async function fetchBrief() {
    if (!destination.trim() || !apiKey) return null;
    setBriefLoading(true);
    try {
      const result = await analyzeTripDestination(destination.trim(), start, apiKey);
      if (result) setBrief(result);
      return result;
    } finally {
      setBriefLoading(false);
    }
  }

  // Per-day PACKING temperature. A manual Climate override wins outright —
  // "pack every day for Hot" means exactly that, forecast or not (previously
  // a live forecast silently beat the override, which read as "the selector
  // doesn't work"). In Auto: real Open-Meteo forecast → AI-brief typical
  // high → seasonal fallback. Mirrors TripDetailView.
  const perDayHigh = (iso, b = brief) => {
    if (weather !== "auto") return WEATHER_HIGH[weather] ?? 60;
    if (perDayForecast?.[iso]?.high != null) return perDayForecast[iso].high;
    return effectiveHigh(b);
  };
  const perDayLow = (iso) => perDayForecast?.[iso]?.low ?? null;
  const perDayBucket = (iso, b = brief) => {
    if (weather !== "auto") return weather;
    const h = perDayHigh(iso, b);
    return h != null ? bucketFromHigh(h) : effectiveWeather(b);
  };
  // DISPLAY temperature: always the real forecast when we have one (even
  // under an override — the override changes what we pack, not the sky).
  const displayHigh = (iso) =>
    perDayForecast?.[iso]?.high ?? (weather === "auto" ? effectiveHigh() : (brief?.tempHighF ?? effectiveHigh()));

  // Wear counts across the current working copy, excluding one outfit (the
  // one being rebuilt) or a whole day (excludeOutfitIdx === "*"). Seeds the
  // packer's capsule state so single-day rebuilds reuse the trip's existing
  // shoes/bags instead of inventing new ones on every shuffle.
  function usageExcluding(excludeDayIdx, excludeOutfitIdx) {
    const use = {};
    (dayLooks || []).forEach((day, di) => (day || []).forEach((o, oi) => {
      if (di === excludeDayIdx && (excludeOutfitIdx === "*" || oi === excludeOutfitIdx)) return;
      (o.items || []).forEach(it => { use[it.id] = (use[it.id] || 0) + 1; });
    }));
    return use;
  }

  // Build a single OutfitDraft for one day + one occasion. Returns null if the
  // tripPacker produced no items (e.g. no weather-appropriate pieces).
  // dayIdx/excludeOutfitIdx feed the capsule seeding above; omit them to build
  // against the whole working copy (e.g. a brand-new outfit on a day).
  function buildOneOutfit({ dayIso, dayAct, occasion, label = "", dayIdx = null, excludeOutfitIdx = null }) {
    const prevDayIds = dayIdx != null && dayIdx > 0
      ? (dayLooks?.[dayIdx - 1] || []).flatMap(o => (o.items || []).map(it => it.id))
      : [];
    // A Travel Day on the first or last day builds from HOME (she starts and
    // ends there); every other day from the trip's pool. tripPools.js.
    const dayPool = poolForTripDay({
      pool: tripPool, wardrobe: Array.isArray(wardrobe) && wardrobe.length ? wardrobe : available,
      homeClosetId, destClosetId: destClosetId || null, pins: mustIncludeIds,
      occasion, dayIdx: dayIdx ?? 0, dayCount, mode: "pack",
    });
    const single = buildDailyOutfits(dayPool, [perDayHigh(dayIso)], {
      occasions: [occasion],
      activities: [dayAct],
      priorUse: usageExcluding(dayIdx, excludeOutfitIdx),
      prevDayIds,
      tripDayCount: dayCount,
      preferItemIds,
      // priorUse already carries the rest of the trip, so a pin living on
      // another day stays put — only a pin with no home lands here.
      mustIncludeIds,
    });
    const outfitItems = single.dailyOutfits?.[0] || [];
    if (!outfitItems.length) return null;
    return { id: newOutfitId(), label, occasion, items: outfitItems };
  }

  async function handlePreview() {
    setLoading(true);
    setPreviewError("");
    try {
      // Get the climate brief first (if we don't already have one) so the
      // generated outfits use destination-accurate weather, not NYC May.
      const tripBrief = brief || await fetchBrief();
      // The first and last day are Travel Days (owner, 2026-09-22). Between
      // them: Casual, and for a relaxed destination (her Arizona closet) a
      // few Dinner nights spread through the trip — more of them in December.
      const occasions = tripDayOccasions({ dayCount, startDate: start, relaxed: destRelaxed, activity });
      const dayIsos = Array.from({ length: dayCount }, (_, i) => addDaysIso(start, i));
      const highs = dayIsos.map(iso => perDayHigh(iso, tripBrief));
      // Per-day activity defaults to the trip-level activity for every day.
      // The user can override individual days from the preview cards.
      const activities = Array.from({ length: dayCount }, () => activity);
      // Each day draws from its own pool (tripPools.js): the first and last
      // day are Travel Days and dress from home; the days between from the
      // trip's pool. `tripPool` stays the union the capsule is measured over.
      const source = Array.isArray(wardrobe) && wardrobe.length ? wardrobe : available;
      const dayItems = dayIsos.map((_, i) => poolForTripDay({
        pool: tripPool, wardrobe: source, homeClosetId, destClosetId: destClosetId || null,
        pins: mustIncludeIds, occasion: occasions[i], dayIdx: i, dayCount, mode: "pack",
      }));
      const { dailyOutfits, poolSuits } = buildDailyOutfits(tripPool, highs, {
        occasions,
        activity,
        activities,
        preferItemIds,
        mustIncludeIds,
        dayItems,
      });
      // An activity whose evenings are a look of their own (Vegas: a show or
      // a nice dinner every night) builds a second, evening look for every
      // day between the travel days — in the same capsule as the day looks
      // (priorUse carries them), so the evening shoe and bag repeat across
      // the trip the way the packer repeats everything else. A travel day
      // draws from nothing here and so gets no evening look.
      const eveningOutfits = Array.from({ length: dayCount }, () => null);
      const eveningOcc = activities.map((act, i) =>
        eveningForDay(act, i, dayCount));
      const eveningItems = dayIsos.map((_, i) => eveningOcc[i] ? poolForTripDay({
        pool: tripPool, wardrobe: source, homeClosetId, destClosetId: destClosetId || null,
        pins: mustIncludeIds, occasion: eveningOcc[i], dayIdx: i, dayCount, mode: "pack",
      }) : []);
      if (eveningOcc.some(Boolean)) {
        const priorUse = {};
        for (const day of dailyOutfits) for (const it of day || []) priorUse[it.id] = (priorUse[it.id] || 0) + 1;
        const evening = buildDailyOutfits(tripPool, highs, {
          occasions: eveningOcc.map((o, i) => o || occasions[i]),
          activity,
          activities,
          preferItemIds,
          priorUse,
          tripDayCount: dayCount,
          dayItems: eveningItems,
        });
        evening.dailyOutfits.forEach((items, i) => { if (eveningOcc[i] && items?.length) eveningOutfits[i] = items; });
      }
      const totalItems = dailyOutfits.reduce((n, d) => n + (d?.length || 0), 0);
      if (totalItems === 0) {
        setPreviewError(`No outfits could be built — the trip pool has ${tripPool.length} items but none match the forecast for these days. Try a different climate or activity, or add more weather-appropriate pieces.`);
        return;
      }
      // Wrap each day's items as a single OutfitDraft. The user can add
      // more looks (dinner, evening) from the per-day card afterwards.
      // A placed pool suit becomes its OWN second look on the day (never
      // merged into the daytime outfit) — it saves, reshuffles, and feeds
      // the packing list like any user-added outfit.
      setDayLooks(dailyOutfits.map((dayItems, i) => {
        const looks = [{
          id: newOutfitId(),
          label: "",
          occasion: occasions[i],
          items: dayItems,
        }];
        const suit = poolSuits?.[i];
        if (suit?.length) {
          looks.push({ id: newOutfitId(), label: "Pool", occasion: "Casual", items: suit });
        }
        if (eveningOutfits[i]) {
          looks.push({ id: newOutfitId(), label: DAYPART_EVENING, occasion: eveningOcc[i], items: eveningOutfits[i] });
        }
        return looks;
      }));
      setDayActivities(activities);
      setDayNotes(null);
      setTripStory("");
      touchedDaysRef.current = new Set();
      // The draft is on screen; now Atelier styles the trip as one capsule.
      if (apiKey) {
        const previewId = newOutfitId();
        previewIdRef.current = previewId;
        const days = dayIsos.map((iso, i) => ({
          label: shortDayLabel(iso),
          occasion: occasions[i],
          activity: activities[i],
          weather: perDayBucket(iso, tripBrief),
          pool: dayItems[i],
          evening: eveningOcc[i],
          eveningPool: eveningItems[i],
          travel: occasions[i] === "Travel Day",
        }));
        startRun(RUN_KEYS.tripStyle, async () => {
          const { styleTrip } = await import("./tripStylist.js");
          const styled = await styleTrip({
            days, wardrobe: source, destination: destination.trim(), brief: tripBrief,
            prefer: preferItemIds, pins: mustIncludeIds.size ? mustIncludeIds : null, apiKey,
          });
          // Ids only: the run result persists per device, and the preview
          // resolves them against its own pool.
          return {
            previewId,
            story: styled.story,
            days: styled.days.map(d => ({ look: d.look?.map(it => it.id) || null, evening: d.evening?.map(it => it.id) || null, note: d.note })),
          };
        }, { about: previewId });
      }
    } catch (e) {
      console.error("[Trip Preview] failed:", e);
      setPreviewError(`Couldn't build the preview: ${e.message || "unknown error"}`);
    } finally {
      setLoading(false);
    }
  }

  // Atelier's trip lands: every day she has not touched takes its look. A
  // packer look that seats a pin Atelier left out stays (a pin is promised a
  // place), and so does a pool suit — Atelier styles the day and evening.
  useEffect(() => {
    const r = styleRun.result;
    if (styleRun.status !== "done" || !r || !dayLooks || r.previewId !== previewIdRef.current) return;
    previewIdRef.current = null;   // applied once
    const byId = new Map(tripPool.map(it => [it.id, it]));
    const resolve = ids => (ids || []).map(id => byId.get(id)).filter(Boolean);
    const placed = new Set(r.days.flatMap(d => [...(d.look || []), ...(d.evening || [])]));
    const keepsPin = look => (look?.items || []).some(it => mustIncludeIds.has(it.id) && !placed.has(it.id));
    setDayLooks(prev => (prev || []).map((looks, i) => {
      const styled = r.days[i];
      if (!styled || touchedDaysRef.current.has(i)) return looks;
      const next = looks.map(o => {
        const evening = o.label === DAYPART_EVENING;
        const isPool = o.label === "Pool";
        const ids = evening ? styled.evening : isPool ? null : styled.look;
        const items = resolve(ids);
        if (!ids || items.length !== ids.length || keepsPin(o)) return o;
        return { ...o, items };
      });
      // The packer may have found no evening look the pool could dress; Atelier's stands.
      const eveningOcc = eveningForDay(dayActivities?.[i] || activity, i, prev.length);
      if (eveningOcc && styled.evening?.length && !next.some(o => o.label === DAYPART_EVENING)) {
        const items = resolve(styled.evening);
        if (items.length === styled.evening.length) next.push({ id: newOutfitId(), label: DAYPART_EVENING, occasion: eveningOcc, items });
      }
      return next;
    }));
    setDayNotes(r.days.map((d, i) => touchedDaysRef.current.has(i) ? "" : d.note || ""));
    setTripStory(r.story || "");
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [styleRun.status, styleRun.result]);
  const styling = !!previewIdRef.current && styleRun.status === "running";
  const styleFailed = !!previewIdRef.current && styleRun.status === "error";

  // ── Per-outfit mutations ────────────────────────────────────────────────
  // All edits go through a single mutateOutfit helper so the day-array
  // immutability is in one place.
  function mutateDay(dayIdx, fn) {
    if (!dayLooks) return;
    touchedDaysRef.current.add(dayIdx);
    const next = dayLooks.slice();
    next[dayIdx] = fn(next[dayIdx] || []);
    setDayLooks(next);
  }
  function mutateOutfit(dayIdx, outfitIdx, fn) {
    mutateDay(dayIdx, looks => looks.map((o, i) => i === outfitIdx ? fn(o) : o));
  }

  function reshuffleOutfit(dayIdx, outfitIdx) {
    if (!dayLooks) return;
    const dayIso = addDaysIso(start, dayIdx);
    const dayAct = dayActivities?.[dayIdx] || activity;
    const target = dayLooks[dayIdx]?.[outfitIdx];
    if (!target) return;
    // An all-swim "Pool" look reshuffles through the packer's suit-composition
    // path (rebuildSuit bypasses the no-re-add-swim guard and prefers pieces
    // the rest of the trip hasn't worn), never the regular composer — a
    // regular rebuild can no longer produce swim at all.
    const isPool = (target.items || []).length > 0 && target.items.every(it => it.category === "Swim");
    if (isPool) {
      const single = buildDailyOutfits(tripPool, [perDayHigh(dayIso)], {
        occasions: [target.occasion || "Casual"],
        activities: [dayAct],
        priorUse: usageExcluding(dayIdx, outfitIdx),
        tripDayCount: dayCount,
        rebuildSuit: true,
        preferItemIds,
        mustIncludeIds,
      });
      const suit = single.poolSuits?.[0];
      if (suit?.length) mutateOutfit(dayIdx, outfitIdx, prev => ({ ...prev, items: suit }));
      return;
    }
    const built = buildOneOutfit({ dayIso, dayAct, occasion: target.occasion, label: target.label, dayIdx, excludeOutfitIdx: outfitIdx });
    if (!built) return;
    mutateOutfit(dayIdx, outfitIdx, prev => ({ ...prev, items: built.items }));
  }

  function changeActivity(dayIdx, act) {
    const next = (dayActivities || Array.from({ length: dayCount }, () => activity)).slice();
    next[dayIdx] = act;
    setDayActivities(next);
    if (!dayLooks) return;
    touchedDaysRef.current.add(dayIdx);
    // Reshuffle every outfit on the day so the new activity filter applies.
    // All-swim "Pool" looks are left as-is — the regular composer can never
    // produce swim, so rebuilding one here would silently destroy the suit.
    // The user can remove or reshuffle the pool look explicitly.
    const dayIso = addDaysIso(start, dayIdx);
    const rebuilt = (dayLooks[dayIdx] || []).map(o => {
      const isPool = (o.items || []).length > 0 && o.items.every(it => it.category === "Swim");
      if (isPool) return o;
      const fresh = buildOneOutfit({ dayIso, dayAct: act, occasion: o.occasion, label: o.label, dayIdx, excludeOutfitIdx: "*" });
      return fresh ? { ...o, items: fresh.items } : o;
    });
    // An activity with an evening look of its own (Vegas) gives this day one
    // too, when it is not a travel day and does not have one yet — the same
    // second look the preview builds for the whole trip.
    const evening = eveningForDay(act, dayIdx, dayCount);
    if (evening && !rebuilt.some(o => o.label === DAYPART_EVENING)) {
      const built = buildOneOutfit({ dayIso, dayAct: act, occasion: evening, label: DAYPART_EVENING, dayIdx, excludeOutfitIdx: "*" });
      if (built) rebuilt.push(built);
    }
    mutateDay(dayIdx, () => rebuilt);
  }

  function changeOccasion(dayIdx, outfitIdx, occ) {
    const dayIso = addDaysIso(start, dayIdx);
    const dayAct = dayActivities?.[dayIdx] || activity;
    const built = buildOneOutfit({ dayIso, dayAct, occasion: occ, dayIdx, excludeOutfitIdx: outfitIdx });
    mutateOutfit(dayIdx, outfitIdx, prev => ({
      ...prev,
      occasion: occ,
      items: built?.items ?? prev.items,
    }));
  }

  function setOutfitLabel(dayIdx, outfitIdx, label) {
    mutateOutfit(dayIdx, outfitIdx, prev => ({ ...prev, label }));
  }

  function addOutfit(dayIdx) {
    const dayIso = addDaysIso(start, dayIdx);
    const dayAct = dayActivities?.[dayIdx] || activity;
    // Default new outfits to Dinner when the day already has a daytime look —
    // otherwise fall through to Casual. Cheap heuristic that picks the right
    // occasion ~80% of the time.
    const existing = dayLooks?.[dayIdx] || [];
    const used = new Set(existing.map(o => o.occasion).filter(Boolean));
    const fallbacks = ["Dinner", "Occasion", "Lounge", "Casual"];
    const occ = fallbacks.find(o => !used.has(o)) || "Dinner";
    const built = buildOneOutfit({ dayIso, dayAct, occasion: occ, dayIdx });
    if (!built) {
      // Empty outfit still gets added so the user can swap pieces in manually.
      mutateDay(dayIdx, looks => [...looks, { id: newOutfitId(), label: "", occasion: occ, items: [] }]);
      return;
    }
    mutateDay(dayIdx, looks => [...looks, built]);
  }

  function removeOutfit(dayIdx, outfitIdx) {
    mutateDay(dayIdx, looks => {
      // Keep at least one outfit per day — clearing the last one would leave
      // the day with nothing to render, so removing it is a no-op. The UI
      // already hides the ✕ button unless the day has more than one look.
      if (looks.length <= 1) return looks;
      return looks.filter((_, i) => i !== outfitIdx);
    });
  }

  function swapItem(dayIdx, outfitIdx, oldItemId, newItem) {
    mutateOutfit(dayIdx, outfitIdx, prev => ({
      ...prev,
      items: prev.items.map(it => it.id === oldItemId ? newItem : it),
    }));
    setSwapTarget(null);
  }

  function removeItem(dayIdx, outfitIdx, itemId) {
    mutateOutfit(dayIdx, outfitIdx, prev => ({
      ...prev,
      items: prev.items.filter(it => it.id !== itemId),
    }));
  }

  // Derive the packing list from the working copy. The list is what you
  // CARRY: the deduplicated set of used items that are NOT already at the
  // destination closet (with one, pieces living there pack themselves —
  // they're only counted). No destination closet → everything used is carried.
  const { packingList, atDestinationCount } = useMemo(() => {
    if (!dayLooks) return { packingList: [], atDestinationCount: 0 };
    const seen = new Set();
    const list = [];
    for (const day of dayLooks) {
      for (const outfit of day) {
        for (const it of (outfit.items || [])) {
          if (!seen.has(it.id)) { seen.add(it.id); list.push(it); }
        }
      }
    }
    if (!destClosetId) return { packingList: list, atDestinationCount: 0 };
    const pulled = list.filter(it => closetOf(it) !== destClosetId);
    return { packingList: pulled, atDestinationCount: list.length - pulled.length };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dayLooks, destClosetId]);

  // Outfits missing core coverage (no shoes / no top+bottom / no dress) —
  // shared slot-based rule (outfits.js). Returns a Set of "dayIdx:outfitIdx".
  const uncoveredOutfits = useMemo(() => {
    const out = new Set();
    if (!dayLooks) return out;
    dayLooks.forEach((day, dayIdx) => {
      day.forEach((outfit, outfitIdx) => {
        if (outfitCoverageGaps(outfit.items).length > 0) {
          out.add(`${dayIdx}:${outfitIdx}`);
        }
      });
    });
    return out;
  }, [dayLooks]);

  // Days with any uncovered outfit — used for the top-of-modal count.
  const uncoveredDayCount = useMemo(() => {
    const days = new Set();
    for (const key of uncoveredOutfits) days.add(key.split(":")[0]);
    return days.size;
  }, [uncoveredOutfits]);

  async function handleAssign() {
    if (!dayLooks || saving) return;
    setSaving(true);
    setSaveError("");
    try {
      let savedTrip = null;
      let saveErr = null;
      try {
        const rows = await saveTrip({
          start_date: start,
          end_date: end,
          destination: destination || null,
          // Phase B columns: the closet at the destination + the canonical
          // geocoded city. Status starts at 'planning' — activation is a
          // wave-2 flow. trips.notes stays reserved for the climate brief.
          destination_closet_id: destClosetId || null,
          destination_city: geo?.name || (destination ? destination.split(",")[0].trim() : null),
          status: "planning",
          // Persist the brief so TripDetailView can reuse it without a re-fetch.
          notes: brief ? JSON.stringify(brief) : null,
          // Trip-level activity drives the per-day AI generation in
          // TripDetailView — without persisting it, the AI defaults to
          // "Sightseeing" no matter what the user picked here.
          activity: activity || "Sightseeing",
          // Pins (migration 0033). saveTrip strips unknown columns on PGRST204,
          // so a project without the migration saves the trip without them —
          // degraded, not broken.
          must_include_ids: [...mustIncludeIds],
        });
        savedTrip = Array.isArray(rows) ? rows[0] : rows;
      } catch (e) { saveErr = e; }

      // No trip row → nothing is pinned. Days pinned under a trip that does
      // not exist are half a trip she has to clean up by hand (it happened:
      // 2026-09-22, three days saved, no trip, no message). Say what failed,
      // record it where the next session can read it, and let her tap again.
      if (!savedTrip?.id) {
        const err = saveErr || new Error("saveTrip returned no row");
        console.error("[Trip Save] failed:", err);
        logAiError("trip_save", {
          destination: destination || null, start, end, days: dayLooks.length,
          destClosetId: destClosetId || null, hadBrief: !!brief, pins: mustIncludeIds.size,
        }, err);
        setSaveError(`Couldn't save the trip${err.message ? ` — ${err.message}` : ""}. Nothing was pinned; tap Save trip to try again.`);
        return;
      }

      // Record the pulled pieces as trip_items (status 'suggested'): every
      // item used by any generated outfit that is NOT already at the
      // destination closet, linked to the outfit ids that require it. These
      // outfit ids are the same ones buildPlanPayload persists below, so the
      // links survive the round-trip. Best-effort — the trip and the pinned
      // days matter more than the checklist rows (wave 2 rebuilds them).
      if (savedTrip?.id) {
        try {
          const outfitIdsByItem = new Map();
          for (const day of dayLooks) {
            for (const o of day) {
              for (const it of (o.items || [])) {
                if (destClosetId && closetOf(it) === destClosetId) continue; // lives there already
                if (!outfitIdsByItem.has(it.id)) outfitIdsByItem.set(it.id, new Set());
                outfitIdsByItem.get(it.id).add(o.id);
              }
            }
          }
          // A pin the packer couldn't seat anywhere still belongs in the
          // suitcase — row it with no outfit_ids rather than dropping it.
          // Mirrors the same carve-out in packingSync's reconcile.
          for (const it of pinnedItems) {
            if (destClosetId && closetOf(it) === destClosetId) continue;
            if (!outfitIdsByItem.has(it.id)) outfitIdsByItem.set(it.id, new Set());
          }
          const tripItemRows = [...outfitIdsByItem].map(([itemId, outfitIds]) => ({
            trip_id: savedTrip.id,
            item_id: itemId,
            status: "suggested",
            outfit_ids: [...outfitIds],
          }));
          await replaceTripItems(savedTrip.id, tripItemRows);
        } catch { /* non-fatal — see note above */ }
      }

      const plans = dayLooks.map((looks, i) => {
        const dayIso = addDaysIso(start, i);
        return buildPlanPayload({
          date: dayIso,
          outfits: looks.map(o => ({
            id: o.id,
            label: o.label,
            occasion: o.occasion || "Casual",
            items: (o.items || []).map(it => it.id),
          })),
          source: "trip",
          notes: destination || null,
          // Per-day weather — the preview builds each day against its own
          // forecast bucket, so the saved rows must match it rather than
          // stamping one trip-level bucket across the whole range.
          weather: perDayBucket(dayIso),
        });
      });
      await onAssign(plans, savedTrip);
    } finally {
      setSaving(false);
    }
  }

  const effW = effectiveWeather();

  return (
    <div style={backdropStyle} onClick={onClose}>
      <div style={sheetStyle} onClick={e => e.stopPropagation()}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 12 }}>
          <div>
            <div style={{ fontSize: 9, letterSpacing: "0.18em", color: PALETTE.muted }}>PLAN A TRIP</div>
            <div style={{ fontSize: 18, fontFamily: "serif", color: PALETTE.ink }}>
              {destination || "Trip"} · {dayCount} day{dayCount === 1 ? "" : "s"}
            </div>
          </div>
          <button onClick={onClose} style={{ background: "none", border: "none", color: PALETTE.muted, fontSize: 22, cursor: "pointer" }}>×</button>
        </div>

        <div style={{ display: "flex", gap: 10, marginBottom: 10 }}>
          <label style={{ flex: 1, fontSize: 11, color: PALETTE.muted }}>
            Start
            <input type="date" value={start} onChange={e => { setStart(e.target.value); invalidatePreview(); }}
              style={dateInput}/>
          </label>
          <label style={{ flex: 1, fontSize: 11, color: PALETTE.muted }}>
            End
            <input type="date" value={end} onChange={e => { setEnd(e.target.value); invalidatePreview(); }}
              style={dateInput}/>
          </label>
        </div>
        <label style={{ fontSize: 11, color: PALETTE.muted }}>
          Destination
          <input type="text" value={destination}
            onChange={e => { setDestination(e.target.value); setBrief(null); invalidatePreview(); }}
            placeholder="e.g. Disneyland, Paris, Tokyo"
            style={{ ...dateInput, fontSize: 13 }}/>
        </label>

        {/* Closet at destination (Phase B) — outfit generation prefers pieces
            already living there; the packing list becomes just what to carry. */}
        <label style={{ fontSize: 11, color: PALETTE.muted, display: "block", marginTop: 10 }}>
          Closet at destination
          {/* Her home closet is never a destination (tripPools
              destinationClosetFor): it is not offered, and "None" names it as
              where the trip packs from. */}
          <select value={destClosetId}
            onChange={e => { setDestClosetId(destinationClosetFor(closets, e.target.value) || ""); setDestClosetTouched(true); invalidatePreview(); }}
            style={dateInput}>
            <option value="">None — pack from {(closets || []).find(c => c.is_default)?.name || "home"}</option>
            {(closets || []).filter(c => !c.is_default).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
        {destClosetId && (
          <div style={{ fontSize: 10, color: PALETTE.muted, marginTop: 4, fontStyle: "italic", lineHeight: 1.5 }}>
            Looks will prefer pieces already in {(closets || []).find(c => c.id === destClosetId)?.name || "that closet"};
            the packing list shows only what to carry.
          </div>
        )}

        {/* Bringing for sure — pre-selected pieces the packer must place. */}
        <div style={{ marginTop: 12 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
            <span style={{ fontSize: 11, color: PALETTE.muted }}>Bringing for sure</span>
            <button onClick={() => setShowPinPicker(true)} style={pinPickBtn}>
              {mustIncludeIds.size ? "Edit picks" : "+ Pick pieces"}
            </button>
          </div>
          {pinnedItems.length > 0 ? (
            <>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6, padding: "8px 0 2px" }}>
                {pinnedItems.map(it => (
                  <button key={it.id} title={`Remove ${it.name}`}
                    onClick={() => {
                      const next = new Set(mustIncludeIds);
                      next.delete(it.id);
                      setMustIncludeIds(next);
                      invalidatePreview();
                    }}
                    style={pinThumb}>
                    {it.image
                      ? <TrimmedImage item={it} alt={it.name} style={{ width: "100%", height: "100%", objectFit: "contain" }}/>
                      : <span style={{ fontSize: 9, color: PALETTE.muted }}>{it.name?.slice(0, 8)}</span>}
                    <span style={pinThumbX}>×</span>
                  </button>
                ))}
              </div>
              <div style={{ fontSize: 10, color: PALETTE.muted, marginTop: 4, fontStyle: "italic", lineHeight: 1.5 }}>
                {pinnedItems.length} piece{pinnedItems.length === 1 ? "" : "s"} pinned — each gets a day, and the rest of
                the suitcase is built around {pinnedItems.length === 1 ? "it" : "them"}. Tap one to remove it.
              </div>
            </>
          ) : (
            <div style={{ fontSize: 10, color: PALETTE.muted, marginTop: 4, fontStyle: "italic", lineHeight: 1.5 }}>
              Know you're taking the linen dress? Pin it and the looks will be built around it.
            </div>
          )}
        </div>

        <div style={{ display: "flex", gap: 10, marginTop: 10 }}>
          <label style={{ flex: 1, fontSize: 11, color: PALETTE.muted }}>
            Default activity
            <select value={activity} onChange={e => { setActivity(e.target.value); invalidatePreview(); }}
              style={dateInput}>
              {TRIP_ACTIVITIES.map(a => <option key={a}>{a}</option>)}
            </select>
          </label>
          <label style={{ flex: 1, fontSize: 11, color: PALETTE.muted }}>
            Climate
            <select value={weather} onChange={e => { setWeather(e.target.value); invalidatePreview(); }}
              style={dateInput}>
              <option value="auto">Auto · {effW}</option>
              {WEATHER_SHORTS.map(w => <option key={w} value={w}>{w}</option>)}
            </select>
          </label>
        </div>
        <div style={{ fontSize: 10, color: PALETTE.muted, marginTop: 4, fontStyle: "italic", lineHeight: 1.5 }}>
          {weather === "auto"
            ? <>Auto climate = each day's real {destination.trim() ? `${destination.trim().split(",")[0]} ` : ""}forecast (up to 16 days out); further out, the destination's typical climate for your dates.</>
            : <>Climate override: every day packs for {weather}, ignoring the forecast.</>}
        </div>
        <div style={{ fontSize: 10, color: PALETTE.muted, marginTop: 2, fontStyle: "italic", lineHeight: 1.5 }}>
          Beach, Resort &amp; Family Visit pack for the pool · Theme Park &amp; Active skip heels &amp; delicate fabrics · Vegas packs a work-from-the-room day and a show-or-dinner evening, no blazer unless you pin one. Per-day overrides below.
        </div>

        {/* Climate brief — only shown once a destination + brief exists. */}
        {briefLoading && (
          <div style={{ marginTop: 10, fontSize: 11, color: PALETTE.muted, fontStyle: "italic" }}>
            Checking weather for {destination}…
          </div>
        )}
        {brief && !briefLoading && (
          <div style={{ marginTop: 10, padding: "8px 10px", background: `${PALETTE.accent}0A`, borderLeft: `2px solid ${PALETTE.accent}`, borderRadius: "0 6px 6px 0" }}>
            <div style={{ fontSize: 11, color: PALETTE.ink, fontWeight: 500 }}>
              {brief.tempLowF}–{brief.tempHighF}°F · {tempToBucket(brief.tempHighF)}
            </div>
            <div style={{ fontSize: 11, color: PALETTE.soft, marginTop: 2 }}>{brief.weatherNotes}</div>
            <div style={{ fontSize: 11, color: PALETTE.muted, marginTop: 2, fontStyle: "italic" }}>💡 {brief.packingTip}</div>
          </div>
        )}

        <button onClick={handlePreview} disabled={loading} style={{ ...btnPrimary, width: "100%", marginTop: 12, opacity: loading ? 0.6 : 1 }}>
          {loading
            ? <><span style={{ marginRight: 8, animation: "spin 1s linear infinite", display: "inline-block" }}>◌</span> Building looks…</>
            : dayLooks ? "↺ Rebuild all looks" : "Preview looks"}
        </button>

        {previewError && (
          <div style={{ marginTop: 12, padding: "10px 12px", background: "#FBE9E7", border: `1px solid ${PALETTE.accent}`, borderRadius: 6, fontSize: 12, color: PALETTE.accent, lineHeight: 1.5 }}>
            {previewError}
            <button onClick={() => setPreviewError("")} style={{ marginLeft: 8, background: "none", border: "none", color: PALETTE.accent, cursor: "pointer", fontSize: 11, padding: 0 }}>✕</button>
          </div>
        )}

        {dayLooks && (
          <div ref={previewRef} style={{ marginTop: 16 }}>
            <div style={{ fontSize: 10, letterSpacing: "0.1em", color: PALETTE.muted, marginBottom: 8 }}>
              {packingList.length} ITEMS TO PACK
              {atDestinationCount > 0 && ` · ${atDestinationCount} already at destination`}
              {uncoveredDayCount > 0 && ` · ${uncoveredDayCount} day${uncoveredDayCount === 1 ? "" : "s"} may need more`}
            </div>

            {(styling || styleFailed || tripStory) && (
              <div style={{ marginBottom: 10, padding: "8px 10px", border: `1px solid ${PALETTE.line}`, borderRadius: 6, background: "#fff", fontSize: 11, color: PALETTE.soft, lineHeight: 1.5 }}>
                {styling
                  ? <><span style={{ marginRight: 6, animation: "spin 1s linear infinite", display: "inline-block" }}>◌</span>Atelier is styling the trip as one capsule — these are quick drafts, and each day you haven't touched takes Atelier's look when it lands.</>
                  : styleFailed
                    ? <>Atelier couldn't style the trip this time ({styleRun.error}) — these are the quick drafts. Preview again to retry.</>
                    : <>✦ <em>{tripStory}</em></>}
              </div>
            )}

            {/* Per-day editable preview. Each day card holds a stack of outfit
                blocks so the user can have a daytime look + a dinner look on
                the same day. */}
            <div style={{ marginBottom: 12 }}>
              {dayLooks.map((looks, dayIdx) => {
                const dayIso = addDaysIso(start, dayIdx);
                // Label from the SAME iso the day saves under, so the card can
                // never again claim a date the database disagrees with.
                const dateLabel = shortDayLabel(dayIso);
                const dayAct = dayActivities?.[dayIdx] || activity;
                const dayHi = displayHigh(dayIso);
                const dayLo = perDayLow(dayIso);
                const hasRealForecast = perDayForecast?.[dayIso]?.high != null;
                const dayBucket = perDayBucket(dayIso);
                return (
                  <div key={dayIdx} style={{
                    marginBottom: 10,
                    padding: "10px 10px 8px",
                    background: "#fff",
                    borderRadius: 8,
                    border: `1px solid ${PALETTE.line}`,
                  }}>
                    {/* Day header: date + temp + per-day activity */}
                    <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
                      <div style={{ fontSize: 11, fontWeight: 600, color: PALETTE.ink, minWidth: 88 }}>{dateLabel}</div>
                      {dayHi != null && (
                        <div style={{ fontSize: 10, color: PALETTE.muted, whiteSpace: "nowrap" }}>
                          {dayBucket && <>{dayBucket} · </>}
                          ☀ {dayHi}°
                          {dayLo != null && <> · ☾ {dayLo}°</>}
                          {hasRealForecast && isNotableCondition(perDayForecast[dayIso].condition) &&
                            <> · {perDayForecast[dayIso].condition}</>}
                          {!hasRealForecast && " (est)"}
                        </div>
                      )}
                      <select value={dayAct} onChange={e => changeActivity(dayIdx, e.target.value)}
                        title="Activity for this day"
                        style={{ marginLeft: "auto", fontSize: 11, padding: "3px 6px", border: `1px solid ${PALETTE.line}`, borderRadius: 4, background: "#fff", color: PALETTE.ink, cursor: "pointer", maxWidth: 140 }}>
                        {TRIP_ACTIVITIES.map(a => <option key={a}>{a}</option>)}
                      </select>
                    </div>

                    {dayNotes?.[dayIdx] && (
                      <div style={{ fontSize: 11, color: PALETTE.soft, fontStyle: "italic", lineHeight: 1.5, margin: "-2px 0 8px" }}>
                        {dayNotes[dayIdx]}
                      </div>
                    )}

                    {/* Outfit stack — each outfit gets its own block. */}
                    {looks.map((outfit, outfitIdx) => {
                      const isThin = uncoveredOutfits.has(`${dayIdx}:${outfitIdx}`);
                      return (
                        <div key={outfit.id} style={{
                          marginTop: outfitIdx === 0 ? 0 : 8,
                          padding: "8px",
                          background: PALETTE.cream,
                          borderRadius: 6,
                          border: isThin ? `1px solid ${PALETTE.accent}55` : `1px solid ${PALETTE.line}55`,
                        }}>
                          <div style={{ display: "flex", gap: 6, marginBottom: 6, alignItems: "center" }}>
                            <select value={outfit.occasion || "Casual"}
                              onChange={e => changeOccasion(dayIdx, outfitIdx, e.target.value)}
                              title="Occasion for this outfit"
                              style={{ flex: "0 0 96px", fontSize: 11, padding: "4px 6px", border: `1px solid ${PALETTE.line}`, borderRadius: 4, background: "#fff", color: PALETTE.ink, cursor: "pointer" }}>
                              {OCCASIONS.map(o => <option key={o}>{o}</option>)}
                            </select>
                            <input type="text"
                              value={outfit.label}
                              onChange={e => setOutfitLabel(dayIdx, outfitIdx, e.target.value)}
                              placeholder="Label (e.g. Daytime, Dinner)"
                              style={{ flex: 1, fontSize: 11, padding: "4px 8px", border: `1px solid ${PALETTE.line}`, borderRadius: 4, background: "#fff", color: PALETTE.ink, minWidth: 0 }}/>
                            <button onClick={() => reshuffleOutfit(dayIdx, outfitIdx)}
                              title="Shuffle this outfit"
                              style={{ background: "#fff", border: `1px solid ${PALETTE.line}`, borderRadius: 4, padding: "3px 8px", fontSize: 11, color: PALETTE.soft, cursor: "pointer" }}>
                              ↺
                            </button>
                            {looks.length > 1 && (
                              <button onClick={() => removeOutfit(dayIdx, outfitIdx)}
                                title="Remove this outfit"
                                style={{ background: "#fff", border: `1px solid ${PALETTE.line}`, borderRadius: 4, padding: "3px 8px", fontSize: 11, color: PALETTE.muted, cursor: "pointer" }}>
                                ✕
                              </button>
                            )}
                          </div>
                          {isThin && (
                            <div style={{ fontSize: 10, color: PALETTE.accent, marginBottom: 4, lineHeight: 1.4 }}>
                              ⚠ Missing a core piece — try a different occasion or shuffle.
                            </div>
                          )}
                          <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
                            {(outfit.items || []).map(it => (
                              <div key={it.id} style={{ position: "relative" }}>
                                <button onClick={() => setSwapTarget({ dayIdx, outfitIdx, item: it })}
                                  title={`Swap ${it.name}`}
                                  style={{
                                    width: 46, height: 54,
                                    padding: 0, background: "#fff",
                                    border: `1px solid ${PALETTE.line}`,
                                    borderRadius: 4, overflow: "hidden", cursor: "pointer",
                                  }}>
                                  {it.image
                                    ? <TrimmedImage item={it} alt={it.name} style={{ width: "100%", height: "100%", objectFit: "contain" }}/>
                                    : <span style={{ fontSize: 9, color: PALETTE.muted }}>{it.category?.[0]}</span>}
                                </button>
                                <button onClick={() => removeItem(dayIdx, outfitIdx, it.id)}
                                  title="Remove"
                                  style={{ position: "absolute", top: -6, right: -6, width: 16, height: 16, borderRadius: "50%", background: "#fff", border: `1px solid ${PALETTE.line}`, color: PALETTE.muted, fontSize: 11, lineHeight: "14px", padding: 0, cursor: "pointer" }}>
                                  ×
                                </button>
                              </div>
                            ))}
                            {(outfit.items || []).length === 0 && (
                              <div style={{ fontSize: 11, color: PALETTE.muted, fontStyle: "italic", padding: "8px 0" }}>
                                No items — tap ↺ to shuffle in pieces.
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}

                    <button onClick={() => addOutfit(dayIdx)}
                      style={{ marginTop: 8, width: "100%", padding: "6px 0", background: "transparent", border: `1px dashed ${PALETTE.line}`, borderRadius: 6, fontSize: 11, color: PALETTE.soft, cursor: "pointer" }}>
                      + Add outfit
                    </button>
                  </div>
                );
              })}
            </div>

            {/* Packing preview — category breakdown + thumb grid so the user
                can see what they're committing to before tapping Save trip. */}
            {(() => {
              const byCat = {};
              packingList.forEach(it => {
                const c = it.category || "Other";
                (byCat[c] ||= []).push(it);
              });
              const cats = Object.keys(byCat).sort((a, b) => categoryRank(a, PACKING_ORDER) - categoryRank(b, PACKING_ORDER));
              const carryOnOk = packingList.length <= 15;
              // How many packed pieces work more than one day — the visible
              // payoff of capsule packing ("your loafers cover 5 days").
              const wearCounts = {};
              dayLooks.forEach(day => day.forEach(o => (o.items || []).forEach(it => {
                wearCounts[it.id] = (wearCounts[it.id] || 0) + 1;
              })));
              const reusedCount = packingList.filter(it => (wearCounts[it.id] || 0) > 1).length;
              return (
                <div style={{ marginBottom: 14 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                    <div style={{ fontSize: 10, letterSpacing: "0.1em", color: PALETTE.muted }}>
                      PACKING LIST · {packingList.length} ITEMS
                      {atDestinationCount > 0 && <span style={{ letterSpacing: "0.02em" }}> (+{atDestinationCount} already at destination)</span>}
                    </div>
                    <div style={{ padding: "2px 8px", borderRadius: 12, fontSize: 10, background: carryOnOk ? "#E8F5E9" : "#FBE9E7", color: carryOnOk ? "#2E7D32" : PALETTE.accent }}>
                      {carryOnOk ? "✓ Carry-on" : `⚠ +${packingList.length - 15} over`}
                    </div>
                  </div>
                  <div style={{ fontSize: 10, color: PALETTE.muted, marginBottom: 6, lineHeight: 1.5 }}>
                    {cats.map(c => `${c} ${byCat[c].length}`).join(" · ")}
                    {reusedCount > 0 && <> · {reusedCount} piece{reusedCount === 1 ? "" : "s"} re-worn across days</>}
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 6, maxHeight: 160, overflowY: "auto" }}>
                    {packingList.map(it => (
                      <div key={it.id} title={it.name} style={{ aspectRatio: "1", background: PALETTE.cream, borderRadius: 4, overflow: "hidden", border: `1px solid ${PALETTE.line}` }}>
                        {it.image && <Thumb item={it} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }}/>}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })()}

            {saveError && (
              <div style={{ fontSize: 11, color: PALETTE.accent, marginBottom: 8, lineHeight: 1.5 }}>{saveError}</div>
            )}
            <button onClick={handleAssign} disabled={saving} style={{ ...btnPrimary, width: "100%" }}>
              {saving ? "Saving trip…" : "Save trip"}
            </button>
            <div style={{ fontSize: 10, color: PALETTE.muted, marginTop: 6, textAlign: "center", fontStyle: "italic" }}>
              Saves all {dayCount} days at once. Edit anytime — packing list updates automatically.
            </div>
          </div>
        )}

        {showPinPicker && (
          <MustIncludePicker
            items={pinPool}
            selectedIds={mustIncludeIds}
            onChange={(next) => { setMustIncludeIds(next); invalidatePreview(); }}
            starredIds={starredFor(bringNextMap, bringNextKey({ destClosetId, destination }))}
            onClose={() => setShowPinPicker(false)}
            preferItemIds={preferItemIds}
            weather={effectiveWeather()}
            destClosetName={(closets || []).find(c => c.id === destClosetId)?.name || ""}
          />
        )}

        {swapTarget && (
          <SwapPicker
            target={swapTarget}
            items={tripPool}
            preferItemIds={preferItemIds}
            currentDayItems={dayLooks?.[swapTarget.dayIdx]?.[swapTarget.outfitIdx]?.items || []}
            weather={perDayBucket(addDaysIso(start, swapTarget.dayIdx))}
            occasion={dayLooks?.[swapTarget.dayIdx]?.[swapTarget.outfitIdx]?.occasion}
            activity={dayActivities?.[swapTarget.dayIdx] || activity}
            onPick={(newItem) => swapItem(swapTarget.dayIdx, swapTarget.outfitIdx, swapTarget.item.id, newItem)}
            onClose={() => setSwapTarget(null)}
          />
        )}
      </div>
    </div>
  );
}

// ── Swap picker (per-item replacement modal) ─────────────────────────────────
function SwapPicker({ target, items, preferItemIds, currentDayItems, weather, occasion, activity, onPick, onClose }) {
  const excludeIds = currentDayItems.map(it => it.id);
  // activity: a dressier evening (Vegas) ranks the swap sheet the way the
  // packer ranked the look.
  const candidates = alternativesFor(items, target.item, {
    weather, occasion, activity, exclude: excludeIds, preferItemIds,
  });

  return (
    <div style={{ ...backdropStyle, zIndex: 1100 }} onClick={onClose}>
      <div style={{ ...sheetStyle, maxHeight: "70vh" }} onClick={e => e.stopPropagation()}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 12 }}>
          <div>
            <div style={{ fontSize: 9, letterSpacing: "0.18em", color: PALETTE.muted }}>SWAP</div>
            <div style={{ fontSize: 16, fontFamily: "serif", color: PALETTE.ink }}>
              Replace {target.item.name}
            </div>
            <div style={{ fontSize: 11, color: PALETTE.muted, marginTop: 2 }}>
              {target.item.category}{occasion ? ` · ${occasion}` : ""}{weather ? ` · ${weather}` : ""}
            </div>
          </div>
          <button onClick={onClose} style={{ background: "none", border: "none", color: PALETTE.muted, fontSize: 22, cursor: "pointer" }}>×</button>
        </div>

        {candidates.length === 0 ? (
          <div style={{ padding: 24, textAlign: "center", color: PALETTE.muted, fontSize: 12 }}>
            No alternatives in your wardrobe for this slot + weather.
          </div>
        ) : (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8 }}>
            {candidates.slice(0, 30).map(it => (
              <button key={it.id} onClick={() => onPick(it)}
                style={{ padding: 6, background: "#fff", border: `1px solid ${PALETTE.line}`, borderRadius: 6, cursor: "pointer", textAlign: "left" }}>
                <div style={{ aspectRatio: "1", background: PALETTE.cream, borderRadius: 4, overflow: "hidden", marginBottom: 4 }}>
                  {it.image && <TrimmedImage item={it} alt={it.name} style={{ width: "100%", height: "100%", objectFit: "contain" }}/>}
                </div>
                <div style={{ fontSize: 10, color: PALETTE.ink, fontWeight: 500, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{it.name}</div>
                <div style={{ fontSize: 9, color: PALETTE.muted, marginTop: 1 }}>{pieceCaption(it)}</div>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// ── Styles ───────────────────────────────────────────────────────────────────
const filterSelectStyle = {
  flex: 1,
  minWidth: 0,
  padding: "6px 8px",
  border: `1px solid ${PALETTE.line}`,
  borderRadius: 6,
  background: "#fff",
  fontSize: 11,
  letterSpacing: "0.04em",
  fontFamily: "inherit",
};

const iconButtonStyle = {
  background: "transparent",
  border: `1px solid ${PALETTE.line}`,
  color: PALETTE.ink,
  width: 32,
  height: 32,
  borderRadius: 6,
  fontSize: 18,
  cursor: "pointer",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
};

const pinPickBtn = {
  background: "transparent",
  border: `1px solid ${PALETTE.line}`,
  borderRadius: 999,
  color: PALETTE.ink,
  fontSize: 11,
  padding: "4px 10px",
  cursor: "pointer",
  whiteSpace: "nowrap",
};

const pinThumb = {
  position: "relative",
  flexShrink: 0,
  width: 46,
  height: 46,
  padding: 2,
  background: "#fff",
  border: `1px solid ${PALETTE.ink}`,
  borderRadius: 6,
  cursor: "pointer",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  overflow: "hidden",
};

const pinThumbX = {
  position: "absolute",
  top: -1,
  right: 1,
  fontSize: 12,
  lineHeight: 1,
  color: PALETTE.accent,
};

const backdropStyle = {
  position: "fixed",
  inset: 0,
  background: "rgba(28, 24, 20, 0.5)",
  display: "flex",
  alignItems: "flex-end",
  justifyContent: "center",
  zIndex: 1000,
};

const sheetStyle = {
  background: PALETTE.bg,
  width: "100%",
  maxWidth: 520,
  maxHeight: "90vh",
  overflowY: "auto",
  borderRadius: "14px 14px 0 0",
  padding: 20,
  boxShadow: "0 -4px 20px rgba(0,0,0,0.15)",
};

const tabBtn = {
  flex: 1,
  padding: "8px 12px",
  background: "transparent",
  border: `1px solid ${PALETTE.line}`,
  borderRadius: 6,
  color: PALETTE.soft,
  fontSize: 11,
  cursor: "pointer",
};

const tabActive = {
  background: PALETTE.ink,
  color: PALETTE.bg,
  borderColor: PALETTE.ink,
};

const dateInput = {
  display: "block",
  width: "100%",
  marginTop: 4,
  padding: "8px 10px",
  border: `1px solid ${PALETTE.line}`,
  borderRadius: 6,
  fontSize: 13,
  background: "#fff",
  color: PALETTE.ink,
};

// ── Date helpers ─────────────────────────────────────────────────────────────
function formatTripRange(startIso, endIso) {
  const opts = { month: "short", day: "numeric", timeZone: "UTC" };
  const s = new Date(startIso + "T00:00:00Z").toLocaleDateString("en-US", opts);
  const e = new Date(endIso   + "T00:00:00Z").toLocaleDateString("en-US", opts);
  return s === e ? s : `${s} – ${e}`;
}

