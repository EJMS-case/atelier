// ── LOOK-BACK — HOME CARD (MONTH / QUARTER / YEAR IN REVIEW) ─────────────────
// A self-contained recap over a selectable window: the period at a glance +
// where she went, an AI "most stylish" pick (on demand, judged against her
// fingerprint), period stats (closet utilization, color story, top pieces),
// the garments she leaned on (with "try instead" nudges), and two forward
// looks (rediscover + a small challenge).
//
// judgeMostStylish is DYNAMICALLY imported inside the tap handler — its
// anthropicFetch → toolUse → coerce-shapes chain (~640 lines) has no business
// in the cold-start chunk for a button she may never tap. The run itself
// lives in lib/backgroundRun.js, one per window, so leaving Home mid-judge
// loses nothing and the last picks are still here tomorrow (owner,
// 2026-10-02: the picks vanished and read the same in every window).

import { useMemo, useState } from "react";
import { buildRecap, monthWindow, wornSinceJudged } from "./recapData.js";
import { nyToday, friendlyDate } from "../../lib/time.js";
import { PALETTE } from "../../constants/palette.js";
import { resolveItemIds } from "../../utils/item-helpers.js";
import { RUN_KEYS, startRun, useRun } from "../../lib/backgroundRun.js";
import Thumb from "../../components/Thumb.jsx";
import LookTile from "../../components/LookTile.jsx";

const PERIODS = {
  month:   { days: 30,  chip: "Month",   judgeLabel: "month",   topN: 4 },
  quarter: { days: 90,  chip: "Quarter", judgeLabel: "quarter", topN: 5 },
  year:    { days: 365, chip: "Year",    judgeLabel: "year",    topN: 6 },
};


const card = { background: PALETTE.cream, border: `1px solid ${PALETTE.line}`, borderRadius: 10, padding: 14, marginBottom: 14 };
const label = { fontSize: 9, letterSpacing: "0.2em", color: PALETTE.muted, marginBottom: 8 };
const thumb = { flexShrink: 0, background: "#fff", border: `1px solid ${PALETTE.soft_line}`, borderRadius: 4, overflow: "hidden" };
const Img = ({ it, size }) => (
  <div style={{ ...thumb, width: size, height: size }}>
    {it?.image && <Thumb item={it} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }}/>}
  </div>
);

