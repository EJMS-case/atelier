import { useEffect, useState } from "react";
import { s } from "../ui/styles.js";
import { CURATED_NOTES_MAX, FORMALITY_SCALE, formalityFiled, KNIT_WEIGHTS } from "../utils/item-helpers.js";
import { stripBackground } from "../lib/bgRemoval.js";
import { autoDetectItem } from "../lib/anthropic.js";
import { applyDetection } from "../features/closet/applyDetection.js";
import { blobToDataUrl, compressImage, trimTransparentBorders, PHOTO_MAX_DIM } from "../utils/images.js";
import { CATEGORY_ORDER, MISC_CATEGORY, TAXONOMY, getL3Options, getSubcatL2, PATTERNS, patternLabel, capitalizeWords } from "../constants/taxonomy.js";
import ClearableInput from "./ClearableInput.jsx";

// Per-file pipeline gate. The heavy steps — decoding a 12MP photo, the
// matte assessment after remove.bg, the transparent-border trim — all run
// pixel scans on the main thread, and seven photos processing at once froze
// the page ("you can edit any field while waiting" was a lie on iPhone).
// Two in flight keeps typing responsive while still overlapping network
// waits with canvas work. The while-loop recheck matters: a fresh caller can
// slip in between a slot freeing and its waiter resuming.
const MAX_PIPELINES = 2;
let activePipelines = 0;
const pipelineWaiters = [];
async function withPipelineSlot(fn) {
  while (activePipelines >= MAX_PIPELINES) {
    await new Promise(res => pipelineWaiters.push(res));
  }
  activePipelines++;
  try { return await fn(); }
  finally {
    activePipelines--;
    const next = pipelineWaiters.shift();
    if (next) next();
  }
}

