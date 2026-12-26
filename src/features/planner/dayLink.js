// ── A LINK TO ONE CALENDAR DAY ──────────────────────────────────────────────
// Owner, 2026-12-24: "When I click the widget, can it open atelier to the
// calendar day in which the outfit is selected?" The iPhone widget links to
// /#day=YYYY-MM-DD; App opens the Planner on that day through the same
// `plannerFocusDay` a garment's "In Your Looks" row uses.

export const DAY_HASH = "#day=";

/** The iso day in a #day= address, or null when it names no real date. */
export function dayFromHash(hash) {
  const m = /^#day=(\d{4})-(\d{2})-(\d{2})$/.exec(String(hash || ""));
  if (!m) return null;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  const iso = `${m[1]}-${m[2]}-${m[3]}`;
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === iso ? iso : null;
}
