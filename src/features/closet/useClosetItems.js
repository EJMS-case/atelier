// ── THE CLOSET LIST AND ITS SAVES ────────────────────────────────────────────
// The one place the closet list changes and the one way a piece is saved.
//
// Until 2026-12-26 each writer in App rebuilt the list from the `items` its
// closure had captured. A writer that awaits (every save does) then put an old
// list back: "Remove Backgrounds" over ten pieces kept only the last one on
// screen, and an edit made while a batch ran was overwritten on the server by
// the batch's copy of the row. So:
//   · `commitItems(change)` applies a change to the list as it is NOW;
//   · `saveRow(id)` sends the row as it is NOW, one save at a time per piece,
//     so two quick saves can never arrive in the wrong order.

import { useCallback, useRef, useState } from "react";
import { sb } from "../../lib/supabase.js";
import { loadLocalItems, saveLocalItems } from "../../utils/storage.js";

/** The list with one piece patched; the same list when it isn't there. */
export function patchItem(items, id, fields) {
  return items.some(it => it.id === id)
    ? items.map(it => (it.id === id ? { ...it, ...fields } : it))
    : items;
}

/**
 * Save one row: its photo first when that is still on the device, then the row.
 * Throws when the row did not save. A photo that failed to upload is reported,
 * not thrown — the words are saved, and the piece stays `pending_sync`.
 */
export async function pushItem(item, api) {
  let image = item.image;
  let photoFailed = false;
  if (image?.startsWith("data:")) {
    try {
      image = await api.uploadImage(item.id, image);
      // The small picture is of the old photo; drop it before the new URL shows.
      await api.photoReplaced?.(item.id);
    }
    catch (e) { console.error("Photo upload failed for", item.name, e); photoFailed = true; }
  }
  await api.upsert({ ...item, image });
  return { image, photoFailed };
}

/**
 * The per-piece save queue. `read()` is the live list, `commit(fn)` changes it.
 * Exported for scripts/closet-saves.test.mjs; the app uses the hook below.
 */
export function createRowSaver({ read, commit, api }) {
  const queue = new Map(); // id → the last save started for that piece
  return (id) => {
    const run = (queue.get(id) || Promise.resolve()).catch(() => {}).then(async () => {
      const sent = read().find(it => it.id === id);
      if (!sent) throw new Error("This piece is no longer in your closet.");
      const { image, photoFailed } = await pushItem(sent, api);
      commit(items => {
        const now = items.find(it => it.id === id);
        if (!now) return items; // deleted while it saved
        return patchItem(items, id, {
          // A photo she replaced while this one uploaded stays hers.
          image: now.image === sent.image ? image : now.image,
          // Changed since this save left: the save queued behind this one
          // clears the flag.
          pending_sync: photoFailed || now !== sent,
        });
      });
      return { image, photoFailed };
    });
    queue.set(id, run);
    const done = () => { if (queue.get(id) === run) queue.delete(id); };
    run.then(done, done);
    return run;
  };
}

/** `photoReplaced(id)` drops the small picture made from a piece's old photo. */
export function useClosetItems({ photoReplaced } = {}) {
  const [items, setItems] = useState(() => loadLocalItems());
  const itemsRef = useRef(items);
  const commitItems = useCallback((change) => {
    const next = typeof change === "function" ? change(itemsRef.current) : change;
    if (next === itemsRef.current) return next;
    itemsRef.current = next;
    saveLocalItems(next);
    setItems(next);
    return next;
  }, []);
  const saverRef = useRef(null);
  if (!saverRef.current) saverRef.current = createRowSaver({ read: () => itemsRef.current, commit: commitItems, api: {
    uploadImage: (id, image) => sb.uploadImage(id, image),
    upsert: (row) => sb.upsert(row),
    photoReplaced,
  } });
  return { items, itemsRef, commitItems, saveRow: saverRef.current };
}