export default function BulkAddView({ onAdd, onBack, rmbgKey, apiKey, seed = null }) {
  const [queue,      setQueue]      = useState([]);
  const [saving,     setSaving]     = useState(false);
  const [processing, setProcessing] = useState({}); // id -> "bg"|"detect"|"done"|"error"
  const [knitSuggest, setKnitSuggest] = useState({}); // id -> { weight, fit, summary } | "loading" | "dismissed"
  // A wish she bought (owner, 2026-11-22: "make it an option to add a
  // wishlist item as something I own when I select purchase"): its details
  // fill the row, and the store's photo goes through the same pipeline as a
  // photo she takes (background removal, auto-detect). A store that refuses
  // the photo leaves the details waiting for the first photo she adds.
  const [seedFields, setSeedFields] = useState(() => seed ? {
    name: seed.name || "", brand: seed.brand || "", price_paid: seed.price ?? null,
    ...(seed.category ? { category: seed.category } : {}),
  } : null);
  const [seedNote, setSeedNote] = useState(seed ? "Fetching the photo from the store…" : "");
  useEffect(() => {
    if (!seed) return;
    let live = true;
    (async () => {
      try {
        if (!seed.image) throw new Error("no photo");
        const res = await fetch(seed.image, { referrerPolicy: "no-referrer" });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const blob = await res.blob();
        if (!blob.size || !String(blob.type).startsWith("image/")) throw new Error("not an image");
        if (!live) return;
        queueFile(blob, seedFields);
        setSeedFields(null);
        setSeedNote("");
      } catch {
        if (live) setSeedNote("The store didn't share its photo. Add a photo of it below and the details carry over.");
      }
    })();
    return () => { live = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleFiles = (e) => {
    Array.from(e.target.files).forEach(file => {
      // The first photo after a wish whose store photo couldn't be fetched
      // takes the wish's details.
      const fields = seedFields;
      if (fields) { setSeedFields(null); setSeedNote(""); }
      queueFile(file, fields);
    });
    e.target.value = "";
  };

  function queueFile(file, fields = null) {
    {
      const id = `q-${Date.now()}-${Math.random().toString(36).slice(2)}`;
      // Row appears immediately with every field editable; the thumbnail
      // fills in when the downscale lands. The full-res photo never enters
      // state — one 12MP base64 string per row made every keystroke
      // re-render megabytes.
      setQueue(q => [...q, {
        id, image: "",
        // Empty, not the filename — iPhone exports name files like
        // "20962754 1680 4DD6…" which used to save as the item name.
        // AI auto-detect proposes a real title (applyDetection).
        name: "",
        category: "Tops", subcategory: "", brand: "", color: "", stylist_line: "",
        material: "", pattern: "", price_paid: null, formality: null, has_bg: false,
        detected_at: null, detection_confidence: null,
        ...(fields || {}),
      }]);
      setProcessing(p => ({...p, [id]: "bg"}));

      withPipelineSlot(async () => {
        try {
          const raw = await blobToDataUrl(file);
          // Work at the stored cap from the start: every downstream pixel
          // pass (matte assessment, border trim) and both uploads (remove.bg,
          // the detect call) shrink ~10-50x. Saved cutouts are capped at
          // PHOTO_MAX_DIM anyway, so no stored detail is lost.
          const working = await compressImage(raw, PHOTO_MAX_DIM, 0.9);
          setQueue(q => q.map(i => i.id === id ? { ...i, image: working } : i));

          // F1 — run BG removal and AI detect in parallel. Both are
          // best-effort; neither blocks the save button on failure. After a
          // successful strip we trim the transparent border so saved photos
          // don't carry empty padding into the closet grid or builder
          // collages.
          const bgP = stripBackground(working, { rmbgKey })
            .then(async r => {
              const trimmed = r.has_bg ? r.image : await trimTransparentBorders(r.image);
              const compressed = await compressImage(trimmed, PHOTO_MAX_DIM, 0.9, true);
              // is_trimmed is set when we actually ran the trim path
              // (i.e. the bg was removed). Items that retain their bg still
              // need a future trim pass once a bg removal happens.
              return { image: compressed, has_bg: r.has_bg, is_trimmed: !r.has_bg };
            })
            .catch(err => {
              console.warn("[F1] bg strip failed:", err);
              return { image: working, has_bg: true, is_trimmed: false };
            });

          const detectP = apiKey
            ? autoDetectItem(working, apiKey).catch(err => {
                console.warn("[F1] auto-detect failed:", err);
                return null;
              })
            : Promise.resolve(null);

          const [bg, detection] = await Promise.all([bgP, detectP]);

          // Apply results in a single queue update so we don't race with the
          // user's typing or the Knits auto-classifier (handleCategoryChange).
          setQueue(q => q.map(i => {
            if (i.id !== id) return i;
            let next = { ...i, image: bg.image, has_bg: bg.has_bg, is_trimmed: bg.is_trimmed };
            if (detection) {
              next = applyDetection(next, detection);
              next.detected_at = new Date().toISOString();
            }
            return next;
          }));
          setProcessing(p => ({...p, [id]: "done"}));
        } catch (err) {
          // Read/decode failure — keep the row (fields may hold typed data)
          // and let the thumbnail badge say the photo failed.
          console.warn("[F1] photo pipeline failed:", err);
          setProcessing(p => ({...p, [id]: "error"}));
        }
      });
    }
  }

  // Run knit classification when category changes to "Knits"
  const handleCategoryChange = async (id, cat, imgStr) => {
    update(id, "category", cat);
    update(id, "subcategory", "");
    if (cat === "Knits" && imgStr && apiKey) {
      setKnitSuggest(k => ({...k, [id]: "loading"}));
      try {
        // Dynamic import: a static one pulled the whole stylist/zod bundle
        // into the Add Items chunk for this one small classifier.
        const { classifyKnitAI } = await import("../lib/ai/stylist.js");
        const result = await classifyKnitAI(imgStr, apiKey);
        setKnitSuggest(k => ({...k, [id]: result}));
      } catch {
        setKnitSuggest(k => ({...k, [id]: "dismissed"}));
      }
    }
  };

  const confirmKnit = (id, suggestion) => {
    update(id, "subcategory", "Pullovers");
    update(id, "knit_weight", suggestion.weight);
    update(id, "knit_fit",    suggestion.fit);
    setKnitSuggest(k => ({...k, [id]: "dismissed"}));
  };

  const update = (id, f, v) => setQueue(q => q.map(i => i.id===id ? {...i,[f]:v} : i));
  const remove = (id)       => setQueue(q => q.filter(i => i.id!==id));

  // Needs a name AND a landed photo — rows start with image:"" until the
  // downscale finishes, and saving one would store an item with no picture.
  const savable = (i) => i.name.trim() && i.image;

  const handleSave = () => {
    const valid = queue.filter(savable);
    if (!valid.length) return;
    setSaving(true);
    const newItems = valid.map(item => ({
      ...item,
      color: capitalizeWords((item.color || "").trim()),
      material: capitalizeWords((item.material || "").trim()),
      id: `item-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      created_at: new Date().toISOString(),
    }));
    onAdd(newItems);
    setSaving(false);
    onBack();
  };

  const allDone = queue.every(i => {
    const st = processing[i.id];
    return st === "done" || st === "error" || st === undefined;
  });

  return (
    <div style={s.page}>
      <div style={s.pageHeader}>
        <button style={s.backBtn} onClick={onBack}>← Back</button>
        <h2 style={s.pageTitle}>Add Items</h2>
        {queue.length > 0 && <span style={s.queueBadge}>{queue.length}</span>}
      </div>

      {seed && (
        <div style={{...s.rmbgNotice, background:"#FFF8EC", borderColor:"#E8D5A0", color:"#5C4A1F"}}>
          ✓ Bought: <b>{seed.name}</b>{seed.brand ? ` by ${seed.brand}` : ""}. Saving it here adds it to your closet and checks it off your wish list.
          {seedNote && <div style={{ marginTop: 4 }}>{seedNote}</div>}
        </div>
      )}

      {/* Upload pipeline notice */}
      {apiKey && rmbgKey && (
        <div style={s.rmbgNotice}>
          ✦ AI auto-detect + background removal active — category, color, brand, and material fill in automatically
        </div>
      )}
      {apiKey && !rmbgKey && (
        <div style={{...s.rmbgNotice, background:"#FFF8EC", borderColor:"#E8D5A0", color:"#8B6914"}}>
          ✦ AI auto-detect active. Add a Remove.bg key in Settings for best backgrounds — otherwise photos keep their original background.
        </div>
      )}
      {!apiKey && (
        <div style={{...s.rmbgNotice, background:"#FFF8EC", borderColor:"#E8D5A0", color:"#8B6914"}}>
          Add an Anthropic API key in Settings to auto-fill category, colors, and brand from the photo.
        </div>
      )}

      <label style={s.dropZone}>
        <div style={s.dropInner}>
          <div style={s.dropIcon}>✦</div>
          <div style={s.dropTitle}>Select photos</div>
          <div style={s.dropSub}>Choose one or many at once</div>
        </div>
        <input type="file" accept="image/*" multiple onChange={handleFiles} style={{display:"none"}}/>
      </label>

      {queue.length > 0 && (
        <>
          <div style={s.queueList}>
            {queue.map(item => {
              const status = processing[item.id];
              // Holding room (Misc): name + photo + nothing else. Same
              // collapse as EditItemView — none of these fields are read for
              // an item that will never be styled. Misc is only ever chosen
              // by hand here; the AI can't propose it (STYLING_TAXONOMY).
              const isMisc = item.category === MISC_CATEGORY;
              return (
                <div key={item.id} style={s.queueRow}>
                  {/* Thumbnail with status overlay */}
                  <div style={s.queueThumb}>
                    {/* Empty until the downscale lands; queueThumb's surface
                        color is the placeholder, the overlay spinner sits on
                        top either way. */}
                    {item.image && <img src={item.image} alt="" style={s.queueThumbImg}/>}
                    {status === "bg" && (
                      <div style={s.thumbOverlay}>
                        <span style={s.spinnerSm}/>
                      </div>
                    )}
                    {status === "done" && (
                      <div style={{...s.thumbOverlay, background:"rgba(61,122,78,0.55)"}}>
                        <span style={{color:"#fff",fontSize:14}}>✓</span>
                      </div>
                    )}
                    {status === "error" && (
                      <div style={{...s.thumbOverlay, background:"rgba(192,57,43,0.7)"}}>
                        <span style={{color:"#fff",fontSize:11}}>failed</span>
                      </div>
                    )}
                    {item.has_bg && status === "done" && (
                      <div style={{position:"absolute",top:4,left:4,background:"rgba(139,105,20,0.9)",color:"#fff",fontSize:9,padding:"2px 5px",borderRadius:3,fontWeight:600}}>BG</div>
                    )}
                  </div>

                  <div style={s.queueFields}>
                    <ClearableInput style={{...s.input,...s.queueInput,fontWeight:500}}
                      placeholder="Name *" aria-label="Name" clearLabel="Clear name" value={item.name}
                      onChange={v=>update(item.id,"name",v)}/>
                    <div style={s.queueRow2}>
                      <select style={{...s.select,...s.queueSelect}} value={item.category}
                        onChange={e => handleCategoryChange(item.id, e.target.value, item.image)}>
                        {CATEGORY_ORDER.map(c=><option key={c}>{c}</option>)}
                      </select>
                      {!isMisc && TAXONOMY[item.category]?.length > 0 && item.category !== "Knits" && (() => {
                        const l2 = getSubcatL2(item.category, item.subcategory);
                        const l3Options = getL3Options(item.category, l2);
                        const l3Val = (l2 && l2 !== item.subcategory) ? item.subcategory : "";
                        return (
                          <>
                            <select style={{...s.select,...s.queueSelect}} value={l2}
                              onChange={e => update(item.id, "subcategory", e.target.value)}>
                              <option value="">Subcategory</option>
                              {TAXONOMY[item.category].map(opt => <option key={opt}>{opt}</option>)}
                            </select>
                            {l3Options.length > 0 && (
                              <select style={{...s.select,...s.queueSelect}} value={l3Val}
                                onChange={e => update(item.id, "subcategory", e.target.value)}>
                                <option value="">— Type —</option>
                                {l3Options.map(opt => <option key={opt}>{opt}</option>)}
                              </select>
                            )}
                          </>
                        );
                      })()}
                    </div>
                    {/* Knit classification prompt */}
                    {!isMisc && item.category === "Knits" && (() => {
                      const ks = knitSuggest[item.id];
                      if (ks === "loading") return (
                        <div style={s.knitPrompt}>
                          <span style={s.spinnerSm}/> Classifying knit…
                        </div>
                      );
                      if (ks && ks !== "dismissed") return (
                        <div style={s.knitPrompt}>
                          <span style={s.knitSugText}>This looks like a <strong>{ks.summary}</strong> — is that right?</span>
                          <div style={{display:"flex",gap:6,marginTop:6}}>
                            <button style={s.knitConfirm} onClick={() => confirmKnit(item.id, ks)}>Confirm ✓</button>
                            <button style={s.knitEdit} onClick={() => setKnitSuggest(k => ({...k, [item.id]:"dismissed"}))}>Edit</button>
                          </div>
                        </div>
                      );
                      if (!ks || ks === "dismissed") return (
                        <div style={s.queueRow2}>
                          <select style={{...s.select,...s.queueSelect}} value={item.knit_fit || ""}
                            onChange={e=>update(item.id,"knit_fit",e.target.value)}>
                            <option value="">Fit</option>
                            {["Cropped","Oversized"].map(v=><option key={v}>{v}</option>)}
                          </select>
                          <select style={{...s.select,...s.queueSelect}} value={item.knit_weight || ""}
                            onChange={e=>update(item.id,"knit_weight",e.target.value)}>
                            <option value="">Weight</option>
                            {KNIT_WEIGHTS.map(v=><option key={v}>{v}</option>)}
                          </select>
                        </div>
                      );
                      return null;
                    })()}
                    {!isMisc && (<>
                    <div style={s.queueRow2}>
                      <ClearableInput style={{...s.input,...s.queueInput}} wrapStyle={{width:"100%"}} placeholder="Color"
                        aria-label="Color" clearLabel="Clear color" autoCapitalize="words"
                        onBlur={() => update(item.id,"color",capitalizeWords(item.color))}
                        value={item.color} onChange={v=>update(item.id,"color",v)}/>
                      <ClearableInput style={{...s.input,...s.queueInput}} wrapStyle={{width:"100%"}} placeholder="Brand"
                        aria-label="Brand" clearLabel="Clear brand"
                        value={item.brand} onChange={v=>update(item.id,"brand",v)}/>
                    </div>
                    {/* Same fields + widgets as EditItemView, inline — so a
                        bulk-added piece doesn't need a second editing pass. */}
                    <div style={s.queueRow2}>
                      <ClearableInput style={{...s.input,...s.queueInput}} wrapStyle={{width:"100%"}} placeholder="Material (Silk, Wool…)"
                        aria-label="Material" clearLabel="Clear material" autoCapitalize="words"
                        onBlur={() => update(item.id,"material",capitalizeWords(item.material))}
                        value={item.material} onChange={v=>update(item.id,"material",v)}/>
                      <select style={{...s.select,...s.queueSelect}} value={item.pattern}
                        onChange={e=>update(item.id,"pattern",e.target.value)}>
                        <option value="">Pattern</option>
                        {PATTERNS.map(p=><option key={p} value={p}>{patternLabel(p)}</option>)}
                        {item.pattern && !PATTERNS.includes(item.pattern) && <option value={item.pattern}>{patternLabel(item.pattern)}</option>}
                      </select>
                    </div>
                    <div style={s.queueRow2}>
                      <input type="number" min="0" step="1"
                        style={{...s.input,...s.queueInput}} placeholder="Price paid (USD, optional)"
                        value={item.price_paid ?? ""}
                        onChange={e=>update(item.id,"price_paid", e.target.value === "" ? null : Number(e.target.value))}/>
                      {/* Formality, on the Edit screen's scale (owner, 2026-10-07:
                          "add the formality tag to the page where I'm adding a
                          new garment"). The photo read proposes a value
                          (applyDetection); she keeps or changes it here. A
                          number or null — never "" — so the smallint column
                          takes it. */}
                      <select style={{...s.select,...s.queueSelect}} value={formalityFiled(item) ?? ""}
                        aria-label="Formality"
                        onChange={e=>update(item.id,"formality", e.target.value === "" ? null : Number(e.target.value))}>
                        <option value="">Formality (not filed)</option>
                        {FORMALITY_SCALE.map(([v,label])=><option key={v} value={v}>{v} · {label}</option>)}
                      </select>
                    </div>
                    {/* The stylist line is the one text field a piece has
                        (owner, 2026-09-18) — what every prompt and classifier
                        reads, capped at what they read. A piece added with
                        none is picked up by the Style Profile sweep. */}
                    <textarea rows={2} maxLength={CURATED_NOTES_MAX}
                      style={{...s.input,...s.queueInput, minHeight:52, resize:"vertical", fontFamily:"inherit", lineHeight:1.4}}
                      placeholder="Stylist line — what the AI reads, rooms included (e.g. burgundy cropped merino cardigan; work or elevated casual)"
                      value={item.stylist_line} onChange={e=>update(item.id,"stylist_line",e.target.value)}/>
                    </>)}
                  </div>
                  <button style={s.queueRemove} onClick={()=>remove(item.id)}>✕</button>
                </div>
              );
            })}
          </div>

          <div style={s.queueActions}>
            {!allDone && (
              <p style={{fontSize:12,color:"var(--color-text-muted)",textAlign:"center",margin:"0 0 8px"}}>
                Cleaning photos & auto-detecting details… you can edit any field while waiting
              </p>
            )}
            <button style={{...s.btnPrimary,width:"100%"}}
              onClick={handleSave}
              disabled={saving || !queue.some(savable)}>
              {saving
                ? <><span style={s.spinnerSm}/> Saving…</>
                : `Save ${queue.filter(savable).length} item${queue.filter(savable).length!==1?"s":""} to Wardrobe`}
            </button>
            <button style={s.btnSecondary} onClick={onBack}>Cancel</button>
          </div>
        </>
      )}
    </div>
  );
}
