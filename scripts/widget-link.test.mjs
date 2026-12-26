// ── THE IPHONE WIDGET (owner, 2026-12-24) ───────────────────────────────────
// It opens Atelier at #day=<iso>, and reads her looks through ONE database
// function (migration 0041) that may only ever show the public face of a look.
// Run: npm run test:widget-link
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dayFromHash } from "../src/features/planner/dayLink.js";

test("#day= names a real calendar day, or nothing", () => {
  assert.equal(dayFromHash("#day=2026-12-24"), "2026-12-24");
  assert.equal(dayFromHash("#day=2028-02-29"), "2028-02-29");
  for (const bad of ["", null, "#day=", "#day=2026-02-30", "#day=2026-13-01", "#day=today", "#wish=2026-12-24", "#day=2026-12-24x"]) {
    assert.equal(dayFromHash(bad), null, String(bad));
  }
});

test("0042 adds the day's plan and weather, behind the same code", () => {
  const sql = readFileSync("supabase/migrations/0042_widget_weather_and_plans.sql", "utf8").replace(/--.*$/gm, "");
  assert.match(sql, /exists \(select 1 from ok\)/);
  assert.match(sql, /length\(coalesce\(feed_token, ''\)\) >= 24/);
  assert.match(sql, /'c', c, 'w', w/);
  assert.doesNotMatch(sql, /create policy|grant select|using \(true\)/i);
  assert.doesNotMatch(sql, /\b(price_paid|brand|stylist_line|activity)\b/i);
});

test("0043 adds her arrangement and leaves jewelry out, behind the same code", () => {
  const sql = readFileSync("supabase/migrations/0043_widget_arrangement.sql", "utf8").replace(/--.*$/gm, "");
  assert.match(sql, /exists \(select 1 from ok\)/);
  assert.match(sql, /length\(coalesce\(feed_token, ''\)\) >= 24/);
  assert.match(sql, /'p', p, 'a', a/);
  assert.doesNotMatch(sql, /create policy|grant select|using \(true\)/i);
  assert.doesNotMatch(sql, /\b(price_paid|brand|stylist_line|activity)\b/i);
  const jewelry = new RegExp(sql.match(/~\* '([^']+)'/)[1], "i");
  for (const sub of ["Earrings", "Necklaces", "Jewelry", "Pins / Brooches", "Bracelets", "Rings"]) assert.match(sub, jewelry);
  for (const sub of ["Opaque", "Semi-Opaque", "Sheer", "Fishnet", "Scarves & Twillys", "Silk / Twilly"]) assert.doesNotMatch(sub, jewelry);
});

test("the feed is gated by its code and opens no table", () => {
  const sql = readFileSync("supabase/migrations/0041_widget_outfits.sql", "utf8").replace(/--.*$/gm, "");
  assert.match(sql, /exists \(select 1 from ok\)/);
  assert.match(sql, /length\(coalesce\(feed_token, ''\)\) >= 24/);
  assert.doesNotMatch(sql, /create policy|grant select|using \(true\)/i);
  assert.doesNotMatch(sql, /\b(notes|price_paid|brand|stylist_line|activity)\b/i, "the feed returns more than the look's public face");
});