// Short "Mar 4"-style label, noon-anchored so the date can't roll a day.
const shortDate = (iso) => new Date(iso + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" });

function monthLabel(startIso, endIso) {
  try {
    return `${shortDate(startIso)} – ${shortDate(endIso)}`;
  } catch { return "last 30 days"; }
}

// `bucket` is the weather the forward nudges dress for (HomeView's
// resurfaceBucket — the same one Back in Rotation reads); `onOpenDay` opens
// a worn look's day in the Planner, the whole canvas.
export default function LookBackCard({ items, wardrobe, favorites = [], apiKey, plans: allPlans, bucket = null, onEditItem, onStyleItem, onOpenDay }) {
  const todayIso = nyToday();
  const [period, setPeriod] = useState("month");
  const [localErr, setLocalErr] = useState("");
  const { days, judgeLabel, topN } = PERIODS[period];
  const runKey = `${RUN_KEYS.recapStylish}:${period}`;
  const run = useRun(runKey);
  const judging = run.status === "running";
  const judgeErr = localErr || (run.status === "error" ? run.error : "");

  const pickPeriod = (p) => {
    setPeriod(p);
    setLocalErr("");
  };

  // The recap's window comes out of the shared planner rows App fetched
  // (null while that fetch is still in flight — same "stay quiet" gate as when
  // this card fetched its own window). fetchPlansBetween applied the same
  // date-ascending order and gte/lte bounds, so the client-side filter matches.
  const plans = useMemo(() => {
    if (!Array.isArray(allPlans)) return null;
    const { startIso } = monthWindow(todayIso, days);
    return allPlans.filter(r => r.date >= startIso && r.date <= todayIso);
  }, [allPlans, todayIso, days]);

  const favLogIds = useMemo(() => new Set(favorites.filter(f => f.type === "outfit").map(f => f.reference_id)), [favorites]);
  const favPieceIds = useMemo(() => new Set(favorites.filter(f => f.type === "piece").map(f => f.reference_id)), [favorites]);

  const recap = useMemo(() => {
    if (!plans) return null;
    return buildRecap({ plans, items, favoriteLogIds: favLogIds, favoritePieceIds: favPieceIds, todayIso, days, bucket });
  }, [plans, items, favLogIds, favPieceIds, todayIso, days, bucket]);

  // The stored run names looks by (plan, outfit); re-resolve them against the
  // looks in the window now. A pick whose day is gone simply drops.
  // Every hook sits ABOVE the early returns below: this one used to sit after
  // them, so the render after the planner rows landed ran one more hook than
  // the "stay quiet" render before it — React #310, and Home crashed on open
  // whenever the rows arrived after its first paint (35 times from
  // 2026-10-04; every open on 2026-10-20). scripts/hooks-order.test.mjs.
  const stylish = useMemo(() => {
    // A run that failed keeps the picks from the one before it.
    if (!recap || run.status === "running" || !run.result) return null;
    const byKey = new Map((recap.looks || []).map(l => [`${l.planId}:${l.idx}`, l]));
    return {
      summary: run.result.summary || "",
      finishedAt: run.result.judgedAt || run.finishedAt,
      picks: (run.result.picks || [])
        .map(p => ({ look: byKey.get(`${p.planId}:${p.idx}`), why: p.why, repeats: p.repeats || 1 }))
        .filter(p => p.look),
    };
  }, [run, recap]);

  if (!recap) return null; // still loading plans — stay quiet

  const judgedOn = stylish?.finishedAt
    ? new Date(stylish.finishedAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })
    : "earlier";
  const newSince = stylish ? wornSinceJudged(recap.looks, stylish.finishedAt) : 0;

  const periodChips = (
    <div style={{ display: "flex", gap: 4 }}>
      {Object.entries(PERIODS).map(([key, p]) => (
        <button key={key} onClick={() => pickPeriod(key)}
          style={{
            fontSize: 9, letterSpacing: "0.08em", padding: "3px 8px", borderRadius: 10,
            border: `1px solid ${period === key ? PALETTE.ink : PALETTE.soft_line}`,
            background: period === key ? PALETTE.ink : "transparent",
            color: period === key ? PALETTE.cream : PALETTE.muted,
            cursor: "pointer",
          }}>
          {p.chip}
        </button>
      ))}
    </div>
  );

  if (recap.empty) {
    return (
      <section style={card}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
          <div style={label}>IN REVIEW · {monthLabel(recap.window.startIso, recap.window.endIso)}</div>
          {periodChips}
        </div>
        <div style={{ fontSize: 12, color: PALETTE.muted, lineHeight: 1.5 }}>
          Nothing worn on the calendar in this window yet. Pin what you wear (Planner) and your recap builds itself here.
        </div>
      </section>
    );
  }

  const { glance, wheres, leanedOn, challenge, periodStats } = recap;
  const topOcc = glance.occasions[0];
  const topWx = glance.weathers[0];

  // A past look is a record — resolve it against everything she owns, so a
  // piece from the other closet reads as itself rather than as missing.
  const owned = wardrobe?.length ? wardrobe : items;
  const piecesOf = (look) => resolveItemIds(owned, look.itemIds);

  const runJudge = () => {
    if (!apiKey) { setLocalErr("Add your Anthropic API key in Settings."); return; }
    setLocalErr("");
    const looks = recap.looks;
    startRun(runKey, async () => {
      // Lazy chunk: the judge's AI plumbing loads on first tap, not cold start.
      const { judgeMostStylish } = await import("./recapAI.js");
      const { picks, summary } = await judgeMostStylish({ looks, items: owned, apiKey, topN, periodLabel: judgeLabel });
      // Stored by (plan, outfit) so the picks re-resolve against today's
      // calendar on the next visit, and drop out if she unpins a day.
      return {
        summary,
        judgedAt: Date.now(),
        window: recap.window,
        picks: picks.map(p => ({ planId: p.look.planId, idx: p.look.idx, why: p.why, repeats: p.repeats })),
      };
    });
  };

  return (
    <section style={card}>
      {/* Header + glance + period toggle */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 8 }}>
        <div style={label}>IN REVIEW · {monthLabel(recap.window.startIso, recap.window.endIso)}</div>
        {periodChips}
      </div>
      <div style={{ fontSize: 13, color: PALETTE.soft, lineHeight: 1.5 }}>
        <strong style={{ color: PALETTE.ink }}>{glance.outfitCount} outfits</strong> over {glance.daysWorn} days
        {glance.tripDays > 0 && <span style={{ color: PALETTE.muted }}> · {glance.tripDays} on trips</span>}
        {topOcc && <> · most for <strong style={{ color: PALETTE.ink }}>{topOcc.key}</strong></>}
        {topWx && <span style={{ color: PALETTE.muted }}> · mostly {topWx.key}</span>}
      </div>

      {/* Where you went */}
      {wheres.length > 0 && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 5, marginTop: 10 }}>
          {wheres.slice(0, 8).map((w, i) => (
            <span key={i} title={friendlyDate(w.date)}
              style={{ fontSize: 10, padding: "3px 8px", borderRadius: 12, background: "#fff", border: `1px solid ${PALETTE.soft_line}`, color: PALETTE.soft }}>
              {w.isTrip ? "✈ " : ""}{w.where}
            </span>
          ))}
        </div>
      )}

      {/* Period stats — the "in review" layer. Utilization + color story for
          every window; the longer windows are where these numbers get good. */}
      {periodStats && periodStats.distinctGarments > 0 && (
        <div style={{ marginTop: 10, paddingTop: 10, borderTop: `1px solid ${PALETTE.soft_line}` }}>
          <div style={{ fontSize: 12, color: PALETTE.soft, lineHeight: 1.6 }}>
            <strong style={{ color: PALETTE.ink }}>{periodStats.distinctGarments}</strong> of {periodStats.garmentCount} garments worn
            {periodStats.utilizationPct !== null && <span style={{ color: PALETTE.muted }}> ({periodStats.utilizationPct}% · lounge, gym and swim aside)</span>}
            {periodStats.heartedCount > 0 && <> · <strong style={{ color: PALETTE.ink }}>{periodStats.heartedCount}</strong> loved</>}
          </div>
          {periodStats.colorFamilies.length > 0 && (
            <div style={{ fontSize: 11, color: PALETTE.muted, marginTop: 4 }}>
              Color story: {periodStats.colorFamilies.slice(0, 5).map(c => c.family).join(" · ")}
            </div>
          )}
        </div>
      )}

      {/* Most stylish — the stylist's call on the window, judged against THE
          STANDARD and her taste; runs in the background, kept per window. */}
      <div style={{ marginTop: 14 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
          <div style={label}>MOST STYLISH THIS {PERIODS[period].chip.toUpperCase()}</div>
          {stylish && (
            <div style={{ fontSize: 10, color: PALETTE.muted, letterSpacing: "0.06em" }}>judged {judgedOn}</div>
          )}
        </div>
        {!stylish && (
          <button onClick={runJudge} disabled={judging}
            style={{ width: "100%", padding: "10px 12px", background: PALETTE.ink, color: PALETTE.cream, border: "none", borderRadius: 8, fontSize: 12, letterSpacing: "0.06em", cursor: judging ? "default" : "pointer" }}>
            {judging ? `Reviewing every look from your ${judgeLabel}… (keeps running if you leave)` : "✦ Show my most stylish looks"}
          </button>
        )}
        {judgeErr && <div style={{ fontSize: 11, color: "var(--color-danger)", marginTop: 6 }}>{judgeErr}</div>}
        {stylish && stylish.picks.length === 0 && (
          <div style={{ fontSize: 12, color: PALETTE.muted }}>
            {(run.result?.picks || []).length > 0
              ? `The looks it picked have left this ${judgeLabel} — judge again for the ${judgeLabel} as it stands.`
              : "Not enough full outfits to rank yet."}
          </div>
        )}
        {stylish && stylish.picks.map(({ look, why, repeats }, i) => (
          <div key={i} style={{ display: "flex", gap: 10, padding: "10px 0", borderBottom: `1px solid ${PALETTE.soft_line}` }}>
            {/* The look as an outfit — her arrangement, one pair of shoes —
                and a tap opens the day's whole canvas in the Planner, where
                each piece is its own tap (owner, 2026-10-04). */}
            <LookTile items={piecesOf(look)} layout={look.layout} width={96}
              label={`Open ${friendlyDate(look.date)} in the Planner`}
              onOpen={onOpenDay ? () => onOpenDay(look.date) : undefined}/>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 11, color: PALETTE.ink }}>
                <span style={{ color: PALETTE.muted, marginRight: 4 }}>{i + 1}.</span>
                {look.hearted ? "❤ " : ""}{look.occasion || "—"}
                {look.where && <span style={{ color: PALETTE.muted }}> · {look.where}</span>}
                {repeats > 1 && <span style={{ color: PALETTE.muted }}> · worn {repeats}×</span>}
              </div>
              <div style={{ fontSize: 11, color: PALETTE.soft, fontStyle: "italic", marginTop: 2, lineHeight: 1.35 }}>{why}</div>
              <div style={{ fontSize: 9, color: PALETTE.muted, marginTop: 2 }}>{friendlyDate(look.date)}{look.isTrip ? " · trip" : ""}</div>
            </div>
          </div>
        ))}
        {stylish && stylish.summary && (
          <div style={{ fontSize: 12, color: PALETTE.ink, lineHeight: 1.5, marginTop: 10 }}>
            <span style={{ fontSize: 9, letterSpacing: "0.14em", color: PALETTE.muted, marginRight: 6 }}>THE {PERIODS[period].chip.toUpperCase()} IN ONE LINE</span>
            {stylish.summary}
          </div>
        )}
        {/* Judging again is a real button (owner, 2026-10-25: "I can't rerun
            my most stylish outfits anymore"). Since #257 kept the picks, the
            only way back in was grey 10px text beside the heading — it read
            as a date stamp, not a control. It says what is new since. */}
        {stylish && !judging && (
          <button onClick={runJudge}
            style={{ width: "100%", marginTop: 10, padding: "9px 12px", background: "transparent", color: PALETTE.ink, border: `1px solid ${PALETTE.ink}`, borderRadius: 8, fontSize: 12, letterSpacing: "0.06em", cursor: "pointer" }}>
            ↻ Judge my {judgeLabel} again{newSince > 0 ? ` · ${newSince} look${newSince === 1 ? "" : "s"} worn since` : ""}
          </button>
        )}
      </div>

      {/* Retrospective + forward sections */}
      {(
        <>
          {/* Leaned-on pieces */}
          {leanedOn.length > 0 && (
            <div style={{ marginTop: 16 }}>
              <div style={label}>LEANED ON · trips not counted</div>
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                {leanedOn.slice(0, 6).map(({ item, wears, dates, alternatives }) => (
                  <div key={item.id} style={{ display: "flex", gap: 10, alignItems: "center" }}>
                    <button onClick={() => onEditItem?.(item)} style={{ padding: 0, border: "none", background: "none", cursor: "pointer" }}>
                      <Img it={item} size={48}/>
                    </button>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 11, color: PALETTE.ink, overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis" }}>{item.name}</div>
                      <div style={{ fontSize: 10, color: PALETTE.muted }}>
                        worn <strong>{wears}×</strong> · {dates.map(shortDate).join(", ")}
                      </div>
                    </div>
                    {alternatives.length > 0 && (
                      <div style={{ textAlign: "right" }}>
                        <div style={{ fontSize: 8, letterSpacing: "0.12em", color: PALETTE.muted, marginBottom: 3 }}>TRY INSTEAD</div>
                        <div style={{ display: "flex", gap: 3, justifyContent: "flex-end" }}>
                          {alternatives.map(alt => (
                            <button key={alt.id} onClick={() => (onStyleItem || onEditItem)?.(alt)} title={`Style ${alt.name}`}
                              style={{ padding: 0, border: "none", background: "none", cursor: "pointer" }}>
                              <Img it={alt} size={34}/>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* (The old REDISCOVER strip is gone — it duplicated Home's Back in
              Rotation scroller, and two resting lists on one page was exactly
              the "repetitive" the owner flagged.) */}

          {/* Challenge */}
          {challenge.length > 0 && (
            <div style={{ marginTop: 16 }}>
              <div style={label}>THE CHALLENGE</div>
              <div style={{ fontSize: 12, color: PALETTE.soft, marginBottom: 8 }}>Wear these three you skipped:</div>
              <div style={{ display: "flex", gap: 8 }}>
                {challenge.map(it => (
                  <button key={it.id} onClick={() => (onStyleItem || onEditItem)?.(it)}
                    style={{ flex: 1, padding: 0, background: "none", border: "none", cursor: "pointer", textAlign: "left" }}>
                    <Img it={it} size="100%"/>
                    <div style={{ fontSize: 10, color: PALETTE.soft, marginTop: 3, overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis" }}>{it.name}</div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}
