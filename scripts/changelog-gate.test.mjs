// The merge gate's paper trail (CLAUDE.md "Before every merge", owner
// 2026-12-08). The newest CHANGELOG entry must say which readers of the
// changed code were checked, and answer the four downstream questions. A
// thinking step cannot be tested; whether it was written down can.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("the newest CHANGELOG entry names the readers it checked and its downstream", () => {
  const log = readFileSync("CHANGELOG.md", "utf8");
  const start = log.indexOf("\n## ");
  assert.ok(start >= 0, "no entries");
  const next = log.indexOf("\n## ", start + 4);
  const entry = log.slice(start, next < 0 ? undefined : next);
  assert.match(entry, /\n### Readers checked\n+\S/, "the newest entry has no `### Readers checked` section (CLAUDE.md, Before every merge, step 1)");
  assert.match(entry, /\n### Downstream\n+[\s\S]*Efficiency[\s\S]*Effectiveness[\s\S]*Speed[\s\S]*Education/, "the newest entry's `### Downstream` must answer efficiency, effectiveness, speed and education");
});
