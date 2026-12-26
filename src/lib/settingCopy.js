// ── A SETTING A SCREEN LOADS, CHANGES AND SAVES WHOLE ────────────────────────
// Her lists (brand finds, wish list, standing preferences, chat lessons, the ★
// map) are one JSON value each. A screen holds a copy, changes it and saves
// all of it, so a copy that started from a FAILED read would replace hers with
// one entry. sb.saveSettingJson guards the key; another reader's success clears
// that guard while this copy is still the empty one, so the guard that counts
// is per copy (review, 2026-12-26).
//
//   load()             → the value (the device's copy when the cloud can't say)
//   save(value, opts)  → resolves false when it did not land
//   update(change)     → `change` is a function of the current value. Until a
//                        read succeeds, changes are held and replayed on the
//                        cloud's copy, so neither side is lost.
import { useCallback, useEffect, useRef, useState } from "react";
import { sb } from "./supabase.js";

export function createSettingCopy({ key, load, save, initial, onValue = () => {}, api = sb }) {
  let value = initial;
  let based = false;      // built on a read that succeeded
  let held = [];          // changes made before that
  let chain = Promise.resolve();
  const show = (v) => { value = v; onValue(v); };
  const queue = (job) => { const run = chain.then(job); chain = run.catch(() => {}); return run; };
  const read = async () => {
    if (based) return;
    const stored = await load();
    based = !api.settingUnread(key);
    show(held.reduce((v, change) => change(v), stored));
    if (based) held = [];
  };
  return {
    value: () => value,
    start: () => queue(read),
    // → true when the cloud has it; false when it is on screen only for now
    // and goes up with the next change.
    update(change) {
      if (!based) held.push(change);
      show(change(value));
      return queue(async () => {
        await read();
        if (!based) return false;
        // `replaces`: this copy came from the cloud, whatever another reader
        // of the key has failed at since.
        return (await save(value, { replaces: true })) !== false;
      }).catch(() => false);
    },
  };
}

/** `what` names the list in the message she reads. → [value, update, { loaded, problem }] */
export function useSettingCopy({ key, load, save, initial, what }) {
  const [value, setValue] = useState(initial);
  const [loaded, setLoaded] = useState(false);
  const [problem, setProblem] = useState("");
  const ref = useRef(null);
  if (!ref.current) ref.current = createSettingCopy({ key, load, save, initial, onValue: setValue });
  useEffect(() => { ref.current.start().catch(() => {}).finally(() => setLoaded(true)); }, []);
  const update = useCallback((change) => ref.current.update(change).then(ok => {
    setProblem(ok ? "" : `Your ${what} didn't save to the cloud. Check your connection, then make your next change here to send it.`);
    return ok;
  }), [what]);
  return [value, update, { loaded, problem }];
}
