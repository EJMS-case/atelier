# Changelog

Tracks per-feature work toward Fits-parity. Dates are YYYY-MM-DD.

## [Unreleased] — Style Me takes a second look; no stockings under a maxi — 2026-12-27

### Why

Owner: *"Why doesn't "style me" use the same rules as "evaluator"?"* Both read THE STANDARD since 10-20, but nothing scored what Style Me built, and Style Me still carried taste as hard limits. She agreed to both fixes: *"Yes make those changes."* Then: *"Also, I never need stockings with maxi skirts or dresses. The cut-out skirt is the exception but I can add that on my own. This is a hard rule!"*

### Changed

- **The second look** (`utils/second-look.js`, wired in `runValidatedLooks`). Each look is scored once more on `SCORE_SCALE`, with the same LOOK FACTS Evaluate reads, before she sees it. 8 or higher ships untouched. Under 8, the stylist changes as few pieces as it takes. The change is refused, and the original ships, if it uses a piece that isn't there, is resting, or is in her other look; drops a piece she asked for; or fails any hard check. One read, never a loop. A read that fails or passes 15 s ships the original. Not in Lounge, Active or Travel Day.
- **Nothing shows until the read is back.** Finished looks are held, and reach her if the rest of the tap fails. A connection that drops after the look arrived whole no longer builds it again.
- **Statement pieces are taste.** HC8 and its check are gone, along with the 3–6 item ceiling in the wording; two statements are fine when one leads. Still firm: the structure of a look, her office dress, blazers open, her weather and filter choices, sets, dresses worn alone, her notes. The trip packer's instant draft still keeps to one, because it has no eye.
- **No stockings under a maxi, anywhere.** `isMaxiHem` reads what she filed, then the name and line. `withoutMaxiStockings` runs in the packer, a trip day and the trip pass; Style Me fails and drops them; Evaluate can't offer them; every prompt that asks for tights says so. The cut-out skirt gets none from the app either, and a pair she adds there is never criticised. Naming both the maxi and the stockings in a request counts as her adding them.
- **Include Stockings** needs a mini or midi in the pool, and yields to a maxi she named.

### Readers checked

- `checkHosieryPairing`, `checkIncludeToggles`: `runAllChecks` and the stream gate; both now pass what she named. `runAllChecks` is also read by `standard.readLook` (Evaluate, chat), which skips the finding for a cut-out maxi.
- `checkStatementCount` / `statement_count`: `runAllChecks`, `AGAINST_TYPES`, `advisoryPhrasing`; all removed. `isStatementPiece`: LOOK FACTS and the packer, unchanged.
- `LooksTool` / `LooksResponseSchema`: the validator only. `score` is optional and ignored by generation.
- `generateValidatedLooks`: `stylist.js` and the live matrix script (which passes no `secondLook`, so it runs as before). `onLook`: App, whose final set replaces whatever streamed.
- `SCORE_SCALE`: moved to `standardLines.js`, re-exported by `standard.js` for Evaluate and the chat.
- `STYLE_ME_LAST_KEY`: the learning card only.
- `resolveEvalMoves`: the builder. `acceptTripStyle`: `styleTrip`. `STANDING_PREFERENCES`: Style Profile and the prompts.

### Nothing undone

- 12-08 cache: the preamble and inventory are still byte-stable (`rotation.test`). The second look repeats the generation's model, tool, effort and leading blocks exactly, and a test holds that. The request is now cached too, so it is read back, not re-sent.
- 12-08 anti-repeat: a fix can't bring in a resting piece. 11-22 no booties and the office layer: both completions run on the fixed look. 12-26 shoes: a fix without shoes is refused.
- 09-11 speed: effort stays `low`. This does add a wait, which she agreed to.
- 10-20 shared standard: this finishes it.

### Second review

A fresh reviewer read the diff and reported nine issues; all nine are fixed, each with a test:

- A held look passed only the quick stream checks, so a dropped connection could ship two pairs of shoes, or looks without the piece she named. Held looks now take the full checks first, and a retry that finds nothing gives her the one already in hand.
- A maxi with stockings could end in an error. The stockings now come straight off, a bag takes their place in a three-piece look, and with Include Stockings on, the hem becomes a mini or midi. Naming a maxi with that toggle on no longer blocks the shoe repair.
- Pinning a maxi and stockings for a trip means packing both, not wearing them together.
- Evaluate could swap a maxi in over stockings already on the canvas.
- Her saved "Skirts and dresses are winter-viable with tights" preference would have stood beside the new wording. `REWORDED_PREFERENCES` replaces a reworded seed in place, on her next open; one she deleted stays deleted. No row was edited by hand.
- "Under a full-length coat" in a line is not a maxi hem. A piece she named for both looks is no longer listed as unavailable in the second look.

### Live rows

Read 2026-12-27: 17 pieces are maxis to the app (5 skirts, 7 dresses filed Maxi, both Virgo sweater dresses by their lines, 3 gowns). The Fringe gown (line: midi) and the Cable Knit dress (no length) are not. The newest 25 Style Me taps took 9 to 23 s when the connection held.

### Downstream

- **Efficiency:** one more call per look; the closet and photos are read from the cache, and an 8 answers with a number, not a look.
- **Effectiveness:** reaches Style Me's looks. Trips and the packer get the stockings change but not the second look.
- **Speed:** a longer wait per tap. **Not measured:** there is no API key in the session. The timing row (`secondLook`: score, outcome, ms) and the learning card show it from her first tap.
- **Education:** the learning card shows each look's score and whether it was improved.

## [Unreleased] — The widget draws each look as she arranged it, and the day link goes live — 2026-12-26

### Why

Owner: *"Do you think it can show the outfit like it does in planner view? The way I arrange it?"*, then *"you can remove the jewelry. Keep stockings!"* And a tap on the widget opened Home, not the day: the 12-24 day link had never been merged.

### Changed

- **Migration 0043 (applied live 2026-12-26)** replaces `widget_outfits` in place. Each look also carries `a`: her arrangement, back to front, as `[piece key, x, y, w, h, flip]` in percent of the builder's 3:4 canvas; null when the day has no hand-made one. Only builder layouts count (every entry has a `z`), the same test `EditorialCollage` makes.
- **Jewelry is left out of the feed** (Accessories filed as earrings, necklaces, jewelry, brooches, bracelets, rings). Stockings, belts, bags and scarves stay. The app itself still shows jewelry everywhere.
- **`#day=` and migrations 0041–0042 (entries below) merge with this.** Both migrations were already live.

### Readers checked

- `widget_outfits` → the `widget-feed` edge function (passes the reply through, no change) → the "Atelier Today" widget, which draws `a` in every Home Screen size and falls back to even tiles when it is null. No reader in `src/`.
- `planned_outfits.layout_data` / `outfit_logs.layout_data`: read only, in `CalendarView.layoutFor`'s order (the plan's, else its log's).
- `plannerFocusDay`, `view` / `viewRef`, `window.location.hash`: as named in the 12-24 entry; rechecked after merging the two audit PRs.

### Nothing undone

- 0026–0031, 0038, 0041, 0042: the code check, the 14-day window and the grants are unchanged; no table is opened.
- 10-04 planner square: untouched. The widget copies what it shows. The collage engine still never drops a piece; the jewelry choice lives in the feed alone.
- Live rows: 11 looks in the window, all 11 with an arrangement that places every piece the look lists; a wrong code still gets null.

### Downstream

- **Efficiency:** no AI call; about 30 bytes per piece in the feed.
- **Effectiveness:** the widget and the planner show the same look. Generation is untouched.
- **Speed:** about 1 KB in the boot chunk, for the day link.
- **Education:** none. The widget only reads.

## [Unreleased] — Code audit, part 2: the clean-up — 2026-12-26

### Why

Owner: *"Run an audit of the code and clean it up please."* Part 1 fixed the bugs; this removes what nothing uses and corrects what was untrue.

### Changed

- **Wish list text was wrong.** It said Style Me, the chat, Evaluate and trips read your wishes. They haven't since 2026-11-22: only shopping does, and it says so now.
- **Home's "today" card** redraws when the closet finishes loading; a piece from the other closet could be missing until the next visit.
- **Removed:** a second `describeLookLine` (Style Me now uses `learning.js`'s), recap's copy of `sigOf`, the sampler's unused `filterByWeather` option, `formatInventory`'s old per-tap "just shown" tag (it rides the request since 12-08), `sb.fetchStylistChats`, a try/catch that only rethrew, an `if` that was always true, an unused icon, unused imports and re-exports.
- **Comments** that described the closed anon-key hole, stored wear counts and old wish behaviour.
- **Dependencies:** `zod` 4.6.7, `@supabase/auth-js` 2.121, `npm audit fix`; `@babel/parser` and `@babel/traverse` declared (a test imports them). Known alerts went from 13 to 4. The four left are the local dev server (needs a new major of Vite) and the copy of zod inside the background remover, which only reads its own settings.

### Readers checked

- `describeLookLine`: Style Me's loved, disliked and recent lines, and `learning.js`. Same words as before.
- `formatInventory`: Style Me and the live matrix script; neither passed the option.
- `sampleClosetItems`: Style Me is the only app caller and never passed `filterByWeather`.
- `sigOf`: recap's candidates.
- No other readers for what was deleted (checked with knip and grep).

### Nothing undone

- 12-08 cached inventory: three whole Style Me requests, built before and after this change, are byte-identical. 11-22 wishes stay out of every look; only the text changed.
- Live rows: none read or written by this change; the 608 pieces are untouched.

### Downstream

- **Efficiency:** slightly less code; no prompt or network change.
- **Effectiveness:** the wish list says what it does.
- **Speed:** unchanged.
- **Education:** unchanged; every signal still flows through `learning.js`.

## [Unreleased] — Code audit, part 1: saves that lost data, and looks that broke — 2026-12-26

### Why

Owner: *"Run an audit of the code and clean it up please."* This part is the bugs. The clean-up (dead code, stale comments, dependencies) follows in its own PR.

### Fixed: saves

- **The closet list has one writer** (`features/closet/useClosetItems.js`). Each save used to put back the list it had captured before it waited: a batch of ten background removals kept only the last on screen, and an edit made during a batch was overwritten. Saves now run one at a time per piece and send the piece as it is at that moment.
- **A failed read is no longer "nothing there".** Planner, trip, saved-look and photo reads throw. A failed read of a day used to let the next save replace that whole day.
- **A list a screen saves whole** (★ to bring next time, wish list, brand finds, your preferences, chat lessons) goes through `lib/settingCopy.js`: changes made after a failed read are replayed on the stored list instead of replacing it. A save that fails says so.
- **Trip days**: one save at a time per day, the day re-read before Atelier styles it; the saved arrangement and linked look go only when the first look's pieces change.
- **♥ then Save on one Style Me card is one saved look**, also after a failed try.
- **A replaced photo drops its old thumbnail wherever it uploads**, Force Sync included.
- **The planner refetches after something was written to it while it was closed.**

### Fixed: looks

- **Style Me never ships a look with no shoes** because the bootie swap found nothing or a retry came back broken. The swap reaches past the room's shoes before giving up.
- **Trip styling has room to answer**: 28,000 tokens and 5 minutes. Live: the 2026-12-24 run spent all of its ~11,900 tokens thinking and returned no looks.
- **An empty answer is retried**, and a retry names your requested pieces by the ids the stylist can see.
- **The prompt stopped contradicting itself** on short sleeves in the cold, on "one of the 3 looks" when one is asked for, and on whether the trend brief was researched.
- **On a trip, Style Me and Home read the weather where you are.** They read the home closet's.
- **A run about a different look takes over** in Evaluate; the old answer can't appear on the new look.
- The 3-day anti-repeat counts New York days.

### Readers checked

- `items` / `setItems`: every writer in `App.jsx` goes through `commitItems` / `saveRow`; no other file writes the list.
- `fetchPlansBetween`, `fetchAllPlans`, `fetchTripsBetween`, `fetchOutfitLogs`, `listStorageImages`, `deletePlan` (now throw): App, CalendarView, TripDetailView, LooksView, OutfitHistory, StyleProfileView, SettingsView, `learning.js`, `displaced.js`. Each keeps what it had, says so, or passes the error up.
- `getSettingJson` / `saveSettingJson`: brand finds, wish list, ★ map, verdicts, gaps, standing preferences, lessons, trend brief, share link, Brand Atlas, rotation.
- `refreshWearData` can resolve `null`: its two readers in App handle it.
- `planRowOver`, `displacedLogRows`: the builder save, the day sheet, new trips.
- `personalGrounding({ wardrobe })`: chat, Evaluate, trips, discovery.
- `startRun({ about })`: Evaluate and the trip preview; other runs pass none and behave as before.

### Nothing undone

- 12-08 anti-repeat and cached inventory: intact; per-request words still ride `dynamicBody`, and `rotation.test` holds byte-identity.
- 11-22 "no booties with skirts": still held by the swap. It now has more shoes to choose from, never fewer.
- 11-12 a look owns its occasions, 10-04 planner loads what the grid shows: intact (the walk's REST-log check passes).
- 12-26 background removal: intact; its failure alert is unchanged.
- Live rows: 608 pieces, 178 planned days, 225 saved looks, 1 active trip, 11 photos left to re-crop. Nothing was written to her data.

### Review

A fresh reviewer read the diff and found nine problems; all nine are fixed here. The worst two were in this diff: restyling a trip would have emptied packed rows from the suitcase, and one failed read at launch would have hidden every heart.

### Tested

- New suite `test:saves`; cases added to the watchdog, hem-shoes, background-run, wear-stats and trip-pool suites. The walk opens every screen with mocked data. Not tested on an iPhone or with live Anthropic calls.

### Downstream

- **Efficiency:** one extra read of a day before Atelier styles it. A trip run may use more tokens than before; it used to use them and return nothing.
- **Effectiveness:** shoes, arms and requested pieces hold in Style Me; the trip pass finishes.
- **Speed:** no added wait on a tap. A trip run may take up to 5 minutes, in the background.
- **Education:** hearts, edits and lessons survive a bad connection, so what Atelier learns from is complete. Editing a worn look updates that day's record.

## [Unreleased] — Background removal without Remove.bg — 2026-12-26

### Why

Owner's screenshot: *"Remove.bg error: API Sunset."* Remove.bg shut its API on 2026-12-01. The backup (an in-browser model) also stopped on her phone, and the app told her to check her credits. She asked for a built-in cutter, tested first.

### Changed

- **A built-in cutter for store photos** (`utils/flat-backdrop.js`): reads the backdrop's colour off the border and removes it inward, with its soft shadow and the gaps inside handles, and un-blends the edge so no halo stays. It declines when unsure (busy, faint edge, folds in what it removed, ragged) and the model tries instead.
- **Remove.bg is gone**: the call, the Settings key card, the App/Edit/Add Items props, the stored key on each device, and the advice about credits.
- **A photo already cut out is kept as it is.** Add Items flattened a transparent PNG to JPEG, which paints a clear background black; it stays a PNG now.
- **A failure records why** (`ai_errors`, kind `bg_removal`: which step declined, and the model's error).
- Settings' batch counts a skipped photo as it goes; a skip on the last photo was missing from the total.

### Tested

- Real photos: the Contour bodysuit (from her screenshot), the Hailee cardigan and the Hailee joggers all cut cleanly in about 0.6 s in desktop Chromium.
- 169 of her own cutouts, each placed on white, grey and a shaded backdrop with a shadow (507 photos). It cut 355 and declined 152. No clothing lost more than 2% of itself; two belts lost 2.5–4%. A shadowed gap inside a handle or belt loop can stay behind. Limits were set on half the pieces and checked on the other half; the last one (`RAGGED_MAX`) was tightened after seeing silver hoops fail in that second half.
- Not tested: Safari on an iPhone. The model's failure there is not reproduced or fixed, only logged.

### Readers checked

- `stripBackground` → `EditItemView`, `BulkAddView`, `SettingsView`'s batch. All three read `has_bg` and `image`; only Edit reads `reason`. The `rmbgKey` option and `rmbg_error` are gone from all of them.
- `loadRmbgKey` / `saveRmbgKey` → `App.jsx` only; removed. `SettingsView.onSave` is now `(key, opts)`, with `App.jsx` its one caller.
- `styles.rmbgNotice` → Add Items only; renamed `notice`.
- `compressImage`, `detectTransparency`, `assessCutout`: unchanged.

### Nothing undone

- 2026-08-19 (the ghost-matte gate, the button that never locks): both hold, for the cutter's result too.
- Live rows: 2 pieces have `has_bg = true` (the Hailee pair). Nothing was written to her data.

### Downstream

- **Efficiency:** no network call for a plain backdrop; the cutter adds a few kB, no dependency.
- **Effectiveness:** store photos cut again; unsure ones keep the original.
- **Speed:** about half a second on a desktop, against about 20 s for the model.
- **Education:** none. No styling surface reads this.

## [Unreleased] — The widget shows the weather and what she typed — 2026-12-25

### Why

Owner: *"Can you include the weather selected and anything I put in the occasion?"*

### Changed

- **Migration 0042 (applied live 2026-12-25)** replaces `widget_outfits` in place. Each look also carries `w` (the weathers she picked, plural first) and `c` (the day's `notes`: the builder's "What you're doing" line). Code check, 14-day window and grants are unchanged. 0041 kept notes out on purpose; she asked for them, so the feed address now shows those lines too.

### Readers checked

- `widget_outfits` → the `widget-feed` edge function (passes the reply through, no change) → the "Atelier Today" widget. No other readers.
- `planned_outfits.notes` / `weather` / `weathers`: read only, as `tagsFor` reads them.

### Nothing undone

- 0026–0031, 0038, 0041: no policy or table grant is added; a wrong code still gets null (checked live). Live feed: 11 looks, 9 with a typed plan.

### Downstream

- **Efficiency:** no AI call; two short fields per look.
- **Effectiveness:** the widget says what the day is for and its weather. Generation is untouched.
- **Speed:** nothing added to the app.
- **Education:** none. The widget only reads.

## [Unreleased] — The iPhone widget reads the planner, and opens on the day — 2026-12-24

### Why

Owner: *"Without a big pull and tokens from Claude chat, can the atelier app send the widget information when things are saved? When I click the widget, can it open atelier to the calendar day in which the outfit is selected?"*

The "Atelier Today" widget was filled once a morning by a scheduled Claude session, so a look saved at night showed up the next day.

### Changed

- **Migration 0041 (applied live 2026-12-24): `widget_outfits(feed_token)`**, the 0040 pattern: one security-definer function, no policy, no table grant. It returns dates, occasions, piece names and photo file names for 14 days either side of today, only for the code in `user_settings.widget_feed`.
- **Edge function `widget-feed`** (deployed) serves it at an address the widget can GET with no key. It asks as `anon`; the database checks the code. She agreed to the address needing no login (2026-12-24). To turn it off: delete the `widget_feed` row.
- **`#day=YYYY-MM-DD` opens the Planner on that day** (`features/planner/dayLink.js`), cold or with Atelier already open.

### Readers checked

- `plannerFocusDay` → `CalendarView`'s `focusDay`, read once on mount and consumed. Set by Home's `onOpenDay`, the Edit screen's `onOpenDay`, and now the link. The first two are unchanged; `key={plannerLinkKey}` only changes on a day link that arrives while the app is open.
- `view` / `viewRef` initial value → `setView` and the closet scroll restore. A `#wish=` still wins and lands on the wish list.
- `window.location.hash` → `main.jsx` (`#list=`, renders instead of App) and `#wish=`. `dayFromHash` matches neither.
- `planned_outfits.outfits` and `wardrobe_items` are only read by the new function.

### Nothing undone

- 0026–0031 and 0038: every table stays pinned to her and `anon` holds no table grant.
- The planner still loads only the grid it shows; a linked day opens its own month.

### Downstream

- **Efficiency:** no AI call. The daily Claude session that fed the widget is retired.
- **Effectiveness:** the widget shows what the calendar holds. Generation is untouched.
- **Speed:** nothing added to a save; about 1 KB in the boot chunk.
- **Education:** none. The widget only reads.


## [Unreleased] — A set of two rows puts both on the builder canvas — 2026-12-24

### Why

Owner: *"I went to add a set in my Arizona closet and only one piece of the set appeared in builder mode."*

Her Popflex top and pant are both filed under category "Sets", so both belong to the builder's SET slot, and that slot held one piece: the pant replaced the top. The card counted 2 pcs and could never read as fully picked. Live: 4 sets are filed this way (Popflex in Arizona; Fast Break Purple, L*Space and Tularosa in NYC). The other sets are filed as Athleisure, Tops or Bottoms, whose slots already hold several, so they worked.

### Changed

- **The SET slot holds several pieces**, like every slot but Dress. The rule and its one `addToSlot` live in `features/builder/slots.js`, used by the set tap, the single tap and an applied evaluator move.
- **A set's halves land as a top and a bottom** (`boxSlotFor`), not both in the full-length box. A two-piece photographed as one keeps the full box.
- Reopening a look that holds both halves keeps both; it silently dropped the second, and a save would have written the loss back. Live: no saved look or planned day holds two "Sets" pieces, so nothing was lost.
- Tapping a second one-piece set now adds it beside the first instead of replacing it, the way shoes and bags do. Tap the first again to take it off.

### Readers checked

- `MULTI_SLOTS` → `initialSelections` (reopen), `defaultPosFor`, and `addToSlot`'s three callers (`toggleSet`, `togglePick`, `applyMove`). All in the builder.
- `DEFAULT_POSITIONS` / `DEFAULT_Z` → `defaultPosFor`, `fitBoxToImage`, the canvas, the new-piece-on-top effect, `buildLayoutData`. All read through `boxSlotFor`. Slots other than SET get the same box as before.
- `coversLowerHalf` (`style-filters.js`) is exported, not changed. Its other reader is the "Only …" toggles.
- `slotForItem` is unchanged, so the sampler, packer, trips and validator are too. Saved cards draw `layout_data` or `buildCollageLayout`, which already reads a set's halves by name.

### Nothing undone

- 2026-10-04 (a new piece lands on top and is active), 2026-10-02 (a piece sent behind still paints) and ⇋ Flip: their walk steps pass.
- Saved arrangements restore by piece id and keep their own boxes and order.

### Downstream

- **Efficiency:** no new calls, no prompt change.
- **Effectiveness:** Evaluate, the chat and the saved look now see the whole set. Generation is untouched.
- **Speed:** unchanged.
- **Education:** a saved set teaches as both its pieces, not half of it.

## [Unreleased] — An independent review of today's five PRs, and a gate before every merge — 2026-12-08

### Why

Owner: *"Do these changes break anything else in the app? Is everything speaking to the same places and consistent? Are my outfit suggestions going to suck now? … How do we make sure this isn't the case moving forward?"*

A fresh agent reviewed today's work (#326–#330) from the diff and the code, without my conclusions. It confirmed nine problems. One was a regression I caused: #327's cache made "don't re-suggest what you wore in the last 3 days" a line in the request instead of a guarantee, hours after #326 fixed it.

### Changed

- **Worn in the last 3 days stays out of Style Me's inventory again** (`closet-sampler.js`, the stable path). It comes back only when she names it, when hosiery or an Include toggle asks for it, or when removing it would leave a group below a working floor (6 tops, 4 bottoms, 2 dresses, 3 layers, 4 shoes, 4 bags, 5 accessories). The cache still holds: the inventory changes only when her wear record changes, not on every tap.
- **When the app adds or swaps a piece itself, it prefers one that isn't resting.** This covers the office layer, a shoe, an Include, a slot swap, and the no-bootie-under-a-hem swap. It falls back to a resting piece only when nothing fresh fits. `rested` on the learning card is now counted on the look she sees, after those steps.
- **"my navy blazer + white jeans" is two pieces, not a Navy + White pairing.** A "+" reads as a pairing only when the words beside it are colours. The pairing is cut at the first dash, comma or "with…", so "Black + Brown — build the look around that pairing" still reads.
- **"great for all work events" names Work.** "Any / all / every … occasion(s) / event(s)" means *anywhere* only when no room word sits inside the phrase. Live: 32 lines carry the phrase, and 1 names a room.
- **Formality read from her line beats the category.** An Occasionwear piece whose line says "dinner, date night" reads as dinner (4), not gown. Black tie still reads 8.
- **The style read includes looks she saved but never dated** (builder saves, Style Me ♥), once each, still tagged `[built by you]`. Reading `lookHistory` alone had dropped all of them. Live: 151 undated logs, 24 of them builder saves. `source_count` still counts dated looks only, the same list App's stale check counts.
- **The doctor reads a day's looks through `outfitsOf`.** It had joined the stale `items` mirror onto `outfits` and flagged pieces she had already taken off the day. Live: 140 rows still carry a mirror.
- **A Style Me tap that comes before the wear record has loaded waits for it.** The fetch is shared, so this adds no extra call. The 3-day anti-repeat is now read at each tap instead of once at mount, so a look logged after opening the app counts straight away. Home's *Most worn* and *Back in Rotation* stay empty until the record lands, rather than flashing the archived columns.
- **Labels:** the sitting-out line says "or a near-twin was". The lower-half counts say "this time". The prompt's `f#` says "what she filed, or read from her line".
- **The merge gate** (CLAUDE.md, *Before every merge*): readers checked, nothing undone, live rows, an unanchored review for any generation change, and how quality will be seen. `test:changelog-gate` fails the newest entry if it lacks *Readers checked* or the four Downstream lines.

### Readers checked

- `pairInText` → `pairingInRequest` (Style Me's pairing block, `resolveRequestedPieces` / the Style Me panel) and `matchesPairSideText` (chat, Evaluate), which reads sides only and is unchanged. Home's Color Stories sends "Color-block A + B", which still reads.
- `stripAnyRoom` / `noteNamesOccasion` → `lineWearsTo`, the sampler's room gates, `formalityFromLine`, the packer, `eligibleForTripDay`. All read through the same function.
- `formalityFromLine` → `formalityOf` (every formality gate: sampler, packer, LOOK FACTS, Casual ordering, trip stylist) and the learning card's "read from your line" count. Filing screens read `formalityFiled`, which is unchanged.
- The completion candidate lists → `salvageBySwappingItems`, `salvageByAddingShoes`, `salvageByAddingIncludes`, `completeOfficeCoverage`, `completeHemShoes`. The streamed-look path passes `completionCtx`, so it gets the same preference. `checkIncludeToggles` (a check, not a completion) is deliberately unchanged.
- `generateStyleFingerprint` rows → only the prompt. `source_count` → App's stale check and the learning card, both comparing against `lookHistory`.
- `defaultPlanItemIds` → `looksReachable` (doctor, `pool-invariants.test`).
- `recentlyWornItems` → `sampleClosetItems` only. The mount state is gone; it is computed per tap via `recentlyWornIds` in `wearApi.js`.
- `applyWearStats` with null stats → Home (now guarded), Style Me (now waits). Style Insights, Shopping and the closet's Last Worn filter open after navigation, by which point the record has loaded. They still pass items through if it hasn't, which is noted, not changed.

### Nothing undone

- #326 (3-day anti-repeat, pairing read, most worn): the anti-repeat is a guarantee again, inside #327's cache.
- #327 (cache): byte-stable per room and wear record. `rotation.test` still holds byte-identity across taps.
- #328 (one copy each): the doctor now follows the same one-copy rule.
- #330 (learning card): `rested` is counted after the completions.
- Owner preferences, office layer and open blazer, are intact. The office layer still goes on; it now prefers a fresh layer.

### Downstream

- **Efficiency:** the cached inventory changes when the wear record changes (a log or unlog), not per tap. The fingerprint prompt grows by up to ~150 short lines, on a call that runs once per 10 new looks. There are no new network calls: the Style Me wait reuses the in-flight fetch.
- **Effectiveness:** rotation is a guarantee again and holds through completions. A named-piece request keeps its pieces. "All work events" pieces reach Work. Dressy-category pieces she wears to dinner reach Dinner. Her builder saves teach the style read again.
- **Speed:** a tap within the first second or two after launch may wait for the wear fetch. Otherwise unchanged.
- **Education:** the style read regains her clearest taste signal (builder saves). The gate makes the reviewer and the reader sweep part of every merge.

## [Unreleased] — What Atelier is learning from, on her phone — 2026-12-08

### Why

Owner: *"How do we ensure this doesn't happen again"*. Today's sweep found three signals that had been frozen or wrong for months, and nothing in the app could show it:
- The worn log stopped in August, which froze the style read, the anti-repeat and occasion memory.
- The trend brief said "researched" with no sources.
- 302 pieces had no formality.

The class checks in the test suites guard the CODE. Nothing guarded the DATA.

### Changed

- A new card at the top of Style Profile, **What Atelier is learning from** (`features/profile/learningHealth.js`, pure). Each line gives a signal with its numbers:
  - what you wore: looks in the last 30 days, and the newest;
  - your stylist's read: looks it was built from, when it was written, and how many are new since;
  - what reads current: researched or written without a search;
  - chat lessons kept, and the newest one;
  - formality: filed, read from your line, or unknown;
  - the last Style Me tap on this device: share of the closet read from the prompt cache, first-look time, and any rested pieces a look used.
- A signal that has gone quiet is marked ◦ with what refreshes it. The thresholds are the freezes that actually happened:
  - the newest worn look is more than 14 days old;
  - the read has missed two rebuilds;
  - the brief is unverified or stale;
  - more than a quarter of garments have unknown formality;
  - a look used 2+ rested pieces.
- The validator records the last tap's numbers per device (`STYLE_ME_LAST_KEY`). App's rebuild threshold is the card's `FINGERPRINT_REFRESH_EVERY`, so the two cannot disagree.
- `learning-health.test`: one case per real freeze, and the wiring. The render walk asserts the card and its worn-record row.
- #329 is an empty duplicate of #328: it was opened from a branch that still held #328's commit, and it changed no files.

### Downstream

- **Efficiency:** no network, since every input was already loaded. Writing one localStorage row per tap is negligible.
- **Effectiveness:** this is how the #327 cache and its repetition trade-off get watched from the phone, and how a frozen signal surfaces within days instead of months.
- **Speed:** unchanged.
- **Education:** she sees what Atelier believes it knows, and which line to feed.

## [Unreleased] — One copy each: the wear record and a day's looks — 2026-12-08

### Why

Owner: "Do 3 then 2 then 1". Item 2 was to remove the copies that drift. Two copies were drifting.

**Stored `wear_count` / `last_worn` on each piece.** Every log incremented and every unlog decremented these columns, separately from the calendar. Live, 252 of the 303 worn pieces disagreed with the calendar. `applyWearStats` fell back to the stored values for any piece the record had not seen. The closet's *Last worn* filter read the column directly. The chip counts fell back to it too.

**The plan row's top-level `items`, a mirror of look #0.** Live, 5 days had drifted (April to June).
- The month grid drew the mirror while the day sheet drew `outfits`.
- Editing look #0 opened the builder on the mirror.
- The trip screen's `healPlan` *trusted the mirror* over `outfits[0]` and wrote it back.
- Deleting a piece found plan days only through the mirror. A piece in a day's second look was never cleaned out: live, one piece sits on 3 days, and the mirror found 1 of them.
- The last-resort save fallbacks wrote only the mirror, so on a day with looks the save vanished with no message.

### Changed

- **Wear:** nothing writes `wear_count` / `last_worn` any more. `bumpWearCounts`, `unbumpWearCounts` and `setLastWornBulk` are deleted, along with the local +1/−1 edits. A log, unlog, re-wear or save refreshes the wear record instead.
  - `applyWearStats` is the one source. A piece with no record reads 0 wears and never worn. A record that has not loaded passes items through.
  - `upsert` drops the overlay's wear fields, so an Edit opened from Home cannot write a derived count into the archive.
  - The *Last worn* filter and the chip counts read the record.
- **Looks:** `buildPlanPayload` no longer writes `items`.
  - `outfitsOf` reads the old field only for the 24 rows from before `outfits` existed, whose `outfits` is null. An empty `outfits` is a day with no looks, so a stale mirror can never bring a removed look back.
  - The month grid and the plan editor read the look itself. `healPlan` is deleted.
  - Deleting a piece finds every day it is on, through `outfits` (jsonb containment, verified live).
  - The save fallbacks now say "Couldn't reach your planner, so the day wasn't saved." A failed worn-pin writes nothing; the log keeps the date and the record reads logs.
- Class checks:
  - `wear-stats.test`: no file may set `wear_count` / `last_worn`, call the deleted writers or fall back to the stored count.
  - `day-looks.test`: no file may read a plan row's `items`, repair from the mirror, or open the editor on the raw row.

### Left alone, for her

- The two columns stay as an archive; nothing reads or writes them.
- 3 pieces have one stored wear each and no calendar or worn-log record (a Denim Slingback, a Satin Maxi Skirt, a Button-Up Blouse; each sits in a saved look with no date). They now read as never worn.
- 3 look entries name pieces that were deleted before this fix: 05-28, and the "Dinner at atacama" (06-13) and "Vik dinne" (06-16) evening looks. Nothing draws them.
- No migration and no data written.

### Downstream

- **Efficiency:** each wear log does one record refresh instead of 2N item PATCHes.
- **Effectiveness:** every count, cost per wear, the resting tag Style Me reads, Back in Rotation and the recap now agree with the calendar. The grid, the editor and the trip screen draw the same look.
- **Speed:** fewer writes per log.
- **Education:** the fingerprint, occasion memory and anti-repeat already read the record. Now nothing anywhere reads the drifting copy.

## [Unreleased] — Style Me's closet list is cached between taps — 2026-12-08

### Why

Open item 2.2, now approved by the owner ("Do 3 then 2 then 1"). Over 30 days (212 taps), a tap sent about 31k uncached input tokens and read only about 6k from cache. First token took 7.2 s at the median and a whole tap took 12.6 s. 174 of the 212 taps came within 5 minutes of a tap for the same occasion and weather, so the same closet was being re-sent. It could not be cached, because the sampler reshuffled the list, dropped recently shown pieces and renumbered every W-ID on every tap: variety rode on list order.

### Changed

- `sampleClosetItems({ stable: true })` returns the room's whole pool (after the occasion, weather and exclusion gates, before rotation) in a fixed order. The order is: group; then the office/workhorse trail per room; then hosiery first in cool skirt pools; then kind and id. The same room and weather give the same W-IDs on every tap. This tap's rotation comes back as id lists:
  - `restIds`: what the per-tap list used to drop (shown in her last few looks, worn in the last 3 days).
  - `recentRepeatIds`: floor-kept repeats.
  - `leadIds`: the three least-suggested fresh pieces per group, which list order used to carry.
- The request is now laid out in cache order. The preamble comes first (breakpoint 1). The inventory comes next with its contact sheets (breakpoint 2). The request follows: her words, the seed, and three W-ID lines, *sitting out this time*, *just shown, kept so the group still works* and *lead with*. These lines replace the dropped pieces, the `[JUST SHOWN]` tag and the freshest-first order.
- Contact sheets are memoised per inventory (last four). A repeat tap skips the canvas work on the phone and sends byte-identical images.
- Availability counts, colour-pairing sides and the "only N items" floor read this tap's pool. A retry's slot hints offer pieces that are not sitting out first.
- The timing row gains `rested`: how many pieces a shipped look used while sitting out.

### Trade-off, and how it is watched

Before, a recently shown piece was absent from the list. Now it is visible, and a request line asks the model to leave it out. That is a preference, not a removal, so repetition could creep back. `rested` in `stylist_outfit:timing` measures exactly that. If it climbs, the next step is a completion that swaps a resting piece for a fresh one in its slot. Refusing the look is not an option.

### Downstream

- **Efficiency:** a repeat tap reads about 20k+ tokens from cache (at a tenth of the price) instead of sending them uncached. The first tap in a window writes them at 1.25×. The stable list is larger than a tap list (it includes what sits out), and the three ID lines cost a few hundred uncached tokens.
- **Effectiveness:** every gate, the must-include pieces, the pairing read and the validator are unchanged. The model still sees which pieces are fresh and which are repeats, now by name rather than by position.
- **Speed:** a cached prefix starts generating sooner, and a repeat tap skips building the sheets. Watch `firstTokenMs` and `cache_read_input_tokens` in the timing rows.
- **Education:** none new. Rotation memory and suggestion counts record exactly as before.

## [Unreleased] — Formality reads your stylist line until you file it — 2026-12-08

### Why

Owner: *"It will take me some time to edit every wardrobe piece for formality. Can the app read what's in style notes for now?? How do we ensure this doesn't happen again."* Live: 302 pieces have no formality filed, 207 of them garments. Until now an unfiled piece read as *unknown*, so every gate that compares formality to a room skipped it. A work-only blouse could be offered for a Casual Saturday, and Occasion's formality floor never saw it.

### Changed

- `formalityFromLine(item)` in `item-helpers.js` derives a step from what she already wrote. It uses the rooms her line names, read by `lineWearsTo`, the one room reader, and takes the dressiest of them: Work 5, Dinner 4, Casual 3, and so on. If the line names no room, a category that states its own formality is used (Athleisure, Loungewear, Occasionwear; black tie reads 8). It returns the value and the words it rests on.
- `formalityOf` = what she filed ?? what her line says ?? unknown. Every styling gate inherits it without edits.
- `formalityFiled(item)` is the raw column, for the screens that FILE it: Edit, Bulk Add, the closet's *Select unfiled*, undo, the photo-read proposal, the data audit, and the stylist-line backfill. A derived value never pre-fills a select or hides a piece from "unfiled".
- Edit shows the read: *"✦ Until you file it, Atelier reads 5 · business casual — your line names work."* The closet card says *"formality not filed · reads 5 from your line"*.
- Fixed, same family: "good for any occasion" / "all events" no longer reads as naming the Occasion room (`noteNamesOccasion`).

### Live effect

Of 207 unfiled garments, 76 now read a step: 40 at 5, 7 at 4, 6 at 3, 12 at 2, 7 at 1, 4 at 7. Across all pieces, 91 of 302 are read. The other 131 garments name no room and stay unknown, as before. Filing them is still the fix; the Edit hint shows what Atelier assumes in the meantime.

### How this doesn't happen again

The class it belongs to is "a designed field empty, and a gate silently skipping it". The derivation now reads her words through the one room reader, so a new room word reaches formality automatically. `test:recap-data` still fails a raw `.formality` read in any file, and `room-words.test` holds both the derivation and the line-over-category precedence.

### Downstream

Efficiency: a WeakMap cache per item object; no network, no tokens. Effectiveness: the sampler, packer, trip gates, LOOK FACTS and `readsAsOffice` all read the derived step. That makes work-only pieces stay out of Casual and Dinner unless the line names those rooms, which is the same treatment a filed f5 gets. Speed: unchanged. Education: the Edit hint shows her exactly what Atelier believes about each unfiled piece, so filing it corrects a visible assumption rather than an invisible one.

## [Unreleased] — The trend brief says "researched" only when it was — 2026-12-08

### Why

Open item 2.1, still live: the 2026-12-01 brief is stored `web: true` with **no sources**. `usedWeb` was true whenever the search tool was offered, not when a search came back. Style Me, Evaluate's *current* score and the chat all read it as researched, and it would have stood for five weeks.

### Changed

- `briefWasResearched`: a brief is researched only when a `web_search_tool_result` came back with pages AND the brief names its sources. `briefIsVerified` reads a stored brief the same way.
- `trendBriefIsStale`: an unverified brief goes stale after a day (`UNVERIFIED_RETRY_DAYS`), so the mount refresh retries, still once per device per half-day. The live brief refreshes on her next app open.
- The prompt block and Style Profile say "written without a live search" rather than "researched" for an unverified brief.
- The class check in `wear-stats.test`: any new file that reads `outfit_logs` directly fails until it is listed as a saved-look surface or reads the worn record through `lookHistory` / `wornLooks`. No look may be handed the day's occasions. HANDOFF and OPEN_ITEMS are brought up to date.

### Downstream

Efficiency: at most one extra research call a day while the search fails, and none once it succeeds. Effectiveness: the trend reads behind Evaluate's *current* score and every completion's piece choice rest on a verified brief, or say they don't. Speed: unchanged (the refresh runs at mount, off the tap). Education: the trend brief is part of `personalGrounding`, so every surface gets the corrected label.

## [Unreleased] — The worn record is the calendar, everywhere — 2026-12-08

### Why

Owner, after the Most worn and Black + Brown fixes: *"Do these bugs we've fixed here have wider impact? Check everything. Fix everything. Make sure nothing is broken and nothing negates the other."*

The sweep found the same two bug families in other places.

**1. Reading the old worn-log table instead of the calendar.** Since August `outfit_logs` holds 10 worn looks; the calendar holds about 70 worn days. Readers that used the logs alone:
- **The style fingerprint never refreshed on its own.** App compared the log count (72) against `source_count` (369 looks, logs and calendar), so "10 new looks" could never be reached. It refreshed only when she tapped it.
- **Style Me's 3-day anti-repeat had nothing to read**, so a piece worn yesterday came straight back.
- **Style Me's occasion memory** (what she reaches for in each room) read 1 line where her calendar gives 4. The same was true of `learnedContext`, so the chat, Evaluate and trips were affected too.
- **Style Insights** built its anchors, signature pairs, recent outfits and the profile prompt from logs only.
- **Shopping's "rooms you actually dress for"** (last 120 days) read logs only.
- **The look echo** ("Echoes your Work look from Oct 12") missed every calendar day since August.

**2. Reading a planner day as one look.** The style fingerprint read the row's `items` (the first look only) under the day's full list of occasions. Home's Coming Up showed only the first look of each day.

**3. The colour-pairing rescue.** On a pairing request, the sampler still let every loosely matching piece bypass the room's softer filters (an evening piece into Work).

### Changed

- `lookHistory(plans, logs)` / `wornLooks(plans, logs)` in `wearApi.js` are the one reader of her look history: every planner look with its own tags, plus the logs, with a pin and its log for the same day and pieces counted once. `wornLooks` is the past only, newest first.
- The fingerprint builds from `lookHistory`, and `source_count` counts its rows. App's stale check and Style Profile's "new since this read" count the same list.
- Readers moved to `wornLooks`: the anti-repeat (garments only — shoes, bags, belts and jewellery are worn on repeat on purpose and never rest), Style Me's occasion memory (`wornRecord` extra), `learnedContext`'s occasion memory (fetches the plans alongside the logs, in parallel), Style Insights (anchors use the derived wear count, ≥5, top 8), Shopping's rooms, and the look echo (worn record plus saved looks with no wear date).
- Home's Coming Up shows every look on the day (`flattenPlanItemIds`), as Today does.
- The sampler gives a colour pairing no free-text rescue (`pairInText`).
- CLAUDE.md gains the worn-record convention; ATELIER_STATE describes the new Most worn.
- Restores the changelog entries for #322 and #323, which did not make it into those commits.

### Checked and left as they are

- The chat's and Evaluate's pairing read (`standard.js`) already read a "Brown" side by family.
- Every other planner reader already goes look by look (`outfitsOf`). The calendar's own log reads (the ♥, displaced looks, the day sheet's saved looks) work on SAVED looks by design.
- Total wears, last worn, cost per wear and Back in Rotation are unchanged.
- Most worn and Back in Rotation share `ROTATION_DAYS`, so no piece appears on both strips. The anti-repeat (3 days) and Most worn (60 days) answer different questions and do not conflict.

### Downstream

Efficiency: `learnedContext` adds one plans read in parallel with its existing reads, cached on the same 5-minute TTL; everything else uses data App already holds. Speed: no change on the tap. Effectiveness: the anti-repeat, occasion memory and fingerprint refresh were silently off and now work; live check: 53 worn looks since Oct 9 against 9 logs, and occasion memory went from 1 line to 4. Education: the fingerprint refreshes on its own again, so every surface reads a current portrait.

## [Unreleased] — Most worn counts the last 60 days, by each look's own room (#323) — 2026-12-08

### Why

Owner, on Home's Most worn: *"There's just no way these most worn items are right. I haven't worn some of these in weeks?"*

- **A two-look day put every piece in all of the day's rooms.** `deriveWearStats` read the day's `occasions`, not each look's own. On 11-06 the leather jacket, in the Dinner look only, counted as a Work wear.
- **The counts went back to April.** The Ruby Silk Tank (last worn 10-12), the Cece Blouse (09-25) and the Featherweight Tee (09-05) ranked on wears from months ago.
- **The "#n" badges were not ranks** but positions in her shelf order, so "#3 · 10 wears" sat after "#1 · 6 wears".

### Changed

- `deriveWearStats` reads each look's own rooms and keeps each room's days (`roomDays` → `wear_room_days`). `mostWornByRoom(items, n, { since })` counts the window; Home passes `ROTATION_DAYS` (60), the same line Back in Rotation uses. The header reads "MOST WORN · LAST 60 DAYS".
- The badges are gone. Twin names are labelled by colour (`distinguishingLabel`).
- The render walk's Arizona log is dated relative to today.

## [Unreleased] — A colour pairing reads as two colours, not five pieces (#322) — 2026-12-08

### Why

Owner: *"Why would asking for black and brown only read 5 pieces? I have a lot of black and a lot of brown pieces."* Black + Brown is not a library pairing (Black + Espresso is), so `pairingInRequest` returned null and the piece matcher read "black", "brown", "look" as a description of garments.

### Changed

- `pairInText` reads a library pairing first, then any two colours either side of a "+" (a library label, a family name, or a shade name).
- `resolveRequestedPieces` returns `pairing` with no forced pieces; a piece she names in full still wins. The read-back reads "Color-blocking Black + Brown — N black and M brown pieces to build from".

## [Unreleased] — Lace is a print option — 2026-12-07

### Why

Owner: *"Add lace to the print options please."*

### Changed

- `PATTERNS` (`constants/taxonomy.js`) gains **lace**: the pattern picker on Edit and Add Items, and the list the photo read chooses from. The Visual AI read's enum gains it too.
- A piece filed as lace is a statement piece (`STATEMENT_PATTERNS`), as the word "lace" in a name or material already was. A lace pair of stockings is captioned "Black · Lace".

### Downstream

No new reads or calls. The photo read's prompt changes by one word. No existing piece is refiled: the Vine Lace Stockings stay "floral" until you change them.

## [Unreleased] — Stockings are captioned by colour and print — 2026-12-07

### Why

Owner, on a pick sheet full of "Sheer · Sheer · Sheer": *"Rather than it saying 'sheer' or 'semi sheer' in the small text under the stockings, can you have it say the color and print? I'd like this change throughout the app — style me, builder, etc."* Eight pairs of the same name ("Play Sheer stockings") told apart only by the photo.

### Changed

- One reader, `pieceSubLabel` in `utils/item-helpers.js`, plus `pieceCaption` and `pieceKindLine` built on it. A pair of stockings (`isHosieryItem`) reads as its colour and, when it has one, its print: "Burgundy", "Black · Floral", "Black · Polka Dot", "Black · Fishnet". With no colour it falls back to the subcategory, and every other piece keeps its subcategory. Live: all 19 pairs have a colour, and four have a print.
- Used everywhere a piece carries a small line: the closet grid and its Select cards, the trip and ★ pick sheets, the planner's piece picker, the builder's picker labels, the piece detail sheet, Sets, Color Advisor, Style Profile's readiness list, and the trip's packing rows. Cards that also print a separate colour line skip it for stockings, so the colour doesn't show twice.
- `bring-next.test.mjs` checks the captions and fails a caption that reads `subcategory || category` or `category · subcategory` directly.

### Downstream

Display only: no prompt, sampler or AI read changes; the stylist still reads opacity from the subcategory. No new reads.

## [Unreleased] — One cost per wear; the ★ list picks on the phone; the header fits a phone — 2026-12-07

### Why

Owner: *"It's not mobile friendly. Also why are there different numbers for the cost per wear in different places?"*

### Fixed

- **Cost per wear had two wear counts behind it.** Home's average read the wear record (`deriveWearStats`: planner days and worn logs). The Edit screen divided the price by the stored `wear_count` column, which only counts the old bump-on-log writes. Checked live: the two disagree on **213 of 451** priced pieces. Edit now reads the record (`wearStats` prop), using the price in the field so the number follows what you type. Shopping's wish read ("worn 14 times") reads it too (`wardrobeWithWear`). Home's label now says what it averages: the priced pieces you've worn, not every priced piece. `test:wear` fails a read of `item.wear_count` on Edit.
- **The ★ list's "+ Add pieces" opens the phone pick sheet right on the list.** It's the trip planner's "Bringing for sure" sheet (`MustIncludePicker`, now with its own wording props), with sticky search and category chips and three columns. Before, it sent you to the closet grid in Select mode, with the filters above the fold and a four-row bar over the bottom third. The closet's Select-bar ★ is still there.
- **The closet Select bar's formality picker no longer runs off a 390px screen.** A `<select>` sized itself to its longest option and pushed **File** out of view.
- **The header:** `justify-content: flex-end` in an overflowing scroller hid "Style Me" off the left edge, where no scroll could reach it ("yle Me"). The nav now right-aligns with an auto margin, the spacing is a touch tighter, and the closet chip keeps room for "NYC".

### Downstream

No new reads or AI calls. The Edit screen and the wish read now use the same wear counts as Home, Most worn and Style Me. The stored `wear_count` column is no longer read by anything she sees.

## [Unreleased] — ★ Bring next time: star between trips, and a list you can see — 2026-12-07

### Why

Owner: *"Where do I see / add to the list of things I want to bring to Arizona?"* The ★ only worked during a trip, while you browsed the closet you left. The list only showed up inside the next trip's "Bringing for sure" sheet. Checked live: no trip is active, and the `bring_next` settings row is empty. So between trips there was nowhere to add a piece, and nowhere to see the list.

### Added

- **Star between trips.** In the closet's Select mode, **★ Bring to Arizona next time** now works with no trip on. It stars for every closet except the one you're in, and gives you a place picker when there's more than one. Stars are saved under the same key a trip uses (`closet:<id>`), so they land on the same list either way. On a trip the button keeps its old place: primary and first, while you browse the closet you left.
- **To bring next time** (`features/planner/BringNextView.jsx`, a lazy view). One section per place: the starred pieces from their thumbs, which closet each is in, a ☆ to take one off, and **+ Pick from NYC**, which opens that closet in Select with the ★ aimed at the place. A starred piece that no longer resolves in the wardrobe is shown as a count with a button you tap yourself; nothing is cleared for you. You open it from a Home row, which shows each list's count, and from the bottom of the ▼ closet menu.
- Pure helpers in `bringNext.js`: `starTargets`, `bringLists` and `placeNameForKey`. Tests are in `bring-next.test.mjs`, and the render walk has a new step that opens the list from Home, picks a piece from NYC, finds it on the list, then ☆ takes it off.

### Downstream

Efficiency: one small `user_settings` read at mount (it used to happen on the first select), and the list screen is code-split. Speed: nothing on a styling path. Effectiveness and education: the list is what the next Arizona trip's "Bringing for sure" sheet leads with, through the same key. A ★ still pins nothing until you pin it there.

## [Unreleased] — ★ Bring to Arizona, from the banner — 2026-11-25

### Why

Owner, in Arizona: *"Still not seeing where to flag items to bring to Arizona in my ny closet?"* #315 put the ★ on the Select bar, but you only saw it after tapping **Select**, and then it was the last button, under the Formality row and Move. The NYC banner named Move and nothing else. Live rows: the Arizona trip is `active`, so the button was there, just hard to find.

### Changed

- The "Looking through NYC" banner offers **★ Pick pieces to bring to Arizona**. One tap opens Select. The banner copy names the ★ first.
- While browsing, **★ Bring to Arizona next time** is the first action on the Select bar, full width and primary. Formality and Move follow it.
- The render walk now takes the banner route and fails if the banner stops offering the ★.

### Downstream

Efficiency, speed: no new reads; the bring-next map still loads on the first select. Effectiveness, education: unchanged. A ★ still leads the next Arizona trip's "Bringing for sure" sheet.

## [Unreleased] — Efficiency audit: Include Stockings no longer loops to nothing — 2026-11-23

### Why

Owner: *"Please run an audit for efficiency."* Measured from the live `stylist_outfit:timing` rows (30 days, 212 taps), the boot bundle and the boot REST reads.

### Fixed

- **Include Stockings at Dinner returned nothing, twice tonight: 6 calls, about 55 s.** The include line the model read was written for a layer ("on a hot day … draped over the shoulders") and never said stockings need a skirt. So the model built trousers, `checkHosieryPairing` stripped the tights, `checkIncludeToggles` failed, and every retry repeated it.
  - The prompt line for legwear now asks for a skirt- or dress-built look with one pair chosen to the hem and shoe (`describeStyleFilters`).
  - The retry message says the same.
  - With no skirt or dress in the inventory, the legwear toggle stands down (`inventoryHasSkirtOrDress`) instead of making retries it can't win.
  - Tests: `test:filters` +2, `test:validator` +2.

### Measured, not changed (in OPEN_ITEMS)

- **Style Me tokens:**
  - About 31k uncached input per tap, about 6k cached, about 1k out.
  - First token 7.2 s at the median; a whole tap 12.6 s (p90 19 s).
  - 92% of taps are one call (1.08 attempts on average).
  - 174 of 212 taps followed a same-occasion, same-weather tap within 5 minutes. Caching the inventory is the big lever, but it moves variety off list order, so it waits on her (OPEN_ITEMS §2.2).
- **Boot bundle:** 518 kB (156 kB gzip). `@supabase/auth-js` is about 101 kB of that (24 kB gzip), including the admin API and WebAuthn it never uses. It stays: `lib/auth.js` records why it was chosen (token-lifecycle bugs), and 24 kB gzip doesn't justify a hand-rolled auth.
- **Boot reads:** 14 parallel requests, about 670 kB raw. `wardrobe_items` (333 kB) and `planned_outfits` (190 kB, including 100 kB of `layout_data` that Home's worn tiles draw) are the bulk. Both are read by what boots, so neither was trimmed. `outfit_logs` already leaves out the 4.2 MB of base64 `collage_url` (OPEN_ITEMS 1.2 is hers to clear).

### Downstream

- *Efficiency / speed:* an Include Stockings tap is one call again, not three that fail.
- *Effectiveness:* she gets a skirt or dress look with hosiery, which is what the toggle means.
- *Education:* none.

## [Unreleased] — Her formality scale, in her words, once; ★ Bring next time from the Select bar — 2026-11-23

### Why

Owner, in Arizona: *"I want to bring more to Arizona to keep here next time I come, and I don't want to have to keep a list elsewhere"* (the ☆ lived on the Packing tab, so it could only star what she had already carried; "Remove it"). And on the Formality dropdown: *"Lounge should also include sports bras and leggings. Sweats, lounge sets, sweats sets. These are also good for travel. Review what I've worn on travel days. No sleep. Casual could be any daytime activity including lunches and brunch. … All work is polished. Formal should read 'cocktail'."*

### Changed

- **One formality scale: `constants/formality.js`** (a leaf). It holds her words for each step (`FORMALITY_SCALE`, re-exported from `item-helpers`), the names a prompt reads (`FORMALITY_NAMES`), and one band table (`FORMALITY_BANDS`). Before this the scale was written four ways:
  - The dropdowns said "lounge, sleep", "casual, travel", "work, dinner, an event" and "formal".
  - The Style Me prompt and THE STANDARD named 4–6 "Smart Casual / Business Casual / Business Professional", which told the model her everyday office pieces were business casual.
  - Two band tables disagreed (below).

  The steps now read: 1 active, gym · 2 lounge: sweat sets, leggings, sports bras · travel · 3 casual: daytime, lunch, brunch · 4 elevated casual, an easy dinner · 5 work · 6 dressier work, a work dinner · 7 cocktail · 8 black tie. The model reads them as f1 Active, f2 Lounge, f3 Casual, f4 Elevated Casual, f5 Work, f6 Dressier Work, f7 Cocktail, f8 Black Tie. **No row was refiled.**
- **Bands, one table**, read by the trip packer (`formalityBand`), LOOK FACTS (`standard.js`), the Style Me prompt and THE STANDARD (`FORMALITY_LEGEND` / `FORMALITY_BAND_LEGEND`):
  - **Travel Day 1–3** (the packer had 3–4, LOOK FACTS 2–3). This comes from what she has flown in: Never Better sets (f1), lounge zip-ups and pants (f2–f3), a leather jacket over. It matches the Travel Day prompt, which already led with lounge and athleisure.
  - **Lounge 1–2** (LOOK FACTS had 2 alone). Her leggings and bras are f1.
  - **Active 1–2.**
  - **Occasion 7–8** (the packer had 4–6, lumped with Dinner).
  - **Work Dinner 5–6** (the packer had 4–6).
  - Casual 3–4, Dinner 4–6 and Work 5–6 are unchanged.
- **"cocktail" in a stylist line names the Occasion room** (`ROOM_WORDS`), beside "black tie". That's how a shoe or bag that goes to both is filed: the dressier step, both named in the line.
- **★ Bring next time moved to the closet's Select bar**, shown while she looks through the closet she left: ▼ › NYC › Select › **★ Bring to Arizona next time** (and **☆ Unstar** when the whole selection is starred).
  - A ★ marks starred tiles in Select mode only; the cards stay as they were. **Select ★ (n)** reselects them.
  - The stars keep their key (`bringNextKey`), so the next Arizona trip's "Bringing for sure" sheet still leads with them and offers "Pin all ★".
  - The Packing tab's ☆ is gone. `toggleStar` became `setStars` (a selection at once).
  - Select-mode tiles are now `role="button"` with `aria-pressed`.

### Downstream

- *Effectiveness:* a Travel Day draft from the packer now reaches for the lounge sets she actually flies in, not jeans and a knit. The model stops reading f5 as business casual, which sat against her office preference (business professional in every weather). An Occasion trip day reaches for cocktail and black tie, not an easy-dinner piece.
- *Efficiency:* the cached Style Me preamble and THE STANDARD change once, so the first call after deploy writes a new cache. Both stay byte-stable after that, since they're built from constants.
- *Speed:* none. The stars load only when she selects while browsing.
- *Education:* every surface now reads one scale, so a step she files means the same thing to the packer, Style Me, Evaluate and the chat.
- Tests: `test:bring-next` (setStars), walk: no ☆ on Packing, and ★ from the Select bar writes `bring_next`.

## [Unreleased] — Look through the closet you left, mid-trip; the Winona twin, again — 2026-11-23

### Why

Owner, in Arizona on an active trip: *"Can I view my nyc closet?"* · *"There are some things here that exist in my nyc closet and I want to move them. Can you also duplicate the Winona cardigan in my nyc closet please"* (the black one, a copy for Arizona). During a trip the ▼ switcher listed NYC, but a tap only queued a switch for after the trip, so she could neither see NYC nor file a piece she found in Arizona.

### Changed

- **▼ › NYC during a trip browses NYC in the closet grid** (`features/closet/browseCloset.js`). A banner reads "Looking through NYC — you're still styling from Arizona and what you packed", with **← Trip closet** to go back. The ✓ marks the closet the grid shows, and the destination is labelled "· trip". Browsing ends when she leaves the closet (Edit keeps it) or the trip ends. Out of a trip, ▼ switches closets as before.
- **It is a view, never a pool.** Only the grid's own surfaces read `closetGrid` (FilterBar, the shelves, Sets, Select, the Misc chip). Style Me, the builder, the planner and the trip pools keep `available`. `test:browse` holds that browsing never moves `available`.
- **Select › Move to** now offers every closet other than the one the grid shows. The trip grid (destination plus what she carried) offers every closet, so a packed NYC piece that lives in Arizona now can be filed there with **Move to Arizona**. Before, the bar offered only the closet that was not the device's active one, which during a trip could be the destination itself.
- **Live data: the black Winona Button Crew Cardigan has its Arizona twin.** #312 recorded one (`0a6a2d38…`), but neither that row nor its photo object exists. Nothing in the app could have created or deleted it, so it most likely never landed. The new row `eaa90abc-b92f-468a-a5f7-7ec2eec60a05` copies every field, with the Arizona closet, `duplicate_of` → `1774888715539_197071`, `created_at` now, and wear history zeroed. **It shares the NYC original's photo URL**: the service-role storage copy was not permitted from this session. Sharing is safe because `removeImage` deletes by item id and a re-photograph uploads under the twin's own id. The twin gets its own photo the first time she replaces it, or when a session runs the storage copy.
- New `npm run test:browse` (5); one new walk step (an active trip, ▼ › NYC, the banner and count, ← Trip closet).

### Downstream

- *Effectiveness:* she can see and file what she owns in either room mid-trip. No stylist surface can reach a piece she left behind.
- *Efficiency / speed:* one more memo over `items` when browsing; no fetch, nothing new in boot.
- *Education:* moving a piece into the room it is actually in corrects what every trip pool and Style Me reads for that closet.

## [Unreleased] — A medium knit weight — 2026-11-22

### Why

Owner: *"Knits need a medium weight."* The app had only Fine/Summer and Chunky/Winter. Six of her cardigans have lines that say "medium weight" or "medium knit", and they had been forced into one of the two (two Chunky, one Fine, three untagged).

### Changed

- **`Medium/Transitional`** joins `KNIT_WEIGHTS` (`item-helpers`): Fine/Summer, Medium/Transitional, Chunky/Winter, in the Edit and Add Items selects (Add Items now reads the one list instead of typing its own). `readKnitWeight` reads her "medium weight" / "medium knit" / "midweight" ahead of a construction or season word beside it, so "cable knit … medium weight" is medium by her words. The photo read does the same.
- **How it behaves:** fine on a Warm day (only Chunky, pullovers and heavy fabrics are too warm there); out on a Hot day (`isLightCardigan` is false for it: only a fine cardigan is the heat office layer); it sorts between Fine and Chunky (`WEIGHT_SORT`). The knit classifier can now answer Medium (`KnitSchema` / `KnitTool`). Prompts show it as the tag `[Medium/Transitional]`.
- **Live data:** six rows set to Medium/Transitional, each because its own stylist line says so: Bailey Cardigan (was none), the blush pink Cardigan (was Chunky), Cher Argyle Cardigan (was Chunky), Ella Button-Up Sweater (was none), Falling for Fall Cardigan (was none), Soft Ribbed Crop Cardigan (was Fine). Left for her: the navy Cashmere Crewneck Cardigan and the Francis Cropped Pullover (neither line says a weight outright).
- `test:audit` +1 (and the order of `KNIT_WEIGHTS`).

### Downstream

- *Effectiveness:* a medium cardigan stops being offered as the heat layer (it was, when tagged Fine), and stops being kept out of Warm looks (it was, when tagged Chunky).
- *Efficiency / speed:* none.
- *Education:* the tag reaches every prompt through `readKnitWeight`.

## [Unreleased] — Completions follow the season; every photo in her storage; duplicate removed — 2026-11-22

### Why

Owner: *"I'd rather the style me completion step be pulling from live trends and styles than hard rules. Is that possible"* · *"Move all photos that could go missing into storage asap. Why would that happen? That should not happen."* · *"Remove the code to duplicate entirely. I'll just ask you to do it manually … Make sure nothing that's been duplicated is removed"* · *"Duplicate the 525 black Winona cardigan."*

### Changed

- **A completion that chooses a piece chooses what reads now.** `utils/hemShoes.js` gains `trendWordsFor`, `trendPieceScore`, `trendShoeWords`/`trendShoeScore` and `LAYER_LINE`. The bootie swap and the office layer read the researched trend brief's shoe or layer lines, and the piece that carries the most of their words wins. The old fixed orders are only the fallback when the brief is silent, and the weather gate stays fixed. The live 11-07 brief ("a sleek knee boot or low-heeled pointed pump in chocolate or black") makes a mild day's swap the Wally knee boot rather than a pump. The brief reaches Style Me (`trendText` through `generateValidatedLooks`), the whole-trip pass and a trip day's look (`loadTrendBrief`). The packer keeps the fallback order, since the trip pass replaces its drafts. `test:hem-shoes` +1.
- **Every photo is in her storage (live data).** 53 `wardrobe_items` photos loaded from Cloudinary: the closet was imported from another app, and its photos stayed on that app's image account, so they would vanish whenever the account lapsed or pruned them. One already had (the "?" cardigan). A one-off, secret-locked edge function (`photo-rescue`, now retired and answering 410) fetched each one, and all 53 came back 200 as PNGs. It wrote them to `wardrobe-images/<id>` with the 1-year cache header, verified (53/53, smallest 21 kB). The rows now point at the bucket copies with fresh `?v=` stamps. The old URLs are in `supabase/backfills/2026-11-22-cloudinary-photos.json`. All 584 closet photos and 6 inspiration photos are now on her host. `npm run doctor` §0 flags any photo on another host.
- **Duplicate removed from the app**: the closet card's ⧉, the Edit screen button, `App.duplicateItem`, `features/closet/duplicate.js`, `sb.copyImage` and `test:duplicate`. **No data touched:** every existing twin and its `duplicate_of` link stays. The walk now fails if a duplicate button reappears.
- **The black Winona Button Crew Cardigan (525 America) was duplicated into Arizona** by hand, the way the app did it. Its photo was copied to its own storage object first (888 kB, cache header kept). The new row `0a6a2d38-4fd5-4b0d-bd51-1a57ad9e1f1e` copies every field, with `duplicate_of` → `1774888715539_197071`, the Arizona closet, and wear history zeroed. It is the same piece as the old "Black cardigan Top", which she had already re-photographed and renamed.

### Downstream

- *Effectiveness:* completions now track the season automatically each time the brief refreshes. Photos can no longer disappear with someone else's account.
- *Efficiency / speed:* one small settings read for a trip day's look; nothing on the Style Me tap path, since the brief is already loaded. One fewer feature in the closet grid.
- *Education:* unchanged.

## [Unreleased] — Only what she owns; no booties under a hem; an evaluator that reads the whole look — 2026-11-22

### Why

Owner: *"make.sure. Style me and evaluator and anything else outside of my wishlist does NOT include or suggest anything I do not own. Be smart about all evaluator and chat code and the purpose of the wishlist. Make sure evaluator is looking at wholistic style trends for the moment and not just telling me my outfits are bad. Make sure the style me task is giving me chic and stylish looks … If it is not advised that booties are worn with skirts because it shortens the leg, MAKE SURE booties never get shown with skirts. Style me needs to inspire me, not make me look frumpy and ugly."*

### Changed

- **The wish list is a shopping tool.** `personalGrounding` now defaults to `wishes: false`. Only the ideas run, Complete-a-Look, the wish read and Brand Atlas pass `wishes: true`. Style Me (already stripped), trips, the chat, Evaluate and the recap are dressed from what she owns and never see an unbought wish. What she just bought and her brand finds still reach everyone. `test:wish-list` holds the default and the opt-ins by file.
- **Evaluate never suggests a piece she doesn't own.** `resolveEvalMoves` drops a swap or add whose IN piece resolves to nothing in her closet; it used to render greyed out with the model's words. `test:evaluate` updated.
- **No booties under a hem, anywhere** (`utils/hemShoes.js`, `test:hem-shoes` 6). An ankle boot (`isAnkleBootItem`) with a skirt or dress (`isSkirtOrDressItem`) is swapped for the best shoe the look's own pool allows. In the cold that is a knee or over-the-knee boot; otherwise a heel, then a flat, with a sandal in the heat. The bootie's colour family wins ties, and shoes used by other looks come last. It runs in:
  - Style Me, via `completeHemShoes` in every `ship()` exit and on streamed looks;
  - the trip packer, per day before the capsule counts;
  - a trip day's AI look;
  - Atelier's whole-trip pass.
  
  On her live closet that means her Hendrix and Marrgo booties never meet a skirt; the Wally Foldover or Naples boot, or a Gant or Miss Z pump, takes their place. The 11-02 "works into tights" note in LOOK FACTS, the silhouette directive and the tests now say what she asked: keep booties away from hems, and swap for the shoe she owns. A new standing-preference seed says it in her words (merged once into "How I wear things").
- **Chic, not frumpy.** THE STANDARD's silhouette line adds that the line runs long (a defined waist or a column, a shoe that continues the leg) and that frumpy is the failure. Style Me's brief asks for looks that inspire her, "never merely correct".
- **The evaluator reads the whole look first.** A new EVAL_TASK block asks for the look's mood and silhouette, and where it sits in fashion now (the researched brief) or the timeless direction it belongs to. The headline is that point of view, not a fault. When a look works, its moves are lifts toward a 9.

### Downstream

- *Efficiency:* the standard line changes the cached preamble once. Every request after that is byte-stable again. The bootie swap is pure and per look.
- *Effectiveness:* a preference she stated twice now holds in all four builders by completion, never by refusing a look. The evaluator and chat can no longer name a piece she doesn't own.
- *Speed:* no extra calls.
- *Education:* the preference is a standing-preference seed, so every surface reads it through `learning.js`.

## [Unreleased] — Share with Mike; Bought → closet; a look's echo; copy any piece — 2026-11-22

### Why

Owner: *"I'd like to share the wishlist with Mike."* · *"Can you make it an option to add a wishlist item as something I own when I select 'purchase'?"* · *"is the app ever … reminding me of previous outfits … I don't want it to change the recommendations … from over 3-4 weeks ago"* · *"I can't find the duplicate button."*

### Changed

- **A link Mike can open** (migration **0040, applied live**). `public.shared_wishlist(share_token)` is a security-definer function that returns the open wishes' public fields (text, brand, price, image, url, note, mustHave) only for the current token in `user_settings.wishlist_share` (24+ characters). It adds no policy and no table grant. As anon, `user_settings` is still "permission denied", a wrong token returns null, and the success path was checked in a rolled-back transaction. `features/shopping/wishShare.js` (token, link, start/stop, fetch) and `SharedWishList.jsx`, rendered by `main.jsx` instead of the app before the sign-in gate (its own 1.3 kB chunk). Share panel: *Share a link* / *Send as a message* / *Stop sharing* (blanking the token kills every sent link).
- **✓ Bought → Add to my closet.** `BulkAddView` takes a `seed`: the store's photo is fetched and run through the same pipeline as a photo she takes, with name, brand, category and price pre-filled. A store that refuses its photo leaves the details for the first photo she adds. On save, App checks the wish off with the new piece named BEFORE `addItems`' own matcher runs, so the two never race on the list. Backing out changes nothing. *Just mark bought* is still there.
- **↺ Echoes** (`features/stylist/lookEcho.js`): a Style Me card names the past look it most resembles. That is a saved, worn or hearted look at least 28 days old with two or more garments in common, finishing pieces not counted, and a heart breaks ties. Display only; `test:look-echo` asserts it never reaches the prompt or the sampler.
- **Copy any piece to the other closet** from its Edit screen (two taps, hidden once a twin exists, `hasTwin` in duplicate.js). The closet card's ⧉ stays on athleisure and lounge only.
- Cleanup: one `formatPrice` (shoppingListStore) for the list and the shared page; `main.jsx` reads the share token through `tokenFromHash`; App's unused `closetOf` import removed.
- Tests: `test:look-echo` (3) and `test:wish-list` +2 (token, signed-out fetch). Walk steps: Bought → Add Items carries the wish and Back changes nothing; `#list=` renders read-only and a dead link says so; the Edit screen offers the copy.

### Downstream

- *Efficiency:* boot +4 kB (the share-token reader). The shared page and the share code are lazy. The echo is one pass over logs she already holds.
- *Effectiveness:* a bought wish becomes a real piece with a real photo, so every surface styles it from the next tap. The echo can't change a recommendation by construction.
- *Education:* a bought wish lands as a closet piece AND a checked-off wish naming it, the same signal a normal add gives.

## [Unreleased] — `ATELIER_STATE.md` brought to #308 (docs only) — 2026-11-22

### Why

Open item 2.3: the shareable description of the app still said "as of 2026-09-18" and its §9 described September.

### Changed

- **`ATELIER_STATE.md`**: facts table (about 570 pieces, about 185 PRs, 61 suites, a 55-step walk, a 512 kB boot chunk), the gentle picture loading, Home's never-started trip card, the closet's All, Style Me's office keep-outs at Casual and Dinner, evening pieces leading Dinner, Mild without sandals, Boots and Booties, the planner week without repeats, the builder's Flip, belt resize, concise chat and remembered Evaluate read, looks owning their occasions, Atelier's trip pass, Vegas, re-wear and belts, ★ Bring next time, and the pin sheet read from the wardrobe. §9 is rewritten for November and points to `OPEN_ITEMS.md`. The glossary gains *trip pass* and *wish*.
- `OPEN_ITEMS.md` drops the item; `CLAUDE.md`'s table gives the new date.

### Downstream

None: docs only, no code path changes.

## [Unreleased] — Speed: the thumbnail flood — 2026-11-22

### Why

Owner: *"The app has been extremely slow to load since being on this trip."* The audit (live Supabase logs plus a throttled harness at live volumes) found that the data had barely grown and the boot path itself is fast: Home paints in 0.46 s warm and 3.9 s cold at 1.6 Mbps. The slowness was a **thumbnail flood**. Her phone made 4,113 thumb GETs for 582 distinct thumbs in one hour (~188 MB), in bursts of ~500. On a cold open that ran the storage origin's database pool dry (156 × 544, PostgREST timeouts), and every boot REST read waited 15–25 s behind it.

### Changed

- **The boot warm** (`App.jsx`) started 4 s after boot, walked both closets three at a time, and was cancelled by every wardrobe change, so it never finished and every boot started over. It now waits 20 s, warms only the closet she is in, one image at a time, and runs to the end. It reads the latest list from a ref and is cancelled only on unmount, and the prune reads the whole wardrobe.
- **`TrimmedImage`**:
  - Loads only when the tile is within 400 px of the screen (IntersectionObserver).
  - Loads at most 6 images at once, app-wide.
  - Draws an empty box, not the original, while the crop resolves; the non-CORS original was a second download of the same bytes.
  - Its cache is bounded by pixels, not by 150 entries, so the whole closet's tiles fit and a reopened picker no longer re-downloads.
  - A failed thumb is retried once before it is forgotten.
  - Measured on the trip picker: images on the page fell from 660 to 126, and requests from 152 for 117 objects to 114 for 114, all CORS.
- **`Thumb`** retries a failed thumb once (2.5 s) before forgetting it. Under load the origin answers 544 for thumbs it holds, and forgetting triggered a photo download plus a thumb re-upload.
- **The planner's `loadMonth`** dedupes by range. A resume fires both `focus` and `visibilitychange`, and her logs showed the same plans + trips pair three times at once on every resume.
- **Weather**: `fetchForecastAt` dedupes in-flight requests per place (App and Home both asked at boot).

### Downstream

- *Speed:* the boot competes with nothing for its first 20 s. A picker costs what she scrolls past. A busy minute no longer turns into rebuilds.
- *Efficiency:* tens of MB less per session on her phone, and the storage origin no longer exhausts its pool.
- *Not done, noted for later:* WebP thumbs (iOS Safari cannot encode WebP from a canvas), trimming the `wardrobe_items` / plans columns at boot, and a timeout on the service worker's network-first navigation.

## [Unreleased] — Wishes stay out of Style Me; a week without repeats; no more "?" tiles — 2026-11-22

### Why

Owner: *"Make sure style me doesn't include wishlist items that I don't own!"* · *"when I choose a day from the planner and try to generate a look from there specifically, it's important that the planner doesn't show me items I already wore that week. This excludes items I plan on wearing later in the week."* · *"Why isn't the cardigan loading?"*

### Changed

- **The surfaces that build a look no longer see unbought wishes.** Style Me could never place one (every id is checked against the inventory), but its rationale was allowed to mention one. Now `withoutWishes` (shoppingList.js, one prefix `WISHES_LINE`) cuts that line from Style Me's shopping block, and `personalGrounding({ wishes: false })` does the same for the trip looks (tripStylist, tripAdvisor). What she just bought and her brand finds stay. The chat, Evaluate and the wish read keep the list, labelled "NOT owned yet".
- **A planner day's Generate leaves out the garments from the earlier days of that week** (`planner/weekRepeats.js`). The week is Monday to Sunday, and later days don't count. Outerwear, shoes, bags and jewellery repeat freely, and a category never empties (the pool keeps it). `test:week-repeats` (4).
- **The broken "?" tile** (the Black cardigan Top, pinned to the Arizona trip). Its thumb in the bucket was **0 bytes**, built from a failed download of its photo on the old Cloudinary host. The audit found it was being rebuilt in a loop. Now: `imageToBase64` fails on a non-OK or non-image response, `uploadThumb` refuses an empty thumb (`test:storage` +1), `listThumbs` skips 0-byte objects, and `Thumb` / `TrimmedImage` fall back thumb → photo → **`MissingPhoto`** (the piece's name and "no photo") instead of the browser's "?". The photo itself is most likely gone from Cloudinary: **she needs to add a new photo for that piece.** 54 pieces still point at Cloudinary (see HANDOFF).

### Downstream

- *Efficiency / speed:* the cut is a string filter, and the week rule is one pass over loaded plans. The thumb guards stop a rebuild loop that downloaded and uploaded on every boot.
- *Effectiveness:* Style Me's rationale can no longer name a piece she doesn't own. A planned week reads as a week.
- *Education:* unchanged. The wish list still reaches every advisory surface.

## [Unreleased] — The wish list moves into Atelier — 2026-11-22

### Why

Owner: *"I'd also like a shopping wish list feature as long as it doesn't overload the code any more. I use the app 'wish list' for this separately … I love that I can add wishes from safari … that when I add something it fills in all the details of the wish including an image … if I could get feedback on the list — like hey, you have things like this already and you do / don't wear them. Or this would work well with xyz … big picture smart, and leverage current styles and MY style … chic and stylish and honest without rules."*

### Changed

- **Her shopping list became the wish list** rather than a second list, so everything that already read the list (every AI surface, and the auto check-off on a closet add) keeps working. New optional fields: `image` (https only), `brand`, `store`, `price` (dollars, `cleanPrice`), `mustHave`, `read` (shoppingListStore). New pure helpers `updateEntry` and `wishTotals`. `describeShoppingList` now gives every prompt the brand, price and must-have of each wish. Two links with alike names are two wishes.
- **`features/shopping/WishList.jsx`** replaces the text-only card. It has a 2-column photo grid (store images load lazily with `referrerPolicy="no-referrer"`), ★ must-have, Open ↗, ✓ Bought, a two-tap ✕, a header with the open count and total, a ★ Must-haves filter, **Share** (the native share sheet, falling back to the clipboard) and the Add-a-wish sheet (Paste, or type).
- **`features/shopping/wishCapture.js`**: the **"＋ Atelier" Safari bookmarklet**. A web app cannot join the iOS share sheet, and a store page cannot be fetched from the browser (CORS, and bot walls). The page can read itself, though: the bookmarklet takes schema.org Product JSON-LD, then og:/product: tags, opens `/#wish=<details>` and copies `atelier-wish:{…}` for the home-screen app. `parseWishPayload` reads either one, or a bare link. App opens on the wish list with the sheet filled in when the URL carries `#wish=`, and clears it from the address bar. The sheet's save waits for the list to load, so it can never overwrite the stored list with an empty one.
- **`features/shopping/wishRead.js`**: **✦ What do you think?** It composes from `standard.js` (persona, THE STANDARD, opinion and voice rules, `personalGrounding`), the same as the evaluator and the chat, and is added to the standard's source contract. The facts come from the app: `similarOwned` (same category, then shape or colour family, both closets, most worn first) with `wearLine` ("worn 40 times, recently" / "never worn"), her spend bands and brand tier, the womenswear line, and the product photo as a URL image block. The output (verdict, take, what she owns like it, what it pairs with) goes through `resolveMovePiece`, so a piece that isn't hers is dropped. It runs in `backgroundRun` (`wish:read:<id>`) at `medium` effort on `MODEL_TOP`. If the store refuses the image fetch it retries without the image, then falls back to `MODEL_STRONG`. The answer is kept on the wish, so it is paid for once.
- `verifyGaps` `CATEGORY_ALIASES` gained the words product pages use (clutch, crossbody, pump, sandal, mule, slingback, necklace…). The gap verifier gains them too.
- Home's row is now **Wish List**, and the Shopping screen's tab is **Wish List**.
- Tests: `test:wish-list` (10, including running the bookmarklet in a `vm` against a fake product page, both JSON-LD and og:-only). Two walk steps: a typed wish, and `#wish=` → filled sheet → saved with photo, brand and price → card and total.

### Downstream

- *Efficiency:* no new boot cost. WishList rides the lazy Shopping chunk. The read's system block (persona, standard, grounding, the full closet) is cached, so a second read in a session costs mostly the wish. One call per tap, never automatic.
- *Effectiveness:* the read is an opinion surface on the same rubric, so it speaks like the evaluator and the chat. It never cites a rule, and its facts are counted by the app, not guessed by the model.
- *Speed:* the read runs in the background; she can leave the screen.
- *Education:* every wish, with its brand, price and must-have, now reaches Style Me, the chat, Evaluate and trips through `personalGrounding`.
- *Not done, on purpose:* **a public link Mike can open**. Every table is pinned to her user id, and a public link needs a narrowly scoped anon read (a token-guarded RPC plus a migration). That is her call to make, not a side effect of this PR. Share sends him the list today, and each wish's link can be added to Wishlists from its Open ↗.

## [Unreleased] — ★ Bring next time — 2026-11-22

### Why

Owner, in Arizona: *"a way I can pin or bookmark or star items that I'd like to bring with me next time without it hindering too much or being too invasive."*

### Changed

- **A ☆ on every carried piece of a trip's Packing list** (not on pieces that live at the destination; they are already there). A ★ pins nothing and changes no look. It also works on a completed trip, which is when she reviews what earned its place (the ×N beside it).
- **`planner/bringNext.js`**: stars are kept per place. A trip with a destination closet uses `closet:<id>`, so every Arizona trip shares them whatever she typed as the destination. Otherwise the key is the place name. Stored cross-device in `user_settings.bring_next` with a local mirror, like brand finds.
- **The "Bringing for sure" sheet** (trip screen and Plan a trip) puts starred pieces right after what is already pinned, with a *★ Bring next time* badge and one *★ Pin all N you starred* tap. She still decides.
- Tests: `test:bring-next` (4) and a walk step (star → saved → the sheet marks it and offers it).

### Downstream

- *Efficiency / speed:* one small settings read when a trip screen or the trip sheet opens; one write per tap. No AI call.
- *Effectiveness:* a star reaches packing only through a pin she makes, so it can never fill a suitcase on its own.
- *Education:* the stars are her own record of what works at each destination. Reading them into the trip stylist as a soft preference is a natural next step if she wants it.

## [Unreleased] — Edit picks adds pieces, and a pick stays where she tapped it — 2026-11-22

### Why

Owner, in Arizona: *"When I click 'edit picks' on a trip planner I should be able to add more items. And when I add them, I don't want the list to scroll up to the top. I like the search bar there."*

- **Nothing to add.** The trip screen's sheet was built from `available`, the closet she is standing in, minus the destination closet. In Arizona that left only what was already pinned, so the sheet could only remove pieces.
- **The jump.** The grid sorted on the live selection, pinned first. Each tap moved the picked card to the top and every card above it down a slot, so her place moved on every pick.

### Changed

- **`pinPoolFor`** (`planner/tripPools.js`) is the one reader for what the "Bringing for sure" sheet offers. It reads the wardrobe, never the active closet: everything outside the destination closet, or the home closet when there is none, plus every pin (so a pin can always be undone). Misc is never offered. The trip screen and the Plan-a-trip sheet both call it.
- **`MustIncludePicker`**: the pieces pinned when the sheet opened lead the grid, and a tap no longer reorders it. *Clear all* always takes its line, so the first pin doesn't push the grid down. Search and filters stay pinned at the top, as before.
- Tests: `test:trippool` gains 4 assertions. New walk step, *Plan a trip → a pick deep in the grid stays where she tapped it*: with the old sort it fails (slot 78 → 0).

### Downstream

- *Efficiency / speed:* the same in-memory filter over the wardrobe. No call.
- *Effectiveness:* a pin reaches the packer and the trip pool exactly as before. Only what the sheet offers changed.
- *Education:* pins are her packing record (see the packing tab's ×N), now complete even when she adds them on the trip.

## [Unreleased] — A trip you're on that never started says so — 2026-11-22

### Why

Owner, on day 2 of an Arizona trip: *"When I build an outfit while I'm here in Arizona … is there a way I can select items I brought with me on this trip?"* That feature already existed: while a trip is active, the pool is the destination closet plus every piece pinned or ticked as packed. But her live trip (Nov 21–26) was still `planning`, so the 21 pieces she had pinned were out of styling. Nothing told her the trip needed starting. A trip's status never flips by date, on purpose (a wrong date must not take over her pool), so the app now says so instead.

### Changed

- **`dueToStart` / `dueToStartLine`** (`planner/tripStatus.js`): a `planning` trip whose dates cover today. The line reads, for example, *"Your Arizona trip started yesterday — day 2 of 6."*
- **Home leads with a card** for that trip. It opens the trip screen, where Start trip and its checks (only one active trip, unticked pieces) live. App reads the trips covering today only when no trip is active, and `refreshActiveTrip` clears the card the moment one starts.
- **The trip screen** shows the same line beside ✈ Start trip.
- **`CalendarView` takes `focusTrip`**, which opens the Planner on a trip, the way `focusDay` opens it on a day.
- **Walk:** the fixture dates are anchored to New York's date, like the app. A UTC date ran a day ahead every evening. The new step, *Home → a trip underway but never started says so, and opens the trip*, fails with the card removed. `test:tripstatus` gains 2 tests.

### Downstream

- *Efficiency / speed:* one small `trips` range read at mount, and only when no trip is active. No AI call.
- *Effectiveness:* once she starts the trip, every surface that builds a look (Style Me, the builder, trip days) reads the bridged pool. Nothing in the pool path changed.
- *Education:* a started trip's packing list and its ×N wear counts are the record she reviews when she comes home.

## [Unreleased] — "All" shows the whole closet — 2026-11-22

### Why

Owner: *"I can't view my whole Arizona closet under 'all'."* The "All" chip cleared the category filter and fell back to the landing view, which shows only two shelves: pieces added in the last two weeks, and pieces with no category. A closet with no recent adds (Arizona) showed almost nothing under "All". NYC had the same problem; it only looked fuller because of recent adds.

### Changed

- **Under "All", the closet grid shows every piece in the closet she is in**, under an *All pieces · n* heading (`countCloset().pieces`, the same count as the nav badge). The *Recently Added* and *Needs Categorizing* shelves stay above it.
- **Select mode's *Select all* / *Select unfiled* read the whole grid under "All"** (`shownForSelect` is now always `filtered`), so the "tap a category chip first" hint is gone.
- **Walk step**: *Closet → All shows every piece in the closet*. It is red on the old code and green on the fix.

### Downstream

- *Efficiency / speed:* `filtered` was already computed for the full closet. The grid tiles are `<Thumb>` (256px, `loading="lazy"`), so a ~460-card grid fetches only what scrolls into view. No new call.
- *Effectiveness / education:* display only. No AI path changes.

## [Unreleased] — Two looks on one day keep their own occasions — 2026-11-12

### Why

Owner: *"When I have two looks in one day, it seems the occasion auto fixes to the other one so if I'm working all day and traveling all night they both read as the outfit I made most recently."*

The live rows confirmed it. Nov 12 holds a Work look and a Travel Day look, and the day's tags read `["Work"]`. On Nov 14 she edited the first look to Casual; the look was saved as its old "Dinner" and only the day's tags read Casual. There were two causes:

- **The day's `occasions` was one shared list, and every save overwrote it** with the look just saved. Seven write paths each composed it their own way. The builder opened *every* look on the day with that list, so both looks showed the last one's occasion.
- **An edit kept the look's old occasion**, because `onSchedule` replaced the items with `occasion: o.occasion || plan.occasion`.

### Changed

- **A look owns its occasions** (`features/planner/outfits.js`). Each look carries `occasion` plus an `occasions` list when it has more than one tag (e.g. Work and Work Dinner). `occasionsOfLook` is the reader. A single `occasion` set by a screen beats a stale list. **The day's list is always derived** (`dayOccasions`, the union of its looks). `buildPlanPayload` / `planRowOver` no longer accept a list from a caller, and all four callers that composed one now put the tags on the look instead. A lone legacy look inherits the row's multi-tags, so a "Work, Work Dinner" day keeps both.
- **The builder opens a look on its own occasion** (`editedLookTags`). The calendar and the trip day's ⊞ Build hand in the look's tags, and an edit saves the chips she set onto that look.
- **Live repair**: 14 two-look days (May 24 → Nov 13) had a look's occasion missing from the day's tags; it is now added. Only missing tags were added, and none removed. On Nov 14, the first look takes the Casual she picked.
- **Doctor §5** flags any day whose tags leave out one of its looks' occasions. `test:day-looks` is new.

### Downstream

- *Efficiency / speed:* pure reshaping of the row on write; no new call.
- *Effectiveness:* the planner's occasion filter and the wear record's rooms (`wearRoomsOf`) read the day's list, so the second look's room now counts: a Travel Day or a Dinner after Work.
- *Education:* trip memory and the fingerprint read each look with its own occasion.

## [Unreleased] — Trips teach; Houndstooth; capitalised fields; a ✕ to clear — 2026-11-12

### Why

Owner, packing for Vegas: *"Can you add houndstooth to the patterns please and make it so colors and patterns and materials are auto capitalized and titles have an X to easily remove what exists? Also add that X to the style me text box as well. I'm packing for Vegas and want to make sure it learns from what I'm choosing to wear on that trip when I'm done as well."*

Live rows: 65 colours and 69 materials are stored lowercase (most from the photo read, whose prompt asks for lowercase). Every Vegas trip item is `suggested`, and the trip is still `planning`. Nothing read a finished trip as a whole. A day rebuilt in the builder (`editingPlan`, schedule mode) recorded no `look_edits`, so changes to Atelier's trip looks taught nothing.

### Changed

- **One pattern list:** `PATTERNS` + `patternLabel` in `constants/taxonomy.js`, now with **houndstooth**. Edit, Add Items and the auto-detect prompt read it, and the vision tool's enum adds it too. Values stay stored lowercase because every reader compares `"solid"`. She sees them capitalised. A legacy value outside the list stays selectable, so it is never silently dropped.
- **Colour and material are capitalised** by `capitalizeWords`, which only changes the first letter of each word, so "DVF" stays as typed. This runs on blur, on save (Edit and Add Items), on what the photo read proposes (`applyDetection`), and when the Edit form opens. Every reader is case-insensitive (`resolveFamily` lowercases; the material readers use `/i`), so this changes appearance only. Existing rows are not rewritten; they pick up the change the next time she saves them.
- **`components/ClearableInput.jsx`**: a text field with a ✕ that clears it and refocuses. Used for Style Me's "Anything specific?", Edit's name / brand / colour / material / set name, the Add Items row's name / colour / brand / material, the builder's look name, and the set modal's name.
- **Trips teach** (`features/planner/tripMemory.js`): this loads her last three trips whose end date has passed, whatever their status, plus each trip's calendar days. `composeTripsBlock` (learning.js) turns them into a TRIPS SHE HAS TAKEN block: looks by day, pieces worn on 2+ days, and her pins. `learnedContext` gathers it, so the trip pass, trip-day looks, the chat and Evaluate all receive it through `personalGrounding()`.
- **A rebuilt planner / trip day records its edits:** `onSchedule` diffs the day's previous look against what she saved. **One diff** (`diffLookEdits`, lookEdits.js) replaces App's hand-rolled copy and SilhouetteBuilder's.
- `test:trip-memory` (new, in `npm test`).

### Downstream

- *Efficiency:* one trips read plus at most three small range reads, in the same `Promise.all` as the other signals and memoised for 10 minutes. The block is capped at 8 looks, 6 repeats and 8 pins per trip, a few hundred tokens, and rides the uncached personal blocks. ClearableInput is ~1 kB, and lookEdits.js was already in the boot graph's dependencies.
- *Effectiveness:* reaches every surface that reads `personalGrounding()`. The deterministic packer does not read it; Atelier's trip pass replaces the packer's draft on every untouched day.
- *Speed:* no new call on any tap. The trips read happens inside the existing learning gather.
- *Education:* trips are a new signal, and a rebuilt trip day now yields swap lessons like any other edit.

## [Unreleased] — Belts resize on the builder canvas — 2026-11-09

### Why

Owner: *"I'm having trouble resizing my belts."*

The corner handle's size floor (`aspectLockedResize`, `boxMath.js`) asked BOTH sides of a piece to stay at least 8% of the canvas. A belt cutout is a strip (about 8:1), so 8% tall meant about 85% wide, which runs past the canvas edge. The floor then beat the canvas edge, and every pull returned the same oversized box. The belt jumped off the right edge on first touch and then froze. Any piece thinner than about 1:2.7 hit the same problem, but belts are the only common one.

### Changed

- The floor now binds the piece's **longer** side only, and **the canvas edge outranks the floor**. A belt now shrinks until it is 8% wide and grows until it reaches the edge. A box saved oversized by the old maths is pulled back inside on its next resize.
- `test:box-math` has two new cases: the 8:1 belt resizing both ways and staying on the canvas, and edge-over-floor.

### Downstream

- *Efficiency / speed:* pure geometry; no new render, call or bundle weight.
- *Effectiveness:* one function serves every piece on the builder canvas; nothing else on the canvas has its own resize maths.
- *Education:* layouts save as before, so a belt sized as she wants it reaches the planner square and the collage through `layoutFor`.

## [Unreleased] — Dinner leads with evening pieces; no sandals in Mild — 2026-11-07

### Why

Owner: *"Why is the style me giving me sandals for a casual outfit in mild weather? And lots of work looks for a nice dinner I had planned tonight? Can these outfits for dinner and casual be better? They're not chic at all. Is the code too heavy??"*

Live rows (`ai_errors` `stylist_outfit:timing`, 11-06/07, build 3bba767): sixteen Dinner taps sent 191–215 pieces each, and five Casual taps sent 260–270, all at Mild.

- **Sandals.** The planner's weather reader (`filterByWeather`, used by the packer and the pin picker) has kept sandal forms out of Mild all along. Style Me's own gate didn't, the Mild brief said nothing about shoes, and the Casual brief offered "a great sandal" whatever the weather.
- **Dinner.** The office gate (`readsAsOffice`) yields, correctly, to a line that names Dinner. Most of her blouses and ponte pieces say "work, dinners", so about 42 NYC garments (23 tops, 15 bottoms, 4 dresses) entered Dinner level with her evening pieces, and the model built from the majority.

### Changed

- **`workhorseAtDinner(item, occasion)`** (`item-helpers`): a top, bottom or dress whose line names Work (and doesn't veto it) and that carries no evening texture (`EVENING_TEXTURE_RE`: silk, satin, lace, leather, suede, velvet, sequin, mesh, sheer, chiffon, georgette, slip…). There is one reader, used in three places:
  - **Style Me:** the piece trails its bucket by one band (the office trails by two), so the evening pieces lead the list.
  - **Packer:** `WORKHORSE_PENALTY` (1.5) at Dinner, so a thin trip day still dresses.
  - **Dinner brief:** at most one such piece per look, beside something evening in itself.

  Nothing is removed from a pool.
- **Mild:** the Style Me sampler drops sandal forms (a named or toggled-in sandal comes back through the existing re-unions). The Mild brief now leads with closed shoes, and Casual's brief offers "a great sandal when it's warm".

### Downstream

- *Efficiency:* the Dinner note adds about 70 tokens to the uncached body. The Mild line changes the weather block once. The pool shrinks by her sandals in Mild.
- *Effectiveness:* the ordering and the brief reach Style Me and the trip's AI looks (same `promptNote`), and the score reaches the packer.
- *Speed:* no new call.
- *Education:* the read comes from her own lines. Adding "evening" or "date night" to a piece's line moves it to the front at Dinner.

### Tests

`test:casual-register` +2 (the workhorse read and order; Mild sandals with a named rescue). `npm test`, `npm run build`, `npm run smoke` green.
## [Unreleased] — The walk holds a fresh look scheduled onto a planned day — 2026-11-07

### Why

#292 fixed the builder replacing a planned day's look when a fresh build was scheduled onto it, and its test was `scheduleSlot`, a pure helper. Nothing walked the real path: the builder opened from Style Me, two pieces picked, Schedule onto a day that already holds a look, and the row the app writes. Live, the only builder schedule since (Nov 6) landed on an empty day, so it did not exercise the fix either.

### Added

- **Render walk step:** Style Me → *Build a look manually* → a top and a bottom → Schedule on the fixture's planned day `iso(3)`. The `planned_outfits` row the app POSTs must hold two looks, with the day's existing look (`o1`) among them. With `scheduleSlot` reverted to the pre-#292 rule (always look #0), it fails: "the day holds 1 look(s) after scheduling onto it".

### Tests

`npm test`, `npm run build`, `npm run smoke` (52 steps) green. No app code changed.

## [Unreleased] — Audit after the trip, flip, re-wear and boots work — 2026-11-02

### Why

Owner: *"Once done with all this, run the audit."* This pass sweeps what landed since #289 (#290–#295) and the codebase once more.

### Removed / unified

- **`eveningForDay(activity, dayIdx, dayCount)` (`tripPacker.js`)** replaces four inline copies of "an evening look on a day between the travel days": the preview, its evening re-apply, the per-day activity switch, and the trip screen's Generate all. A copy that drifted would give one surface a Vegas evening on the arrival day.
- **`thumbnail-cache.getThumbnail`** (instance method and default-instance wrapper): read by nothing in the app or the tests. Items resolve through `getItemThumbnail` / `loadThumbnails`.
- **`weather.fetchNycForecast`** is no longer exported; it is the module's own fallback.
- **CLAUDE.md:** `npm test` is 56 suites and the render walk 51 steps (was 54 / 40).

### Checked, left as is

- Scans: every `src/` export has a reader (about 140 are reached only by tests, as pure helpers they pin), no unimported file except `main.jsx` and the doctor's `poolInvariants.js`, no unread local definition, every `scripts/*.test.mjs` in `npm test` except the live matrix and the render walk (which `smoke` runs), and no stale reference to anything removed today.
- The boot chunk (503 kB, mostly `@supabase/auth-js` and React) is unchanged. Today's trip work (`tripStylist`, `displaced`, `roomKeepOuts`) loads with the planner or on call.
- Three activity-keyed tables (`TRIP_ACTIVITIES`, `ACTIVITY_NOTES`, `ACTIVITY_FILTERS`) answer different questions (the list she picks from, what the model is told, what the packer gates), so they stay apart.

### Tests

`test:trip-stylist` +1 (`eveningForDay`). `npm test`, `npm run build`, `npm run smoke` green.

## [Unreleased] — Boots and Booties are two Style Me chips — 2026-11-02

### Why

Owner: *"split boots and booties in the exclusions in style me. Make sure it's fixed everywhere."* One "Boots" chip matched every boot (`isBootItem`), so "No Boots" took her ankle booties out with her knee boots, and "Only Boots" could not ask for one without the other.

### Changed

- **`style-filters.js FILTER_TYPES`:** **Boots** (tall: knee-high, over-the-knee, a tall boot on the bare Boots shelf) and **Booties** (`isAnkleBootItem`, the one ankle reader that LOOK FACTS' hem note already uses). Every surface reads this table: Style Me's chips (`computeFilterChips`), the sampler's pool filter, the validator's retry reasons (`explainFilterViolation`), the prompt's filter lines (`describeStyleFilters`) and the occasion-ban rescue (`matchesActiveOnly`). So the split reaches all of them at once. The weather gates still keep both out of Hot and Warm, and the trip activity bans (Beach, Resort) still cover both.
- Live: **Boots** holds the two Wally Foldover, two Naples, the Giano Fringe Tall and the black suede over-the-knee (6). **Booties** holds the Caster Platform, Classic Short, Marrgo, black Ankle Boots, camel suede classic and both Hendrix (7).

### Downstream, four ways

None for tokens or speed. *Effectiveness:* each exclusion now does what its word says.

### Tests

`test:filters` +1: No Boots keeps booties, No Booties keeps boots, each Only bans the other, the violation names Booties, and both chips show. The old fixture's ankle boot is a bootie now, so its two uses moved to the Booties key. `npm test`, `npm run build`, `npm run smoke` green.

## [Unreleased] — Trips re-wear: shoes, belts, layers and bottoms carry several looks; tops may return — 2026-11-02

### Why

Owner: *"For the travel packer I would like to reuse items across different outfits and days to help me pack better and smarter. Shoes, belts, outerwear, bottoms. Less with tops but don't exclude those on rewear for trips because I can."* The packer re-wore shoes, bags and outerwear. It capped bottoms at 3 wears, priced a second wear of a top at −6 (in practice never), and packed **no belts at all**: `slotForItem` files a belt as an accessory, and the packer only seated pinned accessories. The AI rules said "Tops should not repeat."

### Changed

- **`tripPacker.js`:** belts are a capsule slot (`itemSlot` reads the category). A belt finishes separates (never a dress) in the rooms that wear one (`BELT_ROOMS`: Work, Work Dinner, Casual, Dinner, Occasion, Vacation; never a gym, lounge or travel day). Capsule target is 1 belt for ≤5 days and 2 beyond, so the same belt repeats. Bottoms repeat up to 4 wears (+2.5 once worn), with the capsule target down from ⌈n/2.5⌉ to ⌈n/3⌉. A top may return: −3 a prior wear when packing light, −2 with a destination closet. Neither a top nor a bottom is worn two days running (−6 / −5). The statement-piece rules are unchanged.
- **Atelier's trip pass (`tripStylist.js`)** and **the single-day look (`tripAdvisor.js`)** say the same thing: re-wear shoes, belts, layers and bottoms across looks, restyled; a top may come back on a later day; never two days running; the hero once; never a whole look twice. The pack-light capsule now counts 1–2 belts.

### Downstream, four ways

*Efficiency / speed:* none. *Effectiveness:* a smaller suitcase that still dresses every day; belts finish separates for the first time on a trip. *Education:* none new.

### Tests

`test:packer` 334/334 across five runs. The 3-wear assertion is now 4 (her new rule). The "packing light takes the fresh top" control becomes: a once-worn top that clearly suits the day better comes back, and between equal tops the fresh one wins. New: belts finish every separates look and stay within the capsule, three tops over six days are re-worn, no top or bottom two days running, the six-day list stays ≤10 pieces, and no belt on a dress or a travel day. `test:trip-stylist`: the prompt carries the re-wear method. `npm test`, `npm run build`, `npm run smoke` green.

## [Unreleased] — A flipped piece draws flipped on every card — 2026-11-02

### Why

Owner: *"Match the flip in the saved, favorites, and calendar thumbnail view."* #287's ⇋ Flip mirrored a piece on the builder canvas and saved `flip: true` on its `layout_data` entry, but no card read it. Saved, Favorites, the planner square and the day sheet drew the piece facing its photo.

### Changed

- **`collageLayout.buildFromLayout`**, the one engine behind every card that draws her arrangement (SavedLookCard for Saved and Favorites, LookCard, LookTile, the planner square, the day sheet), carries `flip`. **`EditorialCollage`** mirrors the piece's picture with `scaleX(-1)`, so the box and position are unchanged. A Style Me recipe layout has no flip and draws as before.

### Downstream, four ways

None for tokens, speed or learning. *Effectiveness:* the look she arranged is the look every surface shows.

### Tests

`test:collage` +1 (`buildFromLayout` carries the flip). The render walk's planned square now has a saved arrangement with one flipped piece, and the step requires exactly one mirrored picture: it failed with 0 before the engine change. `npm test`, `npm run build`, `npm run smoke` green.

## [Unreleased] — A new look on a planned day adds to it; a trip moves what it displaces to Saved — 2026-11-02

### Why

Owner: *"Did selecting a new outfit on a day that already had one planned delete what existed on that day entirely? Let's fix that. Maybe move it to saved?"* Yes, on two paths.
- **Builder → Schedule.** `onSchedule` chose the look to write by `editingPlan?.tripOutfitIdx ?? 0`. With no edit in progress (a fresh build, or a Style Me look opened in the builder), or an edit whose date she changed, that was look #0 of the target day, and it was overwritten. Live: Nov 4 was planned on Nov 1 (06:39) and rewritten today at 07:57 with the look built in the builder. Its earlier look is in no table (not in Saved, not in `look_edits`), so it cannot be restored. Nov 2 (planned 05:06, rewritten 07:37) may be the same.
- **Plan a trip → Save trip** wrote every trip day as a fresh row, erasing any look already planned on those dates.

Every other path that puts a look on a day already appended: Saved → Schedule, the day modal's Pick and Generate, and a worn look.

### Fixed

- **`scheduleSlot(editingPlan, date, current)` (`outfits.js`):** a builder save replaces a look only when the builder was opened ON that day (a planner Edit, or a trip day's ⊞ Build and its own look). Anything else ADDS a look to the day.
- **`displaced.js` (new):** before Save trip writes, each look on those dates that the trip would erase is saved to **Saved**, with source `planner`, a note "Planned for <date>", and the row's arrangement on its first look. That happens unless Saved already holds the same pieces (`sigOf`) or the look is the trip's own earlier draft (a re-saved trip replaces its own looks). The calendar, and the trip screen it opens into, says how many looks were moved.

### Downstream, four ways

*Efficiency:* two reads (the range's plans, Saved) on Save trip. *Effectiveness:* no path erases a look she planned. *Speed:* negligible. *Education:* a displaced look in Saved still feeds `personalGrounding()` like any saved look.

### Tests

`test:trippool` +12: `scheduleSlot` appends for a fresh build and for an edit moved to another date, and replaces only the look being edited on its own day. `displacedLooks` / `displacedLogRows`: a trip on a Work day displaces it, a re-saved trip does not, a kept look is not displaced, a look already in Saved is not saved twice, and the same look on two days is saved once. `npm test`, `npm run build`, `npm run smoke` green.

## [Unreleased] — Back from a trip lands on the Planner, and the planner stops reopening a trip she left — 2026-11-02

### Why

Owner: *"I clicked into my Vegas trip from the calendar. When I click back it takes me to the homepage. I can't get back to the planner."* Inside a trip the screen carried two Backs: App's header "← Back", which goes Home by the top-level rule, and the trip's own "← Back to Calendar" further down. She took the header's. Then the planner's trip memo (`lastTripId`, there so ⊞ Build → builder → close returns to the trip) reopened the trip on every planner mount, so tapping Planner again put her straight back in Vegas with the calendar unreachable.

### Fixed

- **Header Back inside a trip** reads "← Planner" and closes the trip to the calendar. CalendarView reports `onTripOpenChange` and hands App a `closeTripRef`. Everywhere else it is "← Back" to Home, as before.
- **The trip memo resumes only after ⊞ Build** (`resumeTripOnMount`, set by the Build handler CalendarView passes to TripDetailView). Leaving the planner any other way forgets the trip and its scroll, so the next visit opens the calendar.
- **Render walk** +2: inside a trip the header reads "← Planner" and lands on the calendar, and Home → Planner opens the calendar, not the trip (fails on the old code: the header read "← Back"). Closing the builder opened from a trip day returns to that trip.

### Downstream, four ways

None for tokens or AI. *Speed:* one fewer dead end. *Effectiveness:* the Build round-trip keeps working.

### Tests

`npm test`, `npm run build`, `npm run smoke` green.

## [Unreleased] — A trip day keeps out what its room keeps out — 2026-11-02

### Why

Checked on her live closet after #288: built the Vegas trip (Nov 13–16, packing from NYC) through the real pools and composed Atelier's trip prompt from her 576 rows. It ran to 6 looks, 326 inventory lines and about 18.5k tokens. The acceptor kept every travel-day piece in the home closet. One finding: the trip's eligibility never read her rooms. The "Take a Hike" tee and all 48 athleisure pieces were candidates for the Vegas **show-night Dinner** looks, and cocktail dresses were candidates for the **Travel Days**. Style Me's sampler keeps those out through `OCCASION_SLOTS.banned`, but neither trip path, the packer or the AI, did. CLAUDE.md: *"A look is built in three places, and a preference reaches all three."*

### Changed

- **`features/planner/roomKeepOuts.js` (new):** `roomKeepsOut(item, occasion)` reads the same `banned` lists (categories, subcategories, denim under a Jeans ban, sandal forms). Her lines lead: a veto keeps the piece out, and a line that names the room lets it in. Swim and loungewear stay the activity's call, so a Beach day is a Casual day that packs a suit. `inTheRoom(pool, occasion, pins)` applies it with pins always passing and a floor of 8 garments, below which the day keeps its whole set.
- **`tripAdvisor.eligibleForTripDay`** (the single-day AI look, and the whole-trip pass through `tripLookSlots`) and **`tripPacker.buildDailyOutfits`** (the draft and fallback) both apply it.
- On her live Vegas trip, a show-night Dinner look offers 245 pieces, not 322, with no tees, shorts or athleisure, and a travel day offers 302, not 326, with no cocktail dresses or heels.

### Downstream, four ways

*Efficiency:* fewer, more relevant inventory lines per look. *Effectiveness:* a trip's rooms keep out what Style Me's do, on every trip surface; it is a preference held by the floor and never empties a pool. *Speed:* none. *Education:* her lines decide, as in Style Me.

### Tests

`test:trip-stylist` +1: Dinner keeps out a tee and leggings, Travel Day a cocktail dress, Casual keeps swim, a line naming the room wins, the floor, a pin passes. `test:packer` 325/325, run three times (the four swim cases that a naive Casual ban broke are held). `npm test`, `npm run build`, `npm run smoke` green.

## [Unreleased] — Audit: one day-reconcile, one category order, no dead picture write, one date label — 2026-11-02

### Why

Owner: *"Once everything is live and fixed, run an audit and remove dead and duplicative code, etc so everything works properly and runs quickly. Think big picture always."* Scanned every `src/` export for importers, every file for an importer, and every local definition for a reader, then swept the duplicate families that rule 4 names ("never leave … a second copy of a predicate behind").

### Removed / unified

- **`planRowOver` (`outfits.js`)** replaces seven hand-typed fetch → rebuild → `savePlan` reconciles: App's pin/unpin of a worn look, its two schedule-from-builder/Saved paths, and CalendarView's assign-saved, generate-for-a-day and remove-a-look. What the day already says wins (source, notes, weather, activity, label). The linked look and layout are carried unless the caller names them, and an explicit `null` clears. Closes the deferred `reconcilePlanDay` refactor.
- **The builder's base64 picture write** (`compositeSaveImage` → `collage_url`) is gone. Nothing rendered it, every look draws from `layout_data` and thumbs, and an **edit** of a saved Style Me look overwrote the `{mood, styling}` note that Saved reads from that column. Live: 16 builder rows hold base64 (~2.2 MB) and some were Style Me looks, whose notes are not recoverable. Saves are faster (no 600×800 decode-and-encode on the phone, no ~130 kB upload). Closes work item 2.2.
- **Five hand-typed category lists** become `CATEGORY_ORDER` (the closet's; picker, trip stylist, trip-day inventory) and a new `PACKING_ORDER` (both packing lists, which disagreed on Sets and Swim), with `categoryRank()` in `taxonomy.js`. The trip-day inventory no longer pushes Sets, Athleisure and Swim to a tail of their own.
- **`generateTripDayLook`** goes through `invokeTool` plus a Zod schema (`trip_day_look:*` rows on a miss), not `invokeToolRaw`, and resolves ids through a Map.
- **`describeBrandFinds` / `findsForCategory`** (`brandFinds.js`) were a second, unused rendering of her brand finds, reached only by a test. `learning.js composeShoppingBlock` is the one place they become prompt text, and it is tested.
- **`shortDayLabel` (`lib/time.js`)** replaces four copies of the `toLocaleDateString` day-label options. `friendlyDate` uses it.
- **`main.jsx`** imports `logAiError` statically. ErrorBoundary already put it in the boot chunk, so the dynamic import split nothing and Vite warned on every build.

### Checked, left as is

- About 140 exports are reached only by tests. They are pure helpers a suite pins, and that is by design. `poolInvariants.js` is imported only by `npm run doctor`, as intended. No unimported source file and no unread local definition.
- Boot chunk: 503 kB minified, most of it `@supabase/auth-js` (needed) and React. Nothing from today's trip work rides it (`tripStylist` loads on call).
- `BulkAddView`'s raw `<img>` is a pre-upload queue preview with no thumb yet, which is correct.

### Downstream, four ways

*Efficiency:* fewer bytes per builder save; one reconcile to keep right. *Effectiveness:* a saved look keeps its stylist note through an edit. *Speed:* builder save skips a full-canvas composite on the main thread. *Education:* none.

### Tests

`test:trippool`: `planRowOver` carries, sets, clears and leaves untouched. `test:collage`: the builder writes no `collage_url` and no `toDataURL`. `npm test`, `npm run build` (no `logError` warning), `npm run smoke` green.

## [Unreleased] — Trip looks styled by Atelier as one capsule; the bringing-for-sure picker scrolls one way — 2026-11-02

### Why

Owner: *"the vacation outfit needs work. It's making me scroll left and right instead of up and down when choosing pieces I know I want to bring, and all the filters are gone. It also selected really ugly outfits! None of which are suited for the trip. How can we make this smarter?"*

- **Sideways scroll:** the Bringing-for-sure grid was `repeat(3, 1fr)`. A `1fr` track never shrinks below its content, and a card name that doesn't wrap made each column as wide as its longest name. The walk measured 461px of grid in a 390px sheet with the fixture's short names; hers are longer. **Filters gone:** search and categories were not pinned, so they scrolled away with the first rows of a 300-piece closet. The pinned strips on both trip screens also scrolled sideways.
- **Ugly looks:** Plan a trip's preview was the local packer alone, a scoring pass with no sense of taste. Her saved Vegas trip (Nov 13–16) has a "Take a Hike" tee with baggy jeans, a burgundy peasant blouse over the black half of a set with navy shoes, and the same trench and bucket bag every day. The trip screen's "Generate all" asked the AI one day at a time, so no call could plan a capsule. The single-day AI look was also the one look generator without THE STANDARD.

### Changed

- **`MustIncludePicker`:** `minmax(0, 1fr)` columns with `minWidth: 0` cards and `overflowX: hidden`. Search, categories and a new subcategory row sit in a sticky bar. The pinned strips (`CalendarView`, `TripDetailView`) wrap.
- **`features/planner/tripStylist.js` (new):** the whole trip in one call. The prompt carries the persona, STYLIST_STANDARD, every room's brief, the activity notes (`ACTIVITY_NOTES`, now exported from `tripAdvisor.js` and shared), the destination brief, `personalGrounding()` and an inventory with short P-ids. Each line says which days it may join (`only: D2,D2pm`), so travel days, forecasts and Vegas evenings stay honest. The method asks for a colour story first, then the capsule, then every look to the standard. `acceptTripStyle` keeps a look only if every piece is in that look's eligible set and the look is complete: a stray piece is dropped, one pair of shoes, and an incomplete look is refused. Runs on MODEL_TOP at medium effort, with a MODEL_STRONG fallback, through `invokeTool` + `TripStyleSchema` (schemas.js §11).
- **Plan a trip → Preview:** the packer's draft shows at once. Atelier's pass runs in the background (`RUN_KEYS.tripStyle`, bound to its preview by id) and replaces the draft on every day she hasn't touched. A packer look that seats a pin Atelier left out is kept, as are pool suits. The trip's colour story shows above the cards and Atelier's line on each day.
- **Trip screen → Generate all empty days:** one Atelier pass over the empty days, with the planned days as context. The per-day look fills any day the pass leaves unusable. It is a background run that saves as it goes, so leaving the trip loses nothing. This also fixes the old evening call, which received the day look's pieces as `undefined` and so could not see them.
- **`generateTripDayLook`:** carries STANDARD_LINES and builds "to the standard". A source contract in `test:standard` now holds every look builder to the rubric.
- **`isSkirtOrDressItem` (`item-helpers.js`):** a skirt is filed Bottoms › Mini/Midi/Maxi, never under a "Skirts" category. #286's bootie note read `category === "Skirts"` and fired on none of her 27 skirts. LOOK FACTS now reads the helper.

### Downstream, four ways

*Efficiency:* one call per trip instead of one or two per day. Short P-ids cut the inventory's tokens. *Effectiveness:* a trip's looks share one colour story and one capsule, judged to the same standard as Style Me and Evaluate, and every piece is checked against that day's pool before she sees it. *Speed:* the draft is instant and Atelier's looks land in about a minute in the background. Generate all is one call plus fallbacks, not 2N sequential calls. *Education:* the pass reads `personalGrounding()` (fingerprint, lessons, loved looks, trend brief), and she edits the result as before.

### Tests

New `test:trip-stylist` (5): per-look eligibility, the prompt's standard, rooms, activity and `only:` tags with no raw ids, the acceptor's stray-piece and shoe handling, refusal of an incomplete look, pins. `test:standard`: the builders' source contract, plus the hem note on real taxonomy (a Bottoms › Midi skirt, a dress, shorts not flagged). The render walk: the picker scrolls one way with filters pinned (fails without the sticky bar), and the preview's Atelier pass (a mocked `style_trip`) replaces day 2 with its pieces, story and line. `npm test`, `npm run build`, `npm run smoke` (49 steps) green.

## [Unreleased] — Builder: ⇋ Flip mirrors a piece — 2026-11-02

### Why

Owner: *"Can you add a 'flip image' in builder? So a garment that appears to face the left side can be flipped to face the right side? Like a mirror image. Nothing else should change and this only in builder."*

### Added

- **⇋ Flip** on the builder canvas toolbar, beside ↑ Front / ↓ Back / ✕ Remove. It mirrors the selected piece's picture left to right; a second tap restores it. The box, size and layer stay put. **Reset layout** clears flips with the rest of the arrangement.
- A flipped piece is saved as `flip: true` on its `layout_data` entry, so the builder restores it when she reopens the look and the saved composite draws it mirrored as the canvas showed it. No other surface reads the flag: collages, planner squares and thumbs stay as they were. Unflipped entries are unchanged.
- **Render walk**: a step flips the selected piece, expects `scaleX(-1)` on its picture with the box unmoved, and expects a second tap to restore it.

### Downstream, four ways

*Efficiency / speed:* a CSS transform, no network, no AI. *Effectiveness / education:* none. The flip is presentation only and never reaches a prompt.

### Tests

`npm test`, `npm run build`, `npm run smoke` green.

## [Unreleased] — Builder chat says the conclusion; a bootie under a hem is a note on how — 2026-11-02

### Why

Owner: *"Review the notes from my latest chat in build mode. It is explaining a lot about its thoughts that I don't need and I think it wastes tokens. It also mentioned garments that are no longer being considered. Also … aren't I not supposed to wear booties with skirts or dresses? They keep showing up."*

Her latest chat (2026-11-02, two turns) ran about 380 words per reply. It argued against options she never raised ("Over the burgundy crepe blazer…", "On the coat versus the blazer…", "the bodysuit would technically stand on its own…"), listed everything that stays, and scored two versions. Its second turn still discussed "the brown-and-black look we were patching" after she had rebuilt the canvas in navy. The prompt's only length guidance was "length follows the question", and nothing told the model which pieces had left the canvas.

On booties: stylists don't ban them with skirts or dresses. What matters is how the hem meets the boot. The leg needs to run into the boot unbroken, through opaque tights in the boot's colour or a hem that meets the shaft. A knee boot under the hem does that on its own. For a long torso and shorter legs (her profile) or a petite frame, a bare or contrasting leg into a bootie cuts the leg at its narrowest point. No surface in the app knew any of this, so Style Me paired whatever passed the weather check. In her saved and planned looks, booties sit under a skirt only once (the Marrgo, in a saved look), so they are coming from generated results.

### Changed

- **Builder chat** (`builderChat.js`): replies say the conclusion, not the deliberation: verdict, move, one-line why. No rejected options, no arguing against what she didn't raise, no list of what stays, and no score unless asked. Most replies run 60–120 words. A piece that has left the canvas is out of the look. Each turn now carries **"Since your last reply: she took off … ; she put on …"** (`canvasChange`, from the canvas ids at the last reply, tracked in `SilhouetteBuilder`).
- **Proportion directive** (`silhouette.js`): a petite or long-torso profile adds one line, "skirt or dress + boot: a knee boot the hem meets, or a bootie into tights of its colour; a bare leg into a bootie cuts the leg". It reaches Style Me (`lib/ai/stylist.js`) and every `personalGrounding()` surface. It rides after her own fit notes, so the line cap drops it before her words.
- **LOOK FACTS** (`standard.js readLook`): an ankle boot (`isAnkleBootItem`, the one reader, in `item-helpers.js`) meeting a skirt or dress becomes a note on how. It names whether tights are on, or tells the stylist to offer the knee boot or tonal tights she owns. It is never a violation and never moves a score. The chat and Evaluate read it.

### Downstream, four ways

*Efficiency:* chat output should drop to roughly a third, and the canvas-change line is about 30 tokens on the uncached turn. The system block changes once, a single cache miss. *Effectiveness:* the boot preference reaches generation (Style Me's prompt) and both judges, as taste. There is no gate, so no pool can empty. *Speed:* shorter replies stream faster. *Education:* chat lessons now distil from replies about the live canvas, not stale pieces.

### Tests

`test:standard` +4 (bootie note, not a violation; knee boot and trousers unflagged; directive line; chat brevity + canvas-now lines; `canvasChange` names). `test:silhouette` updated so petite carries the hem line. `npm test`, `npm run build`, `npm run smoke` green.

## [Unreleased] — Every screen opens at its top — 2026-11-02

### Why

Owner: *"Every time I open an item in my closet and sometimes when I open a category in builder it starts at the bottom of the page."* No view reset the scroll offset. A piece's Edit screen opened from far down the grid inherited that `scrollY`, and the browser clamped it to the bottom of the shorter page. The builder's picker is one scroller shared by every slot tab, so switching from a long-scrolled Tops shelf to a shorter one clamped to its bottom too.

### Fixed

- **`App.jsx`**: a layout effect scrolls to the top whenever the view changes or the builder opens, except the closet, which keeps its `restoreScroll` return-to-spot. Screens that scroll to a target themselves (Saved's focus look, the planner preview) do it in a passive effect, which runs after this one and still wins.
- **Builder picker**: the grid resets to its top on a new slot, subcategory, search or picker open.
- **Render walk**: a new step scrolls the Tops shelf deep, opens the last piece's Edit, expects scrollY 0, then Back and expects the grid spot. Without the fix it fails at scrollY 1516.

### Downstream, four ways

*Efficiency / speed:* one `scrollTo` per navigation, no network. *Effectiveness:* every view, not just Edit. *Education:* none.

### Tests

`npm test`, `npm run build`, `npm run smoke` green.

## [Unreleased] — Evaluate gives the same look the same read — 2026-11-02

### Why

Owner: *"I just ran the evaluator on build me with the same outfit 3x and it gave me all different options. Can we fix that?"* The 5.5 models reject `temperature`, so every tap of Evaluate was a fresh sample of the same question: a new score, new swaps, new tips. Three answers to one outfit read as no opinion.

### Fixed

- **`features/builder/evalMemory.js`** (new): a read is remembered per device by what it read — the canvas pieces, the room and weather chips, the look's origin (Style Me's card or the chat's latest reply), and the closet the swaps come from. Re-evaluating the same look returns the same card instantly with no API call. Changing the look (an applied swap, a new chip, a new chat turn, a new piece in the closet) asks again. Reads expire after 30 days, and the device keeps the newest 40.
- **Builder card**: shows when the read was made ("· YOUR READ OF THIS LOOK" when it came from memory) and gains **Ask for a fresh read**, the one deliberate way to re-roll. The fresh read then becomes the look's answer.

### Downstream, four ways

*Efficiency:* a repeat tap costs no tokens. The prompt and the cached system block are unchanged. *Effectiveness:* one consistent opinion per look, so a swap she applies comes from the read she saw. *Speed:* a repeat tap is instant. *Education:* unchanged. Applied moves still record `look_edits`. The memory key leaves out learning and the trend brief on purpose, so new lessons reach the next changed look or a fresh read, not a repeat of the same one.

### Tests

`test:evaluate` +4 (fingerprint order-insensitive, every input that changes the question, recall + expiry, fresh-read replace + cap). `npm test`, `npm run build`, `npm run smoke` green.

## [Unreleased] — A Vegas evening look wherever a Vegas day is built — 2026-11-01

### Why

Owner: *"Finish what you were doing first, then fix everything else from this chat."* The Vegas activity's evening look (#280) was built by the Plan a trip preview only. Two other places build a Vegas day and left it with a day look alone: switching one day's activity to Vegas on the preview, and the trip screen's "Generate all empty days".

### Fixed

- **Preview, per-day activity switch** (`changeActivity`): a day switched to an activity with an evening look gains one, when it is not a travel day and has none yet.
- **Trip screen, Generate all** (`handleGenerateAll`): every empty day between the travel days gets a second AI look in the evening occasion, labelled "Evening", with the day look as a prior day so the two share nothing.
- **Render walk**: a step switches a middle day to Vegas and expects one "Evening" Dinner look to appear (45 steps).

### Downstream, four ways

*Efficiency:* one more AI call per empty Vegas day on Generate all (the evening look); the preview's is local. *Effectiveness:* every surface that builds a Vegas day now gives it both looks. *Speed:* Generate all takes about twice as long on a Vegas trip. *Education:* none new.

### Tests

`npm test`, `npm run build`, `npm run smoke` (45 render steps) green.

## [Unreleased] — A Vegas trip packs from NYC, and its evenings wear a heel — 2026-11-01

### Why

Owner, with a screenshot of a Vegas preview: *"I selected nyc closet only. These items are exclusively in my Arizona closet. Why did they show up here? Vegas also tends to be a little dressier, so some of these evening ideas are too casual for that."*

1. **Arizona pieces on the Travel Day.** The sheet's "Closet at destination" offered NYC, and she picked it to mean "pack from NYC". The app read it as the closet she was travelling TO, so home became the other closet, Arizona: the Travel Day dressed from Arizona (a vest and floral shorts that live there), the pool was NYC ∪ Arizona, and "16 already at destination" counted her NYC pieces. No trip row was saved yet; the live `trips` rows show no Vegas trip and no trip with the NYC closet as its destination.
2. **A ballet flat for a Vegas evening.** Two causes. The Dinner shoe preference tested the subcategory for the word "heel", and her heels are filed Kitten, Block, Stiletto and Slingback, so at every dinner a ballet flat (+3) outscored every heel (0). And nothing said Vegas runs dressier than her usual dinner.

### Fixed

- **`destinationClosetFor(closets, id)`** (`tripPools.js`): her home closet (the default) is never a destination; picking it means none. The sheet's select no longer offers it ("None — pack from NYC" names where the trip packs from), the auto-match from the typed destination goes through it, and the trip screen reads a saved row's `destination_closet_id` through it too.
- **Dinner and Work shoe preference reads `HEEL_SUBS`** (`preferHeels`), so every heel she files counts as a heel.
- **A dressier evening** (`ACTIVITY_FILTERS.Vegas.dressierEvening`, scored through `opts.dressier`): on a Dinner day a heel gains `DRESSIER_SHOE` and a flat, loafer, ballet, sneaker or slide loses it (a heel ends 12 above a ballet flat), and f4 ("an easy dinner") sits a step under the band. The day look is untouched. The swap sheet ranks with the same flag. The AI day note says Vegas evenings take a heel, never a flat, and her dressiest dinner pieces.

### Downstream, four ways

*Efficiency / speed:* none. *Effectiveness:* the closet read is one reader on every surface that holds a destination closet (sheet, trip screen, saved row). The heel read fixes every Dinner and Work trip day, not only Vegas. The dressier flag reaches the preview, a reshuffle, the swap sheet and the AI day look. *Education:* none new.

### Tests

`test:trippool` (46): the home closet as a pick means no destination, Arizona stays one, home stays NYC. `test:packer` (325): a heel outranks a flat on a dressier Dinner, her usual Dinner weighs them alike, the day look is untouched, every Vegas evening wears a heel. `npm test`, `npm run build`, `npm run smoke` green.

## [Unreleased] — The office stays out of Casual and Dinner on trips too — 2026-11-01

### Why

Owner: *"Does Atelier still try to reuse items like shoes etc for trips? Are you thinking big picture?"*

Reuse: yes, checked. The packer's capsule (`priorUse` seeds both the wear counts and the per-slot distinct sets) spans the day looks and the Vegas evening looks, so shoes and bags repeat across the trip and a reshuffle stays inside it.

Big picture: not all the way. #278 kept office pieces out of Casual and Dinner at Style Me's sampler, which also serves a calendar day's generate. Two surfaces that build trip days don't read the sampler: the trip preview's packer scored a trouser with no formality at 0 on a Casual day and an f5 work piece in band on a Dinner day, and the trip screen's AI day look (`tripAdvisor`) handed the model every weather-fit piece. CLAUDE.md's own list says a preference must reach "Style Me, builder chat, Evaluate, trip days, the packer".

### Fixed

- **`readsAsOffice` / `OFFICE_GATED_ROOMS` move to `utils/item-helpers.js`**, the one reader; `closet-sampler.js` re-exports them and its step 3c is unchanged.
- **The packer** (`scoreForOccasion`) charges `OFFICE_PENALTY` (5) to an office piece on a Casual or Dinner day — above the user occasion tag (+4) and the preferred-shoe term (+3), stacked with the formality distance. A preference by score, so a thin trip pool still dresses the day, and a pin still seats through its natural-fit term.
- **The trip screen's AI day look** (`eligibleForTripDay`, new and pure): office pieces leave the inventory on a Casual or Dinner day, a pin stays, and a pool with fewer than 8 off-duty garments keeps everything so the day can be dressed.

### Downstream, four ways

*Efficiency:* the trip-day inventory is shorter on Casual and Dinner days (fewer uncached tokens); the packer's extra term is one predicate per score. *Effectiveness:* every surface that builds a Casual or Dinner look now reads the same piece: Style Me, a calendar day, the trip preview, a trip-day reshuffle, the trip screen's regenerate. *Speed:* none. *Education:* none new; her formality filing and her line's room words are the read everywhere, so one edit on a piece moves it in every surface.

### Tests

`test:packer` (321): score gaps per room, a Casual trip day packs no trouser or blazer and a pinned one seats, `eligibleForTripDay` drops, keeps a pin, keeps Work, and keeps a thin pool. The existing formality-band assertion now expects the office penalty on an f6 short at Casual. `npm test`, `npm run build`, `npm run smoke` green.

## [Unreleased] — A "Vegas" trip activity: a work-from-the-room day and a show-or-dinner evening — 2026-11-01

### Why

Owner: *"We go to Vegas often. I mostly see shows like Cirque du Soleil and go to nice dinners. I work remotely during work days when I'm there — I'll only need top-up work clothes and rarely bring a blazer. Add an appropriate 'default trip activity' for this."*

No existing activity fit. Sightseeing packs one Casual look a day; the relaxed-destination rhythm gives at most four dinner nights; Family Visit packs for a pool. Vegas is the one trip where the evening is the point of every day, and the day is spent on calls.

### Added

- **"Vegas" in `TRIP_ACTIVITIES`** (both activity selects pick it up). Its packer profile keeps **blazers out** of the pool (a pinned blazer still comes: a pin clears every activity ban), keeps heels in, packs no swim, and declares an **evening look** (`eveningOccasion: "Dinner"`).
- **`activityEvening(activity)`** (`tripPacker.js`): the one reader for an activity's evening occasion. `tripDayOccasions` takes `activity` and stands the relaxed dinner-night rhythm down when the evenings already dress up, so no day gets two Dinners and no day look.
- **The trip preview builds the evening look** (`handlePreview`): after the day looks, a second packer pass over every day between the travel days, with the day looks as `priorUse`, so the evening shoe and bag repeat across the trip inside the same capsule. The look is saved as the day's "Evening" outfit (the day sheet's `DAYPART_EVENING`), beside the Casual day look. A travel day draws from nothing in that pass and gets no evening look.
- **The AI day-look note** (`tripAdvisor.js` `ACTIVITY_NOTES.Vegas`): the day is Casual with a camera-ready top, never an office look, a blazer only if pinned; the evening is a Dinner look with sheen or skin, a heel, a small bag; the evening pieces are the point, the day pieces repeat.
- The activity hint under the select names what Vegas packs.

### Downstream, four ways

*Efficiency:* no new call. The evening pass is the same pure packer, once more, in the browser; the saved rows are the same two-outfit shape "+ Add outfit" already writes. *Effectiveness:* every place a Vegas day is built reads the profile: the preview (packer), the trip screen's regenerate (`generateTripDayLook`, which carries the activity note), per-day reshuffles (the activity filter), and the day pool (`poolForTripDay` with the evening occasion). The Dinner look reads the Dinner room, which #278 kept the office out of. *Speed:* one more synchronous pass at preview, milliseconds. *Education:* nothing new learned; her words are in the profile. A Vegas trip's saved looks and hearts teach through the paths that already exist.

### Tests

`test:packer` gains a Vegas section (309 assertions): the activity exists, its evening is Dinner, no blazer is packed unless pinned, a pinned one comes, the evening pass skips travel days and keeps a dressier shoe, and the occasion plan keeps Vegas days Casual even for a relaxed destination closet. `npm test`, `npm run build`, `npm run smoke` green.

## [Unreleased] — The planner's calendar lines up again after the clocks changed — 2026-11-01

### Why

Owner: *"Why are the calendar dates off? Yesterday (Saturday) was 10/31. Why does the calendar not match!!"*

Daylight saving ended at 2 a.m. on Sunday, 2026-11-01. The planner's `addDays` added 24 hours to a local midnight, and that Sunday has 25 hours. Local midnight Nov 1 plus 24 hours is 11 p.m. Nov 1, so the grid drew Nov 1 twice and put every later day one square late, under the wrong weekday. That affected October's spill-over row and the whole of November. The spring-forward Sunday (23 hours) would have skipped a day in March. Live rows were checked: no `planned_outfits` row was written for any date from 10-30 to 11-10, so no plan landed on a wrong day. Each cell's date matched its own label; only where the cells sat was wrong.

### Fixed

- **`features/planner/monthGrid.js`** (new, pure): `startOfMonth`, `endOfMonth`, `addMonths`, `addDays`, `monthGridDays`, moved out of `CalendarView.jsx`. `addDays` now steps the calendar (`new Date(y, m, d + n)`), never milliseconds.
- **Swept:** every other `86400000` / `24*60*60*1000` in `src/` is either an elapsed-time cutoff, a UTC-anchored step (`tripDays`, Add a day), or a noon-anchored step (`monthWindow`, `addDaysIso`). None of them can land on the wrong date.

### Downstream, four ways

*Efficiency / speed:* no change. *Effectiveness:* the month grid and its range fetch (`grid[0]` to `grid[41]`) read correct dates again. *Education:* none.

### Tests

New `test:month-grid` (in `npm test`, run in America/New_York). It checks that October and November 2026, March 2027 and November 2027 draw 42 distinct consecutive days, each under its own weekday, and that Sat Oct 31 is followed by Sun Nov 1. The old helper fails all four checks. `npm test`, `npm run build` and `npm run smoke` all pass.

## [Unreleased] — Casual and Dinner stop dressing her for the office — 2026-10-31

### Why

Owner: *"I'm not happy with the outfits atelier is building for casual and dinner. It keeps giving work outfits for both — trousers etc and items that are labeled for work in formality."*

The app does not log which pieces a generated look used, so the cause was read from the pool, the briefs and her live rows. Today's Style Me rows show 12 Casual and Dinner taps between 21:07 and 21:14.
- **Casual** answered the 2026-10-01 report with an ORDERING. Office pieces trailed the inventory, but every one of them still reached the model. In NYC that is 9 f5 and 12 f6 bottoms against 20 f3/f4, plus 19 blazers. The ordering didn't hold.
- **Dinner** had nothing at all. Its brief invited the office ("structured wool", "a polished loafer", every tank "under a blazer"), and it drew from the default briefs, which are tailored ("BOTTOM HERO: bold trouser", "OUTERWEAR HERO: Coat/blazer is the star"). Its room words didn't include "evening", so "work or evening" on her Sheath Dress didn't read as a Dinner piece.

### Fixed

- **`readsAsOffice(item, room)`** (`closet-sampler.js`) now covers both rooms, read from what she gave. Her line naming the room always wins (`lineWearsTo`).
  - **Casual:** a blazer, a garment filed f5+ (her scale: 5 "work", 6 "work, dinner, an event", neither says casual), or a trouser by name. Coats and jackets are no longer read as office: the leather jacket (f6) and the City Coat (f6) are Casual's third piece.
  - **Dinner:** a garment filed f5, the one step that doesn't say dinner. f6 stays, and so does a silk or lace trouser.
- **Step 3c of the sampler keeps office pieces out of the Casual and Dinner inventory.** It is a preference held at the pool, never a refusal. These still come back:
  - a piece her request names (`resolveRequestedPieces`, the one reader, so "my black top" can't carry the black trousers back in), or a literal name;
  - an Only or Include toggle's members;
  - a floor (tops 6, bottoms 4, dresses 2, outerwear 3), least formal first, when the room would run short. Anything that returns still trails its bucket.
- **Dinner's brief** says what Dinner is and names the office uniform as what it is not (blouse + tailored trouser + blazer, a work sheath with a pump). **Dinner gets its own hero and proportion briefs** (dress, texture, skirt, top, and a jacket "never over a work blouse and trousers"), the way Casual has since 10-01.
- **The standard's third-piece line** names Dinner's register too, so Evaluate and the chat judge Dinner the way Style Me now builds it.
- **`ROOM_WORDS.Dinner`** adds "evening" and "night out": "work or evening" is a Dinner piece, and "not for evening" keeps a piece out.
- **Test harness:** `browser-harness.mjs` found no Chromium under Playwright's new `chrome-linux64/` layout, so `npm run smoke` printed "skipping" and exited 0. That was a green that never ran. It now finds the binary. The walk then failed two trip steps on `main`, because the fixture trip started 2 days out and on Oct 31 that is all in November's grid. The trip now starts today.

### Downstream, four ways

*Efficiency:* the Casual and Dinner inventory is shorter, so fewer uncached input tokens per tap. On live NYC rows that is about 60 garments out at Casual and about 8 at Dinner. The cached preamble changes once (the standard's line 5). *Effectiveness:* every surface that builds a Casual or Dinner look goes through `sampleClosetItems`, so the gate reaches all of them: Style Me, trip days, and the planner's generate. Evaluate and the chat read the standard's new line. A preference held at the pool reaches generation, which a soft check alone never does. *Speed:* no new call, a slightly smaller prompt. *Education:* nothing new learned. The read is her own formality filing and her line's room words, so filing a piece, or adding "casual" or "dinner" to its line, changes where it goes.

### Tests

`test:casual-register` rewritten from "an ordering, never a removal" to the gate: what reads as office in each room; a big Casual closet carries no trouser, blazer or f5 blouse; Dinner keeps f6, silk, blazers and leather; the floor brings office pieces back trailing; a named piece always returns. `npm test`, `npm run build`, `npm run smoke` (44 render steps, now actually run) green.

## [Unreleased] — A worn day takes a heart; "judge again" is a button — 2026-10-25

### Why

Owner: *"I can't rerun my most stylish outfits anymore. I can't heart outfits from planner outfits I already wore."*

1. **Re-running the judge.** Before #257 (2026-10-02) the picks lived in the card's state, so every visit to Home showed the big "✦ Show my most stylish looks" button again. #257 kept the picks per window, which was the right call, but the only way to run it again became grey 10px text beside the heading ("judged Oct 24 · re-judge"). It read as a date stamp. A headless walk with her shape of data (a stored run, worn days, a mocked stylist) showed the control itself works: one tap, one call, new picks. The control was the problem.
2. **Hearting a worn day.** A favorite is a saved look with a heart (2026-10-01). The live rows: 131 worn calendar days, 11 of them pointing at a saved look. The other 120 had nothing for a heart to land on, the day sheet had no heart, and History showed those days read-only ("Worn — pinned on the Planner").

### Fixed

- **`LookBackCard`**: "↻ Judge my month again" is a full-width button under the picks, with "· N looks worn since" when she has worn looks after the last judging (`wornSinceJudged`, New York days). The heading keeps "judged Oct 24" as plain text. When the stored picks have all left the window, the card says so instead of "Not enough full outfits".
- **`features/planner/wornHeart.js`**: a worn look's ♥ does what Style Me's does. It saves the look (its date, pieces, occasion, weather, and her arrangement for the day's first look) and hearts it. Identity is History's: the same date and the same set of pieces (`sigOf`) is the same wear, so a day that already has its saved look reuses it and nothing is saved twice. A second tap un-hearts it, and the saved look stays, as on Saved. The day's first look is linked (`outfit_log_id`, one column upserted by date) when the day has no link, so Home's look-back counts the heart.
- **Planner day sheet**: a "♡ Love / ♥ Loved" button on every past or today look. It is disabled while the day's saved looks load and while the save lands, so a double tap cannot save twice.
- **History**: a calendar row carries the ♥. Once hearted, the saved look takes the row's place, heart filled.

### Downstream, four ways

*Efficiency*: no new reads. The day sheet already loads her saved looks, and History already holds them. A heart is one log insert, one favorite insert and, for an unlinked first look, one single-column upsert. `wornHeart.js` rides the planner chunk. *Effectiveness*: the heart reaches every reader that already reads favorites: Saved's ♥ chip, the look-back judge's ♥ boost and its "N loved" count, and `learning.js`'s loved looks. *Speed*: nothing on open. A heart is two or three small writes. *Education*: every worn look she loves now teaches the stylist through the same loved-look signal as a Style Me ♥. Before this, 120 days could not.

### Tests

New `test:worn-heart` (in `npm test`): identity by date and set, the save's shape, reuse without a second save, un-heart, a second look saving without the first look's layout, an empty look refused, and the New York day count. The render walk's previous-month step now taps Love on a worn day and asserts the saved look (date, pieces) and the heart on its id. Its REST mock returns created rows for `outfit_logs` and `favorites`. `npm test` (523 pass), `npm run build`, `npm run smoke` green.

## [Unreleased] — The day sheet draws every piece: no broken "?" photos on the phone — 2026-10-21

### Why

Owner, with a screenshot of today's planner sheet (Tuesday 2026-10-20): *"What's happening here??"* Two of the look's seven pieces drew as iOS broken-image boxes, the **Double Weave Blazer** and the **Eano Sleeveless Dress**. The live rows were checked first. Both pieces' `image` URLs are well-formed and stamped, and both photos and their thumbs are in the bucket (`storage.objects`: 204 kB and 173 kB PNGs, `max-age=31536000`). Her data was fine. The failure was in the draw.

The day sheet draws each piece through `TrimmedImage` from the full photo: load, alpha-scan on a 1000px canvas, crop onto a second canvas, `toDataURL`. Neither canvas was released. iOS Safari caps the canvas memory a page may hold, and past the cap it does not throw: a new canvas gets no backing store and `toDataURL` returns `"data:,"`. `loadTrimmed` cached that empty URL for the session, so the piece stayed broken until the app reloaded. The two largest photos in the look were the two that broke. A failed network load was cached for the session in the same way.

### Fixed

- **`releaseCanvas()` / `isEncodedImage()` (`utils/images.js`)**: every scratch canvas in the photo helpers hands its memory back as soon as it has been read (the bbox scan, the trim crop, `compressImage`, `trimTransparentBorders`, `assessCutout`, `detectTransparency`). Every encode is checked before use.
- **`TrimmedImage`**: only a real encode is cached, and a crop that does not encode falls back to the photo. A failed load is no longer cached, so the next mount retries. An `<img>` that still fails steps back to the original photo.
- **Upload time, same family**: `compressImage` and `trimTransparentBorders` returned the canvas's answer unchecked. Past the cap, a new piece could have been uploaded as an empty image. Both now keep their input instead.

### Downstream, four ways

*Efficiency*: less memory held per screen, because the canvases are freed at once instead of at GC. No change to bytes downloaded. *Effectiveness*: every full-photo collage benefits (the day sheet, Style Me's result, the builder canvas, a saved look opened). *Speed*: none felt, apart from fewer broken tiles. *Education*: no learning path touched.

### Tests

`test:storage` gains three checks: `"data:,"` is rejected, every canvas in the photo helpers is released and every encode is checked, and a failed load is not cached. `npm test`, `npm run build`, `npm run smoke` green.

## [Unreleased] — Home stops crashing on open: no hook after an early return — 2026-10-20

### Why

Owner, with a screenshot of "Something hiccuped" on Home: *"This happens every time I open the app."* `ai_errors` held 35 `render:view` rows on Home since 2026-10-04, across five builds, six of them on 2026-10-20. Rebuilding the reported build (`d9e76e0`, same asset hash) put the crash at React error #310 ("Rendered more hooks than during the previous render") in `LookBackCard`: it returns early while the planner rows are loading ("stay quiet"), and the `stylish` memo (added 2026-10-02, #257) sat below those returns. Whenever the rows landed after Home's first paint, the second render ran one more hook than the first. It was a race, and on 2026-10-20 she lost it every time.

### Fixed

- **`LookBackCard`**: `stylish` moved above both early returns, tolerating a null recap.
- **`scripts/hooks-order.test.mjs` (`test:hooks`, in `npm test`)**: a lexical check over every component under `src/`. Once a statement at the component's own indentation returns, no later statement at that indentation may call a hook. It found exactly this one site. The render walk could not catch it: the walk's recap is empty on both renders, so both stop before the late hook.

### Downstream, four ways

No prompt, call, bundle or data change. One component, and the check that holds the class.

### Tests

`npm test` (53 suites), `npm run build`, `npm run smoke` green.

## [Unreleased] — One language: Style Me builds to the standard Evaluate scores with — 2026-10-20

### Why

Owner: *"the evaluator doesn't speak the same language as the builder — the builder will build me something and the evaluator will give it a very bad score. Can that be improved?"* Three causes, all in the prompts:

1. **Two rubrics.** Style Me's preamble carried its own method — a "Molly Dickson taste-test", "≤2 non-neutral colours", "shoes + bag share a colour family", "elevation moves". The chat and Evaluate judge against THE STANDARD (`standard.js`): nine lines including register (formality steps) and the two clocks (current against the researched brief, and timeless), neither of which Style Me was ever told. Style Me built to one rubric, Evaluate scored to another.
2. **No scale.** Evaluate's only anchor was "a safe look is not an 8". Nothing told it where a quiet, correct look sits, so the number was free to fall far below the chat's ("a solid 8" on 2026-10-20) for the same kind of look.
3. **No memory of intent.** A look opened from Style Me reached Evaluate as "she built this outfit herself": Style Me's own card (the colour story, the silhouette, the hero) was dropped at the builder's door. The chat's read of the same canvas didn't reach it either.

### Changed

- **`standardLines.js`** holds THE STANDARD's nine lines (a leaf module: standard.js imports the prompt module, so the reverse import would be a cycle). `STYLIST_STANDARD` is still that block plus HOW SHE WEARS THINGS, and the string is unchanged byte for byte, so the chat's cached prefix is unchanged.
- **Style Me's preamble** replaces its private method with the nine lines, framed as "the same eye that scores her looks in Evaluate — return a look you would score 8 or higher there; a look that is only safe is not finished". The HARD RULES, open blazer, hosiery, notes and rationale sections stay. The comfort-room carve-out now names the standard's lines 5 and 6.
- **`SCORE_SCALE` (`standard.js`)** is the one scale: 9 current AND timeless and right for the room; 8 strong on one clock; 7 right for the room but safe, with the braver version named; 6 one real miss; 5 and below wrong for the room or fighting, saying which. "A look built to the standard is not below 7 for being familiar." Evaluate's task and the chat's opinion rules carry the same text.
- **`originBlock()` (`standard.js`)**: Evaluate reads the chat's latest reply on this canvas or, when there is none, Style Me's card for a look she opened from her results (rationale, colour, silhouette, texture, focal point, carried on the builder seed as `stylist_read`). It counts the pieces she has changed since and says "That was you … if you now see it differently, say what changed." The chat reads the Style Me card the same way.
- Evaluate's task no longer opens with "She built this outfit herself".

### Downstream, four ways

- **Efficiency.** Style Me's cached preamble changes once (about +350 tokens net, 13.7k → 15.1k characters: the nine lines in, three method sections out). The chat's cached block is byte-identical; `OPINION_RULES` gains the scale, which costs one cache write. The origin rides the uncached user turn, capped at 1,500 characters.
- **Effectiveness.** The rubric that builds a look and the rubric that judges it are the same text, so a score gap now means a real disagreement, and the evaluator has to name it.
- **Speed.** No new calls, and no change to effort or model tier.
- **Education.** Unchanged paths: an applied swap and a chat turn still record lessons through `learning.js`, and every surface reads the same rubric.

### Tests

`npm test` (52 suites; two new contracts in `test:standard`), `npm run build`, `npm run smoke` green.

### Data

None.

## [Unreleased] — One count of the closet; brand colour names; every pairing; the Quince skirt; Work's skirt habit; the builder's shelves; speed — 2026-10-20

### Why

Six reports from her in one message: *"The count of garments in my closet is inconsistent throughout the app … including AI readiness"*; *"all the color pairings aren't there. Is the app smart enough to recognize colors that aren't explicitly named? … Cacao, espresso, etc for brown"*; *"My stylist chat keeps flagging something about the quince skirt"*; *"I've been unimpressed with the work outfits lately … It seems to keep showing the same things"*; *"When I'm in builder, the order in which garments show up for each category don't make sense"*; *"The app has also been extremely slow."* Then: audit for dead or duplicate code.

### Fixed

- **The Quince skirt.** The hosiery check read "ponte" before "skirt", so *Ultra Stretch Ponte Knit Pencil Skirt* — and four more ponte pencil skirts — counted as trousers, and every chat turn about a look with tights under one opened with "the app flagged the brew sheer tights" (three chats on 2026-10-20). `leavesLegBare()` (`item-helpers.js`) is the one reader: a skirt or shorts word wins, then a leg-covering word, then Mini / Midi / Maxi.
- **Counts.** Five hand lists answered "how many garments" (`isGarment`, the recap's `GARMENT_CATS`, `coverageEligible`, `wearEligible`, Color Advisor's own list) and the screens mixed one closet with both. Now `countCloset()` (`taxonomy.js`) gives pieces / garments / finishing / everyday from one pass, and `COMFORT_CATEGORIES` / `isEverydayGarment` are the one lounge-gym-swim list (wear record, colour numbers, recap). The header badge and Home's line read the closet she is in, in garments ("N garments · M shoes, bags & accessories"); AI Readiness says "N of M garments read clearly · both closets" and its flag list "pieces with something to add" (it includes optional fields, which "fully readable" did not count); the recap says "lounge, gym and swim aside" instead of "% of the closet"; Style Me names the closet or the trip pool it read; Visual AI reads both closets, so a readiness flag on an Arizona top can be cleared from NYC; Style Intelligence's underused list reads the calendar's wear (not the stale column) and drops the dead `is_active_rotation` check.
- **Brand colour names.** Cacao and Truffle (the Carissa blazer, the Testra pants) resolved to no family and were invisible to every colour surface. The resolver now reads cacao, truffle, brew, hickory, umber, toffee, hazelnut, cinnamon, java, saddle, whiskey, tortoise as brown; bordeaux, garnet, cabernet, claret as red; oatmeal, latte, mink, natural as neutral. The stylist's inventory line tags a brand name with its family ("Cacao (brown)"); plain colour words go untagged.
- **Every pairing.** Home showed eight of the 36–37 pairings her closet makes this season, and ranked brown as black, so no brown pairing ever reached the eight. Each pairing side also carried its own regex — a plain "Brown" or Cacao piece counted for one Chocolate pairing and not the next. One shade vocabulary per side label (`SHADE` in `fashion-combos.js`), a side may straddle two families (camel / caramel are Neutrals or Brown by brand), brown ranks as half a colour, and Home lists the first eight with "Show all N pairings".
- **A pairing tap reaches the stylist.** "Color-block Burgundy + Chocolate" matched no pieces in the literal free-text matcher. `pairingInRequest()` (`wardrobe-coverage.js`) names which inventory pieces read as each side — the same matcher Home offered the pairing with — in a soft "THE PAIRING IN HER CLOSET" block. The chat and Evaluate's pairing read (`itemMatchesSide` in `standard.js`) asks the same vocabulary first (`matchesPairSideText`), so a Cacao skirt activates "Burgundy + Chocolate" there too.
- **Work's skirt habit.** The prompt still said "at least ONE of the looks should use a skirt or dress" — written for three-up generation; with one look per tap it made every look a skirt or a dress (17 of her last 24 looks). A single look now hears the lower-half counts and, when her last four-plus looks all leaned one way, that a different lower half is welcome. Three-up keeps the old line.
- **Builder order.** The picker showed the closet in upload order, oldest first. `shelfSortComparator()` lays a slot out shelf by shelf — category, taxonomy subcategory (Blouses, Bodysuits, Shirts … Tanks; Cardigans, Pullovers; Trousers, Ponte, Satin/Silk, Printed, Jeans; Mini, Midi, Maxi), then the closet grid's own colour / sleeve / length order — and the subcategory chips follow it. Pants' L3 order is now tailored → casual everywhere.

### Faster

- **Thumbs on a cold device.** A phone with an empty thumb registry drew every tile from the full photo, then rebuilt and re-uploaded a thumb the server already had (569 of 572 pieces have one). `primeThumbs()` lists the bucket once, before App mounts, and trusts a thumb at least as new as the photo's `?v=` stamp.
- **Saved / History / trip day cards draw from thumbs** (`EditorialCollage thumbs`): twelve cards × five full photos, each alpha-scanned on the main thread, was the slowest list in the app. A single look on screen (Style Me's result, the day sheet, the builder) keeps the full photo — the trade is a softer piece in a small card for a list that scrolls.
- **Home stops re-downloading the wear record on every visit.** Every write to planned_outfits / outfit_logs bumps `wearWriteCount()` in `supabase.js`; Home's refresh runs only when something wrote or five minutes passed.
- **Style Me's seconds counter** ticks in its own component (`StylingElapsed`) instead of re-rendering all of App once a second for the length of a generation.
- **Boot:** the fingerprint row is read once (the refresh check reused a second GET); the rotation state is written back only when this device holds something the remote lacks (it wrote on every boot); `STYLE_PREFS` moved to `constants/stylePrefs.js` so the boot chunk no longer carries the styling library (entry chunk 514 → 500 kB).
- Builder set covers, Style Intelligence anchors and Visual AI's grid now use `<Thumb>` (three raw `<img src={it.image}>` tiles).

### Audit: dead and duplicate code

- Removed: `GARMENT_CATS`, `OVERWEAR_EXCLUDE`, `WEAR_EXCLUDED_CATS`, `COVERAGE_EXCLUDED_CATS` (four copies of two lists), the per-pairing shade regexes (72 sides onto 17 vocabularies), the dead `is_active_rotation` read, the ticker state in App, unused `image` fields on the builder's set entries.
- Unused exports and unimported files: none found beyond test-only exports (scanned every `export` under `src/` against `src/` and `scripts/`).

### Downstream, four ways

- **Efficiency.** The cached preamble is unchanged; the pairing block and the lower-half line ride the dynamic body. The inventory's family tag rides only brand-named colours (a few dozen lines). One storage list request replaces up to ~570 full-photo downloads and thumb uploads on a cold device.
- **Effectiveness.** The colour family now reaches every surface that reads `effectiveColorFamily` (Home, Style Me, shopping, the recap, the closet's colour chips) through the one resolver; the hosiery read reaches the validator, so the chat stops quoting a false flag.
- **Speed.** Fewer full-photo decodes in lists, no per-second App re-render, no Home re-download on return.
- **Education.** Her recent record now steers the lower half of a single look; a pairing she taps reaches the stylist as pieces, not words.

### Tests

`npm test` (52 suites — new `test:closet-reads`), `npm run build`, `npm run smoke` green.

### Data

None written. Read live: 572 rows (NYC 489, Arizona 83); 569 server thumbs, none older than its photo; the five ponte pencil skirts; Cacao and Truffle with no stored family; the rotation window's last 24 looks.

## [Unreleased] — The unused tables stay; the drop migration is withdrawn — 2026-10-10

### Why

She approved dropping the seven backup tables and `shopping_collages` on the condition of no impact to the app (#270 wrote the drop as migration 0039 with the checks). The Supabase connector holds destructive statements for a confirmation that never appears in the session, so it could not run; offered the SQL editor instead, she said *"I'd rather not."* Her data, her call.

### Changed

- **`supabase/migrations/0039_drop_unused_tables.sql` removed** — a ready-to-run drop sitting among the numbered migrations is a trap once the decision is "keep". It stays in git (8c8e49a). The next migration is 0040.
- CLAUDE.md's "Still open" bullet, HANDOFF's watch-item and ATELIER_STATE now say she chose to keep them; the eight drop lines are in HANDOFF should she change her mind.

### Downstream, four ways

- **Efficiency / speed / effectiveness.** None: no code, query or schema change; the tables were already deny-all and unread, and they stay that way. The render walk's mock keeps its `shopping_collages: []` entry (the table still exists).
- **Education.** None for Atelier; the session notes stop proposing the drop.

### Tests

`npm test`, `npm run build`, `npm run smoke` green; no code changed.

### Data

None. All eight tables verified present, `wardrobe_items` at 559 rows.

## [Unreleased] — A piece that crosses rooms: file one step, name the rooms in the line — 2026-10-10

### Why

Owner, filing a burgundy cropped merino cardigan on Add Items: *"What do I do when something is good for work and elevated casual? Think big picture."* Formality is one number, and three readers treated it as a boundary without asking her line. At f5 the Casual ordering (`readsAsOffice`) trailed the piece behind the easy ones; at f4 the stylist's LOOK FACTS called it "below the Work band" and the trip packer charged it a step's distance on a Work day. Her line already says which rooms a piece goes to (`ROOM_WORDS`: "elevated casual" names Casual, "work" names Work), and CLAUDE.md already holds that a room she names is a room she wears it to. The formality readers were the three places that didn't hear it.

### Changed

- **`lineWearsTo(item, occasion)` (`item-helpers.js`)** is the question every formality reader now asks first: her line names the room and does not veto it ("not for casual" names the word and means the opposite). Case-tolerant for the packer's typed day labels.
- **`ROOM_WORDS`, `noteNamesOccasion`, `noteVetoesOccasion` moved from `closet-sampler.js` to `item-helpers.js`** beside `classifierNotes`, so the stylist and the packer read the one vocabulary without importing the sampler; `closet-sampler.js` re-exports them.
- **The three readers yield to it**: `readsAsOffice` (Casual ordering), the LOOK FACTS band notes in `standard.js`, and `formalityDistance` in `tripPacker.js` (now exported for its test).
- **The screens say it**: under Edit's Formality select, "Goes to more than one room? File the dressier one and name every room in the stylist line — 'work or elevated casual'. The stylist goes by your line." Add Items' stylist-line placeholder now reads "rooms included (… work or elevated casual)".

### Downstream, four ways

- **Efficiency.** No request, prompt or bundle change: `item-helpers.js` is already imported by every reader; the cached preamble is untouched.
- **Effectiveness.** A cross-room piece reaches both rooms on every surface that reads formality: Style Me's Casual ordering, the builder chat and Evaluate (LOOK FACTS), and trip days (packer). The number keeps working for a piece whose line names one room.
- **Speed.** Unchanged.
- **Education.** Her words outrank the number, as everywhere else. Live: 1 filed piece (f5+, line names a Casual word) moves forward at Casual today; 16 unfiled garments already say both work and casual in their line, so whichever step she files them at, both rooms hold.

### Tests

- `casual-register.test.mjs`: the Casual ordering yields to "work or elevated casual" and "weekend and office", not to "not for casual", not to an f5 with no room word.
- `stylist-standard.test.mjs`: `readLook` does not call an f4 cardigan whose line names work "below the Work band"; the same piece with no room word is.
- `trip-packer.test.mjs` (+5): `formalityDistance` is 0 when the line names the day's room, in any case; a veto keeps the distance.
- `npm test` (51 suites), `npm run build`, `npm run smoke` (41 walk steps) green.

### Data

None. No migration, no row written.

## [Unreleased] — The Style Profile page reads clothing only — 2026-10-10

### Why

Owner: *"I don't want shoes belts or accessories to appear on my style profile page."* The AI Readiness section listed every piece in both closets. Live rows: 114 pieces are shoes (56), accessories (27), bags (20) or belts (11), and 112 of them were flagged "no formality", so the flagged list was crowded with things she doesn't file that way. Every one already carries a stylist line.

### Changed

- **`NON_GARMENT_CATEGORIES` and `isGarment()` in `constants/taxonomy.js`** are the one definition of "finishes a look rather than makes one": Shoes, Bags, Belts, Accessories. Bags go with accessories, as the stylist already grouped them.
- **Style Profile → AI Readiness reads garments only**: the readiness percentage, the issue counts, *Show flagged pieces*, the sleeve prompt and *Write stylist lines* all filter through `isGarment` (memoised on the closet). The intro reads "your clothing — both closets, shoes and accessories aside"; the all-clear reads "Every piece of clothing is fully readable."
- **The two hand-typed copies of the list now read it**: the stylist's fabric note in `standard.js` (`list.filter(isGarment)`) and the recap's `OVERWEAR_EXCLUDE` in `recapData.js`. Same four names, so no behaviour change there.

### Downstream, four ways

- **Efficiency.** The audit runs over ~114 fewer rows; no request changes; `taxonomy.js` is already in every chunk that imports it.
- **Effectiveness.** The page's flags are now the ones that matter to how a garment is styled. Shoes, bags, belts and accessories are still read by every stylist surface exactly as before; only this page stops listing them.
- **Speed.** Unchanged.
- **Education.** Unchanged — nothing the stylist reads moved.

### Tests

- `scripts/data-audit.test.mjs`: `isGarment` over the four and seven garment categories; a source contract that the page filters through `isGarment` and that no file under `src/` re-types the four names as a literal list.
- `npm test` (51 suites), `npm run build`, `npm run smoke` (41 walk steps) green.

### Data

None. No migration, no row written.

## [Unreleased] — Formality on Add Items, and the closet's Select mode files a shelf at once — 2026-10-07

### Why

Owner: *"Can you add the formality tag to the page where I'm adding a new garment? And is there a way to bulk edit quickly?"* The 2026-10-05 audit gave the Edit screen a Formality field, which files one piece at a time; 376 pieces are unfiled and a new piece arrived unfiled too. Two gaps in one family — a field she can set on a new piece, and a way to set it across many at once.

### Changed

- **Add Items carries a Formality select on every non-Misc row** (`BulkAddView.jsx`), the Edit screen's `FORMALITY_SCALE` (1 active … 8 black tie), beside the price. A number or null — never `""` — so the smallint column takes it. **The photo read proposes a value**: `AutoDetectSchema` / `record_clothing_item` gained `formality` (integer 1–8 or null), the prompt names the scale from the one list, and `applyDetection` fills the row only where it is still unfiled — the same no-clobber rule as colour, brand and material. She keeps or changes it before the save; nothing is written without her seeing it.
- **`onFormalityScale(v)` (`item-helpers.js`) is the reader for a proposed value**: an integer on the scale or null. The photo read's sanitize, `applyDetection` and the bulk filer all use it; `test:recap-data`'s source contract holds that no site compares the column raw.
- **The closet's Select mode files a formality across the selection.** The sticky bar gained a Formality select and a *File N* button (one PATCH through `sb.patchItems`, optimistic, the column alone reverted on failure), plus two shortcuts — *Select all (n)* for what the grid shows and *Select unfiled (n)* for the pieces with no formality yet — so a shelf files in three taps: category chip → Select → Select unfiled → pick → File. The selection clears and select mode stays on for the next shelf. The Select chip now shows for any closet with a grid (it needed a second closet before; the Move buttons still appear only when one exists). With nothing on screen (the landing view shows cards only for two weeks after an add) the bar says to tap a chip or search. A select-mode card says where the piece is filed (*formality 5 · work* or *formality not filed*). The holding room hides the Formality control — a Misc piece is never styled.
- **`sb.setClosetBulk` rides the new `sb.patchItems(ids, patch, label)`** — one bulk PATCH, two callers.
- **The readiness flag names both ways to act on it**: "set it on the Edit screen, or in the closet tap Select → Select unfiled → Formality to file a shelf at once".

### Downstream, four ways

- **Efficiency.** Filing N pieces is one request, not N upserts. The detect tool's body grows by one property and one prompt bullet (~60 tokens on an uncached MODEL_FAST call). No boot-chunk change: `item-helpers.js` is already in App's chunk and `anthropic.js` already imports from `utils/`.
- **Effectiveness.** A filed formality reaches every reader at once — the Casual gate, the packer's distance, the inventory tag, LOOK FACTS — because they all go through `formalityOf()`. A new piece now arrives with a proposed filing instead of joining the unfiled pile.
- **Speed.** The bar's work is local until *File*; the PATCH is fire-and-confirm with the cards already showing the new value.
- **Education.** The stylist reads a filed piece in its band instead of "unknown"; the fewer unfiled pieces, the sharper every surface's read of her closet. The proposal is never a filing until she saves it.

### Tests

- `scripts/misc-category.test.mjs`: a proposed formality fills an unfiled row, on the scale only (0, 9, "5" rejected), never over hers.
- `scripts/render.test.mjs` +1 step: Tops chip → Select → the bar shows *Select unfiled (n)*, *Select all (n)* and the Formality select; *Select unfiled* selects; the card says *formality not filed*; Cancel, All.
- `npm test` (51 suites), `npm run build`, `npm run smoke` (41 walk steps) green.

### Data

No migration. No row written by this change; every filing is hers, from the bar or the Add Items row.

## [Unreleased] — Audit, third sweep: the anon role holds no grant on Atelier's tables; the backup tables surfaced; the handoff's stale items marked — 2026-10-05

### Why

The audit's housekeeping family. CLAUDE.md carried three "still open, deliberately" data items since August: the `anon` role's table-level GRANTs (redundant under RLS, but revoking them makes a stray permissive policy harmless — "worth doing once things have been stable a while"), six backup tables with ~1,700 duplicate rows, and the two `gn_*` tables that belong to another app. Stable since 2026-08-29. And the handoff's watch-items had accumulated entries later sessions had already resolved.

### Changed

- **Migration 0038 revokes every grant the `anon` role held on Atelier's 15 tables and the 6 backup tables** (`supabase/migrations/0038_revoke_anon_table_grants.sql`, **applied live 2026-10-05**, break-glass rollback at the top of the file). Verified: `has_table_privilege('anon', …, 'SELECT')` is false on every application table and true for `authenticated`; `gn_games` / `gn_players` keep theirs (the other app's). The anon role has no sequence or function grants in `public`. The app never reads as anon (AuthGate; every request carries her JWT), and `npm run doctor` already explains a 401/403 when run with the committed anon key.
- **The six backup tables are surfaced, not dropped** (her data is hers — surface and let her decide): `wardrobe_items_backup_20260824` (480 rows), `readiness_backup_20260820` (476), `wardrobe_items_backup_20260728` (426), `dropped_columns_backup_20260819` (163), `outfit_logs_backup_20260824` (101), `sets_backup_20260824` (41), `belt_swap_backup_20260802` (9). Deny-all (RLS on, no policy, and now no anon grant), read by nothing in the app. Dropping them is one `drop table` each, on her word; the list is in HANDOFF.
- **The handoff's resolved watch-items are marked** (Evaluate / chat effort back at `medium`; the thumb path for tiles; the look-back judge; `regenPool` through the trip-day pool) so the next session reads live items only.

### Downstream, four ways

- **Efficiency.** No request changes; a permission check at the grant level is cheaper than a policy evaluation for a role that should never reach the table.
- **Effectiveness.** A future `USING (true)` policy on an application table would no longer open it to the anon key. The backup decision is hers, with the row counts in front of her.
- **Speed.** Unchanged.
- **Education.** Unchanged.

### Tests

- `npm test` (51 suites), `npm run build`, `npm run smoke` (40 walk steps) green — no application code changed in this sweep; the gate ran on the docs + migration tree.

### Data

**Migration 0038 applied live** (grants only; no row changed, no table dropped). Nothing else written.


## [Unreleased] — Audit, second sweep: one reader for formality and knit weight at every site, and a Formality field she can file — 2026-10-05

### Why

The audit's second family. **Her AI Readiness audit flagged "no formality tag" on 376 of her 553 pieces, and no screen offered the field** — the same class as the knit-weight flag she could not act on in September (CLAUDE.md: a readiness flag she cannot act on is a bug in the app, not a data problem). Behind it, seven prompt and gate sites still read the formality column raw (`Number.isFinite(it.formality)`, `it.formality >= 5`) instead of through `formalityOf()`, the reader the 2026-10-04 fix named as the one; and the two prompt sites that tag a knit's weight read the raw `knit_weight` column while every gate already read her words through `readKnitWeight()` — so a cardigan whose line said "heavy knit" carried no weight tag in the inventory the stylist read.

### Changed

- **The Edit screen has a Formality field** (1 active, gym · 2 lounge, sleep · 3 casual, travel · 4 elevated casual, an easy dinner · 5 work · 6 work, dinner, an event · 7 formal · 8 black tie — `FORMALITY_SCALE` in `item-helpers.js`, the words from the packer's own bands). Empty reads as *not filed (the stylist reads it as unknown)*; it saves as a number or null, never `""`. The readiness label now says where to set it and that an unfiled piece is read as unfiled, not loungey.
- **The knit shelf (weight + fit) shows for every piece that reads as a knit**, not only the Knits category: 7 of her 19 untagged knits were filed as Tops > Light Knit Tops, a Sweater Dress or a knit set, and the screen hid the field from them.
- **`formalityOf()` at every site** — `describeItem` and the LOOK FACTS formality block (`standard.js`), the recap judge's and the trip advisor's inventory lines, the sampler's Casual gate and inventory tag, the packer's band distance, the stylist-line facts, the readiness flag. Same behaviour on a filed number; an unfiled piece is unknown everywhere.
- **`readKnitWeight()` at the two prompt tag sites** (`describeItem`, the sampler's inventory line): her tag, then her words. A knit whose line says "heavy" or "light knit" now carries `knit [Chunky/Winter]` / `knit [Fine/Summer]` in what the stylist reads, as the gates already did.

### Downstream, four ways

- **Efficiency.** The inventory the stylist reads gains a knit tag on the pieces whose words state one — a few tokens per such line, in the cached closet block (one cache write after deploy). Nothing else grows.
- **Effectiveness.** The prompt and the gates finally agree about a knit's weight; LOOK FACTS and the packer treat an unfiled formality the same way the resting surfaces do. The readiness flag she sees has a field behind it.
- **Speed.** Unchanged.
- **Education.** A formality she files reaches every surface through the one reader. The 376 unfiled are hers to file; the app reads them as unknown and never guesses.

### Tests

- `test:recap-data` gains a source contract: no `Number(x.formality)`, `x.formality >=` or `` `f${x.formality}` `` read under `src/` outside `item-helpers.js` (the photo read's `vd.formality` text excepted). It caught nothing after the sweep and catches every form the sweep removed.
- `npm test` (51 suites), `npm run build`, `npm run smoke` (40 walk steps) green.

### Data

**14 knit rows gained the `knit_weight` tag their own stylist line states** (owner, standing: "If knit weight is unclear, check my notes … use what I have already given you"; CLAUDE.md: write a derived value back only when her words state it outright, and list every row). Each is exactly what `readKnitWeight()` already read from the line — the write makes the field hold what the app reads. Chunky/Winter: 100 Cashmere Crewneck Cardigan ("heavy"), Ava Sweater ("heavy"), Cable Knit Sweater Dress ("chunky, heavy … winter"), Cropped Knit Sweater ("heavy knit"), Ella Button-Up Sweater camel ("ribbed heavy knit"), Ella Button-Up Sweater deep red ("heavy knit"), Knit Jumper ("heavy knit"), Virgo Sweater Dress black ("heavy"), Virgo Sweater Dress red ("heavy ribbed knit … cold weather"). Fine/Summer: Black cardigan Top ("fine knit … lightweight"), Brook Peplum Cardigan ("light knit"), CozyChic Ultra Lite Contrast Ribbed Cardigan & Pants ("light knit"), Nylah Flare Sleeve Cardigan ("light knit"), Polka-dot Short Sleeve Knit Sweater ("fine knit"). **Five were left unfilled on purpose**: Bailey Cardigan, Crewneck Cardigan Sweater, Ella Button-Up Sweater white and Falling for Fall Cardigan say *"medium weight"* (neither of the two tags; hers to pick), and Francis Cropped Pullover says *"heavy knit"* and *"summer casual"* in the same line (the reader calls that conflicting and shows it to her rather than picking a side). Two things in her rows to surface, not change: the black Virgo Sweater Dress's archived note describes the red one, and the Polka-dot sweater's line repeats its weather clause with a typo ("goor"). No migration.


## [Unreleased] — Audit, first sweep: Evaluate and the Visual AI read answer through tools, like every other structured call — 2026-10-05

### Why

Owner: *"Let me know when it's time for an Audit of the code!"* → *"run an audit."* Audits are sweeps, not reports (CLAUDE.md). The first family: the convention says structured AI output goes through tool-use + Zod, and two surfaces still asked for "strict JSON" and parsed it out of prose — Evaluate (a tolerant bracket parser with a field-salvage fallback, `evalParse.js`) and the Visual AI read (a bracket regex, the exact shape that broke the look-back judge on her phone on 2026-10-01).

### Changed

- **Evaluate answers through the `evaluate_look` tool** (`EvalTool` + `EvalSchema` in `lib/ai/schemas.js`, through `invokeTool`). The task prose is unchanged except that the JSON block at its foot became the tool's field descriptions. `normalizeEval` (pure, in `evaluateLook.js`) is what remains of the parser: the 1-10 clamp, the move shape `evalResolve.js` reads (`inColor` / `inBrand`), the safety caps, and a swap without its piece dropped. `evalParse.js` is deleted. The old salvage path showed a cut reply as a card with no swaps and no adds — the moves she taps — and the truncation it salvaged was thinking eating `max_tokens`, which the cap has covered since 2026-10-04. A tool call lands whole or the call fails and she retries; a missing call, a schema miss and an HTTP error each log an `evaluate_look:*` row with the payload.
- **`invokeTool` carries a system block** (`system`, optional). Evaluate shares the chat's cached system block, `cache_control` and all; the steer line goes on the user turn so the block stays byte-stable across the two surfaces.
- **The Visual AI read answers through the `describe_garment` tool** (`VisionTool` + `VisionSchema`): colour, secondary colour, pattern, fabric, formality, sleeve, vibe, confidence — the vocabularies live on the tool's enums, not in prose the model was asked to echo. The colour reconciliation against her tag and notes is unchanged.

### Downstream, four ways

- **Efficiency.** Evaluate's cached preamble is byte-identical to the chat's — the tool definition rides the uncached body (~400 tokens) and the "respond in strict JSON" block it replaces is gone from the task, so the per-call cost is about even. One fewer module in the builder's chunk. The vision read is the same one call.
- **Effectiveness.** Every structured call in the app is now validated by a schema before a screen reads it; there is no longer a surface where a thin or cut reply reaches her as a half-card.
- **Speed.** Unchanged: same models, same effort, same caps, same background run.
- **Education.** Unchanged — the lesson paths (an applied swap teaches) read the same normalized shape.

### Tests

- `scripts/evaluate.test.mjs` (`test:evaluate`, replaces `test:evalparse`): the card's shape from a validated tool input — defaults, clamp, caps, a move without its piece dropped — and the resolver tests carried over. `test:standard` asserts the task names the tool and no longer says "strict JSON", and that the tool carries every field the card reads.
- `npm test` (51 suites), `npm run build`, `npm run smoke` (40 walk steps) green.

### Data

Nothing written.


## [Unreleased] — The planner warms the month before the one she is on — 2026-10-04

### Why

Owner, on the planner: *"I don't need the whole year loading, just the month I'm on and, if it doesn't cost too much, the month prior so I can toggle in the early weeks of the month. For example, it's the first week of October and I want to make sure my work outfits for this week don't mirror that of what I wore the last week of September."* The spill-over days (Sept 27–30 in October's grid) already drew; the flip back to September itself still waited on a fetch.

### Changed

- **The month before the visible one is warmed after the visible month lands** (`warmPriorMonth` in `CalendarView.jsx`): one quiet grid request, after the paint so it never competes with it, once per session per month, and skipped while a filter already holds the whole history. September is in the store by the time she has read October, so ‹ in the grid and ‹ in the day view both walk back without a wait. A warm-up that fails says nothing (`soft`); the visible month's own pull reports the sync error.
- **Not the next month, on purpose.** Its first week already draws in the grid's last row, and › in the day view fetches the rest on the way (`stepBeyond`), so a second warm-up would be a request she rarely needs. Her words were "the month prior"; this does that and no more.

### Downstream, four ways

- **Efficiency.** A planner open is now two grid requests (~35 rows each) instead of one — the second after the first has landed. Still no whole-history read on a visit; the render walk asserts both (a range holding the whole of the month before the first visible month, and no unbounded read since the tab opened).
- **Effectiveness.** The early-week comparison she described is one tap with no spinner.
- **Speed.** The visible month paints exactly as before; the warm-up rides behind it.
- **Education.** Unchanged.

### Tests

- Render walk (40 steps): a new step reads the REST log — the planner reads ranges only on a visit, and the month before the first month shown was warmed.

### Data

Nothing written.


## [Unreleased] — The planner loads what the grid shows and fetches the next month from ‹ ›; the stylist's reads are deliberate again — 2026-10-04

### Why

Owner, after the planner work: *"if the month of September, for example, has 3 days from August and 2 days in October in a calendar view, I want to see those days on the calendar as well. I don't need the whole history to load until I select that month. And when I select an outfit from planner and hit the next button, I'd like it to go into the next month without having to close it out and select again."* And on the chat and evaluator: *"I do want the reads to be deliberate. I want my stylist to give me a high end stylist not just throwing things together."*

### Changed

- **A month visit loads its grid, not its month** (`loadMonth` in `CalendarView.jsx`): the 42-cell range, so a September page draws its August and October spill-over days as looks. Nothing else is fetched until she opens that month — the background whole-history load from earlier today is gone from the mount path.
- **‹ › in the day view fetch the next month on the way** (`stepBeyond`): past the loaded range the arrow stays live, pulls the next month's grid (up to three months out), and opens the first planned day there; the grid follows. Only a probe that finds nothing greys the arrow, for that day.
- **A filter still loads the whole history** — "every Work look" is a question about every month — and the count line says *counting the other months…* until it has landed, then *N in all*.
- **The chat and the evaluator think at `medium` again** (`max_tokens` 8000 / 6000). Both ran `low` for a few hours today for speed; the evaluator runs in the background, so the deliberation costs her nothing on screen, and the chat streams as it thinks.

### Downstream, four ways

- **Efficiency.** A planner open is one grid request (~35 rows) instead of one month plus the whole history (~117 rows + a wide trips range); a walk through ‹ › costs one request per month it enters, once per session. A filter costs what it did.
- **Effectiveness.** The spill-over days she asked about are drawn; ‹ › never dead-ends at a month boundary.
- **Speed.** Less on the wire at open; the first ‹ › into an unloaded month waits one short request (cached after). Chat and Evaluate: a longer think before the first byte, by her call.
- **Education.** Unchanged.

### Tests

- Render walk (39 steps): the filter step waits for the history; the cross-month step waits for the month fetched on the way.

### Data

Nothing written.


## [Unreleased] — Home reads her way: Most worn by garment, the resting list for the season, swaps that keep the job and the colour, worn looks as outfits; the standard on two clocks; the chat faster — 2026-10-04

### Why

Owner, on the landing page: *"combine work and work dinner … show me most worn clothing and garments and skip most worn shoes, bags, jewelry … prioritize shirts first, blazers second, pants, skirts, then dresses"* · *"It's chilly now so the suggestion of shorts doesn't work anymore and it is mostly shorts"* · *"I can't swap trousers for jeans. I can't swap a blue blazer for a red one. But perhaps I can swap my blue blazer for a cardigan?"* · *"I want to actually see the outfit that was stylish all together as an outfit. I want to click it and see the whole canvas, not the individual piece"* · *"When an outfit has 2 pairs of shoes, show one"* · *"The evaluator and stylist chat … outside of it being slow, it's still using 'rules'"* · *"How do I know that the code is reading my whole relevant wardrobe when I am in style me?"* Rows first:

1. **"Mostly shorts" was a reader bug, not the weather.** `isComfortCoded` read a piece's formality with `Number(item.formality)`, and `Number(null)` is `0` — so every piece she has not filed a formality on (227 of her 294 garments: all 19 trousers, 29 of 30 blouses, 14 of 15 cardigans, every pullover) counted as "f0, a lounge piece" and was kept out of Back in Rotation, the recap's swaps and challenge, and the colour stories. The shorts are filed f3, so they were the resting list. One reader (`formalityOf`) now says *unknown*, never lounge.
2. **The forward nudges were dressing for the past.** Back in Rotation read the afternoon's forecast (Mild, on the day she wrote); the recap's swaps and challenge read the WINDOW's dominant weather (Warm — September). Neither read October.
3. **"Try instead" swapped within Bottoms > Pants**, which holds Trousers, Jeans, Ponte, Satin/Silk and Printed — so a trouser's alternatives were jeans, and a blazer's were any blazer in any colour.
4. **Her office wears are one room**: 49 Work looks against 4 Work Dinner, the same pieces; a four-wear strip of 1×s said nothing. And Most worn ranked shoes and bags first (Elsa slide 9×, the Rhea bag 7×), which she already knows she repeats.
5. **A worn look showed as four loose thumbs** (the recap's picks; a garment's *In Your Looks* rows), each tap opening a piece's Edit screen rather than the outfit. 8 of her 93 looks stage two pairs of shoes.
6. **THE STANDARD read as a checklist** — "exactly ONE hero", "at most 2 non-neutral colours", "Never all-fitted" — numbered absolutes the model was tallying, with *current* one word in nine.

### Changed

- **Most worn** (`wearApi.js`): the rooms are Work (Work Dinner folds in — `ROOM_OF`), Casual, Dinner. A strip shows **garments only** (`wornGroupOf`: shoes, bags, belts and accessories never rank — "the constants of her looks"), up to eight, taken a round at a time across her groups — the top shirt, blazer, trousers, skirt, dress, then the seconds — and shown in that order, so a strip reads as the uniform she reaches for. Pullovers count as tops, cardigans as layers, shorts with pants.
- **`formalityOf(item)`** in `utils/item-helpers.js` is the reader for the formality column (null / "" → null); `isComfortCoded` and the recap's swap register read it. The resting list on her phone goes from the filed few to the whole closet that is actually resting.
- **`resurfaceBucket(forecast)`** in `wardrobe-coverage.js`: the colder of today's forecast and the month, for every wear-it-this-week nudge — Back in Rotation's filter and header, the recap's swaps and challenge (`buildRecap({ bucket })`). A mild October afternoon is still October; a failed fetch is still the month. Style Me keeps reading the live forecast alone: a request is one day, a nudge is a week.
- **"Try instead" is a reasonable swap** (`recapData.js`): `swapShelf` names the job (woven top / sleeveless top / fine knit top / pullover / layer = blazers and cardigans / jacket / coat / trouser / jean / shorts / skirt by length / dress by length / jumpsuit / set) and `swapTier` keeps the colour — the same family first, neutral for neutral second, never a colour for a colour — and the register (within a formality step where both are filed). Trousers → trousers; a navy blazer → a navy cardigan, never the red blazer; a camel blazer may become a black cardigan. Weather is this week's, swaps never repeat across pieces.
- **A worn look is an outfit** (`components/LookTile.jsx`): the recap's *Most stylish* picks and a garment's *In Your Looks* rows draw the composed look — her saved arrangement from the row (`look.layout` / `entry.layout`), the portrait recipe otherwise, every piece from its thumb — with **one pair of shoes** (`oneShoe`, caller-side so the collage itself still never drops a piece). A tap opens the day in the Planner (`onOpenDay`, now also wired through Home) or the look under Saved, where every piece is its own tap. The recap's per-room thumb rows under the utilisation line are gone — Home's Most worn is the one most-worn strip.
- **THE STANDARD speaks as taste on two clocks**: a preface that no single line decides a look and a break that wins is called a win; "one hero", "usually two or three colours", "all-fitted reads tight; all-oversized reads lost", a wider formality spread as "a cost to name, and sometimes the high × low that makes the look"; and line 9 is now **CURRENT and TIMELESS judged together** (current against the researched brief, timeless as five-years-on), with the three verdicts named. `OPINION_RULES` gains: numbers in the context are how the app describes a look, what they add up to is the stylist's call. The office and the open blazer stay the two fixed points. Every opinion surface (chat, Evaluate, the look-back judge, trips) composes from this.
- **The chat runs at `low` effort, `max_tokens` 6000** (was `medium`, 8000), like Evaluate; holding the line under pushback comes from the standard and the opinion rules in the cached block, not from thinking depth.
- **Style Me says how much of the closet it read**: a line over the looks — *Styled from 212 of the 281 pieces in this closet — the rest sit outside Work, your chips, or this weather.* The number is the sampler's inventory count (there is no cap; `BUCKET_TARGETS` is 9999 per bucket) against the closet it styled from.

### Downstream, four ways

- **Efficiency.** No new requests anywhere: Home's tiles draw the thumbs the strips already drew (a look of six is six thumbs either way); the recap's layouts ride the `select=*` rows Home already holds. Chat: `medium` → `low` cuts the billed thinking on every turn; the system block changed (THE STANDARD), so the first chat or Evaluate after deploy writes a new cache entry — once per session, as before. Bundle: `EditorialCollage` and the layout engine now ride Home's chunk as well as the planner's and Edit's (one shared chunk, loaded once); the swap reader and `LookTile` are ~2 kB.
- **Effectiveness.** The resting list is finally the resting closet (227 garments were invisible); swaps keep the job and the colour, so every "try instead" is one she could actually make; the nudges dress for the week she is in; the standard's wording reaches every surface that judges a look at once. The Work + Work Dinner fold is a wear-record read only — Style Me's Work Dinner brief (no jeans, one evening cue) is untouched.
- **Speed.** Chat first byte after a short think instead of a long one. Home does one more pure pass (`swapTier` over the resting garments per leaned-on piece — ~250 × 6 comparisons) that is not measurable on the phone.
- **Education.** Nothing new to record; the chat still distils lessons every turn, applied swaps still teach.

### Tests

- New `test:recap-data` (6): `swapShelf` (a trouser is never a jean; blazer and cardigan share the layer shelf; a midi is not a mini), `swapTier` (same job + same colour; neutral for neutral second; never a colour for a colour; register within a step), `buildRecap` (trousers → the other trousers; navy blazer → navy cardigan; shorts out of a Cool week's challenge; the layout rides the look; no per-room strip), `resurfaceBucket`, `oneShoe`, and `formalityOf` / `isComfortCoded` (unfiled is unknown, never lounge).
- `test:wear`: three rooms; a Work + Work Dinner log counts once under Work; `wornGroupOf`; Most worn takes a round across her groups, shoes and bags never, a thin closet fills from one group.
- Render walk (39 steps): *In Your Looks* now also asserts the row draws a look tile that opens the day.

### Data

Nothing written. The 227 unfiled formalities are hers to file (the Edit screen has the field); the app now reads an unfiled one as unknown.


## [Unreleased] — Planner squares show the look as she built it; months browse as one; filters by room and weather; the evaluator scores on two clocks and runs in the background — 2026-10-04

### Why

Owner, after the planner speed-up: *"would it take too much code or make it too heavy to simply keep the format I have saved in the builder on the individual calendar squares as well? That shows the outfit as an outfit rather than individual items."* · *"When I browse past looks, I meant in the calendar / planner view. Can you update that to be more seamless between months? Would it be too much to filter by occasion and/or weather?"* · *"The evaluator is extremely slow … I think the ranking I get may be based on hard rules rather than this season's style and timeless trends."* Rows first:

1. **Her arrangement is already on the row.** 100 of her 117 planned days carry `layout_data` (her builder placement); 4 point at a saved look's; 13 (Feb–Mar, the earliest) have none. The square was ignoring all of it and drawing a 2–3 column grid of six tiles with a `+N`. The day view already drew the saved arrangement; the square did not.
2. **Browsing stopped at the month.** Each ‹ › flip refetched the month and repainted from nothing; the day view's ‹ › walked only the visible month's days, so reviewing September from October meant close, flip, reopen. Her whole planner is 117 rows over nine months — one request.
3. **The evaluator's score WAS the validator's.** `EVAL_TASK` told the model that anything in LOOK FACTS "counts heavily against the score": the soft checks (statement count, hosiery, tank layering, the room's keyword bans) were setting the number, and *current* was one word in a list of nine with no pointer to the researched brief that sits in the same prompt. It also ran Opus at `medium` effort (tens of seconds of thinking before the first byte) and lived in the builder's state, so leaving the screen lost it — the one thing `CLAUDE.md` says a long call must never do.

### Changed

- **`EditorialCollage` gains `tile`**: the composed look in a box the caller sizes — her saved arrangement when the row has one (`layoutOverride`), the dense portrait recipe otherwise — with every piece drawn from its 256px thumb (`TrimmedImage item`). The planner square is a `tile` at the builder's 3:4 under the date; the `compact` grid stays for the trip screen's day cards, where the pieces matter more than the arrangement. A plan that points at a saved look's layout reads it through `sb.fetchOutfitLogLayouts(ids)` (two columns, those ids only), and the day view reads the same resolved layout, so square and sheet always agree.
- **The planner keeps every month it has loaded** in a session store (`planStore`, module-level like the remembered month): the first paint still asks for the visible month alone, then the whole history lands once in the background (`fetchAllPlans` + trips as one wide range, 10-minute TTL), after which flipping months and stepping through days never touch the network. A mount re-pulls the visible month quietly (a look scheduled from the builder lands through App); focus re-pulls it too; a write updates the store in place. Adjacent-month days in the 42-cell grid now show their looks, dimmed.
- **‹ › in the day view cross month ends** and the grid follows, so closing lands on the month she reached. **Swipe the grid** to flip the month.
- **Filter by occasion and/or weather** — two selects under the month name (`features/planner/planFilters.js`, pure). A planned day outside the pick fades to 0.22; a line counts the days inside it, this month and *in all*; the day view's ‹ › step through matching days only; *Clear* resets. A row's rooms are read three ways (legacy `occasion`, `occasions`, each outfit's own) and its weather two, every label folded to the canonical word, so a Date Night or a "Warm (70-84°F)" row is found. The filter survives the day → builder → back remount.
- **The evaluator scores on two clocks.** `EVAL_TASK`: *CURRENT* (does it read now — judged against WHAT READS CURRENT, the researched brief in the system block) and *TIMELESS* (would it still read in five years); LOOK FACTS are "notes for you … NEVER arithmetic: nothing listed there moves the score by itself", weighed and spoken as taste. Her two fixed points (office dress, the open blazer) remain the only verdicts a preference decides, in a stylist's words. The old "counts heavily against the score" line is gone and the test asserts its absence.
- **The evaluator is a background run** (`RUN_KEYS.builderEvaluate`): `startRun` in the builder, `useRun` to render; the card persists per device with an *EVALUATED 12 MIN AGO* line. The builder shows the run's card once *bound* to it — it started the run, or it mounted on exactly the canvas the card was written for — so a card never appears over a different look, and a card she is applying moves from stays while the canvas drifts a piece at a time. While it runs: *"keep arranging, or step away; the card lands here."*
- **Evaluate runs at `low` effort, `max_tokens` 4000** (was `medium`, 6000). On this generation `low` still outreasons the no-thinking call the surface ran on until October; the rubric, not the thinking budget, is what makes the read sharp.
- **The leave-behind restyle goes through `poolForTripDay`** (the handoff's open item since 2026-09-22): closing the suitcase without a piece rebuilds each affected day from destination ∪ suitcase ∪ what the look keeps, and a Travel Day at either end from home.

### Downstream, four ways

- **Efficiency.** Planner: one extra background request per mount per 10 min (~117 rows, ~40 kB gzipped) buys zero requests on every flip and every ‹ ›; the 4 log-linked layouts are one two-column request. Squares draw the same thumbs the compact grid did — a composed look of six is six thumbs either way. Evaluate: `medium` → `low` cuts thinking tokens on every tap (the billed part that never renders); the system block is byte-identical so the cache shared with the chat is untouched; the task text changed, which rides the uncached user turn. Bundle: planner chunk 75 → 80 kB (filters, store); builder 49 → 51 kB.
- **Effectiveness.** The score now answers her question — how the look reads this season and whether it lasts — and the trend brief she pays to research is named as the yardstick for *current*. The preference checks still reach the evaluator (as notes) and still reach generation through completion; nothing about what a look IS changed. Filters read every way a row ever named its room, so no planned day hides from a filter because of how it was saved.
- **Speed.** A month flip and a ‹ › step paint from memory. Evaluate's first byte arrives after a short think instead of a long one, and she no longer waits on the screen for it. Squares are taller (3:4 under the date), so a month is ~45% taller on the phone — the trade for seeing each look as a look.
- **Education.** None to add: applied moves still teach (`saveLookEdit`), the run result carries the brief it was judged under.

### Tests

- New `test:planner-filters` (5): legacy labels fold, a two-look day answers to either room, no filters = every planned day, an untagged day sits outside a weather filter, month count vs. all-months walk.
- Render walk +3 (39 steps): *a planned square draws the look as composed* (two positioned pieces), *the occasion filter fades the days outside it and counts the ones inside* (opacity, the count line, Clear), *‹ in the day view crosses into the previous month* (the grid follows; the day opens as WORN). The fixture gains a Work day in the previous month with a saved layout. The planner's filter selects sit inside `<label>`s, which is also how the trip sheet's walk tells its day-card selects apart.
- `stylist-standard`: the evaluator's prompt must carry *CURRENT: does it read now?*, *TIMELESS*, and *nothing listed there moves the score by itself*, and must not carry *counts heavily against the score*.

### Data

Nothing written.


## [Unreleased] — The planner paints from thumbs; the collage draws every piece; Saved is paged; a new builder piece lands on top — 2026-10-04

### Why

Owner, three asks from her phone: *"the planner runs extremely slow to load"*; *"I really like reviewing my outfits for new ideas. It's a little hard to do that, and some pieces are missing it seems"*; *"when I add a new item to the builder canvas, please put it on top as I have to move things around to find it."* Rows first, then the code:

1. **The planner.** Her month grid holds up to 27 planned days (Sep–Oct 2026) and each cell mounted a `TrimmedImage` per piece, six at most — every one the FULL photo (avg 262 kB), downloaded, decoded, alpha-scanned pixel by pixel on the main thread and re-encoded as a PNG data URL, to paint a ~20px square. ~160 full photos for one month; the trim cache held 150, so a busy month evicted and re-trimmed itself. The bucket already holds a 256px thumb for 535 of 541 pieces (`thumbs/<id>`, built by the closet grid). On top of that, the wrapper fetched every saved look (153 rows) at mount for a picker tab she might never open, and the planner chunk carried the whole trip screen (116 kB) before the month could paint. The same raw `<img src={it.image}>` tile sat on Home's four strips, the day modal's saved-look list, the trip sheet's packing grid, the builder's picker, the look-back card, wear history, Style Intelligence, Color Advisor, Shopping and the set cards — the bug's family, not the screenshot.
2. **"Some pieces are missing."** Zero saved looks reference a deleted or Misc piece (SQL against `outfit_logs` × `wardrobe_items`). The collage's auto-layout capped pieces per role — `shoes: 1, bag: 1, belt: 1, bottom: 1, dress: 1, layer: 2, hosiery: 1` — and `place()` drew only `g.top[0]`, so a second pair of shoes, a knit over a blouse, a third bag or a fifth accessory was dropped from the card while its id sat in the row. Six of her looks hit it today (two-top looks, a three-bag look, a two-shoe look whose AI layout the phone discards and re-lays out). Three earlier fixes had each added one exception (the second outer layer 2026-08-13, loungewear halves, both halves of a bikini); the cap itself was the bug.
3. **Hard to review.** Saved → All rendered all 153 cards at once, each a full collage of full photos: ~750 photo decodes before the first card could be read, and the search filter ran INSIDE each card through a React context while History ran its own copy at the list.
4. **The builder.** A new piece took its slot's default z (`DEFAULT_Z`), so a top (3) dropped under the shoes (5) and bag (4) already on the canvas, and nothing was selected.

### Changed

- **`components/TrimmedImage.jsx` takes `item` as well as `src`.** With `item`, the source is the piece's 256px thumb when this device knows one (`thumbSourceFor`, exported from `Thumb.jsx` — the ONE thumb registry, shared with the closet grid), the full photo otherwise with `ensureThumb` building the thumb for next time, and a thumb that 404s falls back to the photo and is forgotten. `src` stays for composites that fill the screen: the builder canvas and the full collage.
- **Every garment tile under ~100px names the piece.** The compact collage (calendar cells), the trip sheet's pin strip, day cards and swap picker, `MustIncludePicker`, and the trip screen's pins, packing rows and leave-behind rows pass `item` to `TrimmedImage`; Home's four strips, the day modal's saved-look list, the trip sheet's packing grid, the builder's picker cards, `EvalPiece`, the single-set card, the look-back card, `ItemWearHistory` (gains `title`), Style Intelligence, Color Advisor, Shopping, `SetCard`, `SetPanel`, `SetEditModal` and `ItemDetailSheet` render `<Thumb item>`. Twenty raw `<img src={it.image}>` tiles become zero; the four that remain are the photo itself (Edit preview, Visual AI's cutout audit, Bulk Add's staging rows, an inspiration image).
- **`CalendarView` fetches saved looks on the first day open**, not at mount (`null` until asked; the picker tab says *Loading your looks…*). `PlannerWrapper.jsx` is deleted — it was a 30-line pass-through whose one job was that fetch — and `App` lazy-loads `CalendarView` directly. `TripDetailView` is lazy inside the calendar: the planner's first chunk is 75 kB (25 gz) and the trip screen 42 kB (13 gz) on its own, down from one 116 kB (36 gz) chunk.
- **The compact tile says `+N`** when a day holds more than the six pieces it can show.
- **`components/collageLayout.js`** is the auto-layout engine, moved out of `EditorialCollage.jsx` as a pure module. `ROLE_CAPS` is gone. Every piece lands in `g[role]`; the recipe places the first of each role as before, the second outer layer, hosiery and the four accessory corners keep their zones, and `placeOverflow` places everything left — role-sized boxes on a ring of anchors around the garment cluster (right column, left column, bottom row, top centre), occupancy-tested like the accessories, clamped inside the canvas, and staggered from the corner when the ring is full. **Every id in, one slot out, always.** `buildFromLayout` still appends unplaced pieces through it.
- **Saved → All and History page twelve cards at a time** (`components/ShowMore.jsx`, *Show 12 more · 41 looks left*), resetting on any filter change. **Search is one reader at the list**: `lookMatchesSearch` + `pieceNamesById` in `lib/lookFilters.js`, run by both tabs before paging; `LookSearchContext` and the card's own copy are deleted. The way in from a garment's *In Your Looks* row now reaches the look wherever it is: a later page (shows up to it) or behind the *Wearable now* default (switches to All looks), then scrolls.
- **The builder puts a new piece on top and selects it.** One effect diffs the canvas keys after every change to `pickedItems` — the slot picker, a set, an evaluator move, any future way in — and gives each new key the highest z on the canvas + 1 and the active outline. A restored layout keeps its saved stacking (the first render seeds the set; a pool that fills in late reads the same way).

### Downstream, four ways

- **Efficiency.** A month of the planner: ~160 × 262 kB of photos → ~160 × 54 kB of thumbs cold, and the grid has usually cached them already; 1 M-pixel alpha scans → 65 k. One fewer REST request at planner mount (the 153-row logs fetch moves to the first day open). Saved's first paint: 153 collages → 12. Bundle: the planner's first chunk −41 kB; `collageLayout.js` is the same bytes moved; `ShowMore.jsx` +0.4 kB. No prompt or AI call changes; the cached preamble is untouched.
- **Effectiveness.** A saved look now shows every piece it holds, on every card (Saved, History, Style Me, planner day, trip day, look-back). Search finds the same looks on All and History. Nothing about what a look IS changed — the row, the validator and the stylist read the same ids.
- **Speed.** The planner paints the month before the trip screen or the picker's rows arrive; a tile paints from a 54 kB thumb the browser has usually cached. Saved opens on twelve cards. A new builder piece is where her thumb is.
- **Education.** None to add: this is how the app SHOWS her what it knows. The builder's add path still records the lesson it did (`recordSavedLookEdits`, `saveLookEdit` on an applied move).

### Tests

- New `test:collage` (14): every piece placed, once, inside the canvas, both viewports, for twelve compositions (two shoes, three bags, knit over blouse under blazer, three outer layers, seven accessories, two belts + two tights, a twelve-piece look, a bikini, shoes only, one piece, none); the recipe still leads; a partial saved layout renders every piece.
- Render walk +1 (36 steps): *Builder → a newly picked piece lands on top and is the active piece* — picks an unpicked card from the open picker and reads the canvas back (one more piece, the active one alone at the top z). The trip sheet's existing tile-paint check now exercises the thumb path.
- `test:props` pairs `App → CalendarView` directly now that the wrapper is gone; `test:undeclared` 134 files.

### Data

Nothing written. The six looks the cap hid pieces from render whole on the next open; the query that found them is in the PR.

## [Unreleased] — The look-back judge reads every look as itself, against the standard, across the whole window — 2026-10-02

### Why

Owner: *"Most stylish looks aren't working. Week, month, quarter, year seem to show the same with no genuine thought behind the outfits. If we can't make this work, remove it and all associated code."* Rows first: 25 looks in the month, 67 in the quarter, 115 in the year, every one a distinct outfit, none hearted. Then the judge, measured against them:

1. **It never saw the clothes.** Each look went to the model as "Navy Trousers, Black Blazer" — colour + category — so two blazer-and-trouser days were indistinguishable and the reason could only be generic.
2. **The year was the quarter again.** Candidates were capped at the 80 MOST RECENT, so the year window ranked the last ~80 days plus nothing older, and the month sat inside both; the same recent looks won everywhere.
3. **It carried a rubric of its own**, four bullets, instead of THE STANDARD every other opinion surface composes from (CLAUDE.md), on the standard tier at default effort, with a reason capped at a ≤14-word clause.
4. **It lived in the card's state**: leaving Home mid-judge lost the run, and the next visit started from nothing.

### Changed

- **`recapAI.js` rebuilt around pure composers.** `describeLookPiece` describes a piece as itself (colour, shelf when the name doesn't say it, formality, name, brand, material). `selectCandidates` keeps looks with ≥2 pieces she still owns, folds an outfit worn more than once into one candidate with `[worn N×]` (a heart on any wearing marks it), keeps every hearted look, and when the cap binds (now 160) samples EVENLY across the window by date, never the recent end. `composeJudgePrompt` composes `STYLIST_PERSONA` + `STYLIST_STANDARD` + `VOICE_RULES` from standard.js, her grounding (`personalGrounding`), and a task that asks for a read of every outfit, a one-sentence reason (≤30 words) that names the pieces and the move, range across rooms and heroes, spread across the window, and a one-line summary of the period. `pickFromParsed` maps the tool's picks back without duplicates. `MODEL_TOP` at `medium` effort with a `MODEL_STRONG` fallback, like Evaluate.
- **`StylishPicksSchema` / tool** gain `summary`; the `why` description asks for the sentence.
- **The card runs the judge in `lib/backgroundRun.js`**, one run per window (`recap:stylish:<period>`): leaving Home loses nothing, the last picks are still there tomorrow with the date they were judged and a *re-judge* link, and a stored pick re-resolves by (plan, outfit) so an unpinned day drops out. Picks are numbered, a uniform shows *worn N×*, and the period's one-liner closes the section.
- The stylist-standard source contract gains a *judges* list: `recapAI.js` must import the persona, the standard, the voice and the grounding from standard.js and carry no persona copy.

### Not changed

There is no Week window on this card and there never was (Home's *Most worn* has one); the three windows stay Month / Quarter / Year.

### Tests

- New `test:recap` (5): the piece line; dedupe with count and the heart carried; even sampling across a 300-day window with hearted kept; the prompt's composition and task lines; pick mapping.
- `test:standard`: the judges contract.

### Downstream, four ways

*Efficiency* — the judge is still its own lazy chunk (5.3 kB) and the boot chunk is byte-identical; a year costs one call of ~10k input tokens on the top tier, tapped a few times a season. *Effectiveness* — the judge now reads the same standard and grounding as the chat and Evaluate, so what it calls stylish is what the rest of the app would. *Speed* — slower per tap (top tier, medium) but off-screen: she can leave and come back. *Education* — none new; a pick is the stylist's read, not a signal. Not verified live: the run needs her key; her first tap on each window is the check.

### Verified

`npm test` (48 suites), `npm run build`, `npm run smoke` (35 walk steps) green.

## [Unreleased] — A piece sent behind every other piece painted under the canvas — 2026-10-02

### Why

Owner, screenshot from the builder on her phone: *"There are 2 shoes selected here but I can't see the second pair (navy pumps)."* The chip read `SHOES ×2`; the canvas drew the flats only. Rows first: the pumps (Whipstitch Pointed Toe Heel, Navy, Brooks Brothers) are in NYC with a photo, and the planned look for 2026-10-01 holds both pairs with a saved layout in which the pumps sit at `z: -1` — one ↓ Back past the lowest piece. The builder's canvas is `position: relative` with no stacking context of its own, so a child with a negative z-index paints BENEATH the canvas's white background: present in the DOM, counted on the chip, drawn nowhere. The collage that re-renders a saved layout on a card (`collageCanvas`) has the same shape and would have hidden the same pair on the planner.

### Changed

- **`isolation: isolate`** on the builder canvas and on `collageCanvas` (ui/styles.js): each is now its own stacking context, so a negative z stays inside it and paints above its background. ↓ Back keeps producing `min − 1`; any value is now safe.
- **Render walk +1 (35 steps)**: in the builder opened from Saved, select a piece, tap ↓ Back until its computed z-index is negative, and read `elementsFromPoint` at its centre — the piece must come before the canvas in paint order. Verified to fail on the old canvas (`piece #6, canvas #0`) and pass with the fix.

### Downstream, four ways

*Efficiency* — one CSS property on two containers; no bundle or token change. *Effectiveness* — every surface that renders a builder layout (the canvas, the saved card, the planner cell) now honours the z she set, including the ones below zero. *Speed* — none. *Education* — none; a layout is hers, not a signal.

### Verified

`npm test` (47 suites), `npm run build`, `npm run smoke` (35 walk steps) green.

## [Unreleased] — The evaluation card says what each section is, and every move shows the piece it means — 2026-10-02

### Why

Owner, screenshot of an Evaluate card from her phone: *"I'm not sure what my ai is referencing here. Can we use more descriptive words or ways to understand the intent?"* The card read `WORKING`, then `SWAP Margot Jeans → Wide-leg Pants`, then three unlabelled bullets. Three things were wrong with it, measured in the code:

1. **The swap named a piece by its closet name only.** "Wide-leg Pants" is a name 68 of her names share with a colour twin, and the card showed neither colour, brand nor photo; the model's own *why* ("your heavier black tailored wide-legs") knew which pair. Apply then matched that name with the builder's own substring matcher — a second copy of the piece reader CLAUDE.md says never to write — and took the first hit.
2. **Adds had no home in the contract.** The office layer ("throw your burgundy Theory blazer on open") and the jewellery arrived as *tips*, prose with nothing to tap, beside a swap with a button. The one move the office asks for most was the one she had to do by hand.
3. **The labels were tags, not sentences.** `WORKING` and `SWAP` at 9px said nothing about what the section was for, and the tips had no label at all.

### Changed

- **The contract gains `adds`** (0–2, `in` / `in_color` / `in_brand` / `why`) and every move carries `in_color` + `in_brand` copied from the closet line, so the app can land on the ROW among twins. The task says a piece she should put on is an add, never a tip, and a tip never tells her to add or swap. The system block is untouched, so the chat and Evaluate still share one cache.
- **`features/builder/evalResolve.js`** (new, pure): each move resolves to her pieces through `resolveRequestedPieces` — the OUT piece among the canvas as it was when she tapped Evaluate, the IN piece among the builder pool — from the request shape the spark writes (`Black Theory "Wide-leg Pants"`). The builder's private `nameMatches` is deleted.
- **The card**: `WHAT'S WORKING · keep this`; each `SWAP · one piece out, one of yours in` as **TAKE OUT** / **PUT IN** rows, each row the resolved piece with its thumb and `name · colour · brand`; each `ADD · bring this in, nothing comes out`; `HOW TO WEAR IT · adjustments to what stays`; `WEATHER NOTE (not part of the score)`. Twins her words don't separate show as chips she taps (the Style Me read-back pattern); a piece that resolves to nothing says *not found in your closet* and Apply stays off. One Apply per move, swap or add; an applied add records a `look_edits` row like a swap does.
- **`resolveRequestedPieces`**: a literal name whose words land only in the name field (`"Wide-leg Pants"` on a Trousers shelf) scored nothing with the generous reader and was dropped even though the full name was in the request. The literal matches now stand when the rest of the words decide nothing. Style Me's spark line always carried a colour and shelf, so it never hit this; the evaluator's moves are the bare quoted name.

### Tests

- `test:evalparse` +6: adds parse with their fields and cap; the salvage path carries none; the move request's shape; a swap resolves its out piece on the canvas and its in piece among twins by colour; a bare shared name keeps both and an unknown name resolves to nothing; the card's label.
- `test:rooms`: the literal-name case above, both bare and with colour.
- `test:standard`: the prompt carries `in_color`, `adds` and the tips-never-add line; the swap shape.

### Downstream, four ways

*Efficiency* — the cached system block is byte-identical; the contract grows by ~120 tokens in the uncached task and the reply by one small array; the resolver runs on the pool once per evaluation, memoised. *Effectiveness* — a move now reaches the canvas as the row she owns, and the office layer has a button; the resolver is the same reader Style Me and the sampler use, so a fix there reaches here. *Speed* — no extra call; the thumbs are the cached photos. *Education* — an applied add writes `look_edits` like a swap, so the lessons the evaluator produces double.

### Verified

`npm test` (47 suites), `npm run build`, `npm run smoke` (34 walk steps) green.

## [Unreleased] — Favorites is a ♥ on Saved; the current models, shaped in one place; the look-back judge reads; Casual stops dressing for the office — 2026-10-01

### Why

Owner, four questions and an error, then *"run as a project manager … so I can go to sleep."*

1. *"What's the difference between 'saved' and 'favorites'? Why can't I edit 'favorites'?"* Rows first: the `favorites` table had **0 rows** ever; the Favorites tab was showing her 23 Style Me ♥ loves, which are feedback rows (ids + occasion, no layout, no date) with no saved look behind them, rendered on a card with no actions. Nothing there could be edited because nothing there was a look.
2. *"Could not read the stylist's picks — try again."* The look-back judge parsed a prose reply with a greedy bracket regex; the reply carries its own `[❤ hearted]` and `[trip]` flags.
3. *"I want to ensure the models used are accurate throughout."* The tiers were Opus 4.8 / Sonnet 5 / Sonnet 4.6 / a dated Haiku id. Opus 5.5 is cheaper than Opus 4.8 and Sonnet 5.5 cheaper than Sonnet 4.6, and both are the current generation — but that generation rejects forced `tool_choice`, the sampling params and disabled thinking, which every structured call in the app sent.
4. *"The casual selection … continues to suggest blazers … every option shouldn't be trousers and blazers."* Three carriers, each measured in the code: the creative briefs are written tailored ("oversized blazer", "bold trouser", "Coat/blazer") and were handed to every room; the Casual brief never said tailoring was the exception; and the inventory led with the blazers and wool trousers, and the model reads list order as salience.

### Changed

- **Favorites folded into Saved → All.** The tab is gone; a `♥ Favorites` status chip sits beside Ready to wear / Worn. A favorite is a saved look with a heart, so it has the full action row — Edit included. **A Style Me ♥ now saves the look** (`source: style_me`, layout and weather carried) **and hearts it**, still recording the feedback row that teaches; a look already saved with the same pieces is hearted, not saved twice. `FavoritesView.jsx` and `sb.deleteLookFeedback` deleted; `SavedView` no longer takes `favorites`.
- **Backfill, live, additive** (the PR lists every row): her 23 loves → 19 new `outfit_logs` rows (`source: style_me`, the love's date, occasion normalised: Daytime → Casual, Dinner Party → Dinner; 4 loves already matched a saved look by piece set) and 23 `favorites` rows. Nothing deleted; the feedback rows stay as the taste signal.
- **Model tiers**: `MODEL_TOP` claude-opus-5-5, `MODEL_STRONG` and `MODEL_STANDARD` claude-sonnet-5-5, `MODEL_FAST` claude-haiku-4-5. **One request shaper** (`prepareRequest`, applied inside `anthropicFetch` to every body the app sends) reads `MODEL_RULES` in `models.js`: on the thinking generation it drops the sampling params, a `thinking` block the model rejects and forced `tool_choice` (the tool is steered from a one-line prompt instruction; the callers' existing "no tool block → retry" branches are the check), defaults `effort` to `low` where a site chose none, and grows `max_tokens` by `THINKING_HEADROOM` so thinking cannot eat a cap sized for the reply. Haiku keeps the previous shape. The stylist's attempt 0 runs `low` (the call she waits on), retries `medium`; the chat, Evaluate and the gap analysis keep `medium`. Web search moved to `web_search_20260209`. Every stale "Opus 4.8 / Sonnet 5" comment rewritten.
- **Look-back judge** on `invokeTool` + `StylishPicksSchema` (schemas.js §8); a parse failure now lands in `ai_errors` with the payload. Settings' orphan-photo re-identification — the same bracket-regex parse and a second copy of the category list — now calls the shared `autoDetectItem` on the top tier.
- **Casual**: the preamble's THIRD PIECE and THE STANDARD's line 5 say the third piece belongs to the room (a blazer or knit at Work; a denim or leather jacket, an overshirt, a cardigan, a scarf or jewelry at Casual); the Casual brief says what the room IS (denim-led, current, easy) and that tailoring is the exception — a blazer or tailored trouser in at most one look, never together; `STYLING_STRATEGIES.occasion.Casual` gives Casual its own hero and proportion briefs through `strategiesFor(occasion)`; the sampler trails tailoring (`readsAsOffice`: the shared blazer predicate, her f5+ formality, trouser words) by two bands at Casual — an ordering, never a removal.

### Tests

- New `test:models` (5): the tiers are bare current ids; the request shape per generation; a model id outside `models.js` fails.
- New `test:casual` (4): the briefs per room; the brief and the standard's wording; `readsAsOffice`; the sampler trails tailoring at Casual and keeps every piece.
- `test:watchdog` assertions moved to the new shape (auto tool choice + steer line, effort per attempt).
- Render walk +1 (34 steps): the ♥ Favorites chip narrows to the hearted look, the card still has Edit, and the status chip's "All" restores the list.

### Downstream, four ways

*Efficiency* — the top tier is 20% cheaper per token and STANDARD a third cheaper; the cached preamble changed once (the THIRD PIECE line) so one cache write; the steer line rides the end of the body. *Effectiveness* — a love is a look she can edit; the Casual read reaches Style Me (brief, briefs, inventory order), the chat and Evaluate (the standard), and the packer reads the same `OCCASION_SLOTS` note. *Speed* — attempt 0 at `low` effort keeps first token in seconds; the headroom is tokens she never waits on unless used. *Education* — a Style Me ♥ now lands in `outfit_logs` as well as `look_feedback`, so occasion memory, the built/loved lines and the recap all see it.

### Verified

`npm test` (47 suites), `npm run build`, `npm run smoke` (34 walk steps) green.

## [Unreleased] — Two pieces, one name: the rest of her words pick the one she meant; the read-back becomes a component — 2026-09-25

### Why

Owner, screenshot after #251: *"This is still not correct. It seemed to be working ok before."* The request box read `include my Teal Ponte "Ponte Knit Pant"`, the read-back said *"Building around Ponte Knit Pant · Ponte Knit Pant"*, and the look was built around the **navy** pair. Rows first: she owns two Ripley Rader Ponte Knit Pants, Navy and Teal, and **68 names in her closet belong to two or more pieces that differ only in colour** (Cece Blouse ×4, Folded Sleeve Sweater ×4, both Nap Dresses, both Staple blazers, …). The name reader pinned every piece with the name and ignored the colour the spark button writes for exactly this case; #251's single-look line then told the model to build around the first listed, which was the navy pair. Before #251 the model happened to read "Teal" from the request text; the read was never right, the guess was.

### Changed

- **A shared name narrows by the rest of the request** (`resolveRequestedPieces`): among pieces whose name is in the request, only the most specific stay — *"Teal"* keeps the teal pair alone, whatever the rotation order. A bare shared name (`include my "Ponte Knit Pant"`) keeps both, and they take turns.
- **The sampler's step 4 calls the same reader** it used to mirror. One reader, one answer, under the box and in the pool.
- **Read-back chips tell twins apart by colour** (`distinguishingLabel`): *Navy Ponte Knit Pant · Teal Ponte Knit Pant*. Two pieces always show as chips now, named or not; one piece is *"Building around …"*.
- **Clean-up**: the read-back is `features/stylist/RequestReadBack.jsx` (props `read`, `onPick`, `chipStyle`), not an inline block in `App.jsx`; the sampler's duplicated scoring loop is gone.

### Tests

- `test:rooms` +2 (15): the spark's request for each twin pins that twin, even when the other is the one she has seen least recently; a bare shared name keeps both and the labels differ.
- Render walk: the read-back step names a fixture piece whose name is unique in the closet she stands in (a shared fixture name would read back as chips).

### Downstream, four ways

*Efficiency* — same call count; the pool-side selection is one pass instead of two. *Effectiveness* — the colour, fabric or shelf she gives with a name now reaches force-include, on every surface that samples. *Speed* — unchanged. *Education* — twins read back apart, so what she sees is what will be forced.

### Verified

`npm test` (45 suites), `npm run build`, `npm run smoke` (33 walk steps) green.

## [Unreleased] — "It keeps showing the wrong one": a room's keyword ban read her stylist line as substrings, and the request box now reads back the piece it resolved to — 2026-09-24

### Why

Owner: *"I'm trying to have Atelier style a Theory dress but it keeps showing the wrong one in Style Me."* Rows first: she owns three Theory dresses — the **Eano Sleeveless Dress** (NYC, line *"work, dinners, semiformal"*), the **Sheath Dress** (NYC, *"work or evening"*) and the magenta Sleeveless House Dress (Arizona). Her log shows five Work · Cool taps in four minutes on the 24th. Replaying the sampler against her real rows: **neither NYC dress reached a Work pool for any phrasing, the spark button's literal name included.** Work's banned keywords (`evening`, `formal`, …) were tested as raw substrings of `name + classifierNotes`: *"semiformal"* contains *"formal"*, *"work or evening"* contains *"evening"*. The named piece was gone before force-include ran, nothing was forced, and the model built around whichever dress it liked — the same one, tap after tap.

The family, on her live rows: **23 NYC pieces whose line says "work" or "office" first never reached a Work pool** — all three Theory Staple blazers (*"work, evening, travel"*), the Terena wool pants (*"work and evening"* — the 2026-08-19 fix rescued them from the weather gate; the keyword gate still took them), both Ripley Rader ponte pencil skirts, the Dayna satin pants, four silk blouses, the Kawait necklace. Her own **"formality 3"** notation read as *"formal"* (Margot Jeans, the T Tahari ponte skirt). And **every pair of tights** (*"…and polished evenings"*) was out of Work in Cool — the 3a hosiery boost that exists to keep skirts winter-viable had nothing to boost.

### Changed

- **Rooms, in her own words** (`closet-sampler.js`): `ROOM_WORDS` is the one vocabulary for reading a room off her line, positive and negative. `noteNamesOccasion` (*"work"* names Work) and `noteVetoesOccasion` (*"not for work"*, now also *"non-work"* and *"not regular dinners"*) read the same words. The veto still wins.
- **One room-keyword gate**, at step 1, over `OCCASION_SLOTS.banned.keywords ∪ OCCASION_PREFILTERS.removeKeywords` (the two lists were applied at two steps with two rescues; step 1b no longer re-applies them). Whole words, plural allowed — *"semiformal"* and *"formality 3"* are not *"formal"*. Three yields, each an existing principle: **she named the piece** this tap; **her line names this room** (a cross-room piece is hers to wear here — the model reads the line and decides, which is what a preference is); **hosiery** (a layer under the skirt, never a room piece). A line that says only *"for evening"* stays out of Work as before.
- **Specificity at force-include** (`utils/free-text-match.js`, new — the matchers moved out of the sampler so the panel can read them from the boot chunk): a generous match now carries a score (distinct request tokens landed, notes and fields counted together), and only the best-scoring pieces are forced. *"eano dress"* is the Eano alone; *"theory dress"* is a tie and keeps both. Quotes no longer break a token (`"Eano` used to match nothing).
- **Alternates take turns**: tied force-includes are ordered least-recently-suggested first, and the single-look prompt builds around the FIRST when they are alternates for one slot, leaving the others for her next tap. The model no longer re-picks its favourite.
- **The request box reads back what Atelier read** (`App.jsx`): under *Anything specific?*, one resolved piece shows *"Building around …"*; a tie shows chips — *"Atelier reads this as 2 pieces — tap the one you mean, or leave it and they take turns"* — and a tap rewrites the request to that piece's full name (`requestForPiece`, the same line the spark button writes). Same reader (`resolveRequestedPieces`), same pool (`available`), so the line is the truth, not a paraphrase.
- Stale comment in `constants/styling.js` corrected: the validator never re-checks `banned.keywords`.

No row was changed. Her lines were right; the reader was wrong.

### Tests

- `test:rooms` (new, 13, in `npm test` — 45 suites): her verbatim lines as fixtures — the four Work pieces reach the pool; *"formality 3"*; tights in Work · Cool; *"for evening"* alone stays out; *"non-work"* / *"not for work"* / *"not regular dinners"* veto; *"workout"* is not *"work"*; a named piece clears the keyword gate; the spark's request pins exactly the tapped dress; specificity and turn-taking; the panel's read; a quoted name still counts.
- `test:freetext` (14) unchanged and green through the move.
- Render walk +1 (33 steps): the request box reads a named fixture piece back as *"Building around …"*.

### Downstream, four ways

*Efficiency* — no new call, no new import in the boot chunk beyond a ~5 kB pure module (`item-helpers` was already there); the read-back is string tests over ~350 pieces per keystroke, memoised on the pool and the text; the prompt change rides the uncached body. *Effectiveness* — the fix is in the sampler, so every surface that samples a pool inherits it: Style Me, the trip packer, ⊞ Build, the builder's picker pools; and the piece she asks for is now the piece that is forced. *Speed* — a Work pool is ~23 pieces wider; the model was already reading 170–200. *Education* — Atelier now reads her lines the way she writes them (rooms, listed), and she sees what it read before she taps; a wrong read is one tap to correct, and the correction is her own words on the piece.

### Verified

`npm test` (45 suites), `npm run build`, `npm run smoke` (33 walk steps) green. Live, read-only: the 23-piece list above is the query in the PR; the sampler replay against her three Theory rows (scratchpad, not committed) forces the Eano for its spark request, both black dresses for *"theory dress"*, and the Eano alone for *"eano dress"*.

## [Unreleased] — The first and last day of a trip default to Travel Day — 2026-09-22

### Why

Owner: *"I'd rather the first and last day of a trip default to travel day."* Until now every day of a new trip started as Casual (a relaxed destination laid dinner nights over that), and Travel Day was only ever hers to pick.

### Changed

- **`defaultTripDayOccasion(dayIdx, dayCount)` in `tripPools.js`** is the one reader: the first and last day are Travel Days (a one-day trip is one), every day between is Casual. `tripPacker.defaultOccasions` and `tripDayOccasions` build on it, and the relaxed-destination dinner nights are laid over the **interior** days only — a two-day trip is two Travel Days with no dinner night unless she picks one; a three-day trip dines on its middle day.
- **The Plan a trip sheet** previews with that rhythm, and because the ends are Travel Days, **each day draws from its own pool**: `buildDailyOutfits` takes `opts.dayItems` (one list per day) and the sheet hands it `poolForTripDay` per day, so day one and the last day dress from her home closet while the capsule is still measured across the whole trip.
- **The trip screen** uses the same default for a day with no occasion yet: the empty-day select, Generate, Generate all, ⊞ Build's pool, and the prior-days context all read `occasionFor(iso)`.

### Tests

- `test:packer`: the rhythm's expectations rewritten for Travel Day ends (dinners never on the ends; a 2-day trip has none; December still counts; the parsing check uses a 7-day trip where December and November differ).
- `test:trippool` +5 (42): the default per position.
- Render walk: the Preview step reads every day card's occasion select and asserts Travel Day at both ends and never between (32 steps).

### Downstream, four ways

*Efficiency* — one extra pool computation per day at preview, on rows already in memory. *Effectiveness* — the default she asked for reaches the sheet, the trip screen and the packer from one reader; the home-closet rule for travel days now holds in the whole-trip build, not only in single-day rebuilds. *Speed* — nothing on a tap path. *Education* — none new.

### Verified

`npm test` (44 suites), `npm run build`, `npm run smoke` (32 walk steps) green.

## [Unreleased] — A trip day's pool, in one place: Travel Days start and end at home; an edited trip look offers the destination and the suitcase only — 2026-09-22

### Why

Owner, three lines: *"When I select travel day on the planner page, take items from my nyc closet to build because those are days I start and end in nyc. Unless it's in the middle of a trip. When I edit a look within an Arizona vacation, only Arizona closet + anything I packed should be included."* And a question: whether the sheet suggests what to bring from the occasion and the weather (it does — see below).

Every surface answered "what may this trip day pick from" on its own. The sheet's preview and the trip screen's Generate offered destination ∪ home, which is right for a build (that is how the app suggests what to bring). But ⊞ Build on a trip day handed the builder the same union AND App unioned the active closet in on top, so an Arizona day edited from the NYC chip offered every NYC piece as if it were coming along. And nothing anywhere knew that a Travel Day on the first or last day is a New York day.

### Changed

- **`features/planner/tripPools.js` is the one reader.** `poolForTripDay({ pool, wardrobe, homeClosetId, destClosetId, suitcaseIds, lookIds, pins, occasion, dayIdx, dayCount, mode })`:
  - a **Travel Day on the trip's first or last day** (a one-day trip is both) builds from the **home closet** — plus what she packed, her pins, and the look's own pieces. A Travel Day mid-trip is an ordinary trip day. Home is the closet that is not the destination (`homeClosetFor`), so planning an Arizona trip from the Arizona chip still packs from NYC.
  - **mode `edit`** (⊞ Build on a trip day) with a destination closet: **destination ∪ suitcase (packed + suggested rows) ∪ the look's own pieces ∪ pins.** Never the rest of home. Without a destination closet the surface's own pool stands.
  - **mode `pack`** (the sheet's preview and single-day rebuilds, Generate, Generate all): the wide pool stands — a build is a packing decision — with the travel-day rule on top.
  - Misc never enters, whichever closet slice is handed in.
- **Plan a trip sheet**: every single-day build (shuffle, change occasion, add outfit, change activity) goes through it, so picking Travel Day on day one or the last day rebuilds that look from NYC. Home is `homeClosetFor` when a destination closet is set.
- **Trip screen**: Generate and Generate all build from `poolForDay(iso, occasion)`; ⊞ Build hands the builder `editPoolIds(iso, occasion, look)`.
- **App's builder pool**: a trip day's `poolIds` IS the pool (plus the look's own pieces); the active closet is no longer unioned in. A calendar day without a trip is unchanged (active closet ∪ the look).

### Does the sheet suggest what to bring from the occasion and the weather?

Yes, per day. Each day card builds from that day's occasion (the packer's default rhythm — Casual days with dinner nights for a relaxed destination — or whatever she picks on the look), that day's high (the real forecast within sixteen days, else the destination brief's typical high, else the season), the day's activity filter, and prefers pieces already at the destination. "N ITEMS TO PACK" is exactly the pieces on those looks that are not at the destination; "already at destination" the ones that are. Changing an occasion, an activity or the climate rebuilds the affected looks and the list with them.

### Tests

- `test:trippool` +20 (37): home closet for each destination, first/last/middle/one-day travel days and the legacy "Travel" label, the pack pool standing, the travel-day pool (home + suitcase + pins), the edit pool (destination + suitcase + look + pins, and a NYC piece that is neither is NOT offered), a trip without a destination closet, Misc refused, empty inputs.
- Render walk +1 (32 steps): ⊞ Build from a trip day opens the builder with the day's look on the canvas — the pool the builder is handed must still land the look (#217's blank-canvas class).

### Downstream, four ways

*Efficiency* — no new fetch; the pool is computed from rows the screen holds. The AI day-look prompt gets a SMALLER inventory on a home travel day. *Effectiveness* — the three rules hold on every surface that builds or edits a trip day, from one module; a fourth surface calls `poolForTripDay` and inherits them. *Speed* — nothing on a tap path. *Education* — none new; her instruction is now code, not a preference the stylist has to be told.

### Verified

`npm test` (44 suites), `npm run build`, `npm run smoke` (32 walk steps) green.

## [Unreleased] — "Nothing is really loading here": every photo was served no-cache; a trip that fails to save now says so — 2026-09-22

### Why

Owner, from the Plan a trip sheet the night the sheet came back (#246), with a screenshot: every tile on every day blank, only the pool suits drawn. *"Nothing is really loading here :-/"*

Rows and logs first. Every photo exists in the bucket with bytes. Her edge logs for those ten minutes show the same photo requested six to nine times inside a minute — the Britten tote six times in fifteen seconds, the Vivienne tote nine times — every one a 200. The bucket's metadata explained it: **all 1,129 objects (photos, thumbs, inspiration) carried `cacheControl: no-cache`**, since the first upload in March. The app uploads through the raw storage REST API and never sent a Cache-Control header; `no-cache` is that API's default, and storage-api serves the stored value as the response header. So every `<img>` mount re-downloaded the full 200–400 kB photo. The trip sheet re-renders on every tap and on every app-focus refetch (the planner refetches plans on `focus` and `visibilitychange`); each render re-fetched all ~28 tiles from the network, and on a phone the loads never finished. The pool suits drew because TrimmedImage had already cropped them for the Saved tab earlier in the session and holds that crop in memory. The thumbnail cache's own header (2026-09-11) had recorded the symptom without the cause: "Supabase edge logs showed the same image URLs fetched 5–9× an hour."

The same session had a second silent failure: Save trip wrote three calendar days (Sep 25–27, "Juliette's birthday") and no trip row, and told her nothing. `saveTrip` was wrapped in `catch { /* non-fatal */ }`; the days went in without a trip to open them from.

### Changed

- **Every upload sends `Cache-Control: max-age=31536000`** (`PHOTO_CACHE_CONTROL` in `lib/supabase.js`, on `uploadImage`, `uploadThumb`, `uploadInspirationImage`). A year is safe because the URL is the cache key and the URL changes when the bytes do: `uploadImage` stamps `?v=<now>` on every upload and `thumbUrl` hashes the photo URL into its own `?v=`.
- **Migration 0037 backfilled the bucket** — `storage.objects.metadata.cacheControl` set on all 1,129 objects, applied live 2026-09-22 and verified (1,129 rows at `max-age=31536000`, 0 at `no-cache`). Break-glass rollback at the top of the file. From now on a photo downloads once per device and every surface that mounts one — the builder, every collage, the trip sheet, the packing list, the closet grid's fallback — reads it from the browser cache.
- **A trip that fails to save is said, logged, and not half-pinned.** `handleAssign` now treats "no trip row came back" as failure: nothing is pinned, the message sits beside the Save button (a message at the top of the sheet is off-screen when she taps at the bottom), and the failure is recorded in `ai_errors` as `trip_save` with the destination, dates, closet and pin count, so the next session can read why. The packing-row write stays best-effort.
- **The render walk serves a real transparent cutout for every photo** (`scripts/fixtures/cutout-png.mjs`, registered after the storage catch-all — Playwright matches the newest route first), cacheable and CORS-open the way the bucket is now, so `TrimmedImage`'s real path runs: the CORS `Image` load, the alpha bounding box, the canvas crop, the data URL. The Preview step then asserts **every tile on the day cards has painted its photo**, polling up to six seconds. An empty 200 (the old mock) turned every photo into an onerror fallback, so a tile that never painted was indistinguishable from one that did. The mock's trips POST now returns a row, as the live API does, so the Save step asserts what really happens: the new trip's screen opens, and Back to Calendar returns to the month.

### Tests

- `scripts/storage-cache.test.mjs` (`test:storage`, new, in `npm test`): every storage upload the client makes sends `PHOTO_CACHE_CONTROL`, `uploadImage` returns a `?v=`-stamped URL, and a new upload path added without the header fails the suite.
- Render walk: the Plan a trip Preview step asserts every piece tile painted (31 steps, one strengthened).

### Downstream, four ways

*Efficiency* — the big one: a photo is fetched once per device instead of once per mount. Her session that night pulled ~300 full-size photo requests in twelve minutes for a handful of screens; the same session now costs the first load of each and nothing after. Egress falls with it. *Effectiveness* — the trip sheet shows its pieces; a trip that did not save cannot pass for one that did. *Speed* — every screen that draws photos (builder, collages, Saved, Planner, trips) paints from cache after first sight; the trip sheet's re-renders are free. *Education* — `trip_save` rows in `ai_errors` say why a save failed, so the next fix starts from evidence rather than a screenshot.

### Open

- Why that save produced no trips request at all is not established — no POST reached Supabase, so the fetch failed before leaving the phone, and the swallowed error is gone. The `trip_save` row will say next time. Her three orphan days (Sep 25–27, source `trip`, notes "Juliette's birthday") are hers to keep or clear; the app did not touch them.

### Verified

`npm test` (44 suites; `test:storage` new), `npm run build`, `npm run smoke` (31 walk steps, every trip tile painted) green. Live: 1,129 objects at `max-age=31536000`.

## [Unreleased] — Most worn reads by room: Work / Work Dinner / Casual / Dinner, swim never ranked — 2026-09-22

### Why

Owner: *"Most worn isn't accurate and shouldn't include swim - I'd rather it be separated by work / work dinner and casual and dinners only please. Everything else doesn't matter as much."*

Checked the rows first. The app has two "most worn" readings and both were built to count everything: Home's strip ranked every piece by distinct days across all occasions, so her top five were four bags and a pump (19, 14, 14, 13, 12 days) — true, and useless as a read of her style; and the Look-Back card's "top pieces" for the period excluded shoes and bags but not swim, so her Arizona week (a pool look on every day of the trip) put a swimsuit at the top of September. Neither said which room a piece was worn in, which is the only question she was asking.

### Changed

- **Four rooms, one reader.** `WEAR_ROOMS` in `features/wear/wearApi.js` is `Work · Work Dinner · Casual · Dinner`; `wearRoomsOf()` reads the room(s) off a wear record — the single `occasion`, the multi-tag `occasions[]` a day or log may carry (a "Work, Work Dinner" day counts in both), and her legacy labels through the taxonomy's aliases (Executive → Work; Daytime, Lunch/Brunch → Casual). Active, Lounge, Occasion and the travel days still count toward a piece's total and cost per wear; they never count toward a room.
- **`deriveWearStats` counts distinct days per room** alongside the total, and `applyWearStats` attaches it as `wear_rooms`. `mostWornByRoom(items, n)` returns the top-N per room ranked by that room's days (ties: most recent wear, then name), and leaves out a room nothing was worn in. `mostWornItems` is gone — nothing read it once Home switched.
- **`wearEligible(item)`**: swim, gym and lounge never rank as most worn — the same three categories `coverageEligible` keeps out of her numbers (its metal-jewellery clause is about colour, so a gold choker she reaches for still ranks). Applied to Home's Most worn, the Look-Back card's top pieces and "leaned on", and the Style Profile's wardrobe anchors, so a pool suit anchors nothing anywhere.
- **Home**: MOST WORN is one strip per room, in her order, each piece with its days in that room, ranked against the **wardrobe** (both closets) — a wear is a record, so the sandal she reached for all of an Arizona week still ranks while she stands in NYC (it did not before: the strip read the active closet). Back in Rotation stays on `available`, what she can wear this week. The section carries `aria-label="Most worn"` so the walk can read it.
- **Look-Back card**: the period's top pieces are one row per room (`periodStats.topByRoom`), garments only as before.

### Verified against her live rows

The built app on a read-only dump of her tables: Home's Most worn now reads Work → the Hazel slingback, the Rhea bag, the Whipstitch heel …; Casual → the heeled thong sandal, the Elsa slide …; Dinner and Work Dinner each their own strip; no swim, gym or lounge piece anywhere on it.

### Tests

- `scripts/wear-stats.test.mjs` (`test:wear`, new, in `npm test`): the four rooms; eligibility; `wearRoomsOf` on single, multi-tag, aliased and non-room labels; `deriveWearStats` distinct days, future plans excluded, same-day mirror counted once, rooms per day; `applyWearStats` overlay; `mostWornByRoom` ranking, swim and gym out, cache-only pieces unranked, empty rooms omitted, per-room cap.
- Render walk +1 (31 steps): Home's Most worn section renders both fixture rooms (Work, Casual) and no swim piece.

### Downstream, four ways

*Efficiency* — no new fetch: the rooms are read off rows Home already holds; one pass over plans and logs as before. No prompt change. *Effectiveness* — the reading answers the question she asks ("what do I reach for at work?"), and every most-worn surface uses the same eligibility, so no surface can rank a swimsuit again. *Speed* — nothing on a tap path. *Education* — none new: the stylist's occasion memory already reads her wears per occasion; this brings what she SEES in line with what the stylist already knows.

### Verified

`npm test` (43 suites; `test:wear` new), `npm run build`, `npm run smoke` (31 walk steps) green. Live replay above.

## [Unreleased] — "My trip planner stopped working!": the Plan a trip sheet threw on open, and the check for that whole class — 2026-09-22

### Why

Owner, from her phone: *"My trip planner stopped working!"* Nothing recorded it: every Supabase call in her last 48 hours returned 200, `ai_errors` holds no trip row at all, and `npm test`, `npm run build` and the 27-step render walk were green on `main`. Her request trail told the story instead — the Planner opened, then the app rebooted three times in fifteen seconds, which is what a "Something hiccuped" card and a Reload tap look like from the server. The walk had never opened "✦ Plan a trip"; adding that step reproduced it on the fixtures at once: `ReferenceError: wardrobe is not defined`, thrown by `TripModal` the moment the sheet mounts.

The pool-vocabulary sweep (#217, 2026-09-07) renamed the sheet's prop to `wardrobe: wardrobeProp` and dropped the `const wardrobe = …` fallback that its three siblings (`CalendarView`, `DayModal`, `TripDetailView`) kept. The body still read `wardrobe`. A free identifier is legal JavaScript, so esbuild built it; the unit suites test pure functions; `test:props` passed because the prop *was* declared; the walk never reached the sheet. Her last trip was created on 2026-08-29, before the rename, so the sheet had been broken for fifteen days and she was its first user.

### Changed

- **`TripModal` resolves against the wardrobe again** — the same one-line fallback the sibling components have (`wardrobeProp` when it has rows, else `available`). Plan a trip previews and saves.
- **The monthly Style Profile prompt had the same break, from the same PR.** `buildProfilePrompt` in `lib/ai/stylist.js` read `wardrobe` to resolve her recent worn looks; the only declaration was a parameter of the calling function, so a profile with any wear history threw. It now takes `wardrobe` as an argument; `StyleInsightsView` accepts a `wardrobe` prop and `App` passes it (`test:props` in #217 had removed that prop as dead — it was dead only because the body's read was broken). A worn look holding a piece now in the other closet resolves in the profile, as a record should.
- **`scripts/undeclared.test.mjs` (`npm run test:undeclared`, in `npm test`) is the check for the class.** It parses every file under `src/` with Babel's parser and scope tracker (already in `node_modules` via `@vitejs/plugin-react`; no new dependency) and fails on any identifier read that is neither bound in scope nor a known browser/JavaScript global (Vite `define` constants are read from `vite.config.js`). Validated on the real bug: the pre-fix `CalendarView` fails with five `wardrobe` reads, `main`'s `stylist.js` with two; the fixed tree is clean across 130 files. This is `no-undef` without a linter, and it is the grep that `test:props` cannot be: a rename that leaves the declaration intact and breaks a read.
- **The render walk opens the trip planner** (+3 steps, 30): the sheet mounts, Preview looks builds day cards ("ITEMS TO PACK" on screen; any `previewError` fails the step), Save trip lands back on the month. The geocoder is mocked with one hit so the walk takes the same path a typed city takes on her phone.

### Verified against her live rows

Read-only dump of every table she has (546 pieces, 4 trips, 55 packing rows, 108 planned days, 121 worn looks) replayed through the built app in headless Chromium: Plan a trip → Paris previews 7 days with 12 items to pack and saves; → "Scottsdale, Arizona" auto-selects the Arizona closet, previews with 13 pieces already at the destination and nothing to pack, and saves; Disneyland, APM and Chile each open from their month's strip. No page error anywhere. Nothing was written to the live project.

### Downstream, four ways

*Efficiency* — no prompt change, no new fetch; the profile prompt reads the same rows it always meant to. `test:undeclared` runs in under a second. *Effectiveness* — the trip planner works, the monthly profile works, and the check holds every surface at once: a stale read anywhere in `src/` now fails `npm test` before it can ship. *Speed* — nothing on a tap path. *Education* — the profile prompt sees her worn looks whole again (an Arizona piece in a July NYC look was resolving to nothing), so the monthly read is written from all of her history.

### Verified

`npm test` (42 suites; `test:undeclared` new), `npm run build`, `npm run smoke` (30 walk steps) green. Live replay above.

## [Unreleased] — The stylist line is the one text field; "In Your Looks" rows open the day, the look, or the garment — 2026-09-18

### Why

Owner, from the Edit screen on her phone: *"I'd like to remove the notes section and keep only the stylist line, unless you think it will impact how the AI reads it. For items with notes and nothing in the stylist line, convert what exists in the notes to highly effective ai-readable stylist notes and input there before removing that box. Make the stylist notes box larger … put a character limit so I can't type beyond what AI can actually read. Remove the >200 part."* And on the wear-history card: *"I'd like these outfits to be clickable. Either take me to the garment or the planner day in which I wore it."*

Checked against the rows before touching code (551 styled pieces): 21 had no stylist line (14 with notes, 7 with neither — the sweep from #239 was never tapped); 403 had a line AND a short note, and for 356 of them the line does not repeat the note word for word. So: prompts read the line alone when it exists (`promptNotes`) — no impact there. The keyword classifiers read the line PLUS a short note (`classifierNotes`) — removing the box while the app kept reading a note she could no longer see or change would have been a hidden preference, the exact thing she asked the app never to hold.

### Changed

- **Edit item: one text field.** The stylist line is a five-row textarea with a live `n / 200` count and `maxLength` at the classifier cap (`CURATED_NOTES_MAX`); the label reads "Stylist line · what the AI reads" with no instruction. The Notes box is gone. The `notes` column stays (never dropped; it rides the form untouched so a save cannot wipe it).
- **Nothing the app reads is hidden.** `notesBeyondLine(item)` in `utils/item-helpers.js` is the one reader for "what her note says that the line does not" (short notes only, normalised containment). The Edit screen quotes exactly that text under the line — *Also read from your notes: “…”* — with one tap, **Move into the line**, that appends it to the line and clears the note (offered only when it fits; otherwise it says to trim the line). `classifierNotes` now reads through the same helper, so a note she moved in is read once, not twice, and the classifier and the screen can never disagree about what is read. Long pasted copy beside a line is read by nothing, and is not quoted.
- **21 live rows written** (`stylist_line`, where it was empty; listed in the PR with the note or fields each was written from). Her occasion clauses are carried verbatim ("NOT for work", "best for lounge, athleisure, travel in warm or hot climates"); nothing was added that her notes, fields, or name did not say (no sleeve on the tees, no heel on the sandals, no colour on the Minnie Mouse tee). `select count(*) … stylist_line is null or ''` is 0 for styled pieces now.
- **Bulk Add writes a stylist line, not a note** — same cap, same placeholder vocabulary. A piece added with none is still picked up by the Style Profile sweep.
- **Display surfaces show the line she edits**: closet card, the detail sheet, Visual AI's "your tags" (`pieceLine`, line with notes as the fallback for a piece that has none). Closet search matches the stylist line too; the AI Readiness flags name the stylist line as the field to fix; the knit-weight hint says "stylist line" where it said "notes".
- **"In Your Looks" rows are ways out** (`ItemWearHistory`): the date of a worn or planned row opens the Planner ON that day (anchor month + day modal, opened once that month's plans have settled, and the remembered trip is not re-opened over it); a saved look's header opens Saved scrolled to that look, outlined; every companion thumb opens that garment's own Edit screen (the Edit view is keyed by item id so the form re-seeds). `focusDay` / `focusLookId` are consumed on mount so a later plain open of Planner or Saved starts clean.
- **Day-modal title anchored at noon UTC** (`fullLabel`), like `friendlyDate`: a local-midnight parse read the previous day for any browser east of New York.
- **Cleanup**: six unused imports removed (`DEFAULT_CLOSET_ID` in `packingSync`, `TripDetailView`, `useVisibleWardrobe`, `poolInvariants`; `closetOf` in `poolInvariants`; `sb` in `lib/ai/stylist.js`). An export-usage sweep found no exported symbol that nothing imports.

### Tests

- `test:notes` +3: the line plus a note it does not carry; a carried note is never doubled; product copy beside a line is excluded; `notesBeyondLine` and `pieceLine` edge cases.
- Render walk +2 (27 steps): a garment's Edit screen renders one stylist-line field, no Notes box, no "≤200" text, and its "In Your Looks" card; tapping the August wear lands on the Planner with August 2026 showing and Saturday, August 1 open, then walks the month back to today so the trip step still finds its strip.
- `test:props` covers the six new props (`onOpenItem` / `onOpenDay` / `onOpenLook`, `focusDay` / `onFocusDayConsumed`, `focusLookId` / `onFocusLookConsumed`, `highlight`).

### Downstream, four ways

*Efficiency* — no prompt change: the line was already what prompts carry, and the classifier text for a piece can only get shorter (a carried note is no longer appended twice). No new fetch: the wear history, the Planner focus and the Saved focus all run on state the app already holds. Bundle: `notesBeyondLine`/`pieceLine` are a few lines in a module every chunk already imports. *Effectiveness* — the field the app designed to be read is now the field she edits, with the cap the readers actually have; a note the app reads is on the screen, with the lever to change it. *Speed* — nothing on the tap path. *Education* — her edits to the line reach every classifier and prompt on the next tap (the line is read live, not cached); moving a note into the line is a teaching act she can see.

### Surfaced, not actioned — her call

- `IMG 1887` (Tory Burch, black leather sandal) is named after a photo file; the line reads "black leather sandal". A name would help every list it appears in.
- The white Banana Republic Crinkle Knit Cardigan (button front, her notes) is filed under Knits > Pullovers; its black twin is under Cardigans.
- 61 pieces carry long pasted product copy beside their line; nothing reads it now except closet search. Clearing it is a data decision, not a bug.

### Verified

`npm test` (41 suites), `npm run build`, `npm run smoke` (27 walk steps) green. Live: 21 rows updated by id with `where stylist_line is empty`; recount 0 line-less styled pieces, 0 lines over the cap.

## [Unreleased] — `ATELIER_STATE.md`: the app and every feature, described for sharing (docs only) — 2026-09-18

### Why

Owner: *"Write a .md describing the current state of atelier and all its features so I can share with Claude chat."* `HANDOFF.md` and `CHANGELOG.md` are session logs written for the next session in the repo; nothing described the app whole, in plain language, for a reader with no access to the code.

### Added

- `ATELIER_STATE.md` — what Atelier is, how it is built (tiers, code split, caching, background runs), every screen and what it does, what the app knows about her and through which funnel, the principles in her words, data and security, engineering practice, where things stand after #243 (shipped, watch-items, her open calls, ideas not started), and a glossary. Written from the source headers, `HANDOFF.md`, `CHANGELOG.md` and `CLAUDE.md`; nothing in it is new behaviour.
- A row in `CLAUDE.md`'s orientation table pointing at it, with the instruction to refresh it when a feature lands or moves.

### Downstream, four ways

Docs only: no tokens, bundle, latency or learning change. Effectiveness: a Claude chat reading this file starts from the same vocabulary and principles the code holds (`wardrobe` / `available`, preferences not rules, completion not refusal), so advice given outside the repo lands inside it.

### Verified

`npm test`, `npm run build`, `npm run smoke` green (no source change).

## [Unreleased] — Her shopping list is the Shopping screen; the numbers count what she styles (#243) — 2026-09-17

### Why
Owner: *"'What the numbers say' data is incorrect. I don't think the gap
analysis is particularly useful. Think it might be better to keep it as an
area I write and check off etc myself. How best to make it useful?"*

Verified against the live rows before touching code. The panel counted
everything she owns: Green was a "core" colour on three hoodies and a
skort, Gray on silver jewellery (a finish, not a colour), and the unlock
lines said *"zero charcoal"* to a woman with three charcoal lounge pieces
and *"zero slate gray"* with eleven grey pieces in gym, lounge and comfort
wear. The "8+ pieces" floor for a core colour let Pink (13 of the 389
pieces she styles) in on a wardrobe this size — and then "no pink bag" as a
gap. The AI gap analysis then reasoned from those lines.

### What changed
- **The numbers count the pieces she styles** (`utils/wardrobe-coverage.js`).
  `coverageEligible` (gym, lounge, swim and metal-coloured jewellery out) is
  the one predicate every count in the module uses; `comboEligible` builds
  on it. Core = a 5% share, no fixed floor. An unlock now names what she
  owns in the needed colour that cannot carry the story, and one phrase
  (`unlockNeedPhrase`) is used on the panel and in the prompt: *"nothing in
  charcoal you'd style (3 gym, lounge or comfort pieces aside)"*. Live after
  the fix: Bags no white; Dresses no brown, tan or white; three unlocks with
  honest counts; velvet missing for fall, cashmere and tweed thin.
- **Her list is the Shopping screen** (`features/shopping/shoppingList.js`,
  `shoppingListStore.js`; `user_settings.shopping_list`, local mirror). She
  writes entries in her words (optional category chip, note), checks them
  off, and sees "Bought" with the piece that answered each one.
- **A closet add checks an entry off for her.** `App.addItems` calls
  `answerShoppingList` (loaded on call) after the save: a new piece that
  answers an open entry — category + colour family + form, the same read
  `verifyGaps` makes — marks it bought with the piece named. An entry that
  names neither a colour nor a form ("a new bag") is left for her to tick.
- **Every AI surface reads the list** through `personalGrounding()` and
  Style Me's slice: what she is looking for (named when a look would be
  finished by it, never proposed as new) and what she just bought (worth a
  look that uses it; 45-day window). `composeShoppingBlock` takes the list;
  the "Want it" verdicts are no longer a second copy of her wants.
- **The two idea sources add to the list, never replace it.** "FROM YOUR
  CLOSET'S NUMBERS" is collapsed, each line an offer with a "+ Add" and the
  count it rests on; the former Gap Analysis is "Ask Atelier for ideas",
  its cards say "IDEAS FROM ATELIER · add the ones you agree with", and
  "Want it" became "Add to list" (also on Complete-a-Look).
- **Home's row is "Shopping List"**: open count, the last two entries, and
  what her last add answered. It reads the store half at mount via
  `SETTINGS_BATCH_KEYS` (no extra request); the matcher stays out of the
  boot chunk (492.6 kB vs 490.1 kB on `main`).
- **`verifyGaps`: a form word maps to the subcategory it lives under**
  (`trouser` → Pants, `pump` → Heels). The bare list let a navy trouser she
  owned past the check because no subcategory is spelled "trouser".

### Downstream, four ways
- **Efficiency**: one more block in the learned preamble (her list, ≤ 8
  open + 4 bought); boot chunk +2.5 kB for the store and the Home row; no
  new request at mount (the key rides the settings batch).
- **Effectiveness**: the list reaches every surface that builds or judges a
  look through the one funnel; the numbers can no longer claim a colour she
  owns as absent, and every line says the count behind it.
- **Speed**: nothing added to a tap; the matcher runs after an add, off the
  save path, and a list failure can never fail an add.
- **Education**: every add teaches the list, every list change clears the
  learning memo, and "just bought" flows to the stylist as a piece to use.

### Verified
`npm test` (41 suites; `test:shopping` +5, `test:coverage` +3), `npm run
build`, `npm run smoke` green (25 walk steps; the new step writes an entry
on the list and checks the numbers card renders). No migration needed.

## [Unreleased] — Every surface reads everything: inspiration, her shopping list and the last gap analysis join the funnel; Inspo lives under Saved; price bands follow her recent buys (#242) — 2026-09-17

### Why
Owner: *"I'd like for all areas of the app to read everything else in the
app, if there's a quick way to do that. For example, shopping recs to read
my closet and gap analysis, and my inspo and saved outfits … Speaking of the
inspo tab, is it really pulling any weight?"* And on price: *"as I grow in
my career my price range does increase. Look moreso at the prices of my most
recent 50 or so items rather than everything. I don't want to spend $500 on
a single knit necessarily, but if it's extraordinary maybe I will one day."*

The quick way existed: `personalGrounding()` in `features/stylist/learning.js`
is the one funnel. It was read by the chat, Evaluate and trip days, and by
Style Me through its own slice — and NOT by shopping, Brand Atlas, the
monthly profile or the recap (fingerprint alone), and it did not carry her
inspiration, her shopping list, or the last gap analysis at all.

Inspo was not pulling weight, and the plumbing was the reason. Five photos
since May, all with a vibe note; Style Me compared a row's `"Mild"` against
the chip label `"Mild (55-69°F)"` with `===`, so it read inspiration only
when weather was Any — for four months. The chat and evaluator had their
own, looser predicate in `standard.js`. Shopping and Atlas never read it.

### What shipped
1. **Three more signals in the one funnel** (`composeLearnedBlocks`): WHAT
   SHE'S DRAWN TO (every saved inspiration, newest first, trimmed, tagged
   with its room — a standing read whatever today's brief), HER SHOPPING
   LIST (want-it verdicts + her brand finds), and WHAT HER CLOSET IS
   MISSING (the last verified gap analysis, saved cross-device by
   `gapAnalysis.js` under `user_settings.last_gap_analysis`).
2. **Every surface reads the funnel.** Shopping (gap + completions), Brand
   Atlas, the monthly profile and the recap now call `personalGrounding()`
   instead of the lone fingerprint; Style Me's slice (`learnedForStyleMe`)
   carries the shopping list and the last gaps, and Style Me gets the
   inspiration read minus what today's brief already carries (App hands it
   the rows). The gap prompt names inspiration-versus-closet as its best
   gap signal. The recap imports `standard.js` on call so Home's chunk
   stays clean.
3. **One brief matcher** (`inspirationApi.matchesBrief`): occasion by
   canonical name, weather by its first word; shared by Style Me's
   `vibesFor` and the advisory `inspirationBrief`. The Style Me bug is
   gone and the two surfaces can no longer disagree.
4. **Inspo lives under Saved** as a fourth tab (All · History · Favorites ·
   Inspo). The nav is Style Me · Planner · Saved · ⚙. The view lost its own
   page frame and its dead `onBack` (the prop-contract check caught it).
5. **Price bands follow her recent buys** (`spend.js`): the band for a
   category comes from her most recent 50 priced pieces (by `created_at`,
   the only date the rows carry); a category with fewer than three recent
   buys falls back to its all-time band and says so; the one stretch per
   run is allowed only for a piece that is "genuinely extraordinary", and
   the prompt says an ordinary piece at a stretch price is the wrong pick.
6. **Saves teach across surfaces.** A find or a verdict saved on the
   Shopping page clears the learning memo, so the chat and Style Me read it
   on the next tap. The shopping modules never import `learning.js` (the
   screen invalidates), which keeps the module graph one-directional.

### Audit (this session)
- Unused-export scan: clean beyond constants exported for tests/readers.
- Boot chunk attributed by source map: App.jsx, item-helpers, supabase,
  styles, thumbnail cache, Home, the collage — all load-bearing at boot;
  `learning.js` and `standard.js` stay off it (490 kB, +1.4 kB this session).
- Two predicates for "does this inspiration match the brief" → one.
- Dead fingerprint scaffolding in the shopping prompts (`fp`, `completeFp`)
  and the unused Supabase import in `discoveryAI.js` removed.

### Downstream, four ways
- **Efficiency.** The advisory cached block grows by the three blocks (~500
  tokens, cached after the first turn). Style Me's uncached body grows by
  the inspiration read minus the brief's rows (~300 tokens) plus two short
  blocks. The funnel's gather adds three small settings GETs, memoised 10
  minutes. No new model calls.
- **Effectiveness.** What she saves, wants and lacks reaches every surface
  through one file; a new surface calls `personalGrounding()` and inherits
  all of it.
- **Speed.** No new calls on any tap; the recap's dynamic import runs only
  when it judges.
- **Education.** Verdicts, finds and each gap analysis feed back into every
  surface, not just the one that produced them.

### Verified
`npm test` (41 suites; `test:shopping` +1, `test:standard` +3),
`npm run build`, `npm run smoke` (24 walk steps; Saved → Inspo walked).

## [Unreleased] — The gap analysis shops at her price, from her wardrobe, and checks every pick against her closet before she sees it (#241) — 2026-09-17

### Why
Owner, after one run: *"the gap analysis was wrong. It suggested a blue tote
which I have. And the price points are way high! I didn't really love the
suggestions either … can I add my own brand finds that map to a category?"*
Then: *"1 of the shopping suggestions was menswear only so that should be a
hard rule to avoid lol."*

Verified against the live rows first. She owns a navy Quince Vivienne Work
Tote in NYC, and `familyForColorString("Navy")` is Blue — so the coverage
math did not say "no blue bag"; the model invented the pick, and nothing
checked its answer against the closet. The shopping persona was literally
*"the styling director at Khaite"* with no price information anywhere in
the prompt, against a closet whose medians are $90 for a top, $175 for
shoes, $350 for a bag, bought from Favorite Daughter, Theory, Ripley Rader,
Quince, Mango, Mansur Gavriel. And the analysis read `available` — the
active closet — so from Arizona her NYC bags do not exist to it.

### What shipped — `src/features/shopping/`
1. **`spend.js` — what she pays and who she buys from, derived from her rows.**
   Per-category price bands (25th–75th percentile, median, the one-off
   high) from `price_paid`, and her brand tier (brands bought three or more
   times, with the average paid). Both go into the prompt as facts; a pick
   is priced inside her band, one "investment" stretch per run at most,
   named as such. Categories with fewer than three priced pieces get no
   band rather than an invented one.
2. **`verifyGaps.js` — the check the feature was missing.** Every returned
   pick is matched against the WARDROBE by category (free-text → taxonomy),
   colour family (read from the suggestion's own words), and form (tote,
   loafer, boot…). A match is dropped and shown to her as "left out — you
   already own this: Quince Vivienne Work Tote". Menswear is dropped on a
   regex (`MENSWEAR_RE`) — structural, not taste — and the prompt says
   WOMENSWEAR ONLY up front. Her verdicts (below) drop repeats.
3. **`brandFinds.js` — her own brand finds.** Name, categories, optional
   link and note; `user_settings.brand_finds`, cross-device, a collapsible
   card on the Shopping page. Read by the gap analysis and Complete-a-Look
   ("name her find when it fits") and by Brand Atlas (never re-scout one).
4. **`verdicts.js` — every save teaches.** "I own this" / "Not for me" /
   "Want it" on each card (`user_settings.shopping_verdicts`, capped). The
   next run drops what she owns or ruled out before it reaches the screen
   and reads what she wants. An "I own this" covers the category + family
   whatever the next wording is.
5. **`gapAnalysis.js` — one grounded run.** Gathers the blocks (spend, tier,
   finds, verdicts, the rooms she actually dresses for from her worn logs,
   the season's trend brief), calls `generateShoppingRecs` on the
   **wardrobe** (both closets), then verifies. The prompt asks for "the
   gaps that are real, zero to six" instead of "5–8 with at least two from
   the coverage lines" — the padding is where the blue tote came from. The
   Shopping page shows "Nothing genuinely missing" when the verified list
   is empty, and the picker for Complete-a-Look still reads `available`.
6. `SHOPPING_STYLE_PROFILE` is her personal shopper at HER tier, not a
   luxury house's director.

### Downstream, four ways
- **Efficiency.** The shopping preamble (cached block) changes bytes once.
  The grounding rides the uncached body: ~400 tokens on a run that already
  carries a ~3k summary. Two more settings reads on the Shopping page
  (`brand_finds`, `shopping_verdicts`), each its own GET, not at mount — so
  not in `SETTINGS_BATCH_KEYS`, by the #239 rule.
- **Effectiveness.** The two facts she complained about (owns it, price)
  are now facts in the prompt AND a check after the answer. Both closets.
- **Speed.** No new model calls; the verification is synchronous over the
  wardrobe. Still `effort: medium`.
- **Education.** Verdicts and finds are read by three surfaces (gap
  analysis, completions, Brand Atlas) through one module each.

### Verified
`npm test` (41 suites; `test:shopping` new, 7 tests), `npm run build`,
`npm run smoke` (24 walk steps; the brand-finds editor is walked).

## [Unreleased] — ATELIER is home, the tools leave Settings, long runs survive the screen, and the stylist stops citing "line 4" (#240) — 2026-09-17

### Why
Owner, from her phone, in one message: *"When I exit out of the page that
opens when I open the app (the colors etc), how do I get back there? I seem
to have to force exit the app to get back there. I'd rather click 'atelier'
to get there and have the closets clickable with the dropdown beside it."*
*"It errors out when I open my style profile."* *"The last time I ran shopping
ideas and analysis it took FOREVER and didn't run in the background. Can that
feature, as well as anything that isn't a true 'setting' live on the home
page with everything else? The colors can be collapsed as well."* *"In the
evaluator and stylist chat, there's frequent mention of my hard rules and
things like (line 4). I really didn't want hard rules outside of some
specifics around what I can/can't wear at work, and how I wear my blazers."*

### What shipped
1. **Navigation.** The ATELIER brand goes **Home**; the closet chip is two
   taps — its **name opens the closet grid**, the **▼ beside it opens the
   switcher**. The "Home" nav chip is gone (the brand is home), so the row is
   Style Me · Planner · Saved · Inspo · ⚙ and fits an iPhone without
   scrolling. Every top-level "← Back" and the error boundary's "Go back"
   land on Home, the screen the app opens on. (`App.jsx`, `ui/styles.js`.)
2. **Style Profile errored on open.** `unreadTops` (a `useMemo` over
   `readable`) sat eleven lines ABOVE `const readable = …` — a temporal-dead-
   zone `ReferenceError` on the first render, caught by the view boundary as
   "Something hiccuped". It passed every unit suite and esbuild because
   nothing walked the screen; the render walk now opens Style Profile and the
   five other screens that moved to Home, and Settings.
3. **Everything that isn't a setting is on Home.** A "Your stylist's file &
   tools" section (Style Profile, Style Intelligence, Color Advisor, Visual
   AI) sits above "Shop smarter" (Brand Atlas, Gap Analysis & Shopping).
   Settings is plumbing only: account, keys, photo tools, sync. Color
   Stories collapse (▲/▼ in the section header, remembered per device).
4. **Long AI runs survive the screen.** `lib/backgroundRun.js` — a store
   outside React: `startRun(key, task)` once, `useRun(key)` from any
   component, leave and come back. A Gap Analysis, a Complete-a-Look, the
   Style Intelligence profile (streamed partials included) and a Brand Atlas
   scout all run there now; the last result is kept in `localStorage` with
   its time, so the answer is still there tomorrow, and the Home rows show a
   pulsing dot while one is in flight. Before, the fetch outlived the
   component but the result had nowhere to land — that is the "didn't run in
   the background". `test:runs` covers join-in-flight, partials, storage
   read-back, and error-keeps-last-good.
5. **"Forever":** the shopping calls ran Sonnet 5's default thinking effort
   (high) plus one full retry on an empty result. Both calls now pass
   `effort: medium`, the same setting the Style Me fallback already uses on
   this tier — the coverage math is done in code before the model sees it.
6. **"Hard rules" and "(line 4)".** The model cited the standard because the
   prompt told it to: `STYLIST_STANDARD` opened with *"Say which line you
   are applying when you praise or fault something"*, `OPINION_RULES` with
   *"Name the line of the standard you are applying"*, the evaluator asked
   for *"the line of the standard it satisfies"*, and `readLook()` wrote
   "standard line 2 / 4 / 8" into LOOK FACTS. All four are gone. The
   standard now says it is the stylist's eye, not her rulebook, and that
   "rule", "violation", "line N", "the standard" never reach her; HOW SHE
   WEARS THINGS names the only two fixed points in her own words (office
   dress, open blazer) and everything else as her taste, spoken as taste.
   `advisoryPhrasing()` re-cuts the validator's retry-loop messages
   ("(HC_SHOULDER)", "Drop it.", "only ONE per look", "must include") into
   observations before an advisory surface reads them — Style Me's retry
   loop keeps the imperative originals. The fingerprint prompt and the Style
   Me edits block no longer call a repeated correction "a rule of taste".
7. **Audit.** `saveStandingPreferences` / `saveChatLessons` cleared the chat
   and evaluator memo but not Style Me's (`learnedForStyleMe`), so a
   preference she added in Style Profile reached the builder chat at once
   and Style Me up to ten minutes later; `invalidateAllLearning` existed for
   exactly this and had no caller. One `invalidateLearning()` clears both
   now; the dead wrapper, `standingAndLessons` (no caller) and
   `thumbnailStats` (no caller) are removed. Six comments still describing
   Settings as the home of the profile, pairings and tools are corrected.

### Downstream, four ways
- **Efficiency.** The cached advisory preamble changes bytes once (the
  standard's wording); the closet block behind it is untouched. Two prompt
  lines in Style Me's preamble change ("in her Style Profile") — one cache
  miss per device, then stable. The Home tools section renders from local
  state; no new fetch on Home. Shopping runs cost less thinking.
- **Effectiveness.** The preference she asked for reaches every advisory
  surface through one file (`standard.js`) and one phrasing function; the
  fingerprint and Style Me edits block stop teaching "rule" back to her.
- **Speed.** Fewer nav taps to Home (one); shopping at medium effort; a run
  she leaves still lands.
- **Education.** A preference saved in Style Profile now reaches Style Me on
  the next tap, not ten minutes later.

### Verified
`npm test` (40 suites; `test:runs` new, `test:standard` +2), `npm run
build`, `npm run smoke` green — the render walk now covers 23 screens
including Style Profile, Style Intelligence, Color Advisor, Visual AI, Gap
Analysis, Brand Atlas, the closet switcher, and Settings.

## [Unreleased] — The app-open path, measured: a research call fired on every cold open, 118 kB of unused SDK in the boot chunk, and the sweep that stopped at one closet (#239) — 2026-09-11

### Why
Owner, standing: *"Don't stop until the app runs quickly and smoothly."*
The timing rows #238 added are the ground truth for a slow tap, and there
are none yet — she has not tapped Style Me since #238 deployed — so this
session measured the other half of "slow": everything between opening the
app and the first tap. Read off the built bundle (source-map attribution),
the live rows, the edge logs, and the code path; nothing here is a guess.

1. **A web-search research call fired on every cold open that had a key.**
   `sb._settingsRow` answers the mount-time settings batch, and it answered
   ANY key from the batch map with `map[key] ?? null` — but the
   `key=in.(…)` list never contained `trend_brief`. So the first
   `loadTrendBrief()` of every page load returned null with no request
   made, `trendBriefIsStale(null)` is true, and `maybeRefreshTrendBrief`
   launched `generateTrendBrief` — Sonnet, up to four web searches, up to
   three `pause_turn` rounds, 30–60 s — at boot, alongside the wardrobe
   fetch, the grid's images and her first tap. On the phone it usually died
   when she left the screen (iOS kills in-flight fetches on background),
   which is the "auto-refresh did not land" #237 attributed to the phone
   alone; the call should never have been firing. The same hole hit
   `style_notes_seen`: its miss re-offered every seed each session (two
   spurious settings writes on the first Style Me tap).
2. **The boot chunk carried all of `@supabase/supabase-js` for auth alone.**
   `lib/auth.js` called `createClient()` for the token lifecycle; that also
   instantiates the PostgREST, Realtime (+ Phoenix), Storage and Functions
   clients — ~110 kB of JavaScript nothing calls, because data goes through
   the hand-rolled REST client. Source-map attribution of the 602 kB main
   chunk: react-dom 131 kB, auth-js 103 kB, realtime 33 kB, phoenix 26 kB,
   storage 22 kB, postgrest 16 kB, supabase-js 11 kB.
3. **The stylist-line sweep stopped at the closet she was standing in.**
   #234's writer and the AI Readiness audit iterated `items` (the active
   closet); the 21 Arizona pieces without a line were never queued and the
   audit could not show them. NYC: 460 pieces, 0 without a line. Arizona:
   81 pieces, 21 without.

### Fixed
- **`lib/supabase.js` — `SETTINGS_BATCH_KEYS`.** One exported list of every
  key the app reads at mount (`style_fingerprint`, `rotation_state`,
  `brand_discovery`, `style_notes`, `style_notes_seen`, `chat_lessons`,
  `trend_brief`) drives both the `key=in.(…)` request and `_settingsRow`'s
  eligibility: a key outside the list falls through to its own GET at once;
  a key inside it is served from the batch exactly once, then hits the
  network as before. `npm run test:selfheal` pins all four paths (batched
  hit, batched miss, out-of-list key, second read).
- **`features/stylist/trendBrief.js` + `App.jsx` + `utils/idle.js` (new).**
  The mount refresh is deferred off the boot path (`runWhenIdle`, ≥ 20 s
  after load, then the browser's idle callback where it exists), attempts
  at most once per device per half-day (`shouldAttemptTrendRefresh`, stamp
  in localStorage — a call that died on the phone is not re-fired on the
  next open, and the next), and uses two web searches instead of four (the
  prompt asks for two sources). The Style Profile button is unchanged and
  still refreshes on demand.
- **`lib/auth.js` — `@supabase/auth-js` directly.** `new GoTrueClient(...)`
  with the exact options supabase-js passed through (same `storageKey`, so
  the session on her phone is restored, not re-asked). `@supabase/supabase-js`
  is no longer a dependency. Boot chunk 601.76 kB → 484.11 kB (gzip 176.31
  → 143.13 kB). The signed-in render walk, which seeds a session under
  `atelier:auth`, is the proof it still restores.
- **`features/profile/StyleProfileView.jsx`.** AI Readiness and "Write
  stylist lines" read the wardrobe (both rooms); the card says so. The 21
  Arizona pieces are now on her button.
- **`lib/supabase.js` — `fetchOutfitLogs({ withCollageMeta })`.** The
  collage-meta sidecar (the unindexed `collage_url=not.like.data:*` scan)
  is opt-in; only Saved, History and Favorites — the three screens whose
  `parseMeta` reads it — ask for it. App's mount, the planner, Insights,
  Style Profile and the learning path make one request instead of two.
  Rows without the sidecar read `collage_url: null`, the shape a failed
  sidecar already produced, so no reader changes.
- **`App.jsx` — `sb.ensureBucket()` once per device** (localStorage flag),
  not a discarded POST on every cold open.
- **`constants/color.js` — `familyForColorString` memoised**, shade
  regexes compiled once. It is the inner loop of Home's colour stories
  (`autoColorPairs` → `comboOwnership`), the closet sort comparator and
  every colour chip, and it built ~54 `new RegExp` per call, tens of
  thousands of times per Home render. Exact same answers (`test:colors`
  asserts the cached path against the first resolution across every branch).

### Measured, decided, not changed — the next levers, in order
- **Style Me's tap itself.** The request has no `system` field (the
  comment claiming the browser-direct header forbids one is stale — the
  builder chat and Evaluate both send `system` with `cache_control`); one
  cache breakpoint, on the preamble; the ~12k-token inventory sits at the
  END of the uncached block, after recent-combos, the shuffled briefs and
  the `Seed:` line; the sheets follow it. A cross-tap cache would need the
  order `tools → preamble → inventory → sheets → volatile tail` AND a
  stable sample order — and `closet-sampler.js` reshuffles per tap on
  purpose (`hashString(userId + Date.now())`, "total determinism would
  freeze the inventory order between taps"), with the rotation memory
  changing membership after every tap. It would pay only on an identical
  second tap inside five minutes, at the cost of the variety she asked
  for. Left until her `stylist_outfit:timing` rows say where the seconds
  go; `usage.output_tokens` and `firstTokenMs` decide between a shorter
  output contract and the cache.
- **The `wardrobe_items` load** is `select=*` over both closets (689 kB of
  JSON before gzip). Thinning it is the biggest remaining byte win on
  cold open, but `mergeItems` + `saveLocalItems` would cache partial rows
  and `sb.upsert` round-trips state, so a thinned row could blank real
  columns on her next edit. Needs a PATCH-only write path first.
- Home's per-mount wear refresh (3 GETs per return to Home, now 2) is the
  documented way a just-logged outfit appears; a TTL needs invalidation at
  every write site. Not touched.

### Downstream
- **Efficiency:** one fewer Anthropic call (and up to four web searches)
  per cold open; `outfit_logs` GETs halved on five of eight surfaces; one
  fewer POST per open; 33 kB less gzip on the boot chunk. Tokens on the
  Style Me path: unchanged (the cached preamble is byte-stable).
- **Effectiveness:** the stylist reads the Arizona pieces on every trip
  day — they can now get their lines. The trend brief still refreshes
  itself when stale, just not at the moment she is waiting for the grid.
- **Speed:** the boot path no longer carries a 30–60 s research call or
  118 kB of SDK; Home's colour stories stop recompiling regexes per item;
  the planner, Insights and Style Profile fetch one log request, not two.
- **Education:** nothing learned is lost — `style_notes_seen` now reads
  correctly, so seeds are offered once and a deleted seed stays deleted.

## [Unreleased] — Style Me could hang forever, every passing generation threw, and each tap re-pulled the closet's photos (#238) — 2026-09-11

### Why
Owner: *"It is not styling and VERY very very slow."* Read off the live
rows and the edge logs, not guessed. A look landed at 03:15 UTC; she then
ran the stylist-line writer (335 rows, ~03:30); every Style Me tap after
it (~03:45, three or four) produced nothing — no look in the rotation
state, and **zero rows in `ai_errors`**. Two things behind that, one of
them older than tonight:

1. **Nothing on the Style Me path had a timeout.** `anthropicFetch` got no
   signal, `invokeToolStream` read the SSE body until the server closed it,
   and iOS stalls or kills an in-flight fetch when the app backgrounds. A
   stalled stream never rejected, `generationBusyRef` stayed true, every
   later tap was a silent no-op, and the button sat on "Styling…" until a
   full reload. That is "not styling", and it leaves no row by design.
2. **Every generation that PASSED validation has thrown since #231.** The
   validator's finishing helper shipped as `const finish = (p) => { …;
   return finish(completed || p, idMap, occasion); }` — calling itself
   where `resolveIds` was meant — so a clean or salvaged pass died in a
   stack overflow after its look had streamed. App swallowed it whenever a
   look had already streamed (never replace a shown look with an error
   wall), so the streamed look survived but the final set, `allLooks`, and
   the recent-combos memory never landed; when the streaming gate held the
   look back and the final pass then passed, she saw the raw "Maximum call
   stack size exceeded". Not an HTTP or schema path, so nothing logged it,
   and no test called `generateValidatedLooks` end to end. Found by the new
   watchdog suite on its first run.

"Very slow" is the tap itself on the uncapped closet (#227). The sampler
keeps ~200 (Work + Hot) to ~336 (Dinner, Casual) of her 460 NYC pieces, and
`generateContactSheets` loaded every one of those photos full size, on the
phone, on every tap: 120 at a time behind a 9 s timeout that started at
QUEUE time (a phone's six connections per host means most of a batch timed
out before its request began — placeholder cells and ~9 s burned per
sheet); a module cache holding up to 600 decoded full-size images (headless
Chromium: +0.55–0.66 GB of renderer memory after one cold 200–336-item run,
and at 336 items even the warm path re-decoded every PNG, 5.6 s at 4× CPU
throttle); and a cache that started empty on every reload of the PWA. The
full photos average 262 kB (p90 569 kB, max 2.2 MB): a cold tap pulled
52–88 MB to produce 240–400 kB of sheets. The edge logs show the same photo
URLs fetched 5–9× within one hour. Measured on the live closet, the PROMPT
is moderate — ~15k input tokens for Work + Hot (2 sheets), ~19k for Dinner
(3 sheets); the stylist-line sweep added ~1.6–3k of that. The minutes were
in the photos and the retries, not the words.

### Fixed
- **`utils/styling-validator.js` — the recursion.** `ship()` resolves ids
  through `resolveIds` (what `finish` always meant) and names the exit for
  the timing row. A sweep for the same shape (an arrow-function const that
  calls its own name inside its body) found no other instance in `src/`.
- **`lib/ai/toolUse.js` — stream watchdog.** `invokeToolStream` runs under
  an idle clock (`IDLE_MS` 45 s with no bytes; the API pings every few
  seconds while it works) and a total clock (`TOTAL_MS` 180 s), measured on
  the wire via a new `onChunk` hook in `lib/ai/sse.js`. A stall never
  throws: it returns `{ toolBlock: null, stalled: "idle"|"total" }` so the
  validator's existing "no tool block → next attempt" branch runs, and the
  next attempt is non-streaming on the fallback model. A caller abort and a
  real HTTP error propagate exactly as before; `anthropicFetch`'s backoff
  is abort-aware so a watchdog abort is thrown once, not slept on and
  re-sent. Non-streaming calls (`invokeTool`, `invokeToolRaw`) share
  `fetchToolJson`, one `TOTAL_MS` clock across both the POST and
  `res.json()`; a stall throws a 408 (transient to every caller). Every
  variant now returns `usage` (input / cache read / cache creation /
  output tokens) and `timing` (first token, total).
- **`utils/styling-validator.js` — retries think less.** Sonnet 5 retries
  run adaptively at default `high` effort, which is why the retry used to be
  the slow half of a slow tap. Adaptive is its only on-mode, so the lever
  is `output_config.effort: "medium"` — enough to act on a failure list
  without the long pause. Attempt 0 on Opus 4.8 sends no `thinking` on
  purpose (omitting it there means none): that is the call she is waiting
  on. `onProgress({ step, detail })` reports "stylist" → "first-token" →
  "validating" (→ "retry" / "stalled").
- **One `stylist_outfit:timing` row per tap** — occasion, weather, sampled
  count, sheets and `sheetMs`, per-attempt `{ model, streamed,
  firstTokenMs, totalMs, usage, stopReason, outcome }`, total ms, outcome
  (`ok`, `salvage:*`, `validation_failed`, `stalled`, `http`…). Counts and
  milliseconds only, never a prompt or a look. Until today the app recorded
  no usage or timing anywhere; "slow" could not be split into sheets /
  first token / model / validation, and a tap that never finished left no
  row at all.
- **`utils/thumbnail-cache.js` (new) + `utils/contact-sheet.js`.** One
  90 px thumbnail per photo, decoded once, held small, persisted. Source is
  the 256 px grid thumb the bucket already holds for 535 of 541 pieces
  (`thumbs/<id>`, avg 54 kB), fetched first; the full photo only on error.
  Downscaled to fit 90×90, JPEG-encoded, released — nothing larger than
  90 px is retained (bounded memory Map: ≤ ~19 MB worst case, was
  +0.55–0.66 GB). Persisted in IndexedDB (`atelier-thumbs`, keyed by the
  thumb URL, which already changes with the photo) so the first tap after a
  reload draws every sheet with zero network. Loads run through a 6-wide
  pool with a per-image timeout that starts when THAT request starts; a
  timed-out slot is released but the load lands in the cache for the next
  roll. Everything degrades (no IndexedDB, quota, corrupt record, CORS):
  memory-only → re-fetch → full photo → placeholder cell, never a failed
  tap. `Thumb.jsx` and `recutDrip.js` invalidate the record when a photo is
  replaced. Sheet geometry, token math, and the label band are unchanged.
- **`App.jsx` — the waiting screen.** The spinner says what the generation
  is doing ("Laying out 198 pieces for the stylist…", "Asking the
  stylist…", "The stylist is composing…", "One more pass…", "The
  connection stalled — trying again…") with elapsed seconds from 8 s on. A
  tap that lands while a generation is still running no longer wipes the
  screen and drops the spinner. Thumbnails pre-warm in the background a few
  seconds after the grid settles, active closet first, three at a time,
  then orphaned records are pruned.

### Downstream
- **Efficiency:** bytes per tap 52–88 MB cold → ≤ ~11–18 MB the first time
  a device sees a closet (thumbs, usually already in the HTTP cache from the
  grid) → 0 once warm; IndexedDB ~2.2 MB for the whole wardrobe. Tokens:
  unchanged — the model sees the same 90 px cells, and the cached preamble
  is byte-stable (the new body keys ride only the retry request, whose
  model switch already forfeited the cache). Retries spend fewer thinking
  tokens at `medium`. The timing row is ~1 kB per tap.
- **Effectiveness:** the final validated set, `allLooks`, and the
  recent-combos memory land again for the first time since #231 — every
  surface that reads `allLooks` was starved. A stalled Opus call now falls
  to Sonnet instead of freezing the button. Sheets no longer ship
  placeholder cells for pieces whose request never started.
- **Speed:** the 9 s-per-sheet stall and 200–336 full-size decodes per tap
  are gone; a stalled tap resolves in ≤ 45 s idle / 180 s total instead of
  never; the Sonnet pass is shorter. What the phone actually spends is now
  in `ai_errors` — read it before touching anything else (HANDOFF has the
  query).
- **Education:** `allLooks` feeds the recent-combos block; with the
  recursion gone Style Me stops re-proposing tonight's recipes. The timing
  rows teach US: first-token vs sheet vs validation, per model, per closet
  size.

### Notes
- No migration. `ai_errors` already accepts arbitrary kinds; the new ones
  are `stylist_outfit:timing` and `stylist_outfit:stalled`.
- `pruneThumbnails` runs after the warm pass; the six pieces without a
  server thumb fall back to the full photo once and are then cached at 90 px
  like everything else.
- Found, not fixed — her data: 42 stylist lines carry a sentence of her
  notes twice (`carryGuidance` appended a "for vacation, dinner" clause the
  line already stated in other words). Harmless, a few tokens each; the
  writer's clause matcher is the lever if it ever matters.

## [Unreleased] — Every deploy was stranding her open app, and Style Me is where it showed (#236) — 2026-09-10

### Why
Owner, minutes after #235 deployed: *"Now it completely errors out."* The
deploy, not the code: deploys are atomic, so the new one stops serving the
previous build's hashed chunks. The app is a PWA she keeps open on her
phone; Style Me is the code-split surface that dynamic-imports its chunk on
tap; the first tap after a deploy fetched a file that no longer existed —
and the service worker's asset handler cached that 404/HTML response under
the chunk URL, so every subsequent tap failed from cache until a full
reload. Three merges in one day made the window easy to hit.

### Fixed
- **`public/sw.js`:** each build precaches its own js/css chunks at install
  (stamped in as `__ASSET_LIST__`; ort/wasm ML runtimes excluded — 24 MB,
  only local bg removal). Activate keeps the newest TWO build caches via an
  install-time registry and deletes everything else (pre-registry caches,
  poisoned entries included). Asset lookup searches every cache, so a page
  open across a deploy serves its own chunks from the retained previous
  cache and keeps working through the deploy. Both fetch handlers cache
  only `res.ok` responses — a failure can never be stored again.
- **`src/main.jsx`:** `vite:preloadError` → one `location.reload()` (with a
  2-minute guard against loops) — the floor for what precache can't cover:
  two deploys while a page stays open, install races, and clients still on
  the pre-fix worker.
- **`scripts/stamp-sw.mjs`:** injects the chunk list alongside the build id,
  validates both placeholders before and after the rewrite, and fails the
  build on an empty precache list.

### Downstream
- **Efficiency:** ~0.4 MB (wire) precache per deploy, in the background at
  SW install; Cache Storage bounded to two builds plus a tiny registry.
- **Effectiveness/Speed:** a deploy no longer costs her an errored tap or a
  manual reload; the poisoned-cache failure mode is structurally gone.
- **Education:** unchanged.

### Notes
- Clients still on the pre-fix worker need one full close-and-reopen; from
  the next deploy on, neither mechanism needs her.
- No migration. The trend-brief backdate (deferred from #235) was run
  directly with the correct `::jsonb` cast; the broken scheduled version
  was deleted.

## [Unreleased] — Style Me was slow because every log fetch shipped 2.2 MB of dead collages (#235) — 2026-09-10

### Why
Owner: *"It's taking a really really long time to load in style me now."*
Verified live: #232 put `fetchOutfitLogs()` on the Style Me tap
(`learnedForStyleMe`), the fetch was `select=*`, and `outfit_logs` is 2.2 MB —
2.1 MB of it is 21 legacy rows whose `collage_url` still holds a full base64
collage that nothing renders (SavedLookCard rebuilds collages from
`garment_ids` + `layout_data`; the only `collage_url` readers want the small
`{mood, styling}` JSON of newer saves). Ten call sites fetch the table, so the
phone paid 2.2 MB at app load and again on the tap, serially, before the
model call began.

### Fixed
- **`fetchOutfitLogs` is slim + sidecar.** One request for every column
  except `collage_url` (~48 kB), one for `id→collage_url` pairs where the
  value is not a `data:` URL (~23 kB), merged by `mergeOutfitLogMeta` (pure,
  tested). Legacy base64 rows read `collage_url: null` — exactly what their
  readers effectively saw. If the slim select ever hits schema drift it
  falls back to the old full fetch: slow beats broken. Every caller — App
  load, Favorites, Planner, Insights, Style Profile, History, Looks — is
  cured at once.
- **The Style Me tap fetches no logs at all.** `learnedForStyleMe` takes the
  rows App already holds (`extras.outfitLogs`) and fetches only when a
  caller has none.
- **The trend brief parser was mangling every brief.** A web-search reply
  arrives as text blocks split around citations; joining them with `\n` and
  keeping only bullet-initial lines cut every bullet at its first fragment —
  the stored brief read "• Layer" and "• Go deeper this year:" as complete
  guidance on every AI surface. Blocks now join with nothing;
  `parseTrendReply` rejoins continuation lines to their bullet. The stored
  brief was marked stale so the next app open regenerates it properly.

### Downstream
- **Efficiency:** 2.2 MB × 2 per session → ~71 kB × 1; cold start sheds
  2.1 MB too. No prompt or bundle change.
- **Effectiveness:** the trend guidance every surface reads is whole
  sentences again.
- **Speed:** the tap's serial pre-model network work is gone.
- **Education:** unchanged — same signals, same blocks, now readable.

### Her call, surfaced
The 21 base64 rows (2.1 MB) are unreachable dead weight server-side.
Nulling that column in those rows would shrink storage and backups; it
touches her rows, so it waits for her word.

### Tests
- `test:selfheal` +14: the merge (null sidecar degrades to null collages,
  never an empty table; inputs unmutated; the slim column list excludes the
  heavy column and carries what SavedLookCard / wear stats / builtLookLines
  read).
- `test:standard` +4 assertions: citation-split fragments rejoin to their
  bullet, never become bullets, never vanish.

## [Unreleased] — The stylist line is written for every piece, not left to a fallback (#234) — 2026-09-10

### Why
Owner, on #233: *"if notes aren't long, but the stylist line doesn't exist,
why would you not update the stylist line anyway? Isn't that what the code
reads? I need you to be more resourceful and innovative and smarter across
the board. That should be common sense at this point."*

#233 found every long-notes row already had a stylist line and stopped
there, because short notes reach the readers through a fallback. But the
stylist line is the field the app designed to be "what the AI reads"
(migration 0018), and it was empty on 356 of 541 pieces. A designed field
being done by a fallback is the gap, not a non-issue — now point 7 of
CLAUDE.md's "How to think about every change".

### Added
- **`features/profile/stylistLines.js` — the line writer.** One `MODEL_STANDARD`
  call per piece (photo + her fields), tool-use + Zod (`StylistLineTool`).
  Three sources and nothing else: her fields (name, category, colour,
  material, pattern, knit weight with its evidence, knit fit, sleeve, season,
  formality, brand), her notes verbatim, and the photo plus the vision read
  the app already made. The prompt forbids stating any occasion, fabric, fit,
  or season neither her notes nor the photo shows, and says her notes win.
- **`carryGuidance` / `finishStylistLine`** — the enforceable half of "never
  invent, never drop": every occasion clause in her notes ("NOT GOOD FOR
  WORK", "good for cold weather", "for casual or vacation") is carried into
  the line word for word if the model's line dropped it; when the 200-char
  cap has to give, the line gives, never her clause. `needsStylistLine` is
  false the moment any line exists, so a line she wrote is never overwritten.
- Lines are written in the vocabulary the readers key on (`LINE_VOCABULARY`:
  sleeve words, knit weight words, light/heavy cloth words, form words), so a
  line feeds the classifiers as well as the prompt.
- **Style Profile → AI Readiness → "Write stylist lines for N pieces."**
  Three workers, resumable (only pieces with no line), progress and a retry
  message; the module is imported on tap so the stylist/zod bundle stays off
  the profile chunk. `sb.saveStylistLine(id, line)` persists per piece; App
  patches the row in state via `onLineWritten`.
- AI Readiness flags **`stylist_line_missing`** (enhancer) so the count is
  visible and the button clears it.

### Changed
- **`classifierNotes` reads the line PLUS her short notes** when both exist —
  a keyword she typed keeps firing after a written line lands beside it.
  Prompts (`promptNotes`) still read the line alone, for tokens. Long copy
  stays excluded.
- **`formatInventory` drops the `seen:` vision segment when the piece has a
  stylist line** — the line was written from that read, so saying it twice
  on the uncached body is pure cost.

### Downstream
- **Efficiency:** the line replaces the notes AND the `seen:` segment on the
  inventory line; with a 140-char target the closet-wide sweep is roughly
  token-neutral per Style Me tap rather than +8k tokens. The sweep itself is
  one `MODEL_STANDARD` call per piece, once.
- **Effectiveness:** every piece is read through one curated line in the
  app's own vocabulary; sleeve and knit weight words the vision pass saw
  now reach the keyword classifiers, not just the prompt.
- **Speed:** none at generation time.
- **Education:** the app's own write-up of each piece, grounded in her words
  and the photo, is now a field she can read and correct in Edit.

### Tests
- `test:lines` (new, 10): needsStylistLine; guidance clauses on her live
  notes; carryGuidance never trims her clause; the cap at a word boundary;
  finishStylistLine on quotes/period/empty; the prompt carries her facts,
  the derived knit weight with evidence, the vision read, the three-source
  clause, the vocabulary, and the negation legend; schema + tool agree;
  readers see the line and her notes; the audit flag; the inventory line
  stays token-neutral.
- `test:audit` fixtures carry a stylist line (the new definition of
  fully-tagged) and blank it where the fallback is under test.

## [Unreleased] — How to think about every change, and the knit weight her notes already stated (#233) — 2026-09-10

### Why
Owner, standing instruction: *"Consider any downstream implications in the
code — efficiency, effectiveness, speed, and overall education of Atelier, on
every turn. Remember this and save it … Atelier should learn from all
discussions, saves, outfits, items, and conversations, but hard rules should
not be set … be an exceptional stylist AI, not only in the app but in
everything the app does, how you code it … If the AI notes are missing, take
it upon yourself during a full audit or sweep to summarize my existing notes
and move them to the AI notes … Do not guess or make things up, use what I
have already given you. If knit weight is unclear, check my notes."*

The instruction is now the **"How to think about every change"** section of
`CLAUDE.md`, in her words plus the six-point checklist every future change
runs against. The example she gave was then checked against the live rows:

- "AI notes" is the `stylist_line` column. Every long-notes row already has
  one (185 lines, 0 missing) — nothing to backfill there.
- **Knit weight was the real gap.** 33 knits had no `knit_weight`; 11 of them
  state it in her own name / material / notes ("light knit cardigan", "summer
  weight", "heavy knitted pullover", "for winter", "cable knit"). Nothing in
  the app read those words as a weight: `isLightCardigan` had its own word
  list, the validator and the sampler compared the raw tag, the AI Readiness
  audit flagged the raw tag — and then sent her to the Edit screen, **which
  had no knit weight field** (only Bulk Add did). An audit flag she could not
  act on.
- Found on the way: the old `LIGHT_KNIT_RE` matched bare "light", so "Light
  tan pullover" and "Light blue cardigan" read as fine knits — a wool
  cardigan could enter a Hot pool on the strength of its colour.

### Added
- **`readKnitWeight(item)`** (item-helpers) — the ONE reader for knit
  weight: her tag wins; otherwise her own words decide, and only explicit
  weight / season / construction words count (light knit, lightweight, fine
  knit, summer, open knit, crochet, sheer, linen, silk → Fine/Summer; chunky,
  heavy, thick, cable knit, winter, cold weather → Chunky/Winter). Colour
  phrases ("light blue", "dark brown") are stripped first; a warm fibre
  (cashmere, wool) is not a weight; the `season_weight` tag is never used on
  its own (Knits imported as Heavy by default; one row says Heavy in the
  notes and Light in the tag). Conflicting words resolve to unknown with the
  evidence quoted. When her words say nothing, the photo read
  (`vision_data.fabric`, e.g. "chunky cable knit") is the last resort — the
  same fallback #232 gave `getSleeveType`. Returns `{ weight, source,
  evidence }` so a surface can show her the phrase it read and where.
- **Edit screen: Knit weight + Knit fit** for any Knits row. When the tag is
  empty the hint says what the app read from her notes and quotes it
  ("Read from your notes as Fine/Summer ('light knit')"), or that the notes
  point both ways, or that nothing says the weight.
- `KNIT_WEIGHTS` constant — Bulk Add and Edit share the vocabulary.

### Changed
- `isLightCardigan`, `filterByWeather`, the sampler's Hot/Warm pool gate,
  `checkWeatherCompliance`, the closet sort order, and the AI Readiness
  audit all read `readKnitWeight`. The audit's `knit_weight_missing` now
  fires only when neither the tag nor her words say the weight, and the
  label says so.
- **Live data (her rows, from her words, listed for her veto):** nine knits
  tagged from their own notes — Fine/Summer: Audri Crochet Cardigan
  ("crochet"), Meet the Parents Cardigan ("light knit"), Adrianna Open Knit
  Sweater ("open knit … summer weight"), Open Knit Cardigan ("open knit");
  Chunky/Winter: Eden set ("Heavy"), both Cable Knit Cropped Pullovers
  ("cable knit"), Folded Sleeve Sweater burgundy ("heavy"), Folded Sleeve
  Sweater tan ("for winter"). The other 24 say nothing about weight and were
  left alone; "Francis Cropped Pullover" reads both ways and stays hers.

### Downstream (the four questions, answered)
- **Efficiency:** no prompt change, the cached preamble is byte-identical; no
  new API call; item-helpers was already in the main chunk, so the Edit
  screen's import adds nothing to the bundle.
- **Effectiveness:** four more cardigans can now reach a Hot Work look as
  the office layer, on every surface that gates by heat, because the three
  gates and the audit read one predicate.
- **Speed:** none — pure functions on fields already loaded.
- **Education:** the app now reads a weight she wrote once, everywhere, and
  tells her what it read so she can confirm it in one tap.

### Tests
- `test:audit` → 14: the reader on her live rows (tag wins; words decide;
  colours, fibres, and season tags are not weights; conflicts say so),
  `isLightCardigan` agreeing with the audit, and the audit resolving on
  notes that state the weight.
## [Unreleased] — The whole-app sweep: photos read sleeves, a researched trend brief, swaps you can tap, and every save teaches (#232) — 2026-09-10

### Why
Owner, re-sending the evaluator report: *"Still think big picture. Assess
and address downstream impact. Focus on the full app, not just this fix. Be
very creative and smart about my goals and achieving them on this, and all,
fixes from today."* Her goals, in her words across the day: smart and chic
given current trends and her preferences; spoken to as herself; no hard
rules, only preferences; learn from every discussion, save, outfit, item, and
Claude conversation; be challenged.

The sweep checked the live rows before anything else. **No item in her
closet has a Visual AI read** (`vision_data` is null on all 541 rows), and
**27 tops carry no sleeve word at all** — the exact field her office dress
code turns on. The trend "knowledge" every prompt carried was whatever month
it was written. Nothing distinguished a look she assembled by hand from one
Style Me generated. And #230's completion would have put a cardigan over any
untagged blouse in cool weather.

### Added
- **Sleeves from photos.** `getSleeveType` now falls back to
  `vision_data.sleeve` — Visual AI already records it, nothing had ever read
  it. Style Profile → AI Readiness counts the tops it can't read a sleeve
  from and links to Visual AI ("Read sleeves & fabrics from photos"). One
  run over her tops makes the office preference work across the closet
  without typing a word.
- **What Reads Current — a researched seasonal trend brief**
  (`features/stylist/trendBrief.js`). One web-search call per season (or ~5
  weeks), the same server tool Brand Atlas uses; written to her in her
  register; cached cross-device (`user_settings.trend_brief`); refreshes
  itself on app load when stale; a card in Style Profile with a refresh
  button. Read by the chat, the evaluator, trip days, and Style Me
  (🧵 block) as taste guidance — her closet and preferences always win.
  Line 9 of the standard now points at it instead of a hard-coded list.
- **Looks she built herself** — `outfit_logs.source` (migration 0036,
  **applied live**): `'builder'` from the builder, `'style_me'` from Style
  Me saves, carried on re-wear. `learning.js` composes LOOKS SHE BUILT
  HERSELF for every advisory surface and Style Me; the fingerprint tags
  those rows `[built by you]` and weights them most.
- **Her saved inspiration reaches the chat and the evaluator**, filtered to
  the occasion and weather she is dressing for (`inspirationBrief`). Style
  Me had read it since August; the advisory surfaces never had.
- **Tap-to-apply swaps.** Each evaluator swap has an Apply button: the OUT
  piece is matched on the canvas, the IN piece in her closet, the slot is
  swapped — and the applied swap is recorded as a look edit, so it becomes a
  lesson.
- **Editing a saved look teaches.** Saving over a look she opened from Saved
  diffs the pieces and records swap / remove / add look edits — the same
  signal as the Style Me editor, which was the only place that learned.
- **New standing-preference seeds reach a stored list** without resurrecting
  ones she deleted (`style_notes_seen`). This is the channel by which what
  she tells Claude in a session becomes something the app holds.
- **The fingerprint regenerates itself once** when the stored read is still
  written about her rather than to her.

### Changed
- `completeOfficeCoverage` adds a layer only over a top KNOWN to be short or
  sleeveless; an untagged blouse is left alone (the soft finding still
  steers a retry, the chat says "check the sleeve").
- The shopping palette line is a preference: the old text banned "yellow and
  other warm/muted tones" outright.
- The chat input reads "Ask for a verdict, a swap, or the braver version…".
- `standingAndLessons` → `learnedForStyleMe` (standing, lessons, trend
  brief, built looks); the old name stays as a thin alias.

### Tests
- `test:standard` → 39: completion skips unknown sleeves; vision fills the
  sleeve and her words win; seeds merge without resurrecting deletions;
  built looks read from `source`; inspiration filters to the brief and
  reaches both surfaces; the trend brief parses, goes stale by season or
  age, and composes into Style Me; the shopping palette is a preference.
  `test:props` covers the new `onNavigate` prop.

## [Unreleased] — The office layer is ADDED, never demanded: the downstream sweep of #230 (#231) — 2026-09-10

### Why
Owner, after #230: *"Are you thinking big picture too? Stale code, downward
impact, etc.?"* The audit found five things #230 left behind, one of them a
real regression:

1. **Making HC_SHOULDER soft meant a bare-shouldered Work look now SHIPPED in
   cool weather**, where before it was retried. A soft failure only reaches
   the model when a hard failure forces a retry, so on its own the preference
   changed nothing at generation time — the same "the app doesn't know my
   work dress" in October instead of July. And the streaming gate still
   called the check directly and treated any finding as blocking, so in heat
   it was holding back every Work look whose top wasn't tagged long-sleeve —
   a hard rule in disguise.
2. The WARM weather block still said *"when in doubt, skip the layer."*
3. The Work brief still said *"blazer or structured layer on at least 2 of 3
   looks"* — a quantity from before the dress code was stated.
4. The trip-day prompt said *"add a layer/outerwear if appropriate for the
   weather"* — the weather-first framing the whole PR was removing.
5. Nothing told her which tops the app cannot read a sleeve length from, and
   her rule turns entirely on that field.

### Added
- **`completeOfficeCoverage` (styling-validator.js) — the preference honored
  by completion, not refusal.** When a Work / Work Dinner look has a
  short-sleeve, tank, or sleeveless top and no layer, the generator ADDS the
  best eligible Knits / Outerwear piece from the pool — a blazer first (the
  office default), then a cardigan, then a jacket — that survives the
  weather, occasion, and exclusion checks for that look, isn't used elsewhere
  in the response, and clears the finding. Runs on every look that ships:
  each streamed look *before* she sees it, the final pass, and every salvage
  return. A long-sleeve look is untouched; a pool with no viable layer ships
  the look as-is (soft). Logged as `stylist_outfit:office_layer`.
- **AI Readiness** flags the two fields the dress code turns on: a Top with
  no sleeve signal (`sleeve_unknown`) and a cardigan with no knit weight
  (`knit_weight_missing`). Enhancers, not critical.

### Changed
- The streaming gate no longer calls the shoulder check (soft failures never
  gate); it completes the look instead.
- WARM weather block carries the office exception; the Work brief says *"a
  blazer or structured layer is the office default; a long sleeve alone is
  the one look that doesn't need it"*; the trip-day prompt defers the layer
  to the occasion brief first, weather second; the stale `required.layer`
  comment in styling.js describes what reads it now.
- `filterByWeather` keeps a **light long sleeve** (silk, linen, chiffon,
  gauze, sheer, voile) in Hot — the office top that needs no layer at 90°.
  Cotton and ponte long sleeves still go. Affects trip days and the packer;
  Style Me's sampler never used this gate.

### Tests
- `test:standard` → 32: completion adds a blazer in Cool and a linen blazer
  or fine cardigan in Hot (never the chunky knit, never the wool blazer);
  leaves a long sleeve alone; returns null for Casual, for a pool with no
  viable layer, and when every layer is spoken for by another look; a light
  long sleeve survives Hot.
- `test:audit` covers the two new enhancer issues.

### Found, not fixed (pre-existing)
- `scripts/trip-packer.test.mjs` "dinner day gets an evening bag" fails
  intermittently (1 in ~8 runs, on `main` too): the packer's `pick()` adds
  `Math.random() * 0.6` to scores, and the capsule-ceiling margin can push the
  Evening Clutch below a reused crossbody on a Dinner day, so the jitter
  decides. A packer wobble, not a test problem — flagged in HANDOFF with the
  proposed fix; it touches packing behaviour she has tuned by hand, so it is
  her call.

## [Unreleased] — Her office is business professional, in every weather (#230) — 2026-09-10

### Why
Owner, on a Work + Hot/Warm chat where she had to type "I need to cover my
shoulders at work" before the stylist mentioned it: *"Do I need to add a hard
rule that my shoulders need to be covered at work? My office is business
professional. Long sleeves, or if short sleeves or tank, I need a knit or
blazer. This should be obvious for my work selection. Why is it not obvious?
… avoid as much as possible setting hard rules. I am annoyed … we've worked
on this app for almost a year and it still doesn't know my appropriate work
dress."*

**No hard rule was needed. The app knew her dress code and then told the
stylist to forget it every summer.** Three places said so, all written in
August 2026 to stop unsatisfiable Work + Hot validations from walling:
- `weatherAdjustedSlots` rewrote the Work brief in Hot/Warm to *"Layers are
  OPTIONAL in this heat"* and demoted the layer.
- `HC_SHOULDER` — prompt and validator — stood down entirely in Hot/Warm, and
  in every other weather accepted a **short sleeve** alone.
- The HOT weather block said *"if no such piece exists, skip the layer
  entirely"*, and the Hot weather gates dropped **every knit**, so a fine
  cardigan — the one layer that works at 90° — could never reach Style Me.
The occasion said one thing and the weather overrode it. The stylist chat
read the same brief, so it waited to be asked.

### Changed
- **The Work and Work Dinner briefs now state her dress code, weather-
  independent**: *"HOW SHE DRESSES FOR THE OFFICE, in every weather: a
  long-sleeve top or a long-sleeved dress stands on its own; a short-sleeve
  top, a tank, or anything sleeveless takes a knit or a blazer over it — worn
  open, always — and in heat that means the lightest layer she owns (a fine
  cardigan, an unlined or linen blazer), never no layer."* Heat now changes
  **which** layer, never **whether**: `weatherAdjustedSlots` keeps the layer
  and appends `HEAT_LAYER_NOTE` instead of demoting it.
- **HC_SHOULDER, in the preamble and the validator, runs in every weather,
  and only a long sleeve (`[L]`/`[3Q]`) stands alone**; short sleeves and
  sleeveless take a Knits or Outerwear layer. **It is SOFT** — by her
  instruction it steers the corrective prompt and never walls a generation.
  The tank-layering nudge now catches sleeveless tops filed outside `Tanks`.
- **A fine cardigan survives Hot** on all three sides of the pipeline —
  `filterByWeather`, the sampler's pool gate, `checkWeatherCompliance` — via
  one predicate, `isLightCardigan` (her `knit_weight` tag wins; otherwise the
  piece must say it is light and not read heavy). Pullovers and chunky knits
  still go. The HOT weather block carries the same exception for the office.
- The standard's office line, the seeded standing preference, and the chat's
  HOW TO WORK all say it in her words — and the chat is told to raise a
  LOOK FACTS finding **in its first reply, unprompted**, before answering
  what she asked. LOOK FACTS already carried the finding; the stylist had
  been told "layers are optional" in the same message.
- The trip-day generator now receives the occasion brief for the day (it used
  to send the bare word "Work").

### Tests
- `npm run test:standard` → 30: Work + Hot with a tee or a tank alone runs
  against how she dresses for the office; a long sleeve alone or a cardigan
  over it does not; a fine cardigan passes every Hot gate and reaches the
  Hot Work pool while a chunky one does not; the bare-tank finding is soft;
  the preamble, weather block, standard, chat, and seed all carry it.
- `npm run test:matrix` gains a **soft-nudge section**: the office preference
  must FIRE in Cool, Warm, and Hot, and must never be hard. The old negative
  check that demanded a hard rejection is retired; the "HC_SHOULDER must be
  relaxed" positives are relabelled — a layerless Work look is still
  accepted (soft), it is just no longer *correct*.

## [Unreleased] — Preferences, not rules; swaps, not tips; "you", not "her"; and the app learns from every chat (#229) — 2026-09-10

### Why
Owner, same day as #228, with an Evaluate-look screenshot (from the build
before #228 deployed — the old prompt chips prove it — but every point stands
against #228 too): *"This is also not good feedback. It's not telling me what
to swap or how to fix the outfit. The evaluator should be very chic and
stylish given current trends and my general preferences. It's also speaking
to me as if it isn't me, which I do not like. I do not want hard rules in this
app but please ensure it always assumes the blazer is OPEN. I would never
button a blazer … The app should learn from all discussions within the app,
all saves, all outfits, all items in my closet, and all conversations in
Claude, but hard rules should not be set — only preferences. I want to be
challenged. I want thoughtful advice."*

Four root causes, each of which had a code shape:
1. **The evaluator never saw her closet** — only the canvas — so it literally
   could not name a swap. It advised in the abstract ("a different layer
   order") because that was all it could do.
2. **Every prompt wrote about her in the third person** ("her long torso",
   "plays her Black + Brown pairing"), and the outputs followed.
3. **#228 called her preferences "HER HARD RULES"** and told the evaluator to
   cap the score on a "violation". She had already told the app, in
   different words, that she wants preferences it weighs, not rules it
   enforces — and the blazer-open preference was encoded nowhere.
4. **The chat and the evaluator read three of her signals; Style Me read
   nine.** Nothing she said in a chat was kept or learned from; standing
   preferences she had stated in sessions lived only in rule prose.

### Added
- **`src/features/stylist/learning.js` — everything the app has learned about
  her, composed the same way for every surface.** Standing preferences ("How
  I wear things", cross-device in `user_settings.style_notes`, seeded from
  what she has told the app — the open blazer first), **chat lessons**
  (`user_settings.chat_lessons`), fingerprint, About Me, colour pairs with
  the *why* of the in-fashion ones, loved and disliked looks, her editor
  swaps, what she returns to per occasion, and a date/season line. The chat,
  the evaluator, and the trip-day generator read all of it; Style Me gains
  the two it lacked (standing preferences + chat lessons) in a new
  🧭 HOW SHE WEARS THINGS block.
- **The app learns from every chat.** After each builder-chat turn, a fast
  model distils any preference she expressed ("I would never button a
  blazer") into a one-line lesson written to her, merged without duplicates,
  capped, and read by every AI surface from the next turn on. The fingerprint
  reads them too (her words outrank inference). The transcript itself is kept
  in a new **`stylist_chats`** table (migration 0035, **applied live
  2026-09-10**, owner-pinned RLS like 0030) so "review my chat" is answerable
  next time.
- **Style Profile → "How I Wear Things" and "Learned From Our Chats"**: both
  lists editable (add / ✕), both synced across devices, both labelled as
  preferences every stylist surface reads.
- **Evaluate look returns `swaps`**: up to three `{out, in, why}` — a piece on
  the canvas, the exact closet piece that replaces it, what it fixes and what
  it costs. Rendered as SWAP rows above the tips. The parser drops swaps on a
  truncated reply rather than showing half of one.

### Changed
- **Preferences, not rules.** `STYLIST_STANDARD`'s "HER HARD RULES — a look
  that breaks one is wrong" is now "HOW SHE WEARS THINGS — her standing
  preferences … weigh them, and when a look departs from one, say so and say
  whether the departure earns its place." LOOK FACTS report "runs against how
  she wears things", not "rule violations"; the occasion brief says "she
  keeps these out of Work", not "banned"; the evaluator weighs a departure
  heavily instead of capping the score. The validator's structural checks
  (a look needs shoes) are untouched — those are what makes a look a look,
  and she never sees them as rules.
- **The blazer is open. Always.** In the standard, in Style Me's cached
  preamble ("never write a gesture that closes a blazer"), as the first
  standing preference, and as a computed LOOK FACT whenever a blazer is on
  the canvas — with the belt placed on the trouser waist *under* it when one
  is staged.
- **Second person everywhere she reads.** `VOICE_RULES` in the chat and the
  evaluator; the Style Me rationale, trip-day rationale, recap reasons,
  shopping gap/completion copy, brand-discovery "why", the monthly profile,
  and the **fingerprint** (regenerated ones read "You anchor Work in one
  hue…" — the stored one stays third-person until her next refresh).
- **Challenge her.** `OPINION_RULES`: "if the look is safe, say it is safe and
  name the braver version from her closet"; every recommendation says what to
  SWAP and how to WEAR what stays. A ninth line of the standard, *Current*,
  asks for what reads like this season, not last year's safe version.
- **The evaluator sends the chat's cached system block** (persona, standard,
  everything learned, the whole closet) — so it can name swaps, and the two
  surfaces share one prompt cache.
- `stylist.js` reads `describeDateContext` and `standingAndLessons` from
  learning.js; `tripAdvisor.js` reads `personalGrounding`.

### Tests
- `npm run test:standard` grows to 27: the standard speaks in preferences and
  in the second person and never buttons a blazer; the open-blazer LOOK FACT
  (with and without a belt); swaps parse and drop cleanly when truncated;
  lesson merge/dedupe/cap; every learned block composes; look lines resolve
  against the wardrobe; Style Me carries the standing block; the source
  contract accepts the shared system block.

## [Unreleased] — The stylist chat had a persona and no standard (#228) — 2026-09-10

### Why
Owner, from her phone: *"It is not giving good recommendations. I'm pushing
back and it's saying I'm right. My whole app should be smart and chic stylish
using the items in My wardrobe. Think bigger picture. I do not trust it."*

The chat is not persisted anywhere, so the transcript itself could not be
reviewed; the prompts could, and they explain the behaviour. **Style Me** is
measured against a cached preamble carrying the whole method — one hero, ≤2
non-neutral colours, fitted × relaxed, two fabric weights, the one-statement
rule, no top under a dress, the formality bands, the occasion bans, the weather
rules. **The builder chat carried none of it**, and neither did Evaluate look.
Each had a persona ("senior editorial stylist, sharp eye"), an instruction to
"push back when the look wants it" with nothing to push back *from*, no
occasion brief (so sandals for Work were fine), no weather brief, no computed
read of the canvas, and — for the chat — `effort: "low"`, the shallowest read
the API offers, tuned for speed on 2026-08-20. A model with an opinion but no
standard folds the moment the client disagrees. That is the reported bug, and
it was the same bug on both advisory surfaces.

### Added
- **`src/features/stylist/standard.js` — the stylist standard, shared by every
  surface that gives her an opinion.** Three parts:
  - **The prose**: `STYLIST_PERSONA`, `STYLIST_STANDARD` (Style Me's method
    restated for a single look, plus HER HARD RULES), and `OPINION_RULES` —
    the anti-fold clause. Lead with the verdict and name the line of the
    standard; every recommendation names a specific piece from her closet and
    the trade-off; when she pushes back, re-check against the standard and
    the facts, hold the line when they still say the same thing, and change
    your mind only for a reason you can name. *"Never 'you're right' as a
    reflex — she has said outright that reflexive agreement makes her distrust
    everything else you say."*
  - **The briefs**: `occasionBrief()` / `weatherBrief()` hand the chat and the
    evaluator the SAME occasion note, bans, and weather block Style Me is held
    to (`formatWeather` is now exported for it; the two three-look phrasings
    are re-cut for one look). `weatherAdjustedSlots()` is Style Me's
    hot-weather layer relaxation lifted out of `generateOutfit` so all three
    surfaces apply one adjustment.
  - **`readLook()` — the app's own read of the canvas**, computed, not guessed:
    the validator's checks run on the pieces (occasion bans, weather, a top or
    belt on a dress, two statement pieces, a bare tank at Work, shoulder
    coverage, hosiery under trousers, split sets), the colour story and
    non-neutral count, shoes-vs-bag family, which of her colour pairings the
    look activates or is one piece away from, the formality spread and the
    occasion band, the fabrics and whether matte × sheen is in play, the
    statement pieces, sleeveless pieces and whether they're layered. A
    half-built canvas reads as *"still open"*, never as faults; two shoes
    staged side by side read as *"she is choosing between"*, never as a
    mistake; an untagged sleeve is a check-the-sleeve note, not an HC_SHOULDER
    violation. The model argues FROM this block, and a violation the app
    computed is not something it can be talked out of.
  - `describeItem()` — one item line carrying the signals Style Me's inventory
    carries (sleeve tag, knit weight, complete-set, season weight, the vision
    `seen:` read); `personalGrounding()` — the fingerprint / body & fit /
    colour-pair blocks, previously three hand-copies (chat, evaluator, trip
    day) already drifting in wording.
- **`npm run test:standard`** (in `npm test`): 21 assertions over the read, the
  briefs, both composers, and a **source contract** — every advisory surface
  must import the standard and use `readLook` / the briefs, and none may keep
  a private persona copy. A surface that carries the persona but drops the
  rubric fails here. That is the check that would have caught this class.

### Changed
- **Builder chat** (`builderChat.js`): the cached system block now carries the
  persona, THE STANDARD, HER HARD RULES, and HOW TO HOLD AN OPINION ahead of
  the (still uncapped) closet; every turn's `[CURRENT LOOK]` block carries the
  occasion brief + bans, the weather brief, and LOOK FACTS. Model
  `MODEL_STRONG` @ effort low → **`MODEL_TOP` with adaptive thinking at medium
  effort**, `max_tokens` 4000 → 8000 so the thinking can't starve the visible
  reply; one fallback to `MODEL_STRONG` if the top model itself errors (the
  same primary/fallback pair Style Me uses). The closet block is cached, so the
  per-turn cost stays a few cents. The empty-chat suggested prompts now ask for
  a verdict ("Is this working? Be honest.", "What's the weakest piece here?").
- **Evaluate look** (`evaluateLook.js`): scores against the standard with the
  same briefs and LOOK FACTS in context; a listed violation caps the score at
  6 unless a named fact overrides it, and the tip that fixes it comes first.
  `MODEL_TOP` with adaptive thinking, same fallback. The JSON contract and the
  weather-aside / Work-bag rules are unchanged.
- `stylist.js` reads `weatherAdjustedSlots` instead of its inline copy;
  `tripAdvisor.js` reads `personalGrounding` instead of its inline copy.
  Behaviour unchanged on both.

### Not done, deliberately
- The chat still is not persisted. Logging it to Supabase would let a report
  like this one be reviewed against the actual transcript, but a chat is hers
  and a table for it is her call — flagged in HANDOFF, not actioned.

## [Unreleased] — The other two surfaces that assemble outfits were capping her closet — 2026-09-07

### Why
Style Me is not the only place a look gets built, and the audit's question —
*"is it pulling my whole closet to assemble outfits?"* — has to be answered for
every surface that does. The sampler's caps were lifted long ago ("the user
wanted every eligible piece in play"). Two surfaces never got the memo.

### Fixed
- **The builder's stylist chat capped every category at 40**, which against her
  real closet hid **89 of her 462 pieces** — 53 tops, 28 bottoms, 8 athleisure —
  and always the same ones, because the cut is by array position and nothing
  sorts first. The cap is gone. The cost is bounded and cheap: this block is the
  **cached** system prefix, byte-identical across turns, so the whole closet is
  written once per session and read at cache rates after (~13.8k → ~17.2k
  tokens, measured on her closet).
- **The trip advisor's per-category caps were tuned for prompt size alone** and
  cut into her real trip: on Arizona, Athleisure fell to the 4-item fallback
  with **19 pieces in the closet — on a vacation** — Shoes 13 → 8, Dresses
  10 → 8. Now a uniform, generous 40 per category: a destination closet plus
  what she carries is about a hundred pieces, so that is "all of it" in practice
  while still bounding a pathological pool. Ordering is unchanged; only the cut
  is. The now-vestigial `CAT_CAP` table is deleted rather than left empty.
- `evaluateLook` was checked and needed nothing — it uses the pool only for
  auto colour pairs, never as an inventory.

### Added
- An assertion in `npm run test:coverage-pool` that the builder chat's reference
  carries every piece it is handed. It fails with the cap put back.

## [Unreleased] — 26 of her 29 coats and jackets were retry-bait in every hot pool — 2026-09-07

### Why
The audit (previous entry) consolidated the weather regexes; asserting the two
sides then AGREED turned up something the consolidation had not: the sampler's
pool gate and `checkWeatherCompliance` disagree about outerwear, and have all
along.

The gate skipped Outerwear on the grounds that "Outerwear has its own
conditional rules — leave those to the validator". Those rules are not
conditional. In Hot the validator rejects **any** outerwear that isn't
explicitly light; in Warm it rejects heavy outerwear and heavy coats. Measured
against her live closet: **26 of her 29 outerwear pieces sat in every Hot pool**,
each rejected 100% of the time it was picked, and 7 heavy coats did the same in
Warm.

That is the boots-in-summer bug (2026-08-05) in the bucket next door, and it
carries the same second-order harm the sampler's own comments call the
starvation lesson: a piece that can never be suggested never accrues a
suggestion count, so it stays eternally "fresh" and **leads** the outerwear
bucket's freshness ordering — pushing the three layers she can actually wear in
the heat down the inventory behind twenty-six she can't.

### Fixed
- The step-3a gate now mirrors `checkWeatherCompliance`'s two outerwear
  rejections exactly, using the same shared constants. Hot pools drop ~25
  pieces, Warm ~7. **Nothing becomes unreachable** — every coat is still in play
  in Mild, Cool and Cold, which the coverage sweep asserts.
- The escape hatches are untouched and still run after the gate: an active
  "Include Blazers" toggle still re-unions up to `MIN_INCLUDE` removed members,
  and an explicitly named piece still returns.

### Changed
- `HEAVY_OUTER_RE`, `HEAVY_COAT_RE` and `LIGHT_OUTER_RE` join the shared weather
  constants in `item-helpers`. `LIGHT_OUTER_RE` was the fourth duplicated
  fabric regex — written out twice, identically, under the validator comment
  describing the last time these two disagreed ("a three-way contradiction that
  burned retries").

### Notes
- Two assertions in `npm run test:coverage-pool` now pin the agreement in both
  directions: the Hot pool must KEEP the light jacket the validator accepts, and
  DROP the wool coat it rejects. The second one failed before this fix.
- Timing, measured over her real 462-piece closet: `sampleClosetItems` ~4.8 ms,
  `formatInventory` ~0.9 ms per generation. The hot path is not a problem.

## [Unreleased] — Audit: the whole closet, measured against the live rows — 2026-09-07

### Why
Owner: *"Make sure it's pulling my whole closet to assemble outfits. Check every
area necessary to make sure categories, weather, and notes are pulling
correctly."*

Measured rather than reasoned about. Her live 462-piece NYC closet was pulled
down and run through the REAL sampler for all 45 occasion × weather cells.

### What the measurement found — the good half
- **Zero unreachable pieces.** Every one of her 462 items reaches the stylist in
  at least one cell. Pools run 228–426 items per cell (Work/Mild 274,
  Vacation/Hot 373); the bucket targets really are uncapped, so the whole
  surviving pool goes to the model.
- **Categories: 100% known.** Every live (category, subcategory) pair resolves
  against the taxonomy once `normalizeItem` runs. The one apparent miss —
  `Athleisure > Pants` — is already folded to `Leggings` by the alias map. Her
  data is right; the first pass of the audit was reading raw rows.
- **Weather labels line up** end to end, and the five briefs each fire.
- **The id-index cache is already in place**, so resolving 105 saved looks
  against a 462-piece closet does not rebuild a Map per card.
- **Live integrity: clean.** 878 garment references across saved looks and
  planner rows, 0 dangling, 0 Misc leaks.

### Fixed
- **A curated `stylist_line` never reached the styling prompt when the piece had
  no `notes`.** `formatInventory` gated on `if (it.notes)` before calling
  `promptNotes()` — but `promptNotes` prefers `stylist_line`, the ≤200-char line
  migration 0018 stores *next to* the notes. **21 of her 462 pieces** are in
  exactly that shape, and they are among the best-described she owns: "Black
  leather mini bucket crossbody, red interior, gold hardware; work to weekend to
  travel, any season" reached the model as a bare name. The gate now reads what
  `promptNotes` returns.
- **Tapping a slot in the builder rendered every image at once** — 173 for TOP,
  103 for BOTTOM against her closet. The picker grid, the colour-advisor audit
  list, and the insights grids now lazy-load and async-decode, like the closet
  grid already did.

### Changed — one definition, not several
- **The weather bucket ranges lived in three places.** `styling-system-prompt`
  and `stylist.js` each carried their own inline `/warm|70-84/`-style regexes —
  private copies of `WEATHER_BUCKETS`, the exact duplication #218 swept out of
  the rest of the pipeline. Both now call `weatherMatches`.
- **The heavy-fabric and winter-only tests existed twice and three times**,
  byte-identical, with a comment asking whoever edits one to remember the
  others. They are now `WEATHER_HEAVY_RE` / `WEATHER_WINTER_ONLY_RE` in
  `item-helpers`, imported by the validator and the sampler. Deliberately NOT
  merged with `filterByWeather`'s wider `isHeavyFabric` — that one answers a
  different question (packing for a 103°F week) and is meant to be blunter.
- No dead exports: the four that looked unused are the doctor's checks, used
  from `scripts/`.

### Added
- **`npm run test:coverage-pool`** — the audit as a permanent check, over her
  real vocabulary: every garment kind reachable somewhere, no cell too thin for
  the stylist, the buckets still uncapped (a re-introduced `slice()` fails it),
  and every weather bucket still producing its brief.
- Three inventory assertions in `npm run test:notes` covering the
  `stylist_line`-without-notes case and its neighbours.

### Notes
- Every new check validated by reintroducing the real regression: the notes
  guard, a capped bucket, a broken weather bucket, and a category banned
  everywhere — each caught by the assertion meant to catch it.
- **Not changed, on purpose:** 74 of 132 tops/knits classify as sleeve
  "unknown" — that is the documented design (unknown is never weather-excluded,
  because she layers), and most are cardigans and pullovers. The 586 kB main
  bundle is React + `@supabase/supabase-js` + the shell; every view, the
  validator, the sampler and the background-removal WASM are already split out,
  and the remaining weight is the auth client CLAUDE.md deliberately keeps.

## [Unreleased] — Saved narrows itself to the closet she is standing in — 2026-09-07

### Why
Owner, home in NYC the day after a 9-day Arizona trip: *"I am in my NY closet
and seeing many Arizona outfits."*

Verified against the live rows before changing anything: **105 saved looks, 86
wearable from NYC.** The 19 are 3 looks built entirely from Arizona pieces during
the trip — which sit at positions 5, 6 and 7 of her list, near the top — and 16
New York looks worn in New York last July that each contain **one** piece she has
since moved to Arizona (8 garments in all: a satin pant, a sleeveless top, two
pairs of sandals, and four more). No pool leak: the NYC closet is 462 items, her
only upcoming plan is all-NYC, and the completed Arizona trip is not bridging
anything.

So the count was right and the chip was right. Two things were wrong:

1. **The scope chip existed on ONE of Saved's three surfaces.** History (15 of
   its 64 worn looks out of scope) and Favorites (3 of 22) had no way to narrow
   at all — the same "the fix stopped at the screen she screenshotted" shape
   this repo has now hit five times.
2. **On the surface that had it, the default was "All looks"** — left open for
   her in #222, and this is her answering it.

### Changed
- **Saved → All and Favorites now open narrowed** when — and only when —
  something would be hidden. Both counts stay on the chips, and the list says in
  words how many are hidden and why (`19 looks are hidden — they need pieces
  that aren't in this closet.`). Nothing is hidden silently; one tap is the whole
  way back, and the tap sticks in both directions.
- **History does NOT narrow itself, deliberately.** It is a record of what she
  wore, and she wore those looks: 16 of the 19 are New York outfits worn in New
  York, out of scope only because a garment moved afterwards. Hiding them would
  be rewriting her history to match her closet. The chip is offered there — "what
  could I wear again today?" is a real question — but it starts on All.

### Added
- `src/features/closet/lookScope.js` — the rule as pure functions, next to the
  vocabulary it belongs to, so a fourth surface gets it by importing rather than
  by reimplementing. `components/ScopeChips.jsx` is the one chip pair all three
  surfaces render.
- `npm run test:scope` (10 assertions) — built from her real numbers, including
  the 105/86/19 split and the both-directions stickiness.
- Three render-walk steps: the narrowing must be loud (both counts + the
  sentence), "All looks" must bring the Arizona look back with its pieces, and
  History must show a worn Arizona look by default. The walk is 13 screens.

### Notes
- **The 2026-09-02 Arizona check was rewritten, not loosened.** It taps
  "All looks" first, because that is where the whole list lives now; it still
  fails if the piece cannot be reached, if the tap does not stick, or if a look
  renders as "pieces gone".
- **A fixture flaw was found and fixed while doing it.** The wardrobe mirrors the
  same vocabulary in both rooms, so `"<subcategory> piece"` names a NYC row as
  well as an Arizona one — asserting on that name proved nothing about which
  closet the piece came from. The Arizona look's piece now has a name unique in
  the fixture, checked by a precondition that exits if it is ever shared. This
  also strengthens #223's picker assertion, which had the same hole.
- Validated by reintroducing three regressions — never narrowing, History
  narrowing too, and a tap that does not stick — each caught, each by the step
  that should catch it.

## [Unreleased] — Editing a saved look opened an empty builder — 2026-09-07

### Why
Owner, from her phone: *"I am editing a saved outfit"* — with a screenshot of the
maroon-blazer look, and a second screenshot of what tapping **Edit** gave her: a
blank canvas, every slot chip reading `+`, nothing to pick from.

`SilhouetteBuilder` reads its pool from a prop named `items`. The pool-vocabulary
rename (#217) renamed that prop **at the call site and not in the component** —
`LooksView` and `OutfitHistory` both passed `wardrobe={…}`. React does not check
prop names, so the component ran with its pool `undefined`: the look's ids
resolved against nothing, every picker list filtered nothing, and the screen
rendered perfectly empty. Build green, 32 suites green, the render walk green —
it never opened the builder.

Every path into the builder from **Saved** was affected, not just Edit: "Build a
Look" and History → Edit opened the same empty screen. Style Me's builder was
fine (App.jsx passed the prop it declared), which is why this looked like a
Saved-tab problem rather than a builder problem.

### Fixed
- **The builder's pool prop is now `builderPool`**, the name the vocabulary
  already gives it (an `available` widened for one surface), documented in the
  signature — and all three call sites hand it that.
- **`LooksView` and `OutfitHistory` now build the pool properly**, with
  `poolIncluding(available, wardrobe, <the ids of the look being edited>)` —
  the same pool `App.jsx` builds for Style Me. Both halves matter: the widening
  keeps an out-of-closet piece on the canvas (and stops Save writing the thinned
  look back), and the `available` base stops the swap sheet offering her pieces
  that are 2,000 miles away. `available` and `setsMeta` are threaded through
  `SavedView` to reach them.
- `StyleInsightsView` declared a `wardrobe` prop that nothing passed and nothing
  read — dropped.

### Added
- **`npm run test:props` — the prop contract.** Statically pairs every JSX call
  site of a local component against that component's declared props, both ways:
  a prop passed that the component never reads (this bug), and a
  no-default prop that no call site ever passes (its mirror image — it found the
  dead `wardrobe` above). 64 call sites, 46 components. It fails on any call site
  it cannot parse rather than skipping it, and prints its own blind spot — the
  components taking props whole or with a rest, and the call sites using
  `{…spread}` — so the coverage stays visible.
- **Two render-walk steps that actually open the builder**: Edit must land the
  look in its slots and on the canvas, and the picker must offer the wardrobe
  including the look's own out-of-closet piece. The walk is 11 screens.
- A runtime guard in `SilhouetteBuilder`: no pool → a console error, which the
  render walk fails on.

### Notes
- **Validated by reintroducing the bug**, per the standing rule: with
  `wardrobe={…}` put back, `npm run build` passes, all 33 unit suites pass, and
  all three new guards go red — the prop contract names the file and line, and
  both walk steps fail with what she saw.
- Nothing was lost from her saved looks. Save is disabled below two pieces, so
  the empty builder could not write an empty look back over the one she opened.

## [Unreleased] — Saved looks can be narrowed to what she can actually wear — 2026-09-02

### Why
Owner: *"For saved looks, why are the two closets combined?"* Because nothing
separated them — the list fetches every `outfit_logs` row and filters only by
occasion, weather and worn/scheduled status. The pieces themselves resolve
against the **wardrobe** (everything she owns), which is deliberate and stays:
scoping that resolve to a pool is what made an Arizona look read as "my outfit
lost its top" from NYC, four times. What was missing is that the list answers two
different questions at once — "what have I worn?" and "what can I wear now?"

### Added
- **A scope chip on Saved → Looks: `All looks (101)` / `Wearable now (n)`.** It
  keys off `available`, not a closet id, which is the only thing that gets the
  mixed looks right: **16 of her 101 saved looks use pieces from both closets**
  (a trip look pairs Arizona pieces with a top she flew out with), so "which
  closet does this look belong to" has no honest answer for them. `available` is
  already the destination closet plus what she is carrying during a trip, so such
  a look is wearable in Arizona, not wearable in NYC while those pieces are still
  in the suitcase, and wearable again once they come home. No per-look closet tag
  to rot.
- `isLookWearableNow()` in `useVisibleWardrobe.js`, beside the vocabulary it
  belongs to; 7 assertions added to `npm run test:visible` (now 45).

### Notes
- **It defaults to `All looks`, and the chip only appears when it would actually
  split the list.** Hiding saved looks by default is a mistake this app has made
  once already; the render walk asserts an Arizona look still shows its pieces
  from NYC, and it caught the first version of this change doing exactly that.
  The list stays whole and the chip narrows it, not the reverse.

## [Unreleased] — The trip lifecycle has a reverse gear — 2026-09-02

### Why
Owner, from Arizona, on day 5 of a 9-day trip: *"I must have accidentally clicked
that this trip is complete. Given the date, it is not. This means I can't make new
outfits while I'm still here."*

She was right, and the cost was larger than a wrong badge. A trip's status is not
cosmetic — `useVisibleWardrobe` bridges her two closets only while a trip is
`active`, so marking a trip complete mid-trip takes **every piece in the suitcase**
out of styling and leaves her with the destination closet alone, on top of
switching generation off. `complete` was a one-way door: the view drew a read-only
✓ TRIP COMPLETE pill and offered nothing to undo it, so one mis-tap on a phone
permanently ended a trip that was still happening.

### Fixed
- **A completed trip can be reopened.** Mid-trip it goes straight back to `active`
  — the only status that restores the suitcase pool. A trip whose dates have passed
  reopens to `planning` instead: making a finished trip active again would hijack
  the pool of whatever room she is standing in.
- **Completing a trip she is still on now warns in her terms** — "You're on day 5
  of 9 — this trip runs through September 6" — and names what it costs (suitcase
  out of styling, no new outfits) rather than a generic "are you sure".
- **`planning → active` was the same one-way shape** and got the same treatment: an
  active trip can step back to planning. That is the family, not just the button
  she pressed.
- A trip marked complete while its dates still cover today now says so on screen,
  beside the button that undoes it.

### Added
- `src/features/planner/tripStatus.js` — the lifecycle as pure functions.
  `tripStatusActions()` is the single source of the moves offered, so the buttons
  and the guards cannot disagree, and a fourth status added later cannot quietly
  become a third dead end.
- `npm run test:tripstatus` (12 assertions, under `TZ=America/New_York`). It tests
  the **property**, not the two buttons: every status offers a way out at every
  date position, and every status is reachable from every other by walking the real
  graph `tripStatusActions()` returns. Validated by reintroducing four regressions
  — the original dead end (5 failures), the missing early-completion guard (1), a
  finished trip reopening as active (1), and an off-by-one that reads the last day
  of a trip as over (3).

### Data
- Her live Arizona row (Aug 29 – Sep 6) was `status='complete'` on Sep 2 and is set
  back to `active`. Nothing else was touched: all 18 `trip_items` were still
  `suggested`, so the mis-tap moved no garments and left nothing behind. `npm test`
  is 32 suites.

## [Unreleased] — The deferred retry loop, and two checks that were not running — 2026-09-02

### Why
The previous pass swept what was easy to see. This one went after what the docs
claimed and what the harness only appeared to do — including one item that had sat
on the deferred list for a month because nobody wanted to touch it without a test.

### Changed
- **The PGRST204 self-healing retry is one function.** It was **six** copies inside
  `supabase.js` — `upsert`, `saveOutfitLog`, `updateOutfitLog`, `savePlan`,
  `saveTrip`, `updateTrip` — not the four HANDOFF's deferred list claimed. Each one
  POSTs or PATCHes, and when PostgREST answers `PGRST204` ("could not find the 'x'
  column") strips that column and retries, so a client deployed ahead of its
  hand-applied migration still saves the rest of the row. Now
  `src/lib/selfHealingWrite.js`.
- **The copies had drifted into two different error wordings** — `"Upsert failed:
  <msg>"` versus PostgREST's own message with the label only as fallback — which is
  exactly why this was flagged "behaviour-risky". Both are reproduced verbatim
  behind `preferServerMessage`; unifying them is a separate decision from
  de-duplicating the loop, and these strings reach the UI.
- **`headers` is passed as a function**, called fresh on each attempt. Handing the
  helper a prebuilt object would freeze signed-out headers for the whole retry
  sequence — `wearApi.js` shipped that bug at module scope, and its writes are
  fire-and-forget, so it failed silently.

### Fixed
- **`npm run smoke` was silently not running.** `playwright-core` was never listed
  in `package.json`, so any fresh container took the harness's graceful skip and
  printed nothing resembling a failure: "smoke green" could mean "smoke did not
  run". It is a devDependency now, the eleven-screen signed-in walk actually runs,
  and the skip message points at `npm install` rather than suggesting an ad-hoc one.
- **`HANDOFF.md` contradicted `CLAUDE.md`.** CLAUDE.md sends every new session there
  first, promising the newest entry is at the top; the file carried **twelve** blocks
  headed "NEWEST" in no consistent order under a "Refreshed 2026-08-20" header, with
  2026-09-02 work buried mid-file. It is now one dated session log in merge order,
  each entry naming its PR, with the headings taken from the entries' own wording.
- **The "never break" line named 19 test suites**, omitting every suite added since
  2026-08-07. There are 31; the line now points at `package.json`'s `test` script as
  the only source of truth, and states that `npm run build` and `npm run smoke` are
  part of "never break" rather than units alone.

### Added
- `npm run test:selfheal` (24 assertions) — the retry loop had six copies and no
  test in any of them. Covers the strip-and-retry itself, one attempt per unknown
  column, that the caller's object is never mutated, that a `PGRST204` naming no
  column is *not* retried, the bounded stop, per-attempt header construction, both
  error wordings, and a non-JSON error body. Every assertion was validated by
  reintroducing a real regression — hoisted headers, mutating the caller's object,
  unifying the wordings, retrying a column-less `PGRST204` — and all four are caught.

### Checked, found clean (recorded so it is not re-run)
No dead exports (all ten candidates are used in their own file), no unused keys
across the `s`/`si`/`ss` style objects, no orphan modules, no unused dependencies,
no TODO/FIXME markers, no `console.log`, no commented-out code. `readCache` /
`writeCache` are defined twice on purpose — `weather.js` has a memory layer and
day-boundary invalidation, `geocode.js` is a flat TTL dictionary — and merging them
would be wrong. Both closet rows carry real lat/lon, verified against the live
project, so `fetchClosetForecast`'s NYC fallback cannot silently dress her for the
wrong city.

## [Unreleased] — Stale, duplicated and lying code — 2026-09-02

### Why
A pass over the codebase for anything stale, duplicative, useless or incorrect. Findings, in order of how misleading they were.

### Fixed — names that lied
- **`closetItems` in the AI/builder path held the pick pool, and its JSDoc called it "full wardrobe array".** It is what the model may choose from — `SilhouetteBuilder` passes it the builder pool — so it is now `available`, and `closetReference()` is `availableReference()`. The doc no longer says the opposite of the truth.
- **`closetItems` in the styling prompt was a rendered STRING**, not items — it is the inventory text block interpolated into the prompt, and is now `inventoryBlock`.
- **`SEED_CLOSETS` still said `"Arizona — Mom's"`.** The owner asked for that name change days ago; the live row was updated and this fallback constant was missed, so a device with a cold cache would still render the old name.

### Fixed — duplication
- **`closetOf` was defined five times**, and the copies had drifted: `CalendarView`'s dropped the optional chaining the other four had, so a null garment threw there and returned the default everywhere else. One exported definition in `closets.js` now.
- **The Anthropic SSE frame parser existed in three byte-identical copies** — `stylist.js`, `builderChat.js` (whose own comment read *"SSE parse (same shape as streamStyleProfile)"*) and `toolUse.js`. Only the accumulation differs: two carry `text_delta`, one `input_json_delta`. New `lib/ai/sse.js` holds the parser; each caller keeps its own accumulation, and `toolUse` keeps its own try/catch, because swallowing a mid-stream drop is its decision to make.
- **The dist server and chromium lookup were copy-pasted** between `smoke.mjs` and `render.test.mjs` — now `scripts/browser-harness.mjs`. `smoke.mjs` went 56 → 34 lines.
- **A two-tap Confirm/Cancel** was duplicated between the saved-looks list and the wear history, identical down to the danger colour. Two copies of a destructive affordance is one that can drift into looking less dangerous than the other. Now `components/ConfirmRemove.jsx`.

### Added
- **`npm run test:sse`** (17) — the frame parser had three copies and **no test in any of them**. Covers what a real stream does and a naive parser gets wrong: frames split across chunk boundaries (including byte-at-a-time), a truncated final frame, `event:`/comment/`[DONE]`/malformed-JSON noise, and that `onDelta` receives the text *so far* rather than each new piece.

### Deliberately left alone
- The two JSON schemas in `schemas.js` and `tripAdvisor.js` share an outer skeleton but differ where it matters (W-IDs vs real ids, different fields). Merging them would be wrong.
- Several internal helpers are exported without an importer (`dinnerDayIndices`, `GARMENT_CATS`, `fetchNycForecast`, the alpha-matte thresholds). All are used inside their own file; narrowing them is churn without a reader-facing win.
- No unused dependencies, no orphaned files, no leftover TODO/FIXME markers.

### Notes
`npm test` is now 13 suites, `npm run build` and `npm run smoke` (blank-screen + eleven-screen walk) green. No migration, no behaviour change intended anywhere in this entry.

## [Unreleased] — Saved looks called her Arizona pieces deleted — 2026-09-02

### Why
Owner, from NYC: *"In my saved pieces, atelier is pulling in saved outfits from Arizona and marking them as nonexistent. I assume it's the same in reverse. I thought you said it would be two totally separate closets?"* And: *"think bigger picture and plan ahead for things like this when making all changes moving forward."*

Fair. This is the **fourth** appearance of one bug — a committed set of ids resolved against the closet-scoped pool — and the previous three fixes each stopped at the screen that was reported. The planner was clean; nothing else had been swept.

### Fixed
A saved look is a **record** of what she wore, and it can hold a piece from either room. Whether she can wear it *here* is a different question from whether it *exists*, and the app was answering the second with the first — then printing "no longer in your closet", which was simply false.

Swept every site in the codebase that resolves committed ids, not just the reported one. Seven surfaces moved onto the wardrobe:

- `SavedLookCard` (the reported one) and `LookCard`, plus the four views that feed them — `SavedView`, `LooksView`, `FavoritesView`, `OutfitHistory`.
- `HomeView` — today's plan and the upcoming days. `items` stays scoped where the question really is "what's resting in **this** closet".
- `StyleProfileView` — loved looks, used to suggest colour pairs.
- `LookBackCard` — the recap of past looks.
- `stylist.js` — her worn history and loved looks, which shape the AI's picture of her taste. The pick pool is unchanged; a new `extras.wardrobe` resolves the records. One resolve in that file is *correctly* scoped (the pieces she has selected right now) and is commented as such so it doesn't read as an oversight.

The empty state now says pieces were **deleted from your wardrobe**, and only genuinely deleted pieces can reach it.

### Also fixed — a bug this branch introduced
`App` passed `items={available}` to `PlannerWrapper` after the prop was renamed, so `available` was **undefined** all the way down the planner chain. Opening a trip threw. `npm run build` passed and all twelve unit suites passed; the render walk missed it because its itinerary never opened a trip.

### Changed — the render walk now refuses to pass vacuously
Three of its checks were theatre, and validating them is what exposed it:

- The Arizona-look check asserted the **absence of a message this same commit had reworded** — it could never fail. It now asserts the *piece is present by name*. Assert on what the user sees, never on a string you control.
- The active closet wasn't pinned, so the app booted into Arizona and an Arizona piece was legitimately available — the premise of the assertion was never established. `atelier:active-closet:v1` is now seeded to NYC.
- The trip check clicked the strip rather than its "View →", and a click that navigates nowhere reported a tick. It now fails if it can't find the affordance, and again if the trip screen doesn't mount.
- The fixture trip is dated relative to today, because the calendar opens on the current month and a hard-coded trip silently drifts out of view.

Each is validated by reintroducing the real bug: build green, twelve unit suites green, walk red.

### Notes
Two coord-set views were also repaired: a blanket rename had turned the `.items` **property** on outfit rows into `.wardrobe`. Caught by the walk.

`npm test` 12 suites, `npm run build`, `npm run smoke` (blank-screen + eleven-screen walk) green. No migration.

## [Unreleased] — The doctor was wrong three times out of three — 2026-09-02

### Why
Every finding `npm run doctor` produced against the real wardrobe turned out to be a false alarm. All three. Owner, on two of them:

> *"Combine sports bra and sports bras. Moving forward be smarter about errors like that."*
> *"The sets you noted aren't a misfire, it's just two pieces from the same brand in the same color that I wear as a set because they match."*

A check that is wrong every time it speaks is worse than no check: it trains you to skim past the one that matters.

### What each finding actually was
- **"Sports Bra" vs "Sports Bras"** — `ATHLEISURE_SUBCATEGORY_ALIASES` has folded the singular into the plural inside `normalizeItem` since 2026-08-28, and that runs on every load. The app was never confused; only the stored value was stale, because migration 0023 rewrote the rows that existed then and *Twist Sports Bra* was created afterwards. My stated reason — "any code comparing this subcategory covers only half your rows" — was **wrong**.
- **Belts blank two ways** (`""` on 11 rows, `null` on 3) — **nothing** in the codebase compares `subcategory` to either value. All 25 read sites coalesce with `|| ""`. Pure noise.
- **A coord set spanning both closets** — her filing, not a fault. See her words above.

### Changed
- **`setsSplitAcrossClosets` deleted.** Zero true positives, one false positive on the only data that matters. The tests that replaced it assert her filing is the specification, so nobody re-adds it.
- **`taxonomyAnomalies` → `unknownSubcategories`**, and it now reports only a value the app genuinely cannot place: no canonical entry at level 2 (`TAXONOMY`), none at level 3 (`SUBCATEGORY_L3` — "Jeans" and "Midi" are stored as subcategories but live a tier down), and no alias. Missing the L3 tier would have flagged most of her Bottoms and Shoes, which is the same mistake one layer deeper.
- The blank-spelling check is gone entirely.

### Fixed (data)
- **Migration `0034`** folds the one remaining stored `"Sports Bra"` into `"Sports Bras"` — **applied live**; that subcategory is now a single bucket of 20. The rollback names the single affected row rather than reversing in bulk, which would wrongly demote the other 19.

### Notes
`npm run doctor` over the live 533-garment wardrobe now reports **no findings**, which is the honest answer. The checks that survive are the ones that caught something real: a saved look naming a piece the pool can't reach, an active trip carrying nothing, a suitcase naming a deleted garment, and a Misc leak.

`pool-invariants` 53 → 56. Full `npm test`, `npm run build`, `npm run smoke` green.

## [Unreleased] — One vocabulary for a set of clothes, and a test that renders the app — 2026-09-02

### Why
Owner: *"I want this working properly with the correct language for a set of clothes and everything else, every single time."*

There were **thirteen** names for "a set of clothes" — `items`, `allItems`, `stylingItems`, `closetItems`, `builderItems`, `genItems`, `wardrobeAll`, `displayItems`, `pinPool`, `regenPool`, `tripPoolIds`, `packable`, `scoped` — and every serious bug of the week lived in that pile. Not because any single name was bad, but because none of them said **which question the array answers**, so the wrong array reached the wrong question and nothing complained.

### Changed
- **Two words, defined once** (header of `features/closet/useVisibleWardrobe.js`, restated at the top of App's state):
  - **`wardrobe`** — everything she owns that can be styled, Misc always excluded. Answers *"does she own this?"*, so it RESOLVES anything already committed: a saved look's ids, a suitcase, a set's members, wear history.
  - **`available`** — the active closet, or during a trip the destination closet plus what she's carrying. Answers *"may she pick this, here, now?"*, so it OFFERS choices: pickers, the grid, Style Me, generators.

  A `<something>Pool` is an `available` widened for one surface, and its name says which: `builderPool`, `pinPool`, `tripPool`. **RESOLVE against the wardrobe. OFFER from what's available.** Renames: `stylingItems` → `wardrobe`, `closetItems` → `available`, `builderItems` → `builderPool`, `wardrobeAll` → `wardrobe`, `genItems` → `tripPool`, and the `allItems` prop → `wardrobe` at all 62 sites across nine files.
- **Two deliberate exceptions, both documented at the point of use.** `items` in `App.jsx` stays the RAW persisted rows (Misc included) for the sync machinery and Settings' orphan scan — it styles nothing. And coord-set membership stays closet-scoped, because she owns the same set in both rooms.
- **Three resolve-sites moved off the raw rows** onto `wardrobe`, which is what the vocabulary says they always meant: the style fingerprint, "build a similar silhouette", and the look-edit diff. All three were resolving committed ids against an array that still contained the holding room.

### Added
- **`npm run test:render`** (`scripts/render.test.mjs`) — loads the BUILT app in a headless browser **signed in**, with the whole Supabase REST layer mocked from the real-vocabulary fixture, and walks nine screens asserting each renders with no page error.

  `npm run smoke` only ever loaded the **sign-in screen**, because `AuthGate` blocks the app until a session exists — so the closet, the planner, the trip views and the builder were verified by nothing at all. That is precisely where a rename like this one breaks: a bad identifier compiles fine and passes every unit assertion, then throws when the screen renders. The gate is opened by seeding a session under `lib/auth.js`'s `storageKey: "atelier:auth"`; nothing touches the real project.

  **Validated by deliberately reintroducing the bug**: with one stale `items` reference back in `CalendarView`, `npm run build` passed, all twelve unit suites passed — and only the render harness failed, naming the screen and the `ReferenceError`. It now runs as part of `npm run smoke`.

  The mock **honours PostgREST query filters**. The previous harness did not, and answered `trips?status=eq.active` with a *planning* trip, which put the whole app into trip mode against a trip that was not active. Returning "all rows for this table" is not a shortcut, it is a different app.

### Notes
No behaviour change beyond the three resolve-sites, no migration. Full `npm test` (12 suites), `npm run build`, `npm run smoke` (now smoke + render) green.

## [Unreleased] — A safety net under the pool rules — 2026-09-02

### Why
Owner, after a week of six user-found bugs: *"How can we avoid these issues when implementing changes in the future? I want things to be right the first time."*

The suite was 27 files and 451 assertions, **all green the entire time the app was broken in six ways**. That is not a coverage gap. The tests encoded the same assumptions as the code, so they agreed with it and were wrong together:

- **18 of her 61 subcategories appeared in no test at all.** `Swimsuits` only arrived after a two-piece swimsuit rendered as one piece in her hands.
- The date suite passed because it ran in UTC, where that bug is invisible.
- No test ever constructed "trip active, 18 pinned, 0 packed" — the invisible-suitcase state — because it looked like a state that could not happen. Nothing prevented it and nothing handled it.

### Added
- **`src/features/closet/poolInvariants.js`** — the rules the app has always assumed and never checked, as pure functions, so the same rule runs in unit tests AND against live data. The one that matters: *a committed set of ids must be resolvable in the pool it is shown and edited from.* Closet scoping answers "what may I PICK here"; it must never decide what an already-committed thing CONTAINS. `unreachableIds` / `classifyUnreachable` (which distinguishes a piece the pool HIDES from one the wardrobe genuinely lost — conflating those two is how every bug this week stayed invisible), `looksReachable`, `setsSplitAcrossClosets`, `activeTripCarriesSomething`, `taxonomyAnomalies`, `miscLeaks`.

  `setsSplitAcrossClosets` is deliberately **duplicate-aware**: a set living in two rooms is normal here, so it reports only a cross-room set where nothing links the halves — no piece on either side is a copy of a piece on the other. Over her live data that is exactly one set (a Good Karma bra filed with two Never Better pieces), and the seven duplicate pairs stay silent.
- **`scripts/fixtures/`** — a snapshot of the vocabulary that actually occurs in her wardrobe, and a builder that turns it into a test wardrobe. No invented category strings: a classifier that silently drops a value she really uses now fails immediately. Includes both blank spellings live data uses (Belts carry `""` on 11 rows and `null` on 3) and every real swim name, because the two-piece/one-piece split lives only in the name.
- **`npm run doctor`** (`scripts/doctor.mjs`) — runs the same invariants against the live database and reports where reality disagrees with the app's assumptions, with a remedy per finding. Read-only; it never writes. `--from <dump.json>` checks an export instead, so it runs without a privileged key. Exit 1 on any error, so it can gate CI later.
- **`npm run test:invariants`** (49) — wired into `npm test`. Every bug of the week of 2026-08-29 is kept as a case that fails against the old behaviour, including the exact live shape of the Arizona trip.

### Changed
- **Coord-set membership is now closet-scoped on purpose, in one shared place.** The Coord Set panel and the set editor each carried their own inline `filter(it => it.set_id === …)` over whatever array they were handed. Both now call `setMembers()` / `setMatesOf()` in `setType.js`, which scope by the tapped piece's own closet and take the FULL wardrobe — so the answer no longer depends on the caller passing the right array.

  **Corrected on the owner's review, and worth recording.** The first version of this resolved membership across *all* rooms, on the theory that a set spanning two closets was the same bug as a look losing its out-of-closet pieces. She caught it: *"For coord sets — I have the same set in both closets. Make sure your change didn't change that."* She is right, and the data agrees. She buys athleisure in twos and the ⧉ duplicate feature copies a piece into the other room **keeping its `set_id`**, so seven of her eight cross-closet sets are one set owned twice, with the Arizona rows carrying `duplicate_of` back to their NYC twins. Resolving across rooms would have turned a 2-piece set into a 4-piece one, listing each garment twice, half of them 2,000 miles away. The closet scoping was never the bug — it was the feature.


### Notes
Running the doctor over her live 533-garment wardrobe found three things, all left for her: one of the Arizona trip's 18 pins names a garment that has since been deleted (a dangling suitcase entry, so the packer reserves a slot for something gone); `Sports Bra` (1 row) vs `Sports Bras` (19 rows) is one idea filed two ways, so any code comparing that subcategory covers only half the rows; and one coord set groups a Good Karma bra with two Never Better pieces across the two closets, which looks like a mis-file rather than a pair. No migration, no data written.

## [Unreleased] — The suitcase was invisible for the whole trip — 2026-09-02

### Why
Owner, from Arizona, mid-trip: *"When building outfits while on my trip to Arizona, it's adding a bag that I didn't pack (nyc closet bucket bag) and excluding the bow bag that I did pack. I noticed this with a few other items as well. It did, however, show me the 2 bags already in Arizona."*

Checked against the live rows before touching anything. Her active Arizona trip has **18 pinned pieces and 18 `trip_items` rows, every one of them `status = 'suggested'`. Not one row is `'packed'`.**

### Fixed
- **A pinned piece counts as carried** (`resolveVisibleWardrobe`). The active-trip pool was `destination closet ∪ trip_items status 'packed'`, and nothing in the app forces a tick before departure — so starting a trip with the checklist untouched collapsed the pool to the destination closet alone. Every piece she had physically flown out with was invisible to styling for the length of the trip; the Arizona closet was all she had. A pin is the same claim as a tick, made at planning time instead of at packing time — "bringing for sure" — and it cannot mean "left behind", because taking a piece out of the suitcase (untick, or "Close with N unpacked") routes through `regenerateWithout`, which unpins it first so the two can never disagree. The rule is now `destination closet ∪ packed ∪ pinned`, via a new shared `carriedItemIds()`. `'suggested'` deliberately still doesn't carry: it is the packer's opinion that she needs a piece, not evidence she has it, and that distinction is the entire point of the checklist.
- **Starting a trip with unconfirmed pieces now says so** (`TripDetailView`). `handleStartTrip` had no packing check at all. It now names the pieces that are neither ticked nor pinned and asks before activating, pointing at the tick and at "Close with unpacked" — which restyles those days rather than leaving a look that dresses her in something 2,000 miles away. Pinned pieces are not counted, so a trip planned entirely by pinning starts without a prompt.
- The active-trip header label reads "Pool = Arizona + what you're carrying" rather than "+ packed pieces", which was true of the code and not of the suitcase.

### Notes
The bag she *was* offered came in by a different door and is working as designed: the Mini Mini Bucket Bag is on her Sep 2 look, and the builder pool is widened by the edited look's own pieces (#215) so that saving can't delete what the pool can't see. With this fix her pinned bags join it in the picker, so there is something to swap to. Two pieces on her saved trip looks are neither pinned nor in Arizona — the Mini Mini Bucket Bag (Sep 2, Sep 6) and 501 Shorts (Aug 31) — and restyling those days is hers to ask for; the data is untouched here.

No migration.

### Tests
`visible-wardrobe` +15 → 38: her exact live shape (pinned, row still `'suggested'`, destination closet selected) resolves with the bag in the pool; a pin with no `trip_items` row at all still counts; an unpinned `'suggested'` piece stays out; pins and ticks union rather than override; a pinned Misc piece is still refused, so the holding room stays shut through the new door too; with no destination closet the pool is exactly what she carries. New `carriedItemIds` unit tests cover dedupe and degenerate input, and assert `packedItemIds` did NOT grow pin behaviour — the "🧳 N packed" counter and the closet's 🧳 badge still mean ticked. Full `npm test`, `npm run build`, `npm run smoke` green.

## [Unreleased] — A trip look keeps its pieces whichever closet you're standing in — 2026-09-01

### Why
Owner report, with screenshots of the same Arizona trip day taken seconds apart: *"When I'm in the Arizona closet and try to edit outfits from the Arizona trip, the pieces I selected for the trip disappear, and when I'm trying to edit an outfit for the Arizona trip the pieces that live in Arizona disappear."* Day 1's Casual look showed a white tee, striped trousers, sandals, a bag and a belt under the NYC chip; under the Arizona chip the same look showed the trousers and the sandals.

### Fixed
- **A saved outfit renders against the whole wardrobe, never the active closet** (`TripDetailView`, `CalendarView`). `resolveItems` was resolving a trip look's item ids against the *generation* pool — asking "may I pick this here?" of a piece that had already been chosen. The pool is `destination closet ∪ active closet`, so tapping the destination chip collapsed the two into one and every home-closet piece in every saved look silently fell out of the collage. Closet scoping decides what you may PICK; it has no business deciding what an already-saved look CONTAINS. The same one-line confusion was behind the false coverage warnings on the Packing tab ("no top or dress" against a look that has one) and the partial thumbnails on the calendar grid, the day modal, and the saved-look picker — all now resolve against the full wardrobe.
- **Editing a trip look no longer deletes the out-of-closet half of it** (`App.jsx`). This was the destructive half, and it left no trace. `SilhouetteBuilder` distributes `initialLook.garment_ids` into slots by looking each id up **in its pool**, and Save writes back only the ids that survived that lookup — so a closet-scoped pool didn't merely hide the Arizona pieces of a look opened from NYC, it dropped them from the plan row on save. The builder now receives the pieces of the look being edited (new `builderItems` memo), and, when the look is a trip day, the trip's whole pool — so the swap sheet offers what the trip can actually reach instead of one room of it.
- **A trip's pool can only grow as the trip fills in, never shrink under it** (`outfits.js`, `TripDetailView`). New pure `tripCommittedIds({ plans, tripItems, mustIncludeIds })` — the union of the pins, every piece on every look, and every packing row — widens the generation pool through the new shared `poolIncluding` helper. Without it, regenerating a day while the destination chip was selected quietly rebuilt the capsule out of destination pieces alone, and "Bringing for sure" couldn't show (or unpin) a pin that lived in the other room.
- **Pins ride inside the trip-setup pool rather than beside it** (`CalendarView`'s `TripModal`). The old `pinPool` union fed the picker but not the packer, and `tripPacker` seats pins by filtering the pool it was handed — so a pinned piece outside the pool was accepted by the sheet and then silently ignored at generation, not even reported as `mustIncludeUnplaced`. One pool now, shared by both.

### Added
- `poolIncluding(pool, allItems, ids)` in `features/closet/useVisibleWardrobe.js` — widen a scoped pool by specific committed ids, wherever they live. Returns the same array reference when nothing is missing, so callers keep memo stability. Misc ("holding room") pieces are never pulled in, even by a stale pin: that carve-out stays shut.

### Notes
No migration and no data repair. A look already thinned by an edit-and-save under the old code is gone from the plan row and can't be recovered here — regenerate or rebuild that day. Nothing about the pool rule for the closet grid, Style Me, or the active-trip suitcase changed (`resolveVisibleWardrobe` is untouched); this is only about surfaces that display or edit an already-committed set of ids.

### Tests
New `scripts/trip-pool.test.mjs` (`npm run test:trippool`, 17) — the screenshot's look resolving whole from either chip, both directions of the old scoped-display bug kept as regressions, `tripCommittedIds` over outfits/legacy `items` mirrors/pins/packing rows and malformed input, the property that no committed piece can fall out of the pool under any chip, and the Misc carve-out. `npm run test:visible` +8 for `poolIncluding` (identity return, Set and array inputs, unknown ids, no duplicates, Misc). Full `npm test` chain and `npm run build` green.

## [Unreleased] — Trip screen no longer throws you back to the top — 2026-08-29

### Why
Owner report: *"When I remove things from an outfit on this screen, it scrolls me back up to the top"* (trip detail → Looks tab).

### Changed
- **The open trip and its scroll position survive the ⊞ Build round-trip** (`CalendarView`). Build is the only way to remove individual pieces from a trip look, and it routes through App's `view` state (`setView("style")`), which unmounts the whole planner. `activeTrip` is CalendarView-local state, so it was lost: closing the builder re-mounted the calendar month grid at scroll 0, several taps from the outfit being edited. Two module-level values (same pattern as the existing `lastAnchorTime`) now survive the remount — the trip re-opens when the trip rows land, and the scroll offset is restored. An explicit "← Back to Calendar" clears both, so deliberately leaving a trip is never undone.
- Two things the fix depends on, both found the hard way and both noted at the call site: the scroll offset is captured in a **`useLayoutEffect` cleanup**, because a passive `useEffect` cleanup runs after paint — by which point the browser has already clamped the offset to 0 against the shorter page, so it recorded 0 every time. And the restore **converges over several frames** rather than firing one `scrollTo`: the page grows in stages (plans, forecast, then each photo decoding), so a single call clamps against a page that is still short. Only a real gesture (wheel / touchstart / keydown) cancels it — an earlier version bailed whenever the offset moved on its own, which the browser's scroll anchoring does constantly.

### Notes
Removing an outfit (the ✕) does **not** jump to the top: measured on a 6-day trip, the page shortens by exactly the removed card and everything above it holds position. Same for clearing a whole day and for unticking on the Packing tab. Verified in a headless browser at 390×844 against fixture data.

## [Unreleased] — Trip days saved one day early; swim tops and cross-closet pieces vanished from cards — 2026-08-29

### Why
Owner testing the shipped pin feature, in one sitting: the ✕ scrolls the sheet to the top, the pin sheet lists her whole Arizona closet, the category chips run off the right edge of the phone, every pool look warns "missing a core piece", saved outfits lose their tops, a pool look "didn't save the swim top", and the whole trip "keeps landing in the day before the trip".

Three of those are the same class of bug — data was correct and the UI couldn't show it — and one was corrupting dates.

### Fixed
- **Trip days saved one day early** (`CalendarView`, 8 call sites). Day isos were `isoDate(addDays(new Date(start), n))`. `new Date("2026-08-29")` parses as UTC **midnight**; `isoDate()` then reads **local** components, which in New York is the previous evening — so every day of an Aug 29 – Sep 6 trip wrote to Aug 28 – Sep 5, and the last day came out empty. The preview labels rendered with `timeZone:"UTC"` and so read correctly, which is exactly why it hid. All eight now use `addDaysIso()` — the UTC-anchored helper that already sat in `lib/time.js` directly below `isoDate`, with the comment "noon UTC keeps tz drift away". The preview card's date label now derives from the same iso the day saves under, so a card can't claim a date the database disagrees with. Seasonal-fallback month lookup fixed the same way.
- **A two-piece swimsuit rendered as one piece** (`EditorialCollage`). Every swim row in her closet is subcategory `Swimsuits`, which matches none of the role regexes, so both halves fell through to `"top"` — and `place()` only ever draws `g[role][0]`. The second piece vanished from the card while sitting safely in the data. `swimPieceKind` moved to `utils/item-helpers.js` (joining the other shared classifiers) and both `tripPacker` and the collage now use it; a bikini lays out as top + bottom.
- **Saved outfits rendered from the active closet only** (`CalendarView` month grid / day modal / saved-look strip, `TripDetailView` outfit cards). A trip outfit mixes closets by design, so from NYC every Arizona piece silently dropped out of the thumbnail — "all these outfits had tops when I hit save and now the top is gone". They were never gone. Pre-existing since multi-closet Phase B. **Superseded on merge:** the entry above ("A trip look keeps its pieces whichever closet you're standing in") landed the same fix first and goes further — the display sites here now resolve through its `wardrobeAll` / `poolIncluding`, and this branch's parallel `displayItems` was dropped rather than kept alongside it.
- **The preview jumped to the top on every edit** (`CalendarView`). The auto-scroll that makes "Preview looks" visibly land was keyed on `dayLooks`, which every edit replaces — remove a piece, swap, shuffle, change an occasion. It fires once now, re-arming when the preview is cleared.
- **The pin sheet offered pieces already at the destination.** "Bringing for sure" means *carrying* it; a piece already in Arizona has no packing decision. Excluded from both pickers (already-pinned pieces stay listed so they can be un-pinned).
- **The picker's category filter wrapped instead of scrolling sideways** — on a 390px phone most categories sat off the right edge of a row that didn't look scrollable.
- **Pool looks no longer warn "missing a core piece."** A placed suit ships as its own look, so it has no top/bottom/shoes by design; `outfitCoverageGaps` treats an all-swim look as complete. Unchanged everywhere else, including swim that has wandered into a regular outfit.

- **The closet grid snapped to the top after saving an item edit or delete.** The save/restore was already there, but restored with a single `requestAnimationFrame` — and the grid remounts short and grows as every photo decodes and is trimmed, so one `scrollTo` clamped against a nearly-empty page and landed at the top. The converge-and-hold logic written for the trip screen is now a shared, unit-tested helper (`utils/restoreScroll.js`) used by both. It handles the two traps that make the naive version fail: the page still being short on the first frame, and the browser's own scroll anchoring looking exactly like the user taking over.

- **A trip with a destination closet stops rationing** (`tripPacker`, `tripAdvisor`). Owner, on Arizona: *"it's ok if pieces are worn twice. I should have enough there plus what's in my suitcase to have the stylist make me some really tasteful outfits."* The packer's economy rules all exist to keep a suitcase small — fresh top every day (`-6` per prior wear), a statement piece once per trip, and a hard ceiling on distinct shoes and bags. None of that applies to a wardrobe already sitting at the destination, and applying it rationed her own closet against her: the ceiling counted at-destination pieces toward the carry cap, and reuse-first pinned a whole week to one pair of sandals while five more hung in the closet. New `plentiful` mode, switched on by the presence of a destination closet: the repeat penalty drops (`6 → 2.5`), a hero may return once restyled (`6 → 3`), the ceiling counts only pieces she carries, and reuse-first earns nothing on an at-destination piece. **Deliberately unchanged in both modes:** never the same piece on consecutive days, never two statement pieces in one look. The stylist prompt splits the same way — the "pack light, tops should not repeat" block is replaced on a destination-closet trip by one that says re-wearing is fine when restyled and to spend the range she has.

### Tests
`trip-packer` +6 → 282 for plentiful mode, all single-day builds seeded with `priorUse` so the winner turns on score margins well above the 0.6 jitter rather than on sampling (a first attempt asserted a distinct-shoe count and was measured flaky across 400 runs — min 2, p1 3 — so it was replaced): the ceiling still blocks a fresh carried shoe but never an at-destination one, and a better top already worn once beats the fresh alternative only in plentiful mode. Consecutive-day and one-statement-per-look assertions cover what must not relax. Verified deterministic over 12 consecutive runs. New `scripts/scroll-restore.test.mjs` (12) — the DOM surface is injected, so the converge/cancel logic is pinned offline with a fake clock and a scripted page height: waits while the page is short, survives anchoring drift, yields instantly to a real gesture, settles at the bottom of a genuinely shorter page instead of looping, and no-ops on a zero/negative target. New `scripts/trip-dates.test.mjs` (13), wired into `npm test` and **run under `TZ=America/New_York`** — in UTC the old code was accidentally correct, so the suite asserts its own precondition before testing the day sequence, DST fall-back/spring-forward, leap day, and year boundaries. `trip-packer` +18 → 276: pool looks read as complete with every other coverage case unchanged, and swim classification on her real item names (the test's hand-copied mirror of `swimPieceKind` is now the shared export, so it can't drift). Full chain, build, and smoke green.

### Data
Her Arizona closet renamed `Arizona — Mom's` → `Arizona` (her request) and migration `0033` applied to the live project, both directly in Supabase. **The existing Arizona trip's nine plan rows are still shifted one day early** — the code fix stops it recurring but does not move rows already written; offered to her rather than done unasked.

## [Unreleased] — Trip packing: pre-select the pieces you know you're bringing — 2026-08-29

### Why
Owner ask: *"When booking a trip to Arizona (or anywhere I guess), is there a way I can pre-select some items I know I want to bring and then the generated outfits use the pieces I picked (plus the closet) plus whatever else I should pack?"* There wasn't. The nearest thing was the destination closet (a soft `+2` preference over a whole closet, easily outvoted by a formality penalty) and per-piece swapping after generation, one slot at a time. Style Me has had a real must-include mechanism since the requested-pieces work; trips never got it.

### Added
- **"Bringing for sure"** — a pin picker in the trip setup form (Calendar → Plan a trip) and on an existing trip's Looks tab. `MustIncludePicker` (new) is a searchable, category-filtered closet grid; pinned pieces float to the top, and pieces the trip's climate would normally rule out are badged **Off-forecast** rather than hidden — pinning against the weather is a legitimate override, not a mistake to prevent.
- **Guaranteed placement** (`tripPacker.js`): new `opts.mustIncludeIds`. Before any picking, `assignMustIncludes` seats each pin on one day via a greedy global best-fit over every (pin, day) pair — most-suitable pairing claims its day first — respecting one pin per slot per day, dress-vs-separates exclusivity, and the existing one-statement-piece-per-day rule. The day loop then force-pushes the seated pin and skips that slot's `pick()`. Pins bypass the weather and activity filters for their own day (the same call Style Me's explicit-request override makes: a pinned wool coat packs for a 100°F trip and the look is styled around it). A pinned layer ignores the `hi < 68` outerwear gate; a pinned swim separate becomes its own complete pool look, with its mate searched across the whole wardrobe rather than the day pool. On the trip's *other* days a pin scores `+MUST_BONUS` (2.5) — above `PREFER_BONUS` so a pin out-ranks a merely-at-destination piece, below the ±3/4 occasion terms so a Dinner day still refuses a pinned sneaker and takes it on a casual day instead.
- **Pins survive on the packing list** (`packingSync.js`): `reconcileTripItems` takes `mustIncludeIds` and rows a pin even when no outfit references it, and never deletes a pinned row for lack of one — the exact churn that would otherwise drop a hand-ticked piece. The packing tab lists such a pin as "no look uses it yet" with a **pinned** badge. Unticking a piece ("take it out of the suitcase") unpins it first, since the two instructions contradict and the tick is the newer one.
- **AI day-look generation** (`tripAdvisor.js`): pinned pieces skip the weather/swim eligibility gates, sort ahead of the per-category prompt cap, are tagged `MUST INCLUDE` in the inventory, and get a prompt block requiring the look to be built around at least one of them, with the same weather override. `TripDetailView` passes only the *still-unplaced* pins to each day — this generator sees one day at a time, so handing it the whole list would put every pin on every day.
- **Migration `0033_trip_must_include.sql`** — `trips.must_include_ids text[] not null default '{}'`. **Needs one manual run against the live project.** Stored on `trips` (not as a `trip_items` flag) because a pin is part of the trip plan: it's set in the same insert that creates the trip, and survives a row's status moving suggested → packed → left_behind. `sb.saveTrip`/`sb.updateTrip` already strip unknown columns on PGRST204, so until the migration runs, trips save without pins — degraded, not broken.

### Notes
Single-day rebuilds (shuffle, add-a-look, regenerate) don't re-cram the pin list onto the day being rebuilt: placement skips any pin `opts.priorUse` already shows as worn, and callers exclude the outfit under rebuild from `priorUse` — so a pin whose only home was that outfit is seated again rather than lost. Removing a piece via the leave-behind/untick regenerate keeps it out, because the excluded ids never enter the generation pool.

### Tests
`npm run test:packer` +29 (placement, weather/activity bypass with non-pinned pieces still excluded, best-fit day, occasion fit not overridden, statement pieces split across days, overflow → `mustIncludeUnplaced` yet still packed, reshuffle guard both ways, pinned swim → matched complete suit on a no-swim activity, pins + destination closet together) — 102 total, verified deterministic over 10 consecutive runs. `npm run test:packsync` +9 (unused pin rowed, never deleted, unpinning restores normal deletion, at-destination pin not pulled, deleted-item pin skipped, array/Set/omitted input shapes) — 38 total. Full `npm test` chain and `npm run build` green.

## [Unreleased] — Black Cherry reads purple; sets sort by type and honour the colour filter — 2026-08-28

### Why
Owner reports: (1) her Black Cherry athleisure filtered as Red but the dye reads purple; (2) the set picker in the item editor came out in a random order; (3) the Sets view should lead with work sets and end with lounge/athleisure; (4) the colour chips did nothing in the Sets view.

### Changed
- **Colour** (`constants/color.js`): `Black Cherry` is now a shade of **Purple**. The compound name is its own colour — the bare shade `Cherry` and Burgundy/Wine/Oxblood stay Red. Two matching fixes make that hold: shade names are tested **longest-first** (the old insertion-order loop found the `cherry` inside `black cherry` and returned Red), and hyphens/underscores normalize to spaces so every spelling resolves. Migration `0024` clears the stale `color_family` on the stored rows; `effectiveColorFamily` already prefers the colour string, so filtering was right either way.
- **Set picker** (`EditItemView`): options sort alphabetically by the label the user reads (case-insensitive), unnamed sets last instead of under "U". The closet-scoping filter is unchanged.
- **Sets view sorting** (`features/closet/setType.js`, new): sets rank by what they're FOR — Work, Formal, Evening, Date Night, Travel, Vacation, Weekend, Casual, Seasonal, Other, then **Lounge & Active** last. The comfort bucket is derived (every member in Athleisure/Loungewear) and an explicit tag always beats it; multi-tag sets take their best rank; ties break by name with unnamed last. `By Type` is the new default sort. A–Z now shares the same name comparator, so unnamed sets stop sorting as the literal string "Set".
- **Colour filter in the Sets view**: the FilterBar chips stay visible there, so they now filter — a set matches when any member item does. The item grid's colour predicate (families **plus** the denim wash chips, which are not families) moved into one shared `matchesColorFilter` in `utils/item-helpers.js` and both call sites use it, so the two can't drift. The empty state now also fires when a colour filter is what emptied the list.
- **Migration 0025** — re-sweep of the 0023 Athleisure consolidation. 0023 cleaned the table, but the app ran the pre-merge build for ~2.5h afterwards: its pickers still offered the retired labels and its syncs wrote them back (14 rows had reverted to `Sports Bra`, plus `Skort`/`Pants`/`Long Sleeve`, and newly added pieces were created with the old names). The shipped build's `normalizeItem` closes the loop so a client can't push an old name up again. Also folds the Bottoms length axis (`Mini`/`Midi`/`Maxi`) where it had leaked onto Athleisure rows — both live examples are named "Skort" — and those aliases join `ATHLEISURE_SUBCATEGORY_ALIASES` so the client self-heals them too.

### Tests
New `scripts/color-family.test.mjs` (Black Cherry in every spelling → Purple, plain Reds unaffected, stale stored family overridden, no regressions elsewhere) and `scripts/set-sorting.test.mjs` (type order, tag-beats-derived, tie-breaks, shared colour predicate incl. a denim-wash case), both wired into `npm test`. Full chain + build green.

## [Unreleased] — Closet-scoped set picker; upload pipeline no longer freezes the page — 2026-08-28

### Why
Owner reports: (1) editing a garment while in the Arizona closet listed every NYC set in the Coord Set picker; (2) the bulk-add screen says "you can edit any field while waiting" but on iPhone nothing was tappable while photos processed.

### Changed
- **Coord Set picker** (`EditItemView`): sets have no closet of their own — they live wherever their member items do — so the picker now offers only sets with at least one piece in the garment's chosen closet (`form.closet_id`, re-scoping live when the Closet select changes). A cross-closet twin (duplicate.js copies `set_id`) correctly surfaces its set in both closets; the item's own set always stays listed. `EditItemView` keeps receiving the full wardrobe — scoping by the *item's* closet, not the device's active closet, is what makes editing an NYC item from Arizona behave.
- **Bulk-add pipeline** (`BulkAddView`): the freeze was real — every photo ran full-resolution main-thread pixel scans (remove.bg matte assessment + transparent-border trim on ~12MP images), all files concurrently, with multi-MB base64 strings re-rendering on each keystroke. Photos now downscale to `PHOTO_MAX_DIM` immediately after read (stored cutouts were capped there anyway, so nothing kept is lost), the full-res image never enters state, remove.bg and the detect call upload the small image, and at most 2 pipelines run at once (`withPipelineSlot`). Rows appear instantly with every field editable; the thumbnail fills in when the downscale lands. Save requires name + a landed photo so a still-empty row can't store an imageless item.

## [Unreleased] — Athleisure subcategory consolidation (plural-only) — 2026-08-28

### Why
Owner request: the Athleisure subcategory list had drifted into a mix of singular/plural and overlapping buckets. It is now exactly Dresses / Leggings / Long Sleeves / Short Sleeves / Shorts / Skirts / Sports Bras (plural-only, alphabetical).

### Changed
- **Taxonomy** (`constants/taxonomy.js`): retired labels map to their new buckets via the exported `ATHLEISURE_SUBCATEGORY_ALIASES` (Bra/Crop Top + Sports Bra → Sports Bras, Pants → Leggings, Skort → Skirts, Long/Short Sleeve → Long/Short Sleeves). New category-aware `getL3Options(category, l2)` keeps the Bottoms-only L3 axes (Jeans/Trousers/…, Mini/Midi/Maxi) from leaking into Athleisure — `getSubcatL2`, FilterBar's L3 chip row, and the builder's child chips all resolve through it now.
- **Client migration**: `normalizeItem` applies the alias map to Athleisure rows on every localStorage load and merge, so legacy rows read correctly everywhere before the DB is touched.
- **Migration 0023** (`0023_athleisure_subcategories.sql`): one guarded UPDATE rewriting `wardrobe_items` rows with `category='Athleisure'` per the same map.
- **Classifiers**: `getSleeveType`'s subcategory map speaks the plural names and now covers Athleisure (Sports Bras → sleeveless, Long Sleeves → long); `SLEEVE_SORT` gains the plural keys. Slot/role regexes (slotForItem, validator, collage, style filters) already match the plurals by substring — verified, comments refreshed.

### Tests
`taxonomy.test.mjs` grows alias/normalizeItem + getL3Options + getSubcatL2 coverage; style-filters fixtures and the matrix closet use the new names. Full battery + build green.

## [Unreleased] — Duplicate athleisure/lounge pieces into the other closet — 2026-08-26

### Why
Owner request: many athleisure and lounge pieces were bought in twos — one kept in NYC, one at mom's in Arizona — and cataloguing the Arizona twin meant re-photographing and re-entering it. She also asked that the option disappear once a piece has been duplicated.

### Added
- **Migration 0022** (applied live): `wardrobe_items.duplicate_of` (text — the base table's id column is text, FK → wardrobe_items ON DELETE SET NULL) — stamped on the copy, pointing at its source. This one nullable column is the whole "offer once" mechanism: the ⧉ button hides on any item that has a twin or is one, and deleting either side re-offers it on the survivor.
- **⧉ button on wardrobe cards** (Athleisure + Loungewear only — the categories she doubles; the gate is `DUPLICATABLE_CATEGORIES` in `features/closet/duplicate.js` if she wants more): two-tap confirm like delete, then the item copies into the other closet (NYC ↔ Arizona) with a fresh id, `duplicate_of` link, zeroed wear history, re-stamped created_at, and everything else verbatim.
- **`sb.copyImage`**: server-side Storage copy so the twin owns its own image object — deleting the original (which removes its image) can't blank the twin's photo. Falls back to sharing the source URL if the copy fails; thumbs regenerate lazily per the new id.
- Pure logic in `src/features/closet/duplicate.js`; insert rides the existing `addItems` path (optimistic state, pending_sync, sync flash — no new persistence code).

### Tests
duplicate 23 (new `npm run test:duplicate`, wired into the battery); full battery + build green.

## [Unreleased] — Multi-closet Phase B: trips bridge the closets, packing is outfit-first — 2026-08-25

### Why
Owner brief Phase B (owner: "Go ahead with phase B!"). Trips are the temporary bridge between closets: in Arizona she dresses from mom's closet + whatever she packed, as one flat pool; the packing list exists only because specific outfits need specific pieces.

### Added
- **Migration 0021** (applied live): trips gains `user_id` / `destination_closet_id` / `destination_city` / `status` (planning | active | complete — existing 4 trips backfilled); new `trip_items` (trip_id, item_id, status suggested | packed | left_behind, `outfit_ids` linking each piece to the outfits that require it).
- **THE pool rule** (`useVisibleWardrobe.js`, unit-tested): no active trip → active closet; active trip → destination closet ∪ packed items (suitcase-only when no destination closet). App's one scoping memo delegates to it; the header chip shows ✈ trip mode and explains that closet switches wait until the trip ends.
- **Outfit-first packing**: the trip packer and per-day AI generation prefer pieces already at the destination (`PREFER_BONUS` calibrated under occasion/capsule penalties, over tie-jitter/reuse); only what a look can't source there gets pulled from home. Pinning a trip records every pulled piece as a 'suggested' trip_item with its outfit links; TripModal's packing preview shows pulled-only + an "already at destination" count.
- **Packing checklist** (TripDetailView): tick = packed, untick = suggested (optimistic, reverting). **Unticking regenerates every outfit that depended on the piece** (pool = destination ∪ packed ∪ suggested minus it) and a single reconcile site (`packingSync.js`, 25 tests) keeps trip_items ≡ outfit references — a piece no outfit needs leaves the list (packed ones surface "no longer needed — unpack it"). Close suitcase = "Everything's packed" or "Close with N unpacked" (regenerates around them).
- **Trip lifecycle**: Start trip (blocks if another is active — strict read, fails closed) → ✈ active; Mark complete → **"Anything staying in <destination>?"** modal over packed pieces: flagged → left_behind + `closet_id` permanently moved to the destination closet; everything else needs no change (packing never moved closets). Pool reverts to the active closet.
- **🧳 badge** on wardrobe-grid cards for packed pieces during an active trip; **"⚠ split across closets"** flag on set cards whose members span closets (surface only — no auto-fix, no blocking).

### Review pass
Independent review found four issues, fixed: a pending reconcile could mutate a just-completed trip (status now read through a ref + effect dep), a reconcile upsert could clobber a concurrent 'packed' tick (existing rows now get outfit_ids-only PATCHes), the one-active-trip guard silently passed on read failure (now strict), and a third copy of the temperature-fallback chain (deduped).

### Tests
packing-sync 25, visible-wardrobe 12, trip-packer 73 (+12 preference); full battery + build green.

## [Unreleased] — Multi-closet Phase A: NYC + Arizona closets, one mode switch — 2026-08-24

### Why
Owner brief: part of the wardrobe lives at her mom's in Arizona (Scottsdale — confirmed with her). One wardrobe split across two rooms; the app should only show the room she's standing in. Phase A is the closets layer; Phase B (trips + outfit-first packing) follows after her report-back.

### Added
- **Migrations 0019/0020** (applied to live DB after a verified backup — `/backups/*_20260824T204441Z.json` + DB snapshots `*_backup_20260824`, counts 480/41/101 confirmed): `closets` table (NYC default + Arizona — Mom's, fixed ids, per-closet lat/lon/timezone) and `wardrobe_items.closet_id`, backfilled to NYC (480/480 verified), then NOT NULL with NYC default so the deployed client keeps working.
- **Header closet chip** — a mode switch next to the brand, not a filter: popover lists closets (✓ + city); switching flips the app's entire universe and persists per device (`atelier:active-closet:v1`).
- **One scoping point**: `closetItems` memo in App is THE place closet filtering happens; grid, search, FilterBar, sets, Style Me, planner, Home, Saved, Insights, Shopping, profile/discovery/vision/color views all consume it. Full `items` reserved for sync machinery and Settings' closet-agnostic orphan scan (`sb.fetchAll` stays unfiltered — mergeItems would prune other closets from the local cache otherwise).
- **Edit form "Closet" select** (moves a piece on save) and **bulk move**: Select toggle on the closet grid → tap-to-✓ cards → sticky bar "Move to <closet>" via one `id=in.(…)` PATCH (`sb.setClosetBulk`), optimistic with targeted revert on failure.
- **Weather follows the active closet** (`fetchClosetForecast`, per-closet cache keys): Style Me auto-chip, planner pill + day-assign suggestion (label now shows the closet's city), and Home's Back-in-Rotation season filter all read Scottsdale when the Arizona closet is active. Trip destination forecasts unchanged.
- New items (add/bulk-add) land in the active closet; `closet_id` missing locally = NYC.

### Out of scope (per brief)
Geolocation, outfit_logs changes, third closet types, anything in Style Intelligence/Shopping beyond scoping. Phase B (trips/packing) not started — trips table will be EXTENDED (owner-confirmed), not replaced.

### Tests
Full battery (19 suites) + build green.

## [Unreleased] — Sky-blue swatch fix; combos freed from the palette rule (chic-only, no neons) — 2026-08-20

### Why
Owner: "This isn't sky blue!" — the Sky Blue + Navy swatch rendered two navy dots. And a standing-preference correction: the Dark Winter palette must NOT constrain color pairings — only the garment nearest the face needs to flatter her coloring ("gray isn't my color, but gray pants under a burgundy top works"). Include every chic pairing; the only exclusion is neons.

### Fixed
- **`hexForColorLabel`**: exact-name lookup first, shades overriding same-named families, explicit entries for multi-word labels. The old longest-substring match resolved "Sky Blue" to the *Blue family's* anchor hex — which is navy. Tested (`Sky Blue ≠ #1B2A4A`).
- **Her hand-picked pairs are no longer hidden from Home's Color Stories** — the manual-list exclusion made favorites like Burgundy + Navy invisible (the exclusion survives only in Style Profile's add-suggestions, where duplicates are pointless).

### Changed
- **Combo taste rule rewritten**: any chic pairing qualifies; neons are the only exclusion; Dark Winter is explicitly not a constraint (her color-near-face heuristic recorded in the library header). Eight new combos including her requests — **Charcoal + Burgundy**, **Burgundy + Sky Blue** — plus Camel + Burgundy, Olive + Black/Ivory/Camel, Lavender + Charcoal. Library at 51; Home shows 8 stories. Hers today: Deep Teal + Navy, Burgundy + Navy, Cherry Red + Cobalt, Sky Blue + Navy, Burgundy + Sky Blue, Cherry Red + Blush, Navy + Blush, Navy + Black.

### Tests
coverage 13 → 15 (swatch hexes, no-exclude visibility); full battery (250) + build green; verified visually against her data.

## [Unreleased] — Color Stories: swatches only, more pairings; Shop Smarter to the bottom — 2026-08-20

### Why
Owner: the clothing thumbnails on Color Stories sometimes read as the wrong color (stored color vs photo mismatch) and weren't tappable — "omit the icons of clothing and just have the swatches"; she wants MORE chic pairings; and Shop Smarter should live at the bottom of Home.

### Changed
- **Color Stories are swatch-led now**: piece thumbnails removed; swatch dots enlarged (26px); an explicit "Tap a pairing and the stylist builds the look around it" hint added (the whole card was always tappable — now it says so). Six stories instead of four.
- **Combo library 29 → 43**: fourteen more Dark-Winter-safe pairings across seasons (Navy + Chocolate, Emerald + Black, Cobalt + Black, Wine + Fuchsia, Gray + Blush, Camel + Black, White + Cherry, Deep Teal + Navy, Plum + Blush, Espresso + Camel, Sky + Navy tonals, Emerald + Chocolate, Charcoal + Camel…). Her Home today: Deep Teal + Navy, Cherry Red + Cobalt, Sky Blue + Navy, Cherry Red + Blush, Navy + Blush, Navy + Black.
- **Shop Smarter moved to the bottom of Home** (after Back in Rotation) — dressing sections first, shopping last.

### Tests
Full battery (248) + build green; verified visually against her real data.

## [Unreleased] — Chat replies cut mid-sentence: Sonnet 5's default thinking rides max_tokens — 2026-08-20

### Why
Owner screenshot: every builder-chat reply cut off mid-sentence ("This whole chat is getting cut off"). Root cause (confirmed against the current API reference): **Sonnet 5 runs adaptive thinking by default even when the request doesn't ask for it**, and those invisible thinking tokens count against `max_tokens`. The chat's 600-token cap was mostly consumed by thinking; the visible reply got the remainder. Every `MODEL_STRONG` (Sonnet 5) call site with a tight cap had the same latent bug — including the 2026-08-19 evaluator "truncation" saga, which was this in disguise.

### Fixed
- **Builder chat**: `max_tokens` 600 → 4000 + `output_config: {effort: "low"}` — shallow thinking keeps replies starting fast (it's a conversation, not the evaluator) and the budget can no longer starve the visible text.
- **Evaluate look**: 1400 → 3000 (the JSON needs ~700 tokens; thinking needs the rest).
- **Shopping recs**: gaps 3000 → 5000, completions 2500 → 4000 (truncated tool input was burning the empty-retry).
- **Brand Atlas**: main run 8000 → 10000, finish-round 2500 → 4000 (search results AND thinking ride the output budget).

### Notes
- All raw-fetch call sites on `MODEL_STANDARD` (Sonnet 4.6) are unaffected — that model only thinks when asked.

## [Unreleased] — Round 3: color stories are styleable clothes only; occasionwear rests; Gap Analysis on Home — 2026-08-20

### Why
Owner's screenshot review of round 2: the same pink blouse fronted two color stories, "Cobalt" was represented by an athletic dress and "Forest" by leggings + a sports bra, the challenge suggested a cocktail dress she'd only wear to fancy events, and "gap analysis still missing" — it was buried in Settings → More Tools where she never found it.

### Fixed
- **Color-story matching now counts styleable pieces only**: new shared `isComfortCoded` (item-helpers — activewear brand / comfort-coded name / her own formality ≤2) + a category gate (no Athleisure/Lounge/Swim/Occasionwear) applied inside `comboOwnership`, so a pairing can neither qualify NOR be illustrated by activewear. With her closet: Forest + Burgundy correctly disappears (its green side was leggings), Navy + Black takes the slot. Shoes/bags/accessories stay eligible — a navy bag legitimately carries a navy story.
- **Story exemplars dedupe across cards** — the same blouse can no longer front two pairings.
- **Occasionwear excluded from resurface surfaces** (Back in Rotation + challenge + try-instead): cocktail dresses and gowns rest by design. Her resting pool: 26 → 19.
- **"Try instead" swaps stay within the garment's L2 group** — a pencil skirt's alternatives are skirts, not shorts.
- **"PLANNED FOR TODAY · Today" redundancy dropped.**

### Added
- **SHOP SMARTER cluster on Home**: Brand Atlas + a new **Gap Analysis** entry (it now opens Shopping directly — previously reachable only via Settings → More Tools). Both rows render from local data; verified via the Playwright harness that the tap lands on the numbers panel — with her real closet it opens on "Bags: no navy · white · green".
- Coverage-panel failures now log to console instead of silently rendering nothing.

### Tests
- Full battery (248) + build green; Home and Shopping verified visually against her real data (mocked-network Playwright harness).

## [Unreleased] — Round 2 on the Home/chatbot audit (owner feedback, same day) — 2026-08-20

### Why
Owner reviewed the deployed build and was unimpressed, with specifics: still a big blank spot on Home; Brand Atlas ran long then failed; resurface suggestions included tees/lounge/swim/athleisure and weren't weather-relevant; Color Stories "lame and seriously lacking"; Style Profile belongs in Settings with her measurements; "gap analysis didn't move". This round was diagnosed with EYES: her real closet/plans/logs were exported and the app rendered locally under Playwright with the network mocked — the before screenshot showed a 4,120-px page whose bottom third was a wall of 12 huge white resting-item cards, plus a duplicate REDISCOVER strip inside the review card.

### Fixed
- **The blank spot**: Back in Rotation is now ONE compact horizontal scroller (88-px tap-to-style tiles, cap 10) instead of a 12-card grid; the duplicate REDISCOVER strip in LookBackCard is gone (it repeated the same resting pieces). Page height with her real data: 4,120 → 2,899 px.
- **Brand Atlas failure root-caused from `ai_errors`**: the run died at `stop_reason: max_tokens` — web-search calls and results ride the assistant turn's OUTPUT budget, and 3,000 tokens were spent before the final JSON began. Now: max_tokens 8000, searches capped at 4, `pause_turn` continuation loop (≤3 rounds), and a tool-free "finish the JSON now" recovery round when the budget still runs out.
- **Resurface suggestions**: new shared `isResurfaceCandidate` (recapData) — no T-Shirts, no activewear brands (FP Movement, PopFlex, Beyond Yoga…), no comfort-coded names (hoodie/legging/skort/zip-up/swim/lounge…), nothing she filed at formality ≤2 — applied to Home's Back in Rotation AND the recap's challenge + try-instead alternatives. Her resting count went 108 → 26 truly restyle-worthy pieces. Weather relevance is now guaranteed: live forecast bucket when available, month-based NYC bucket (`seasonalBucketForDate`) otherwise — a failed forecast fetch can no longer surface August wool.

### Changed
- **Color Stories**: combo library 16 → 29 pairs (rich summer + transitional additions in the Dark Winter register); stories blend the current AND upcoming season (late August already whispers fall); chromatic pairings hard-outrank all-neutral ones (Black + White can't lead); each card now shows up to 3 of HER actual pieces that make the pairing; four stories instead of three. With her closet today: Cherry Red + Cobalt, Cherry Red + Blush, Navy + Blush, Forest + Burgundy.
- **Style Profile moved to Settings** (owner: "settings is a better home for it along with my measurements"): first-class "Style Profile & Measurements" card at the top of Settings; Home card removed; About Me retitled "About Me & Measurements"; Back returns to Settings. (This reverses the 2026-08-19 "Inside Home" placement at her explicit request.)
- **Gap analysis shows its math**: new WHAT THE NUMBERS SAY panel in Shopping's gap tab — missing core colors per anchor category (with swatches), pairings one purchase away, texture holes for the season — rendered deterministically the moment the tab opens, before any AI runs. The gap prompt now HARD-requires ≥2 recommendations drawn from the coverage lines and ≥1 from the pair unlocks when they exist.

### Tests
- coverage 10 → 13 (nextSeason/bucket fallback, chromatic ranking, `isResurfaceCandidate`); full battery (248) + build green; before/after verified visually against her real data via the mocked-network Playwright harness.

## [Unreleased] — Smarter Home + period reviews, coverage-driven gap analysis, builder-chat overhaul, AI readiness audit — 2026-08-20

### Why
Owner audit of the Home Screen and the builder chatbot: the not-used list was "repetitive and not seasonal", color pairings had to be typed by hand, the gap analysis "frankly sucks — I don't have a navy bag, why doesn't it suggest that?", she wants month/quarter/year reviews of her best outfits, and the Build-me chat "can't see" outfit edits, asks where she's going with Work already selected, has no rich text, and is slow. Plus: in-fashion color blocking, texture gaps, a color/category audit so the AI can read everything, and a speed pass.

### Added
- **`utils/wardrobe-coverage.js`** (pure, `npm run test:coverage` 10) — deterministic closet analytics: core palette with dominant shades, **color × category coverage** (a core color missing from an anchor category — the "no navy bag" detector), **texture inventory** vs a canonical seasonal roster, **auto color pairs** (in-fashion combos ∩ closet, manual-pair aware), **pair unlocks** (pairings one purchase away), date-seeded `rotateDaily`.
- **`constants/fashion-combos.js`** — 16 curated in-fashion color-blocking pairs (quiet-luxury register, Dark Winter + warm-exception palette, season-tagged, one-line editorial notes) + the 16-texture seasonal roster.
- **Home · Color Stories card** — up to 3 in-fashion pairings her closet supports right now, with swatches and the editorial why; tap → Style Me pre-briefed to build around the pair. Zero AI calls, zero typing.
- **Month / Quarter / Year in review** — LookBackCard grew a period toggle (30/90/365-day windows through the same `buildRecap`); new `periodStats` (distinct garments worn + closet-utilization %, loved count, worn color story, top pieces with wear counts). The most-stylish judge now reads her **style fingerprint**, is period-aware, favors range across winners, and caps candidates at 80 (hearted always kept) so a year window can't blow the prompt.
- **Style Profile · AI Readiness card** (`features/profile/dataAudit.js`, `npm run test:audit` 7) — the color & category audit: readiness % (critical-clean rows), per-issue counts (unreadable color, missing/off-taxonomy subcategory, no photo, missing material/formality, notes over the classifier cap), and a flagged-pieces list that opens each item in the editor. Critical issues (break AI reads) rank above enhancers.
- **Style Profile · "In fashion now" pair suggestions** — auto-pair chips with swatches; one tap promotes one to her standing list.

### Changed
- **Home "Neglected" → "Back in Rotation"**: season-filtered by today's NYC bucket (`filterByWeather` — August never nags about resting wool) and rotated daily (`rotateDaily`), with the bucket named in the header; the section (and the old always-rendered empty gray box — the layout gap) disappears entirely when there's nothing to say.
- **Gap analysis rebuilt around computed coverage signals**: the prompt now carries HER CORE PALETTE, the COLOR × CATEGORY COVERAGE matrix, texture coverage for the season, IN-FASHION PAIRINGS ONE PURCHASE AWAY, and her style fingerprint — with instructions that a core color missing from an anchor category is the sharpest gap and that data-backed reasons must be cited. "Complete a Look" gains the fingerprint too.
- **Builder chat overhauled** (`builderChat.js`): the CURRENT LOOK block is rebuilt on **every turn** and rides the latest message — mid-conversation edits are finally visible (the old code snapshotted context onto the first message only); the builder's occasion/weather chips are in the brief (no more "where are we headed?"); context adds fingerprint + About Me silhouette + color pairs (manual + auto); persona raised to the senior-stylist register on `MODEL_STRONG`; responses **stream** token-by-token; light **markdown** renders via new dependency-free `MarkdownLite`; persona + closet live in a **cached system block** (byte-stable per session) so follow-up turns are fast and cheap; dead `temperature` param dropped.
- **Auto color pairs feed every AI surface**: Style Me (`autoPairs` on style prefs → new prompt block, dynamic body only — no preamble cache invalidation), Evaluate look (via `closetItems`), trip-day generation, and the builder chat. Manual pairs always lead; auto pairs are framed as of-the-moment options.

### Performance (HANDOFF-deferred levers, shipped)
- **`user_settings` mount reads**: first getter kicks off ONE `key=in.(api_keys,style_fingerprint,rotation_state)` fetch; each key served from it exactly once, then per-key fetches as before (refresh flows stay fresh). 3 GETs → 1 on cold start.
- **EditorialCollage**: one shared `matchMedia` + one listener app-wide (was one per instance — 42 in the calendar grid).
- **`judgeMostStylish` dynamically imported** on tap — recapAI (and its toolUse/coerce chain) left the cold-start chunk (`recapAI` is its own ~2.6 kB chunk now).

### Added (same session, owner follow-up request)
- **Brand Atlas** (`features/discovery/`, lazy ~6.8 kB chunk; `npm run test:brands` 5) — "find new, unique and lesser-known brands I would love … can that live in the home page or will it get too heavy?" It lives on Home WITHOUT the weight: the Home card renders only the **cached** result (zero AI calls, zero network — the cache rides the existing settings mount batch); a scouting run happens only on an explicit tap inside the view. Each run sends her deterministic taste profile (owned-brand census, core palette, texture profile, fingerprint) to `MODEL_STRONG` with the **web search server tool** (max 6 searches) so finds are current, real, international, and purchasable — with a graceful no-web fallback (flagged in the UI) if the org's key lacks the tool. Results persist cross-device (`user_settings.brand_discovery`); "✕ not for me" dismisses a brand permanently and excludes it from every future run; owned brands are always excluded. Tolerant last-array JSON parse (`parseBrandDiscovery`), parse failures log `brand_discovery:parse` with the raw text.

### Added (same session — AI-readiness data fix executed IN PRODUCTION, owner request "can cowork fix the flags?")
- **`stylist_line` (migration 0018 + backfill)** — the designed end state of the notes policy: a curated ≤200-char line stored next to the full product copy. `classifierNotes` prefers it; new **`promptNotes(item)`** helper (line → else digest) now feeds formatInventory, builder chat, Evaluate, and trip-day prompts; EditItemView gets a "Stylist line · what the AI reads" field; the AI-readiness audit treats a row with a line as notes-readable. **All 64 long-notes rows got hand-curated lines** written from their own copy (fabric, silhouette, occasions, seasons, vetoes like "NOT for work" preserved; classifier-keyword hygiene — no other-garment mentions that trip weather/statement checks). Notes column untouched — copy stays for display, search, and vision.
- **Production data fixes (all snapshotted first in service-role-only `readiness_backup_20260820`; purge after a quiet month):** 8 unreadable colors resolved (Brew tights → Brown; Platinum → Gray; Skin-Tone/Natural/houndstooth → Neutrals; Eden set backfilled Black/Knit from its own notes) and "IMG 9375" renamed to the Minnie Mouse T-Shirt it is (color deliberately left for her — the one remaining critical flag); the off-taxonomy "Pouch" bag filed as Clutch; **467 `color_family` values normalized** to the app parser's exact output (legacy plurals like "Blacks"/"Reds & Burgundy"/"Denims" + nulls → canonical families; FP Movement "Dark Shadow" corrected to Gray per her own notes); **87 missing materials filled** from each row's own name/notes via a priority-ordered fabric lexicon (cashmere → … → knit; faux-guarded leather/suede; T-shirts default to cotton jersey). 67 materials remain genuinely unstated — left blank rather than guessed.
- **Deliberately NOT touched: the 305 missing formality tags.** `f#` is her curated taste signal; bulk-guessing it would pollute every prompt that reads it. The audit card lists them; a propose-and-approve pass is on offer if she wants one.

### Watch
- Ask her: does Home feel smarter (seasonal rotation, Color Stories), do the period reviews read true, does the gap analysis now name the navy-bag class of gap, and does the builder chat finally track her edits and register high-end?
- **Post-data-fix:** her next Style Me taps read a closet that's 99.8% color-readable with 64 newly classifier-visible pieces (the ponte/silk/blouse workhorses) — looks should get noticeably sharper about occasions and seasons. If a stylist line ever steers a piece wrong, edit it in EditItemView (it outranks notes for the AI).
- **Brand Atlas first run**: if it errors mentioning the tool, her API key's org doesn't have web search enabled (console.anthropic.com → toggle web search); the no-web fallback still works but says so. If the finds feel off-register, the levers are the scouting prompt's register paragraph and `max_uses`.
- `FASHION_COMBOS` / `TEXTURE_ROSTER` are the editorial knobs — refresh seasonally, keep the register quiet-luxury and Dark Winter-safe.
- Chat markdown is deliberately minimal (bold/italic/lists). If she wants tables or links, extend `MarkdownLite`, not the prompt.

## [Unreleased] — Style Profile surface (roadmap B) + owner-approved schema drops — 2026-08-19

### Why
Roadmap B from the owner's 2026-08-08 survey — the last unstarted item on her agreed A2→A4→A5→B order: taste surfaces were buried in Settings between API keys and photo-batch tools. She picked the placement in this session's survey: **inside Home**. The same survey approved dropping the dead database schema (handoff open item 6).

### Added
- **`StyleProfileView`** (`src/features/profile/`, lazy chunk) — her stylist's file on her: (1) **Your Stylist's Read** — the fingerprint, its date + source count, and a new freshness line (*"N new looks since"* = current log count vs `source_count`) so drift is visible before the 10-look auto-refresh fires; refresh button moved from Settings. (2) **Color Pairings** — the pairs editor + style modes moved from Settings, plus **suggested pairs derived from her loved looks** (deterministic, zero AI calls: non-neutral color families that co-occur inside hearted looks and aren't already on her list; one tap adds them). (3) **About Me** — the six fields moved from Settings, always expanded.
- **Home entry card** — "✦ YOUR STYLE PROFILE" under the Style-me CTA, teasing the first two lines of the fingerprint (or an invitation when none exists). Verified in Playwright at phone viewport: card renders, opens the view, all three sections render, Back returns to Home, zero console errors.
- **Migration 0017** (`drop_dead_schema`, applied to production via MCP): drops `moodboards`, `look_feedback.mood`, and `wardrobe_items.primary_color_hex/secondary_color/secondary_color_hex/thumbnail_url` — all zero-code-reference (grep-verified same day), **owner-approved by survey**. Live values (1 moodboard, 5 moods, 157 color hexes) snapshotted into service-role-only `dropped_columns_backup_20260819` first; drop the backup after a month or two of nobody missing it.

### Changed
- **Settings is plumbing-only now**: Style Preferences / Style Fingerprint / About Me cards removed; a "Style Profile — now on Home" pointer sits at the top of More Tools. Keys, photo tools, orphan recovery, and data tools stay put.
- Persistence unchanged: prefs + About Me still per-device localStorage via storage.js; fingerprint still `user_settings`. Generation reads (`loadStylePrefs`/`loadAboutMe` at generate time) untouched.

### Watch
- Ask her whether the Home card + profile page feel right, and whether the loved-look pair suggestions surface anything true (they need ≥1 loved look with 2+ non-neutral-family pieces to appear at all).
- **Remove.bg: she answered "not sure — remind me later."** When she next hits a washed-out cutout (the gate now names the Remove.bg error), remind her the fix is checking credits/key at remove.bg.

## [Unreleased] — Evaluate look survives truncation; backend cleanup pass — 2026-08-19

### Why
Owner screenshot (03:19): "**Could not parse evaluation response**" on ✦ Evaluate look. The 08-19 evaluator rework raised the response contract to ~600–700 tokens of JSON but left `max_tokens` at 900 — a generous evaluation gets cut mid-JSON, and the old parser demanded one complete `{…}` block, failing wholesale with the score sitting right there. The path also never logged, so the failure left nothing to diagnose. Separately, the owner asked for a backend cleanup pass (dead code, inefficiencies); two full audit sweeps ran over `src/` and every finding was verified in code before acting.

### Fixed
- **Evaluate look**: `max_tokens` 900→1400; new pure `parseEvalResponse` (`features/builder/evalParse.js`, `npm run test:evalparse` 9) — fence/prose tolerant, structural repair via coerce-shapes' `parseLooseJson`, field-level salvage for mid-string truncation (cut-off sentence trimmed to a whole word, half-finished tips dropped). Total parse failures now log `evaluate_look:parse` with `stop_reason` + raw text (the replay protocol finally has payloads here); tolerant parses log `evaluate_look:recovered`. The user-facing error is now actionable ("came back garbled — tap Evaluate look again").

### Changed (performance — same behavior, verified by the full battery)
- **`itemIdIndex(items)`** (item-helpers): WeakMap-cached id→item Map keyed on closet-array identity; `resolveItemIds` now uses it (App treats the closet immutably, so identity is a correct key). Callers resolving many looks stop paying ~470 Map inserts per call.
- **Validator lookups are O(1)**: `resolveLookItem` (funnel for ~25 checks per look, every streamed look + retry + salvage) and both full-`idMap` scans (`eligibleIncludeShortIds`, `eligibleShortIdsForSlot`) now use the index instead of `allItems.find` per id.
- **Hot render paths converted to `resolveItemIds`/memo**: calendar month grid (42 cells × ~470 scans per render), DayModal + saved-look list, TripDetailView `resolveItems` + packing list, HomeView today/upcoming plans, LookBackCard, SilhouetteBuilder `pickedItems` (now `useMemo` — was rescanning the closet per drag frame), stylist.js history/shopping sites.
- **App landing grid**: Recently-Added/Needs-Categorizing lists are `useMemo`'d (were filter+date-sorting the whole closet inside JSX on every App state tick, two `Date` allocations per sort comparison); piece-favorite checks go through a memoized `Set` (`favPieceIds`) instead of `favorites.some` per card.
- **FilterBar**: brand list memoized (every keystroke in brand search re-scanned + re-sorted the closet).
- **Mount fetch dedupe**: `sb.getStyleFingerprint` and `sb.fetchLookEdits` share in-flight promises (each was fired twice concurrently on App mount). In-flight only — cleared when settled, so Settings' refresh and post-save re-reads still hit the network.
- **stylist.js**: the three hand-copied look-exemplar blocks (loved/disliked/recent-combos) collapsed into one `describeLookLine` helper — same output strings, byte-identical prompts.

### Removed (dead code — every removal verified at zero reference sites)
- `generateValidatedLooks`' `prompt` back-compat param + branch (no caller passes it); validator's shadowing `coerceLooksShape` export renamed to internal `coerceLooksShapeLogged` (the imported one lives in coerce-shapes.js); `ValidationError` de-exported (App matches `e.name`, nothing imports the class).
- LookCard's unreachable legacy fields (`look.jewelry`/`accessories`/`why` — no producer since the LooksTool schema); App's normalized `colorStory`/`reasoning` look fields (zero consumers); `buildStylingPrompt().fullPrompt` (eagerly concatenated the whole preamble per call, zero consumers) + its stale doc lines; App's dead `TEMPS` set; `sb.updateItemLastWorn` + `sb.fetchAllTrips` (both superseded, zero callers); two unused map indices.
- 22 exported-but-never-imported symbols de-exported (storage keys, `STORAGE_HEADERS`, `TZ`, `STYLING_STATIC_PREAMBLE`, `summarizeInventory`, `friendlyApiError`, etc.) — bindings kept, module surface honest. Test-only exports deliberately kept.

### Verification
- Full battery green (now 15 suites incl. test:evalparse 9 + test:matte 7) + build clean. `STYLING_STATIC_PREAMBLE` string byte-identical — no prompt-cache invalidation.

### Deferred with reasons (see HANDOFF)
- Saved-tab views (`LooksView`/`OutfitHistory`/`FavoritesView`/`PlannerWrapper`) each refetch `outfit_logs`/plans App already holds — consolidating changes data-freshness semantics; documented as the next efficiency lever, not done blind.
- The OutfitHistory/ItemWearHistory plan-merge twin, the shared search-semantics twin, and Settings' two batch-loop scaffolds — behavior-sensitive extractions, each needs its divergent flags preserved.

## [Unreleased] — Background removal rejects ghost mattes; Remove-Background is re-runnable — 2026-08-19

### Why
Owner screenshots (3:14 AM, "Leather Work Tote"): background removal on a brown leather tote "succeeded" but returned a **ghost matte** — handles fully opaque, the entire body at ~15–20% alpha — previewed as a washed-out white ghost with the success message "✓ Background removed. Tap Save Changes to keep it." One tap from overwriting the only copy of the photo (originals aren't kept). Confirmed in the DB that she did NOT save it (the row still carries fresh-upload flags and the original image). Three compounding gaps: no matte-quality check anywhere in the pipeline; the trim then clips wherever ghost alpha dips below the bbox threshold (the bag's fading bottom edge); and after any removal the button locks to "✓ Background already removed" — a bad result dead-ends with no retry short of re-uploading. The likely producer is the @imgly in-browser fallback (its known failure mode on large uniform regions), which runs **silently** whenever Remove.bg fails — she can't tell quality dropped because a key/credit problem swapped the engine.

### Added
- **`assessAlphaMatte` (utils/alpha-matte.js, pure + node-testable)**: verdict on a cutout's alpha channel. Rejects "ghost" (majority of visible pixels semi-transparent AND almost nothing solid: `partialFraction > 0.6 && opaqueFraction < 0.25`, or no pixel above ~78% alpha) and "empty". The two-sided test is deliberate: legitimately sheer garments (organza, hosiery) carry large semi-transparent panels but always keep solid structure (seams, hems, plackets), so they pass. Thresholds are exported knobs. `assessCutout(dataUrl)` in images.js is the canvas-side wrapper; unreadable pixels return null and **fail open**.
- **Quality gate in `stripBackground`** (lib/bgRemoval.js): every successful removal is assessed. A ghosted Remove.bg result falls through to imgly; a ghosted imgly result is rejected and the ORIGINAL photo kept (`has_bg: true`). All three call sites (EditItemView, BulkAdd, Settings batch) already treat `has_bg: true` as "removal didn't happen", so the gate needed zero call-site changes. The result now carries `reason` ("bad_matte" | "failed" | "no_remover") and `rmbg_error` (Remove.bg's own failure message) so the UI can say what actually went wrong.
- `npm run test:matte` (7) in the battery — includes the ghosted-tote shape, the sheer-garment allowance, and the fail-open cases.

### Fixed
- **EditItemView Remove-Background dead-end**: the button is no longer disabled after a removal (`✓ Background already removed`) — it stays live as "↻ Re-run Background Removal", so a bad cutout can be re-run in place. Failure messages are now reason-specific: a rejected ghost matte explains the original was kept, and any Remove.bg API error (credits, key) is surfaced verbatim instead of silently swapping to the lower-quality local engine.

### Watch
- If she reports the removal "refusing" on a piece, check whether it's the gate rejecting genuinely bad mattes (working as intended — the fix is Remove.bg credits/key for a cleaner engine) vs a false rejection of an unusual sheer piece (then loosen `GHOST_PARTIAL_MIN`/`GHOST_OPAQUE_MAX` in alpha-matte.js).
- The tote item (`item-1787123664680-0cxkgteg25qu`) still has its background (`has_bg: null`); once this deploys she can tap Remove Background again — with a working Remove.bg key it should cut cleanly.

## [Unreleased] — Include Blazers is an instruction; sandal-forms banned from Work; "NOT FOR WORK" notes enforced — 2026-08-19

### Why
Owner screenshots, three misfires in one Work + Hot tap, choices confirmed by her survey answers:
1. **"Include Blazers" produced zero blazers.** Hot removed every blazer that isn't explicitly a light fabric (of her 15, only the cotton one qualifies) and the INCLUDE prompt line literally said "when weather rules it out, skip it". Her answer: *"I selected it, not as a suggestion. I need to cover my shoulders at work. This is what I mean by 'be smarter'."*
2. **A heeled thong sandal reached a Work look.** The Work sandal ban tests the literal "Sandals" subcategory; her Schutz "Leather Mules" are filed under Kitten (and the Marc Fisher heeled thong under Block), so the ban never saw them. She chose: ban all open sandal-forms from Work.
3. **The same shoe's note says "NOT FOR WORK" — ignored.** Notes reach the prompt as context but no mechanism enforces a negative occasion note. She chose: "not for work" blocks Work AND Work Dinner.

### Added
- **`checkIncludeToggles` (hard) + `salvageByAddingIncludes`** (styling-validator): every look must carry a piece matching each active include-mode toggle whenever eligible candidates exist in the sampled inventory (requirement caps at the candidate count; zero candidates → no failure, never an error wall). The salvage mirrors `salvageByAddingShoes` — a look lacking the layer gets an unused eligible candidate added (running before the shoe salvage, tolerating a still-pending shoes failure so a look missing both completes). The streaming gate includes the check so a blazer-less look can't stream to screen and dodge it.
- **Include-toggle weather machinery**: the sampler re-unions a toggled type's lightest members past the weather gates until ≥3 candidates (one per look) exist — heavy/winter pieces only as last resort — and exempts them from rotation-drop; `checkWeatherCompliance` exempts include-matched items (same principle as named pieces: the toggle is her call, the prompt teaches lightest-option style-for-the-heat). New `activeIncludeTypes`/`matchesActiveInclude` helpers in style-filters. The INCLUDE prompt line rewritten from "skip it when weather rules it out" to a firm per-look instruction that outranks the weather guidance for that one layer.
- **`isSandalFormItem` / `SANDAL_FORM_RE`** (item-helpers): shared open-sandal-form matcher — subcategory "Sandals" OR sandal/slide/thong/flip-flop in the NAME or CURATED NOTES, category-gated to Shoes. Bare "mule" deliberately doesn't match (a closed-toe mule isn't an open shoe; hers match via their own "thong sandal" wording).
- **`banned.sandalForms` occasion flag** (styling.js — Work + Work Dinner only): enforced in the sampler's step-1 ban and `checkOccasion`, with the same Only-toggle/named-piece rescues as subcategory bans. Dinner/Occasion deliberately keep the literal ban — her notes vouch heeled thong sandals "for dinners in warm weather".
- **`noteVetoesOccasion`** (closet-sampler): her own curated note can veto a piece OUT of an occasion — "not for work", "no work", "never for the office" (per her answer, work wording covers Work Dinner too; every occasion has aliases, e.g. "not for dinner"). Hard pool removal; product copy (>200 chars) can't veto; literally naming the piece in the request box still overrides.

### Changed
- Sandals filter chip now uses `isSandalFormItem` (notes-aware), so "No Sandals" finally covers the Kitten-filed mule; the cool/cold weather gates (sampler 3a, `filterByWeather` Mild/Cool/Cold, validator `lightOnly`) are form-aware the same way.

### Verification
- test:validator 34→42, test:filters 38→41, test:notes 21→25; full battery + build green. End-to-end sampler sim (her exact closet shape): Work+Hot pool excludes the mule, keeps it for Casual, and carries 3 blazers (cotton+crepe+poly, wool held back) with the toggle on.

### Watch
- Her next "Include Blazers" tap in any weather should produce a blazer in EVERY look; `stylist_outfit:include_salvage` rows appearing occasionally = safety net working, a spike = the prompt line isn't landing.
- If she ever wants a mule/thong at Work Dinner after all, the lever is removing `sandalForms` from Work Dinner's banned block — one line.
- Note vetoes are sampler-only: the manual builder and evaluator deliberately still allow a vetoed piece (her hands, her choice).

## [Unreleased] — Evaluate look works again: sampling param removed — 2026-08-19

### Why
Owner screenshot: tapping **✦ Evaluate look** in the builder surfaced "`temperature` is deprecated for this model." and no evaluation. The evaluator's rewrite (#184) moved it to MODEL_STRONG (Sonnet 5) but kept its `temperature: 0.6` — Sonnet 5 removed the sampling params, so the API 400s and `friendlyApiError` passes the raw message through to the UI. Same class of break the stylist pipeline already dodged on Opus 4.8 (see the comment at styling-validator.js' streaming call).

### Fixed
- **`evaluateLook.js` no longer sends `temperature`** — the call succeeds on Sonnet 5 again. Look-evaluation variety was never the point of the setting; the read is deterministic-ish by nature.

### Changed
- **`anthropicFetch` self-heals removed sampling params**: a 400 whose message names `temperature`/`top_p`/`top_k` while the request body carries one now strips all three and retries once (no transient-retry slot consumed) instead of surfacing an error the user can't act on. This future-proofs the two call sites that still legitimately pass temperature to models that accept it today — builderChat (Sonnet 4.6) and autoDetectItem (Haiku 4.5) — against the next model-constant bump.

### Verification
- Full battery + build green.

## [Unreleased] — "In Your Looks": tap a garment, see when you wore it — 2026-08-19

### Why
Owner request: "when I click a garment from my closet, see the outfits I already wore and saved with that piece… organized, with the date I wore it so I don't repeat too often." Zero AI tokens — it's a pure data view over `wearData.logs`/`wearData.plans` that App already fetches (no new network calls, no schema changes). Also fixed on the way: the "+ Create new set" dead-end from stale PR #151 (open item 10).

### Added
- **`ItemWearHistory.jsx`** — read-only "In Your Looks" card in EditItemView (after Coord Set): a summary line (worn N days · last date + days-ago), a **WORN & PLANNED** section merging dated `outfit_logs` with planner pins (deduped by date+item-set signature, mirroring OutfitHistory; FUTURE pins surface too, flagged `PLANNED` — "you're already wearing this Friday" is exactly the don't-repeat signal), and a **SAVED LOOKS** section (undated logs). Each row: friendly date, days-ago, occasion tags, and a 40×50 thumbnail strip of the OTHER pieces in the look (category-ordered, +N overflow). Sections preview 4 rows with show-all toggles; the card renders nothing for a piece with no history.

### Fixed
- **"+ Create new set" now visibly works** (EditItemView): the freshly minted set renders as its own select option ("✦ New set — saves with this item", live-updating to the typed name) instead of silently falling back to "— Not part of a set —", and an inline **Set name** field appears for any linked piece — the name persists on Save via a new `onSaveSetMeta` prop → App's existing `updateSetMeta`. Switching sets syncs the name field; clearing resets it.

### Changed
- SavedLookCard's hand-rolled id resolution (double `find` per id) replaced with the shared `resolveItemIds` (open item 5, opportunistic); the set-options builder in EditItemView now counts pieces in one pass instead of a filter per set.

### Verification
- Full battery + build green; Playwright smoke against the dev server with stubbed Supabase REST — screenshots confirm the card's layout, the PLANNED pill, days-ago labels, thumbnail sizing, and the new-set naming flow end to end.

## [Unreleased] — Named pieces beat the weather filter; heat looks read light — 2026-08-19

### Why
Owner screenshot, minutes after the #184 deploy: 'include my Dark Lotus Trousers "Terena Stretch Virgin Wool Pants"' on Work + Hot produced a look without the pants — and a red top over forest-green trousers, which she called "much too dark for hot… I don't want any hard rules. I just want it to be smarter!" Two gaps: (1) the weather filter's name-based wool test removed her LITERALLY-NAMED pants from the pool before force-include ran, so her request styled without its subject (the exact case flagged in the #184 notes); (2) nothing anywhere taught the stylist that a heat look should read light — fabric rules governed weight but not palette.

### Changed
- **Literal name matches now clear the weather gates** (closet-sampler step 3): items in `nameRescueIds` are re-unioned into the pool after `filterByWeather` and the step-3a gates — naming a piece is an unambiguous instruction, on a par with the existing occasion-ban clearance. GENEROUS free-text matches still weather-filter ("theory trousers" won't resurrect wool in August; the full quoted name will). `checkWeatherCompliance` exempts force-included IDs at every call site (terminal, streaming gate, swap-salvage probe) so the rescued piece can't become retry-bait, and the EXPLICIT-REQUEST OVERRIDE prompt block now tells the model to style AROUND a weather-awkward named piece (lightest partners, bare shoe, no extra layers) instead of dropping it. Active "No …" toggles still always win.
- **☀️ HEAT/WARM PALETTE steering** (dynamic weather blocks, explicitly taste-not-ban): hot looks ground in light tones (white/cream/ivory/camel/soft grey/fresh color); ONE deep winter shade may anchor, but mostly-dark and dark-on-dark stories are named as wintry and steered to rework toward light. Softer variant for Warm. No validator changes — a shown look still always beats an error.

### Notes
- Tests: `test:freetext` 11→14 (named-wool survives Hot + is force-included; generous match still filtered; no-request unchanged), `test:validator` 35→36 (forced winter piece passes Warm, unforced still fails).

## [Unreleased] — "Theory trousers" actually get styled; the evaluator grows up — 2026-08-19

### Why
Two owner reports. (1) "I just ran 3 style me prompts to include a pair of theory trousers and none of them yielded outfits with the pants." Root cause: `matchesFreeText`'s brand-anchored fallback required "one field hit" but the brand token itself counted as that hit — so "theory trousers" force-included **all ten** of her Theory pieces (blazers, dresses, tops, the trousers), and the "at least one must appear" rule was satisfiable by the blazer. Three taps, zero pants, no validation errors. (2) The evaluator's text was cutting off (hard 120/160-char slices, mid-sentence), it scored looks down for weather, and it judged Work looks on a bag she parks at her desk all day.

### Fixed
- **Brand-anchored matching is precise** (closet-sampler.js): the fallback now needs a field hit BEYOND brand ("theory trousers" pins only the trousers); a brand-only request ("style me in favorite daughter") still means "anything of theirs". The multi-token rule also requires ≥2 distinct **tokens** to land, so a lone garment noun hitting the naturally-redundant subcategory+name pair can't fake the multi-field signal — and tokens fall back to their singular stem so "theory pants" lands on an item named "Marcee Pant".
- **Evaluator text no longer truncates**: headline/works/tips were hard-sliced at 120/160 chars (that was the "cut off"); caps are now generous safety rails only, and `max_tokens` 500→900.

### Changed
- **A requested piece anchors EVERY look**: the MUST-INCLUDE prompt block now demands each look be built around one of the matched pieces, and force-included IDs are exempt from the one-item-one-look rule ACROSS looks (within-look duplicates still fail) — `checkNoDuplicates`, the dedupe salvage, and the streaming gate all share the exemption, so "style my trousers" with two pairs and three looks restyles the pairs instead of shipping a pantless third look. The validator floor stays ≥1 (hard) — no new error walls.
- **Evaluator is a senior stylist** (evaluateLook.js, MODEL_STANDARD→MODEL_STRONG): quiet-luxury register calibration, her hand-picked color pairs in context (activating one earns credit; missing an easy one is tip material), tips must be complete, concrete fitting-room adjustments. **Weather no longer moves the score** — it returns as a separate `weather` aside rendered as its own sidebar row ("a little wintery for this heat"). **Work looks exclude the bag from the score and tips** (commute piece; one light mention allowed only when it genuinely clashes).

### Notes
- Her "Terena Stretch Virgin Wool Pants" are invisible to Style Me in Hot/Warm because the heavy-fabric filter reads "Wool" in the item NAME — even though her own notes call them summer/spring pants. Deliberately not changed (free text doesn't bypass weather, per standing rule); flagged for the owner in the session report.
- Tests: `test:freetext` 7→11 (brand precision, plural stems), `test:validator` 32→35 (duplicate exemption).

## [Unreleased] — Note negations read correctly: "NOT FOR WORK" no longer means work-only — 2026-08-15

### Why
Owner report (with Edit Item screenshot): after generating Casual + Warm/Hot looks and swapping in her taupe Schutz mules — noted "Taupe leather heeled mule thong sandal for casual or vacation — NOT FOR WORK" — the evaluator claimed her notes said the shoes were NOT for casual. The note reaches every AI surface verbatim (verified: 76 chars, under every digest cap), so this wasn't truncation. The root cause is instruction-shaped: the Style Me preamble's CONSTRAINTS block teaches phrase-level matching — "Any 'X only' or 'for X' phrase in notes is the user telling you 'don't suggest this outside of X'" — with no negated form taught. "NOT FOR WORK" contains the phrase "FOR WORK", so a literal reading extracts a work-only constraint and inverts her exclusion; the evaluator/builder-chat/trip-day prompts had NO constraint-reading guidance at all and improvised the same misparse. Her closet has form here — another piece's notes read "NOT good for work" (see 2026-08-07 entry) — so negated tags are her natural register and must parse correctly.

### Changed
- **CONSTRAINTS block** (styling-system-prompt.js, static preamble — one-time cache invalidation): a NEGATION FIRST rule leads the list ("NOT for X" / "never for X" / "no X" excludes from X and says nothing about anywhere else, with her exact note shape as the worked example), and the catch-all is scoped to any **non-negated** "X only" / "for X" phrase.
- **`NOTES_NEGATION_LEGEND`** (item-helpers.js, next to the NOTES POLICY): one shared prompt sentence teaching exact-reading of "for X" vs "NOT for X", now carried by every AI surface that shows the model notes without the full preamble — `evaluateLook` (the reported surface), builder chat, and `generateTripDayLook`. Shared constant so the four surfaces can't drift.

### Notes
- No sampler/validator/classifier changes: `classifierNotes`/keyword code paths never misread this note (Casual bans no "work" keyword) — the inversion was purely in what the models were told, so the fix is purely prompt-side. Full test battery + matrix green; no behavior change for notes written in the already-taught vocabulary ("no work", "casual only").

## [Unreleased] — Layer chips become "Include"; Edit opens the builder — 2026-08-13

### Why
Two owner requests. (1) "It shouldn't be 'only' blazers, knits or stockings — it should be 'include a blazer.'" She was right about the code, not just the wording: "Only Knits" banned every non-knit top (no tank under a knit), and "Only Blazers" banned jackets. Layer groups don't have exclusive alternatives the way the lower half or shoes do — a look IS layers stacked. (2) "When I hit edit here, can it take me to the manual builder with those items?" — the results screen carried its own ~150-line in-place swap/remove/add editor plus a 119-line picker sheet duplicating what the builder already does.

### Changed
- **Filter group modes** (style-filters.js): `lower` and `shoes` stay "restrict" (Only Jeans / Only Heels genuinely exclude alternatives). `upper` (Knits), `outer` (Blazers), and `legwear` (Stockings) are now **"include" mode**: the toggle bans NOTHING — it renders an `INCLUDE X` prompt line ("a positive request, NOT a ban… never error or drop a look over it"), keeps the occasion-ban rescue, and defers to weather. Chip label for these states reads **"✚ Include X"** instead of "✓ Only X". The ⛔ ACTIVE FILTERS boilerplate explains INCLUDE lines. No validator requirement — no hard rules, per standing owner preference.
- **Edit on a Style Me result opens the manual builder** pre-filled with the look's pieces, occasion/weather tags, and any layout; saving lands it in Looks like any builder save. The A1 "learn from her edits" signal is preserved by **diffing** her final pick against the generated look on save (removal+addition in the same slot → a swap lesson; leftovers → remove/add) — same `look_edits` rows, derived instead of hand-instrumented, folded into the session's SWAP LESSONS immediately.

### Removed
- LookCard's in-place edit mode (swap/remove/add rows, `user_edited` stamping and `· EDITED` badge, mid-stream edited-look reconciliation in `generateAndAppendLooks`) and **SwapItemSheet.jsx** (its only consumer was the removed editor).

## [Unreleased] — Signal audit: trip-day AI was the last personality-blind generator — 2026-08-13

### Why
Owner asked for a sweep for more defects of the color-blocking class: signals she enters that are collected and displayed but weakened or dropped before they act. Every user-entered signal path was traced end-to-end. One real gap found: **`generateTripDayLook`** (the AI behind trip-day generation and the planner's generate-for-day) sent bare inventory lines (no notes, no formality, no pattern) and a prompt with no fingerprint, no color pairs, no About Me — the last AI generator that ignored everything she's taught the app. Her survey flagged trip dinner looks as a priority; this is why they styled generic.

### Changed
- **Trip-day inventory lines** now carry curated formality `f#` (with an f1–f8 legend), non-solid pattern, and the `stylistNotes` digest (tight 120-char cap for this single fast call).
- **Personal-signal block** in the trip-day prompt: fingerprint (≤800 chars), her favorite color pairings (with the neutrals-ground-any-pair teaching from #179), and DRESS TO FLATTER silhouette lines — all soft-bias framed, all soft-fail (missing signals just omit their lines).
- **`sb.fingerprintTextCached(maxLen)`**: session-memoized fingerprint text shared by `evaluateLook` and `generateTripDayLook` (one GET per session, soft-fails to empty) — replaces evaluateLook's private memo so the two callers can't drift.

### Audit — verified clean (do not re-audit without a new symptom)
Style Preferences keys match Settings↔storage↔prompt; inspiration vibes reach the 🎨 block (occasion/weather-scoped); loved looks → ✨ block; loves → occasion memory; piece hearts → sampler tiebreaker; About Me → silhouette (Style Me, evaluator, now trips); look edits → SWAP LESSONS + fingerprint; sets tags → Sets-view tag filter. Two deliberate non-issues, documented: the 👎 disliked-looks block only fires on historical rows (thumbs-down UI was removed on purpose — noise), and `prefs.direction` rides every prompt from its hardcoded default with no UI editor (a Style Profile surface candidate, roadmap B). Shopping recs deliberately keep their static curated profile (no fingerprint) — a future lever, not a defect.

## [Unreleased] — Subcategory chips go two-level; parent selection shows everything under it — 2026-08-13

### Why
Owner (with closet screenshot on Accessories): "hosiery is a category. Sub categories should expand when I select it, not prematurely. Everything in the category should show until and unless I select the sub category." Two real defects behind it: (1) both the closet FilterBar and the builder picker rendered L2 parents AND their L3 children in one flat chip row (Hosiery next to Semi-Opaque, Jewelry next to Necklaces); (2) selecting a parent filtered by LITERAL subcategory equality — and legacy dual-labeling stores most rows under L3 labels (every hosiery row is Sheer/Semi-Opaque/Opaque, every skirt Mini/Midi/Maxi, 9 of 38 shoes are Stiletto/Kitten/Ankle), so tapping "Hosiery" or "Skirts" matched little or nothing.

### Changed
- **`subcatMatches(item, value)`** (constants/taxonomy.js, shared): L2-aware filter test — a parent value matches its own rows and rows stored under its L3 children (via `getSubcatL2`, per the item's own category); an L3 value matches literally. Used by the closet filter predicate (App.jsx) and the builder pool filter.
- **Closet FilterBar**: subcategory row shows only L2 parents that own items (counting L3-labeled rows); a selected parent's owned children expand on a second row. Tapping a selected parent clears; tapping a selected child collapses back to the parent. The Jeans wash filter now lives behind Pants → Jeans.
- **Builder picker**: same two-level treatment — the chip row rolls L3-labeled rows up to their parent (resolved per item category, since slots span categories), children render on a dashed-chip row while their parent is selected, and the parent chip stays lit while a child is active.
- `npm run test:taxonomy` (4 tests) added to the battery — parent-includes-children matching, literal L3, no cross-parent/cross-category leakage (a Mini dress is not a Skirts row).

## [Unreleased] — Style Preferences finally act; restyles show a piece's range — 2026-08-13

### Why
Owner (with screenshot): "Is this achieving anything? I have been styling and restyling a black dress and it hasn't put it with a navy blazer yet. If this is useless let's remove it." Verdict: not useless — self-neutering. Her hand-entered color pairs WERE injected every tap, but framed as "observed from her history — use to understand her pairing method, not to restrict palette": the model was explicitly told NOT to act on the pairs themselves. And since no pair contains black, nothing taught that a neutral hero (the plain black dress) should take a pair color on its partner piece. Kept and fixed, not removed.

### Changed
- **`formatStylePrefs` rewritten** (dynamic body, no cache impact): the pairs are now "she chose these herself in Settings; put them to WORK" — anchor on a pair color → reach for its partner; neutrals are ground for ANY pair, and a neutral hero piece *wants* a pair color on the blazer/shoe/knit/bag before defaulting to all-neutral safety. The never-force guard stays (occasion/weather win; whole closet approved). Monochrome/tonal mode lines unchanged.
- **Block repositioned** into the personal-signal cluster, directly after PERSONAL PATTERNS (it trailed the whole signal stack before).
- **🎯 RESTYLE RANGE** added to the must-include block: re-styling the same piece means she wants its range — never re-serve a color story the RECENTLY SUGGESTED list already shows; at least one look should activate a favorite pairing around the named piece (navy blazer over the plain black dress is the canonical move), with the other looks taking genuinely different directions (tonal, texture-led, contrast-grounded).

## [Unreleased] — Winter blazer-under-coat layering; stockings render at legwear size — 2026-08-13

### Why
Two owner reports (with screenshot): "I can wear a blazer with a jacket in the winter though" — the pipeline had a one-outerwear worldview: the category cap nagged every second layer regardless of season, the COOL/COLD prompt blocks never taught the combination, and "Only Blazers" stripped her 7 overcoats from the pool. And "stockings are still coming up really small in Style Me" — hosiery classified as a generic accessory in the collage, landing in a jewelry-sized corner box that shrank the tall leg-shaped cutouts to a sliver.

### Changed
- **Validator (`checkCategoryBalance`, now weather-aware)**: in Cool/Cold, exactly one blazer + one coat/jacket over it is a clean two-layer look — no nag. Two blazers, two coats, or a third layer still nag; other weather keeps the one-layer cap with a message teaching that the pair is a Cool/Cold move. All outerwear stacking stays SOFT (never an error wall; only Shoes/Bottoms stacking is hard). New shared `isBlazerItem` in item-helpers — the Blazers chip and the pairing rule use one definition.
- **COOL + COLD prompt blocks** (dynamic body, no cache impact): teach the blazer-under-coat move explicitly, with the same one-blazer-one-coat bound.
- **"Only Blazers" domain exempts Coats**: an overcoat layers OVER the blazer rather than competing with it, so the toggle now bans only jacket-weight rivals (leather/denim jackets); her coats stay in winter pools. Prompt line updated to say so.
- **Collage hosiery slot** (`EditorialCollage`): hosiery gets its own tall legwear slot (~26×44% desktop, ~32×46% mobile, occupancy-aware placement beside the garment column, z between bag and belt) instead of a 20×18% accessory chip — the straight-leg cutouts now fill a leg-shaped box. Auto-to-builder z remap covers the new layer.
- `test:validator` 29 → 32 (blazer+coat clean in Cold, two-blazers nags soft, pair nags outside Cool/Cold).

## [Unreleased] — Stockings filter chip; Only-Blazers crash fixed — 2026-08-13

### Why
Owner request: a stockings filter in Style Me. Writing the prompt line for it surfaced a latent bug from the Blazers chip shipped hours earlier: `describeStyleFilters` had no "outer" template, so toggling "Only Blazers" would have thrown mid-generation.

### Added
- **Stockings chip** (17 Noosh hosiery items): rides on `isHosieryItem` (Accessories-gated — a "Fishnet Mesh Top" or athleisure leggings can never match). Its own single-type "legwear" group: "No Stockings" strips hosiery from the pool (safe — hosiery is validator-optional, no error-wall risk); "Only Stockings" hard-bans nothing and instead acts as a rescue past occasion bans plus a prompt steer toward skirt/dress-over-hosiery looks, explicitly weather-guarded so it never forces tights into Hot/Warm.

### Fixed
- **`describeStyleFilters` missing group templates**: added the "outer" Only line ("Only Blazers" would have crashed — TypeError on an undefined template) and the "legwear" steer line, plus a generic fallback so any future group degrades to a sane line instead of throwing mid-generation.
- `npm run test:filters` 34 → 38 (hosiery in/out including the fishnet-top and leggings guards, only-stockings bans-nothing + rescue, per-group describe lines render without throwing, zero-owned hiding).

## [Unreleased] — Style Me filters: Blazers chip; Heels means pumps — 2026-08-13

### Why
Owner requests: add Blazers to the Style Me filters, and "change heels to only pull pumps, stilettos, and that type of heel." Live data showed why the second one matters: her closet files heel-adjacent shoes under the heel L3 subcategories — "Leather Mules" and a dress flip-flop under Kitten, a "Heeled thong shoe" under Heels — so the old subcategory-only matcher pulled all of them into the Heels chip.

### Added
- **Blazers chip** (15 owned): matches Outerwear > Blazers or "blazer" in the name. New "outer" structural group — "Only Blazers" bans other outerwear (coats/jackets/trenches) and touches nothing else; "No Blazers" removes blazers only. Outerwear stays an optional slot, so an Only toggle here can't starve a look.

### Changed
- **Heels chip = pump family only**: Heels/Block/Kitten/Stiletto/Pumps/Slingback subcategories or a pump/stiletto name, MINUS a name carve-out for mule/slide/thong/clog/espadrille/wedge/sandal/flip-flop forms. Her 9 true pumps/stilettos/slingback pumps match; the mules, heeled thong, and dress flip-flop no longer do. The heeled thong is now reachable via the Sandals chip ("thong" added to SANDAL_RE, category-gated). Deliberately narrower than the shared `HEEL_SUBS` in item-helpers, which still serves the trip-packer's heels-in-heat/activity bans where every heel form should count.
- `npm run test:filters` 28 → 34 (pump-family in/out fixtures mirroring the live rows, blazer chip both directions + domain isolation, zero-owned hiding).

## [Unreleased] — Builder: comfortwear tucked to the end, BELT slot, evaluator gets context — 2026-08-12

### Why
Owner requests: (1) in the builder she wants lounge/active/athleisure/swim available but "not the first thing I see when I expand each category" — lumped at the end, expandable, searchable as needed; (2) belts deserve their own picker category; (3) "how does the evaluator work and can it be smarter and better?" — it worked, but blind: no occasion, no weather, no item notes, no her-body/fit context, no taste memory, on the cheapest model tier.

### Added
- **BELT slot** in the builder (builder-local carve-out — `slotForItem` untouched, so sampler/validator/rotation still bucket Belts as accessories): its own picker chip between BAG and ACCESSORY, multi-pick like shoes/bags, waist-zone default position, z above tops. The ACCESSORY slot now excludes Belts so each piece lives in exactly one slot. Old saved looks migrate transparently — restore re-matches items against the slot table, and layout entries are keyed by item id, not slot.
- **Comfort section in every slot picker**: Athleisure + Loungewear pieces render behind a collapsed `LOUNGE · ACTIVE · ATHLEISURE (N)` divider at the END of the grid — present, never leading. Auto-expands while a search is active or when the chosen subcategory chip's matches are all comfortwear (so "Leggings" never lands on a seemingly-empty grid). Collapses again on slot change.
- **Evaluator `works` line**: one specific thing the look already does best, rendered above the tips (stylist's-card ethos: affirm, then elevate).

### Changed
- **SWIM slot moved to the end of the slot bar** (was 5th of 9) — still one tap away, no longer leading.
- **Evaluator context** (`evaluateLook.js`): now sends the builder's occasion + weather chips as the brief ("a beautiful look that's wrong for the room is not a 9"), item `notes` digests (`stylistNotes`, 160-char cap) + pattern + curated formality `f#` (with a one-line f1–f8 legend), HER BODY & FIT lines (About Me → `summarizeSilhouette`, device-local, silent when empty), and the style fingerprint (fetched once per session, soft-fail to empty). Model FAST → STANDARD (same tier as builder chat); tips now steer toward adjusting what's on the canvas (tuck/cuff/layer-order/drop/belt-it) instead of presuming unseen items, and are told one good tip beats three reaches. Still a single on-demand call per explicit tap.
- Builder chat's slot→category map gains `belt: ["Belts"]` (accessory no longer covers belts).

## [Unreleased] — Notes policy: product copy stops tripping classifiers, prompt cost bounded — 2026-08-12

### Why
HANDOFF open item 11, verified against live rows this session: 58 items now carry 400–1300-char pasted product copy (69% of all note characters), and copy talks about OTHER garments ("pairs with shorts or sandals") and marketing textures ("metallic hardware", "lace-up detail"). Keyword classifiers reading raw notes produced real failures: a silk cami, both Eyelet shirts, ~18 more items — even a raffia tote — hard-failed Cool/Cold as "too light" and were step-3a-gated out of cold pools; wide-leg trousers were statement-flagged into the HC8 one-per-look cap; free-text force-include widened over every word of copy (the 0a "navy tights" trap, amplified); and long copy rode the UNCACHED prompt body in full (token cost is the owner's explicit priority). Content stays: full text is untouched for display and search.

### Added
- **NOTES POLICY** (`src/utils/item-helpers.js`): `classifierNotes(item)` — notes ≤200 chars (`CURATED_NOTES_MAX`) are her curated tags and keep full regex power; longer notes are product copy and return `""` for classification (name/subcategory/material/season_weight/pattern still classify). `stylistNotes(notes)` — prompt-side digest: curated notes pass through whole; copy is condensed to its stylist-relevant sentences (fabric/silhouette/fit/styling, original order, ≤320 chars `PROMPT_NOTES_MAX`), with a word-boundary head-trim fallback so an item never loses its notes entirely. Measured on all 58 live copy rows: 51,208 → 13,714 chars (−73%), zero fallbacks, digests keep the garment-description sentences.
- `npm run test:notes` (scripts/notes-policy.test.mjs, 21 asserts) — in the `npm test` battery.

### Fixed
- **Weather false positives** (the failing path): validator `checkWeatherCompliance` (lightOnly/heavy/winterOnly/isLightOuter/isHeavyCoat/isHeavyOuter), the step-3a sampler mirror (`wxText`), and `filterByWeather` all read `classifierNotes` — copy saying "shorts"/"sandal" no longer hard-fails or pool-drops items in Cool/Cold; "trench"/"heavy"/"leather" mentions no longer exclude from Hot/Warm. Curated tags ("heavy wool — winter only") still gate, verified by test.
- **Statement false positives**: `isStatementPiece` notes scan is policy-gated — "metallic hardware"/"lace-up" copy no longer flags plain trousers/jeans; curated "sequin trim" and real pattern fields still count.
- **Sleeve classification**: `getSleeveType` now reads the item NAME + curated notes (was: raw notes only) — "Ponte Short-Sleeve Top" keeps its sleeve signal with copy gated, and copy's "layer it over a tank" no longer classifies a pullover as sleeveless. Side benefit: the Eyelet shirts' copy-driven "long sleeve" read no longer excludes them from Hot pools (aligns with the #171 shirts-in-heat fix).
- **Free-text amplification**: `matchesFreeText`'s priority-1 notes match uses curated notes only — the rationale ("the user authored the notes themselves") was false for pasted copy. Copy-described items still match via name/brand/color/material/subcategory.
- **Occasion scans**: `noteSaysOccasion` ("everyday" copy no longer vouches silk into Lounge — this rescue also clears category bans), the Occasion dresses keep-gate ("perfect for any occasion" ≠ an event flag), banned-keyword scans, `tooDressyForComfort`, trip-packer activity bans, and the filter chips' name/notes matcher ("No Sandals" no longer excludes the cami) — all policy-gated.
- **Prompt cost bounded**: `formatInventory` and builder-chat item lines send `stylistNotes` digests. Closet-wide note chars drop ~74.4k → ~36.9k today, and the cap holds as she pastes more copy (the projected ~5× inventory blow-up can no longer happen).

## [Unreleased] — Closet notes clamp to two lines with "read more" — 2026-08-11

### Why
Owner request: her newest item descriptions run 400–900 characters (product-copy style), and full-length notes on every card made the closet grid a scroll slog. Display-only change — the EditItemView notes textarea stays big for editing, and nothing about what the stylist reads changes.

### Changed
- ItemCard notes render clamped to 2 lines (`-webkit-line-clamp`) with a "read more"/"less" toggle when the text is long enough to overflow (>60 chars — conservative so hidden text always gets a toggle; a rare dead toggle on text that happens to fit beats silently swallowed words). Short notes render exactly as before. ItemDetailSheet still shows full notes.

## [Unreleased] — Silhouette awareness (A5): About Me finally reaches the stylist — 2026-08-11

### Why
Roadmap A5, next in the survey-agreed order (A2 → A4 → **A5** → B). Scoping found the gap was bigger than the roadmap framed it: `generateOutfit` accepted `aboutMe` (Settings → About Me: height, torso length, fit notes, proportions, age range, professional context) but never used it — the fields reached the function and stopped. The cached preamble's rationale guidance even referenced "her About Me" as a hook; that reference was dangling. Looks were flattering by luck, not construction.

### Added
- **`summarizeSilhouette(aboutMe)`** (new pure module `src/features/stylist/silhouette.js`, `npm run test:silhouette`, 47 asserts): translates her free-text About Me into explicit dress-to-flatter guidance. Recognized cues become reasoned proportion directives — petite (parsed from 5'2" / 5 ft 2 / 157cm / "petite", plausibility-bounded) → crop/tuck + high-rise + column lines; short torso → lengthen the torso (mid/lower rises, un/half-tucked, tonal dressing); long torso → raise the visual waist (high-rise, cropped layers); broad/narrow shoulders, hourglass/pear/soft-middle, fuller bust each get their own line. Unmatched text passes through labeled in her own words (fitNotes always); ageRange + professionalContext collapse to one context line. Hard caps: ≤6 lines, per-line clip, ~80–100 tokens flat.
- **`💃 HER BODY & FIT` prompt block** (dynamic body only — the cached preamble is byte-identical): rendered next to OCCASION MEMORY when lines exist, silent when About Me is empty. Soft steering by construction — every line is favor/lean/skip phrasing, no validator changes, and the block itself says "never refuse or downgrade a look over it."

### Fixed
- The dangling `aboutMe` parameter is wired: stylist.js builds the lines and passes `silhouette` into `buildStylingPrompt`. About Me is per-device (localStorage) — the block appears once fields exist on the device she styles from.

## [Unreleased] — Editorial voice (A2), occasion memory (A4), shirts freed in Hot/Warm — 2026-08-10

### Why
The owner's survey set the roadmap order (A2 → A4) and asked "why are shirts hardly ever pulled in?" Data answer: in the live rotation window Shirts got 1 and T-Shirts 0 of ~22 top slots, against a 32-of-99 share of the tops closet — and her Shirts are largely summer-viable (linen, eyelet cotton, satin/silk, crops). The gate check proved no sampler filter drops them and the validator has NO long-sleeve rule in Hot: the HOT block's "NO long sleeves" was pure prompt overreach.

### Added
- **A2 — stylist's-card rationale** (cached preamble): every look's note must say what the look is DOING (proportion / color story / texture), give exactly ONE wearable gesture (cuff, half-tuck, knot, worn-open), and tie it to HER patterns — max 2 sentences. One-time prompt-cache invalidation, batched with the rest of this pass.
- **A4 — OCCASION MEMORY prompt block**: `summarizeOccasionMemory` (new pure module `src/features/stylist/occasionMemory.js`, `npm run test:memory`, 32 asserts) digests outfit logs + loved looks (loves ×2 weight, twins deduped by name stem, 180-day window, ≤6 lines ≈ ≤110 tokens) into "what she returns to, per occasion" — rendered next to HER EDITS as soft steering, nothing on thin data. Wired through App state with zero per-tap fetches. Deliberately NOT fed to the fingerprint generator, which already reads the same raw logs.

### Fixed
- **HOT: "NO long sleeves" → "NO heavy long sleeves"**, plus (HOT and WARM) the light-woven-shirt steer: linen/poplin/eyelet/satin worn open over a tank, cuffed, or knotted is a legitimate heat move. Permissive-only prompt change — the prompt→validator gap narrowed, zero error-wall risk.

## [Unreleased] — Rotation understands twin families; just-shown repeats flagged — 2026-08-10

### Why
Survey question 2: "why does it keep giving me the same items over and over?" Data answer, three stacked mechanisms: (1) the window's 8×-ponte streak was the **sticky free-text request** — "style this item" pre-fills `include my Teal Ponte "Ponte Knit Pant"` and the request box persists across generations, hard-requiring the pant in every single-look re-roll; (2) re-roll marathons saturate small Work-eligible shoe/bag buckets, and KEEP_FLOOR backfill re-offered just-shown items with **no signal** to the model (band ordering is lifetime-count based; the DISTINCTNESS ask only fires for multi-look taps); (3) identical-name twins (Ponte Knit Top ×2, Javier flats ×3, Caroline Bag ×2…) rotate as independent ids, so families alternated while looking rotation-compliant.

### Fixed
- **Style families**: `familyKey(name)` (rotation-tracker.js) stems identical-name twins into one family. Step-3b staleness, LRU backfill recency, and step-5 band ordering are all family-aware — suggesting one twin ages the whole family, and a fresh twin inherits its hero sibling's band instead of leading the bucket. Small-pool degradation is starvation-safe (per-bucket `min(size, floor)` guarantee unchanged; step-3a weather gates still pre-drop never-validating items).
- **`[JUST SHOWN …]` inventory tag**: floor-backfilled repeats (`recentRepeatIds`) are labeled in the inventory so the model knows which pieces were just on screen — soft steer, never an exclusion.
- **Stream-time rotation recording** (stylist.js): looks record as they stream, not at generation end, closing the 10–60 s window where a rapid re-roll sampled a pool still containing the on-screen look. Final-look accounting unchanged.
- **Re-entrancy guard** in `generateAndAppendLooks` (App.jsx): overlapping taps can no longer sample the same rotation snapshot.
- `npm run test:rotation` 14 → 22 (families, band inheritance, no-immediate-repeat end-to-end, small-pool no-starvation, tag rendering).

Note: the sticky request box is deliberately unchanged (documented "applied as the theme" behavior) — recorded in HANDOFF as the next lever if repetition complaints persist.

## [Unreleased] — ai_errors rows carry the build id — 2026-08-10

### Why
Fresh `looks_string_parsed` rows on 08-08 19:40–19:51 UTC despite her force-quits re-opened the "stale PWA or real bug?" question, which has now burned diagnosis time in two sessions and was undecidable from the table.

### Added
- Every `logAiError` payload is stamped with `bv` — the 7-char commit SHA injected at build time by vite.config.js (`VERCEL_GIT_COMMIT_SHA` on Vercel, `git rev-parse` locally, "dev" fallback). Non-object payloads are wrapped as `{bv, data}`. From the next deploy, any row can be tied to the bundle that produced it.

## [Unreleased] — Manual builder reachable again after Style Me results — 2026-08-08

### Why
Owner report: "because we removed the manual builder duplicates, I can't access it once I've used the style me builder. That's why I've been force quitting." The declutter (#168 session) kept the single "Build a look manually" button only in the empty state (`!outfits && !styling`), so the moment results rendered there was no path back into the manual builder short of force-quitting the PWA.

### Fixed
- A compact "⊞ Build manually" button now sits in the Your Looks page header whenever results or the styling spinner are on screen (`outfits || styling`). The empty state keeps its existing single button — the two conditions are mutually exclusive, so the page still shows exactly one manual-build affordance in every state, preserving the declutter's intent.

## [Unreleased] — Trip round 2: pool looks stand alone, no leather at 105°, occasion-true packing — 2026-08-08

### Why
Owner report on the rebuilt Arizona trip: "extremely poor for both the occasion and the weather… a bathing suit with a skirt and several leather skirts. It's over 100° there. If a bathing suit is offered it should be a separate outfit from a dinner outfit (same day fine)."

### Fixed
- **A swimsuit is now its OWN pool look.** `buildDailyOutfits` returns `poolSuits[d]` (null or a complete suit) alongside `dailyOutfits` and NEVER injects swim into a regular outfit. The trip preview renders a placed suit as a second OutfitDraft on the day (label "Pool") — it saves, reshuffles, and feeds the packing list like any user-added look. Reshuffling an all-swim look rebuilds through the suit path (`rebuildSuit` bypasses the no-re-add guard, prefers trip-fresh pieces); a day-activity change leaves pool looks untouched (the regular composer can no longer produce swim, so rebuilding one would destroy it).
- **On-body leather/suede is out in Hot.** `filterByWeather` (Hot bucket only) drops leather/suede garments — Shoes, Bags, Belts, Accessories, and Swim stay exempt (leather sandals and bags are fine at 105°; leather skirts are not). "Faux/vegan leather" matches too, on purpose. Warm is deliberately untouched — a leather skirt at 78° is normal styling. This gate serves the trip/swap/recap paths; Style Me has its own step-3a/validator machinery, unchanged.
- **The packer now reads her curated formality.** `scoreForOccasion` subtracts 1.5/step (capped 4.5) when an item's `formality` sits outside the occasion's band (Casual 3–4, Dinner/Occasion 4–6, Work 5–6, Lounge/Active 1–2) — a formality-6 ponte pant now sinks below a formality-3 short on a Casual day, softly (strong explicit signals can still win; margins clear the 0.6 jitter).
- The AI trip path (`tripAdvisor`) gets the matching line: a swimsuit is its own pool look, never mixed into a daytime or dinner outfit.
- 26 new packer tests (64 total): poolSuits shape/packing-list flow, no-swim-in-regular-outfits, leather-in-Hot matrix (body banned / carried exempt / Warm allowed / end-to-end), formality-band scoring, pool-look reshuffle. Also fixed a test-harness id-collision (hotBasics() resets the id counter; mint colliding fixtures after it).

Note: the Arizona trip needs one more rebuild after this deploys to pick up all of today's fixes.

## [Unreleased] — Trip swim packs as a complete suit, not a daily bikini bottom — 2026-08-08

### Why
Owner screenshot report: reloading the Arizona "Family Visit" trip put a single swim BOTTOM (no top) in every Casual day's outfit card. Two design flaws from the #163 capsule work: swim was picked as ONE item per day (her swim rows are separates — "Rocky Bikini Bottom" has nothing linking it to "Mako Bikini Top", so a lone bottom won the pick), and the capsule reuse bonus repeated that same lone bottom on all 8 days.

### Fixed
- **A packed swimsuit is now a COMPLETE suit**: a one-piece, or a top+bottom pair matched by color (exact, case-insensitive) then shared name prefix ("Mako Bikini Top — Tobacco" pairs with "Rocky Bikini Bottom — Tobacco"). A separate with no counterpart falls back to a one-piece; if none exists, the day gets no swim at all — never a lone separate.
- **Suits place 1–2 times per trip, not daily**: `capsuleTargets().swim` now counts SUITS — suit #1 lands on the first swim-eligible casual day, suit #2 (trips > 4 days) waits for the back half and uses not-yet-worn pieces only. The suits still reach the packing list (it derives from day items); the other day cards go back to being outfits.
- **Rebuild guard**: a single-day reshuffle of a trip that already packs a suit (any swim item in `priorUse`) won't re-add swim.
- The AI day-look path (`tripAdvisor`) gets the matching rule for swim-allowed activities: a swimsuit means a complete suit, 1–2 per trip, reused.
- 14 new packer tests (38 total, `npm run test:packer`): no-lone-separate, ≤-target placement, color/prefix pairing, one-piece fallbacks, the "Eliza Full Coverage Bottom" naming edge, rebuild guard.

Note: already-saved trip days keep their old lone-bottom rows until the trip is rebuilt — delete + recreate the trip (or reshuffle its days) to pick up the fix.

## [Unreleased] — Casual + Hot/Warm styles like a stylist — 2026-08-08

### Why
Owner report: "not thrilled with the way casual + hot and warm are producing outfits." Production evidence (13 morning taps, zero validation errors — a taste problem, not an error problem): business-register ponte (curated formality 6) kept landing in casual heat looks, a formality-6 top was styled over formality-2 lounge pants, a suede bomber rode over denim shorts in Hot, and nearly every look repeated the same top+bottom+sandals+bag formula. Root causes were all pipeline contradictions, not wardrobe gaps (14 sandals, 11 shorts, 12 minis, 13 light Day Sets survived the pool).

### Fixed
- **Casual promptNote no longer advertises pool-gated pieces.** It told the model to elevate with "a great knit" and "low boots" — but step-3a removes ALL boots in Hot/Warm and ALL knits in Hot before the model reads it, so it reached for the nearest surviving "elevated knit-like" thing: ponte. Elevation examples are now season-proof (sharp flat/sandal, one real accessory, structured bag, interesting texture); knits/boots appear only behind a "cooler days" qualifier.
- **Preamble/promptNote contradiction**: the cached preamble said "Casual: … NOT athleisure" while the occasion brief says athleisure works great (owner rule). Now "elevated athleisure welcome, never sloppy." (One-time prompt-cache invalidation, accepted.)
- **WARM block got the #145 parity pass HOT got**: positive footwear guidance (sandals, flats, loafers, fine heels) and the "NEVER omit shoes: every look still needs exactly one pair" line — previously the shoe-omission failure mode was only salvage-guarded in Warm.
- **Ponte/double-knit heat steer**: HOT and WARM blocks now say dense double-knits (ponte, scuba, heavy jersey) read hot and corporate — prefer breathable weaves. Deliberately preference-phrased, not "NO ponte": the validator doesn't enforce it, and a hard-sounding prompt rule the validator won't back is the exact shape of the old no-shoes incident.

### Added
- **Curated formality reaches the stylist.** `wardrobe_items.formality` (1 Active … 8 Black Tie, 171 items tagged, comment: "CONTEXT for the stylist, never a hard filter") never reached the prompt — the only formality signal was `vision_data.formality`, which zero items have. `formatInventory` now appends a compact ` f6` token to the category segment, and the preamble documents the scale plus a soft register rule (keep a look's pieces within ~2 steps, Casual ≈ 3–4, Lounge ≈ 2, Work ≈ 5–6, Dinner ≈ 4–6). ~40–70 tokens per generation.
- **Always-on distinctness ask**: multi-look generations without a free-text request previously carried no "make them different" instruction (it only rendered inside the free-text branch) — hence the repeated 4-piece formula. A DISTINCTNESS line (different hero, different silhouette or texture story) now rides on every lookCount>1 generation.

## [Unreleased] — Trips can be deleted (and rebuilt) — 2026-08-08

### Why
Owner request: no way to delete a trip, so a plan that went wrong couldn't be regenerated — the old trip chip and its day looks were permanent. `sb.deleteTrip` existed in the API layer but nothing in the UI called it.

### Added
- **"Delete Trip"** in the trip view header (opposite "← Back to Calendar"): confirm dialog states how many planned days will be cleared, then deletes the trip row first (if that fails nothing else is touched), best-effort clears the trip's day-plan rows so no orphan outfits strand on the calendar and a re-created trip starts clean, and returns to the calendar — which re-fetches, so the chip disappears immediately.
- `deleteTrip` re-exported through `plannerApi.js` like the other trip calls.

## [Unreleased] — Style Me filters know her wardrobe — 2026-08-08

### Why
Owner request: the Style Me filter chips were the static taxonomy, not her closet — a "Sneakers" chip rendered forever even though she owns zero sneakers ("No Sneakers" was a no-op, "Only Sneakers" an instant dead end), while Sandals — her single biggest shoe class, 14 pairs — had no chip at all. Filters should describe what she owns and wears, not what garments exist in the world.

### Added
- **`computeFilterChips(items, wearStats, activeKeys)`** in `style-filters.js`: the chip row is computed from the actual wardrobe. Types she owns zero of are hidden (goodbye Sneakers chip — it self-heals back if she ever adds a pair); within each structural group (lower half → shoes → tops), the types she actually *wears* lead, using derived wear-days with owned count as tiebreaker, so owned-but-never-worn types sink to the back of their group. Falls back to the full static list until items load, and a type whose toggle is currently ON stays visible even at zero owned so an active filter can never become invisible.
- **Sandals filter chip** (shoes group): matches the `Sandals` subcategory plus sandal/slide/flip-flop names. Flows through the whole shared pipeline automatically — sampler pre-filter, validator compliance, prompt lines, and the "Only" occasion-ban rescue (Only Sandals is a direct instruction, same principle as Only Jeans on Work Dinner).
- 10 new tests in `scripts/style-filters.test.mjs` (28 total): sandal matching both directions, the flats/sandals carve-out, zero-owned hiding, cold-start fallback, active-toggle visibility guard, wear-frequency ordering with preserved group order, `wear_count` fallback.

### Fixed
- The Flats matcher now carves out sandal-named shoes ("Tan Flat Sandals", "Leather Slides" filed under Flats) the same way it already carved out sneakers — "No Flats" spares them, "Only Flats" can't smuggle them in; they belong to the Sandals chip.

## [Unreleased] — The stylist learns from her edits (roadmap A1) — 2026-08-08

### Why
Roadmap item A1 (the highest-leverage item): the #161 in-place editor produces the purest taste data the app collects — "for Work + Cool, she swapped the suggested boot for the kitten heel" — but nothing was recording it. A stylist who never re-makes a rejected choice is what "acclaimed" feels like.

### Added
- **`look_edits` table** (migration 0016, applied): one row per swap/remove/add made in the Style Me editor — action, occasion, weather, out-item, in-item, timestamp. Writes are fire-and-forget (`sb.saveLookEdit`) so logging can never block or break an edit.
- **SWAP LESSONS prompt block** ("✂️ HER EDITS"): `summarizeLookEdits` (new pure module `features/stylist/lookEdits.js`) collapses repeated corrections into compact lines — `[Work · Cool] swapped out the black Ankle boot → in the burgundy Kitten heel (×3)` — most-frequent first, capped at 8, text-only (no W-IDs, same register as LOOKS SHE LOVED, so lessons steer composition without polluting item selection). The block frames them as standing lessons with soft-bias language: one edit is a data point, a repeated edit is a rule of taste; nothing is banned.
- **Fingerprint fold-in**: `generateStyleFingerprint` now accepts the edits and appends a corrections section + an instruction bullet, so the auto-refreshing PERSONAL PATTERNS read absorbs her corrections too (both callers — auto-refresh and the Settings button — pass them).
- **Same-session learning**: App prepends each new edit to local state, so the very next generation already carries the lesson without waiting for a refetch.
- `scripts/look-edits.test.mjs` (13 tests, `npm run test:edits`, in the battery): collapse + ×N counts, weather bucketing, all three actions, frequency-over-recency ordering, deleted-item and id-leak guards, maxLines cap.

## [Unreleased] — Trip planner: capsule packing, Family Visit trips, honest Auto climate — 2026-08-08

### Why
Owner feedback on a real Arizona trip plan: (1) the activity dropdown had no fit for her actual trip — staying at family's house, pool swims, remote work, dinners out, young nieces; (2) "Auto" climate was unexplained, and a manual climate pick didn't visibly change anything; (3) the packer produced 4 fresh pieces every day (8 days → 32 items, "+17 over" carry-on) — she wants smart reuse of shoes/bags/garments across the trip, "within reason." This is also roadmap item A6 (trip capsule coherence).

### Added
- **"Family Visit" trip activity** (packer filters + AI activity notes + both activity dropdowns): swim is first-class (the pool), stilettos/sequins/fragile dry-clean pieces are out (floor time with small kids), a kitten heel or wedge stays fine for dinner out. No migration needed — `activity` columns are free text.
- **Capsule packing** in `tripPacker.buildDailyOutfits`: per-slot distinct-item targets that scale with trip length (`capsuleTargets`: 2–3 shoes, 1–2 bags, 1–2 layers, 1–2 swimsuits, bottoms worn ~2–3×). Shoes/bags/outerwear/swim are reuse-first; once a slot hits its target, comparable NEW items are blocked — with an escape hatch: a day the capsule genuinely can't serve (Dinner on an all-sneaker trip) still gets the right new piece, and the second dinner then reuses it. Bottoms repeat up to 3 wears, never back-to-back; tops/dresses stay fresh; a statement garment appears at most once per trip (the per-day one-statement rule stays too).
- **Swim actually packs now**: pool/beach/family days pick a suit into casual day looks (never Dinner/Work/Occasion outfits) and rotate the same one or two suits — previously `allowSwim` admitted swim to the pool but no slot could ever select it, so a pool trip packed zero swimsuits.
- **Occasion-aware bags**: dinner days prefer a clutch/evening bag, work days a structured tote, casual days a tote/crossbody — so the second bag in the capsule is the *right* second bag.
- **Single-day rebuilds stay in the capsule**: shuffle / add-outfit / change-occasion / change-activity in the trip preview seed the packer with the rest of the trip's wear counts (`priorUse`/`prevDayIds`/`tripDayCount`), so a reshuffle restyles the day without inventing new shoes and bags.
- **Packing preview reuse line**: "N pieces re-worn across days" next to the category breakdown.
- `scripts/trip-packer.test.mjs` (24 tests, `npm run test:packer`, in the battery) — capsule ceilings, escape hatch + dinner-shoe reuse, statement discipline, Family Visit swim/stiletto rules, priorUse seeding, Theme Park bans, swim swaps. All assertions sit on margins above the 0.6 tie-break jitter, so they're deterministic.
- **AI trip looks pack light too**: `generateTripDayLook`'s variety block is now capsule-first — reuse shoes/bags from other days, bottoms ≤3 wears never consecutive, hero once, tops don't repeat, "re-wearing a piece is good packing; re-wearing a whole look is not."

### Fixed
- **Manual Climate override now actually wins**: per-day building previously preferred the live forecast over an explicit override, so picking "Hot" changed nothing within the 16-day horizon — exactly the "I'm not sure it works" confusion. Override now sets every day's packing bucket; the day cards still display the real forecast temps (the override changes what you pack, not the sky).
- **Auto climate uses the destination's real typical high** from the AI brief (Arizona 105°) instead of the generic bucket stand-in (88°) for days beyond the forecast horizon — affects the outerwear threshold and the displayed "(est)" temps.
- Day cards now lead with the day's packing bucket ("Hot · ☀ 105° (est)"), so what the packer is dressing for is always visible.
- Swap picker filters candidates by the *day's* weather bucket, not the trip-level one; swim pieces can be swapped for other swim.

### Changed
- **"Auto" is explained in place**: the hint under the Climate select now says what Auto does (real per-day forecast within 16 days, else the destination's typical climate for the dates) and flips to "every day packs for X, ignoring the forecast" when overridden. Activity hint updated: "Beach, Resort & Family Visit pack for the pool · Theme Park & Active skip heels & delicate fabrics."

## [Unreleased] — Style Me declutter + app-wide copy audit + stylist roadmap — 2026-08-08

### Why
Owner screenshot request: the Style Me page carried two redundant affordances (a header "Build manually" button duplicating the empty-state one, and an "Open Style Me" button for a panel that already auto-opens) plus filler copy. She also asked for an app-wide audit of user-facing text and a handoff roadmap covering "act like a highly acclaimed stylist" and "move features out of Settings, make them smarter."

### Changed
- **Style Me page**: header "Build manually" button removed; empty state reduced to the single "Build a look manually" entry (the Style Me panel auto-opens via nav and has its own collapsed button, so "Ready when you are…" + "Open Style Me" were dead weight).
- **Copy audit**: Favorites' stale "Thumbs-up a look" wording → ♥ (the control has been a heart since #132); "Remove — also forgets this thumbs-up" → "Remove from favorites"; wordy empty states trimmed in LooksView ("Nothing waiting to be worn — …" → one line), OutfitHistory, and Favorites. Everything else surveyed was doing real work (search placeholders, tri-state filter hint, error guidance) and stays.

### Removed
- **Favorites "Shopping — coming soon" tab**: a dead promise with no content behind it. Re-add when shopping favorites exist.

### Docs
- HANDOFF gains an "Owner-requested roadmap (2026-08-08)" section: learn-from-edits (log #161 editor swaps as taste signal), editorial rationale voice, forecast-defaulted weather chip, per-occasion hero-piece memory, About Me → structured prompt guidance, and a Settings decomposition plan (plumbing stays; Style Fingerprint / Preferences / About Me move to a first-class Style Profile surface; Shopping and Color Advisor promoted out of "More Tools").

## [Unreleased] — Edit a Style Me look in place before saving — 2026-08-07

### Why
Owner request: when Style Me produces an outfit, she wants to change out a garment or piece **directly on that screen** — keep the look's bones, swap the one piece that's off, then save or schedule it — instead of regenerating the whole look or rebuilding it manually.

### Added
- **Edit mode on LookCard** (Style Me results): an Edit toggle opens a per-piece list under the collage — Swap any piece, Remove it (guarded at two pieces minimum), or Add a piece. The header shows a subtle `· EDITED` tag once a look has been changed; Save and the ♥ rating both operate on the edited item set.
- **`SwapItemSheet`** (new component): searchable closet picker for swap/add. Swaps default to same-slot candidates (`slotForItem` — tops for tops, shoes for shoes) with a one-tap "Everything" escape; nothing is banned, only ordered — weather-mismatched pieces sort into a clearly labeled "off-weather" band but stay pickable (no error walls, per the standing rule).
- **`resolveItemIds(items, ids)`** in item-helpers (deferred-audit item 5, picked up opportunistically): Map-backed id→item resolution tolerant of string/number/`{id}` shapes; LookCard now uses it instead of its inline double-`find`.

### Changed
- **Looks carry a stable `_uid`** (stamped in `normalizeLooks`): the Style Me list key was the joined item ids, which would remount the card — and close the editor — after every swap. The final-validation splice re-adopts the streamed copy's `_uid` when the item set is unchanged (so a heart on a streamed look no longer resets when validation lands), and if the user edited a streamed look while validation was still finishing, her edited copy wins over the revalidated original.
- **Swap keeps the composition**: a swapped piece inherits the outgoing piece's collage box (`layout_data` id remap); a removed piece's box is dropped; an added piece has no box, so the collage's existing auto-append path places it.

## [Unreleased] — Box-math invariants + full code audit — 2026-08-07

### Why
Owner goal: (1) make "garments stay cropped after resize" a tested guarantee, (2) run a FULL audit and eliminate duplicative / counterproductive / dead code, (3) bring the docs current. Four parallel audit passes covered dead code, duplication, counteractive logic, and stale docs; every finding was re-verified against the code before changing anything.

### Added
- `src/features/builder/boxMath.js` + `scripts/box-math.test.mjs` (11 tests, `npm run test:boxmath`, in the battery): the hug invariant (resize always holds the garment's aspect — scale-level clamping so floors/edges can't break it) and the heal invariant (drifted boxes collapse center-preserving onto the contained-image rect), including a production replay of the 2026-08-06 saved-look boxes. Resize now anchors to the content rect, so a piece can't jump even if resized before its image decodes.
- `unionTags` (outfits.js), `WEATHER_HIGH` (weather.js), `WEATHER_SHORTS` (taxonomy.js), `blobToDataUrl` (images.js), `PALETTE_STRONG`/`ACCENT_STRONG_HEX` (palette.js), shared `RouteFallback` component, `forgetThumb` (Thumb.jsx).
- Migration 0015: records the out-of-band `planned_outfits.outfits` column (applied as a no-op).

### Fixed
- **UTC "today"**: four sites stamped logs/boundaries with the UTC date (tomorrow from ~8pm ET) — all now `nyToday()`.
- **Tanks were still banned for Occasion** via the sampler prefilter, contradicting the standing rule and the promptNote.
- **Streaming gate** now includes every non-negotiable hard check (exclusions, occasion, hosiery, shoulders, sets, min-count, duplicates) — a streamed look survives terminal failures by design, so the gate was the only barrier between a filter-violating look and the screen.
- **Sampler step-3a** now gates everything checkWeatherCompliance rejects unconditionally (knits in Hot, heavy/winter pieces in Hot/Warm, winter-only in Mild, shorts/swim/summer in Cool/Cold) — closes the remaining rotation-starvation lanes the #154 boots gate fixed for shoes.
- **Plan-day writes preserved multi-tags**: pin/unpin-worn and day-generate collapsed builder-authored `occasions`/`weathers` to singletons and dropped `outfit_log_id`.
- **Collage z-scale collision**: builder z (1–6) mixed with auto-layout z (2–10) inverted layering for auto-appended pieces.
- **Permanently stale thumbs**: if the thumb DELETE failed on image replacement, the fresh cache-buster URL 200'd with old bytes forever; the local known-set is now cleared too.
- **Flag holes**: Settings bg-removal batch writes `is_recut` (stopped re-queuing finished work); EditItemView bg removal caps at PHOTO_MAX_DIM.

### Removed (dead code, all verified zero consumers)
- `STYLE_PROFILE`, `getSetName`, BulkAdd `detected` state, LookCard `heroId` + App `itemRoles`, CalendarView `isFuture`, `resolveIds` unused `allItems` param, `saveLookFeedback` `mood` param.

### Changed (docs)
- README F2/F4/F5/F7 rewritten to match the shipped app; stale headers/comments fixed across builder, validator, collage, sampler, item-helpers, prompts (the false "will be rejected" claim — string-mode is first-class since #159); HANDOFF counts, statuses, and a full fixed-vs-deferred audit ledger.

## [Unreleased] — String-mode looks are a first-class shape — 2026-08-07

### Why
The `looks_string_parsed` watch item is settled: after three escalating levers (LooksTool description in #145, schema property note, prompt line in the dynamic body in #154), the model still double-encodes the looks array as a JSON string on essentially every tap — all 11 `stylist_outfit:recovered` rows since 08-05 are `looks_string_parsed`, including taps after the #155 deploy. The handoff's named next step for that outcome was server-side acceptance.

### Changed — `src/utils/coerce-shapes.js`
- A `looks` string that `JSON.parse`s cleanly (array, or `{looks:[…]}` wrapper) is now normalized **without recording a case** — `onRecover` stays quiet, so these taps stop writing `stylist_outfit:recovered` rows to `ai_errors`. The table goes back to meaning "something actually went wrong."
- Strings that need tolerant repair (truncation, trailing garbage, skipped prefixes) still log `looks_string_parsed` — those are genuine anomalies. Fragment mining, items coercion, and all other cases unchanged.
- Coerce tests 45 → 46: clean string-mode fires no recovery; repaired string still reports.

## [Unreleased] — Builder boxes hug the garment through resize and reopen — 2026-08-06

### Why
Owner screenshots (2026-08-06): the builder's dashed selection outline still floated far outside the garment for a saved look's top and bottom. Pixel-audited both images from inside Supabase (deployed a temporary `img-audit` edge function, called via the `http` extension since the sandbox can't reach storage): **both are correctly trimmed transparent cutouts** — the pants even carry the recut pipeline's exact 2% margin. #149's auto-fit works; the dead space came from box GEOMETRY, not the images. Two mechanisms: (1) the corner resize handle grew `w`/`h` independently, so any manual resize broke the box's aspect ratio and `objectFit: contain` letterboxed the piece back into dead space; (2) `layout_data` saved those boxes verbatim, and restored layouts are marked `autoFitted`, so reopening never re-hugged them — the damage round-tripped through every edit/save cycle. The look in the screenshots (saved 03:36 UTC 2026-08-06) had box aspects 0.69/0.75 against image aspects 0.89/0.46.

### Fixed — `src/features/builder/SilhouetteBuilder.jsx`
- **Resize is aspect-locked** to the trimmed image's aspect ratio (recorded per (slot,item) from `TrimmedImage`'s onLoad). The pointer's diagonal pull scales the box uniformly; the scale (not each dimension) is clamped to the 8% floor and canvas edges, so clamping can't break the ratio either.
- **Restored/stale boxes self-heal on load**: when a box's aspect drifts >2% from its image's, the box collapses to the rect the contained image actually occupies — center-preserving, so the rendered garment is pixel-identical; only the outline and resize handle move in to hug it. Skipped mid-drag so it can't fight the pointer. Existing saved looks heal on open and persist healed on the next save.

### Fixed — `src/components/EditItemView.jsx` (latent, found during diagnosis)
- Replacing a photo reset `has_bg`/`is_trimmed` to `undefined` — which JSON serialization silently drops, so the upsert kept the OLD photo's flags — and never touched `is_recut` at all. A padded replacement photo inherited "already cropped" flags and the recut drip skipped it forever. Now: new photo → `has_bg: null` (Settings backfill re-detects), `is_trimmed: false`, `is_recut: false` (drip re-trims next session); in-form background removal → all three set clean (`is_recut: true` — it was just trimmed client-side).

### Notes
- The `img-audit` edge function (read-only diagnostic) is still deployed on the Supabase project; harmless (JWT-gated), delete whenever.

## [Unreleased] — Soft tank-layering nudge — 2026-08-06

### Why
Follow-up to #156 by owner request: the accepted opening (a solo tank could ship as the only visible top at a dressy occasion in Hot/Warm) gets the offered soft nudge.

### Added — `checkTankLayering` in `src/utils/styling-validator.js`
- SOFT check, `tank_layering`: fires for Work / Work Dinner / Dinner / Occasion when a separates look's only visible top is a Tank with no layer (Outerwear/Knits) present. Soft is deliberate — soft failures never trigger a retry or an error wall on their own; they steer the corrective prompt when a retry fires for a hard reason. Dress looks are exempt (a tank under a dress is the dress's business), Casual/Lounge never fire, and a piece whose own notes say it dresses up alone still ships.
- Validator tests 26 → 29: solo tank is soft-only (look still ships), a blazer OR knit silences it, Casual and dress looks exempt.

## [Unreleased] — Tanks are layering pieces, not banned — 2026-08-06

### Why
Owner: tanks were hard-banned from Work, Work Dinner, Dinner, and Occasion — but "they're great under blazers… I'd rather it focus on the notes." The ban meant tanks were stripped from the pool before the model ever saw them, so the per-piece notes she writes (exactly how each tank should be worn) were never even read for those occasions.

### Changed — `src/constants/styling.js`
- "Tanks" removed from all four occasions' `banned.subcategories`. This single edit moves both enforcement points at once — the sampler's pool pre-filter and the validator's `checkOccasion` read the same lists, so no counteractive pair is created.
- All four `promptNote`s gain layering guidance: tanks/sleeveless shells are layering bases under a blazer/jacket/knit, defer to each piece's own notes, avoid a tank as the only visible top unless its notes say it dresses up. Prompt notes live in the dynamic body — prompt cache unaffected.
- T-Shirts, Shorts, Sandals and the rest of the ban lists are untouched.

### Implications (told to the owner before shipping)
- Cold-weather safety unchanged: in Mild/Cool/Cold a sleeveless top without a layer still hard-fails shoulder coverage, so a solo tank can't ship in winter.
- The one real opening is Hot/Warm, where a tank could now ship as the only visible top — guidance is taste (prompt + notes), not law. If that ever produces a look she dislikes, the next step is a soft check, not re-banning.
- Matrix comment updated (it referenced the old ban); the matrix still picks a blouse for determinism, so all cells stay green.

## [Unreleased] — Mobile planner review finally shows the manual collage; bigger notes editors — 2026-08-05

### Why
Owner re-tested after #154 and still didn't see her manual arrangements in the planner. The database showed why the #154 fix wasn't enough: **nearly every manual plan row already had `layout_data` saved** — the loss wasn't in saving, it was in rendering. `EditorialCollage` honored `layoutOverride` only on desktop; on mobile (where she actually uses the app) it deliberately discarded any saved layout and drew the recipe auto-collage. The old comment justified this as "override coords were authored against the desktop landscape canvas" — backwards for her data, since she builds on her phone on the builder's portrait 3:4 canvas.

### Fixed — `src/components/EditorialCollage.jsx`
- MANUAL layouts (from SilhouetteBuilder) are now honored on every viewport, rendered on the builder's own 3:4 aspect so the percent coordinates re-project 1:1.
- Deliberately scoped: builder layouts stamp a `z` on every entry, the AI `LooksTool` schema has none — that's the discriminator. AI-generated layouts keep their old behavior (honored on desktop, recipe on mobile), so this can't restyle every saved Style Me look on the phone as a side effect. Trip-day cards keep their intentional compact grid.
- #154's save-path fix remains correct and necessary (the empty-day schedule path really did drop the layout); it just wasn't the whole story.

### Changed — notes are real multi-line editors now (owner request)
- **EditItemView**: Notes was a one-line `<input>` — for notes that are full sentences the stylist reads, editing meant horizontal scrolling. Now a 4-row textarea (min-height 96px, vertical resize).
- **BulkAddView**: queue notes input → 2-row textarea.
- **SaveLookModal**: notes textarea 3 → 5 rows with a min-height.
- These are the only three notes-editing surfaces in the app (verified — only one `<textarea>` existed app-wide before this).

## [Unreleased] — Planner keeps the manual collage; shoe-starved pools; layout coercion; raw-array rule — 2026-08-05

### Why
Three owner reports in one message: manual-build collages don't survive into the planner's review, an error on a Work + Hot/Warm tap ("might be because I don't have enough clothes"), and no visible change from the bulk trim. Plus one new failure shape found in `ai_errors` while investigating.

### Fixed — scheduling a manual build finally keeps its collage (`src/App.jsx`)
- The builder has always sent `layout_data` with a scheduled look, and the planner-edit path saved it — but **SavedView's `onSchedule` handler only ever preserved the EXISTING plan row's layout**, so scheduling a manual build onto an empty day silently dropped the arrangement, and the planner review fell back to the auto collage. Now the incoming layout is written when the look becomes the day's primary outfit (#0, the only slot whose layout round-trips at the row), matching the planner-edit handler.

### Fixed — Work + Hot/Warm error wall was rotation starving the shoe slot (`src/utils/closet-sampler.js`)
- Her guess was close: not "not enough clothes", but not enough **un-recently-suggested** warm shoes. The pool is deliberately not weather-filtered, and in summer boots are never suggested — so they always count as "fresh" in rotation, and once all 17 warm-viable Work shoes were recently suggested, the fresh boots alone satisfied the shoes `KEEP_FLOOR`. The sampled pool's entire shoe section became boots: the model either picked one (unconditional hard weather failure) or obeyed "no boots" and omitted shoes, and the #147 swap/add-shoe salvages found zero candidates because none existed in the pool.
- New footwear gate in step 3a (same principle as the hosiery gate, independent of the `filterByWeather` param): boots out in Hot/Warm, sandals out in Cool/Cold — exactly the two rules `checkWeatherCompliance` enforces **unconditionally**, so nothing the model could legitimately use is lost, and the rotation floor now backfills least-recently-used real options instead.

### Fixed — coercion case 8: invalid per-item layout (`src/utils/coerce-shapes.js`)
- New in production 2026-08-05 12:17 UTC: the model emitted collage layout (`x/y/w/h`) with `w:0,h:0` on one item, and the whole attempt died in Zod (`w/h` have `min(1)`). Layout is a nicety — EditorialCollage auto-places anything without it — so out-of-range/non-finite layout numbers are stripped from the offending item (id/role kept, valid layouts elsewhere untouched) instead of sinking a complete look. Logged as `invalid_layout_stripped`. The exact production payload is a test.

### Changed — raw-array output rule in the DYNAMIC prompt body (`src/prompts/styling-system-prompt.js`)
- `looks_string_parsed` still fires on essentially every tap — the #145 tool-description fix demonstrably didn't land. The handoff's named next lever (a prompt line) is now in the dynamic body: `looks` must be a raw JSON array, never a JSON-encoded string. Dynamic body changes per tap anyway, so `STYLING_STATIC_PREAMBLE` stays byte-identical and the prompt cache is untouched (verified in the diff). Watch: `:recovered` rows should finally drop from every-tap to rare.

### Tests
- coerce 45 (was 42): production replay of the w:0/h:0 payload, non-finite/out-of-range stripping, and a no-false-positive check (valid layouts pass through with object identity).
- freetext 7 (was 4): boots gated in Hot/Warm even when rotation would keep them fresh (the exact starvation setup), sandals gated in Cool/Cold with boots kept, and no gating on "Any" — using a prefilter-free occasion so the tests isolate weather behavior.

### Note — "not seeing much change" from the bulk trim is partly expected
- 326 of 454 photos were genuinely re-cropped (128 were already tight). But `TrimmedImage` was ALREADY cropping at render time everywhere it's used (builder, collages, planner), so those surfaces look identical by design — the trim's visible win is the closet grid, whose 256px server thumbnails now spend their whole budget on the garment. Thumbs regenerate lazily per session, so the grid sharpens as tiles rebuild rather than all at once.

## [Unreleased] — Builder: stop stretching low-res cutouts past their resolution — 2026-08-02

### Why
Owner: "some items are super blurry all of a sudden." Caused by #149 earlier the same day. Before it, each garment was letterboxed inside a box shaped like its *padded* photo, so it rendered smaller than its box. Making the box hug the garment meant pieces then **filled** it — up to ~2× larger in each dimension — which exposed how few pixels some cutouts actually have. Default slots are large (a top is 76% of canvas width, outerwear 100%), so a low-resolution cutout was being stretched 2–3×.

The tell was "**some** items": uniform upscaling would have softened everything. Only cutouts whose garment occupies a small slice of the stored photo were affected.

### Fixed — `src/features/builder/SilhouetteBuilder.jsx`
- `fitBoxToImage` now clamps a piece's width so it never renders wider than its own pixel count. Self-tuning: pieces with detail to spare still fill their slot, only the genuinely low-res ones scale back. A floor at 40% of the slot's default keeps a very small cutout usable, the box stays tight to the garment (resize handle still lands on the piece), and the user can drag anything larger. The clamped width is now written back — the previous branch returned the original width and only adjusted height.

### Changed — one shared resolution cap
- New `PHOTO_MAX_DIM` (1000, was an inline 600) in `utils/images.js`, used by every write path: bulk add, both Settings trim passes, and the background drip. They **must** agree — a re-trim at a smaller cap would silently downscale a sharper photo the upload path had just saved. `compressImage` never upscales, so this only sharpens NEW photos; detail already discarded from existing items can't be recovered.
- `TrimmedImage`'s `MAX_DIM` raised 720 → 1000 to match, so a stored cutout isn't re-downscaled at render. `MAX_CACHE` drops 300 → 150 in step, keeping total cached pixels flat (300 × 720² ≈ 155M px before, 150 × 1000² = 150M px now).

### Note
The bulk re-trim does **not** fix builder blur — `compressImage` only downscales, so re-cropping a 300px garment out of a 600px frame leaves it at 300px. It does sharpen the **closet grid**: thumbnails are 256px generated from the whole padded frame, so trimming redirects that entire budget to the garment.

## [Unreleased] — Honest trim progress + a Printed pants subcategory — 2026-08-02

### Why
Owner: garment boxes in the manual builder are far larger than the garment. #149 fixed the box geometry; this fixes the underlying images.

The cause of the padding was a **false reassurance in Settings**. `is_trimmed` was blanket-set `true` on every row by the bulk import *without the crop ever running*, so Settings reported "✓ All 447 transparent items marked trimmed" while the real progress flag (`is_recut`, only written after a crop actually runs) said **16 of 446** — 430 photos untouched. The background drip processes 12 per session, so it needed ~36 more sessions to converge, and the one-shot batch was hidden behind a condition that only rendered once `is_trimmed` counted zero.

### Fixed — `src/components/SettingsView.jsx`
- Trim progress is now measured by `is_recut`, the flag that only exists after a real crop. The batch writes it too, so the on-demand pass and the background drip finally share progress instead of redoing each other's work.
- The card now states the true number ("430 of 446 photos still carry padding"), promotes the full pass to the primary action with a plain-language label, and notes that it resumes where it left off — the per-item write that makes it slow is exactly what makes it interruptible.
- The "✓ all cropped" state now only appears when that's actually true, and keeps a "Re-cut every photo again" escape hatch.

### Added — `Printed` pants subcategory
- `SUBCATEGORY_L3.Pants` gains `Printed`, and the zebra jersey pull-on + striped cotton palazzo are retagged. Deliberately off the otherwise fabric-led axis: those two share no fabric, and "Wide Leg" can't separate them because nearly every trouser in the closet is wide leg. What they share is a bold print and a non-office register — the palazzo's own notes already said "NOT good for work".
- Banned from **Work** so they stop being treated as tailored trousers, and added to `TROUSER_SUBS` so the garment-type chips still cover them ("No Trousers" must exclude a printed pant — it's still a long pant).

## [Unreleased] — Builder: garment boxes now hug the garment, not its padding — 2026-08-02

### Why
Owner: in the manual outfit builder "the square for the garment is so large it impacts how I can resize it… it makes it really difficult to see the whole outfit."

`TrimmedImage` renders the alpha-cropped garment but reported the **original** `naturalWidth`/`naturalHeight` back through `onLoad`. The builder's `fitBoxToImage` snaps each box's aspect ratio to those numbers, so the box kept the padded photo's shape while `objectFit: contain` letterboxed the trimmed garment inside it. Every piece floated in a frame larger than itself, with its resize handle stranded in dead transparent space and neighbouring boxes overlapping.

### Fixed — `src/components/TrimmedImage.jsx`
- The reported dimensions now describe what is actually rendered: the cropped size when a bbox is found, the natural size when nothing is cropped or the canvas is tainted. Boxes fit the garment, the resize handle lands on its corner, and pieces stop colliding.
- `fitBoxToImage` in SilhouetteBuilder is the only consumer of this callback, so the corrected numbers can't affect anything else.

## [Unreleased] — Tights with trousers, and named pieces being ignored — 2026-08-02

### Why
Two owner reports from the same Work generation (weather **Any**, free text `include my Navy Jumpsuit "Sienna Jumpsuit"`): navy tights turned up next to tailored black trousers — unmentioned by the look's own rationale — and the jumpsuit she explicitly named never appeared. They turned out to share a root cause.

`matchesFreeText` is deliberately generous (colour, material, category all score), which is right for "include my red blazer". But the colour token **"navy"** — an adjective describing the jumpsuit — also matched a pair of navy tights, so the tights were *force-included*: the model was instructed to use them, which is exactly why they appear in the collage but not in the rationale. Meanwhile the jumpsuit itself was removed in sampler **step 1** (Work bans the `Jumpsuits` category) long before force-include runs in **step 4**, so it could never come back — while the UI kept promising "Named pieces are force-included."

### Fixed — `src/utils/closet-sampler.js`
- **Named pieces now clear the occasion's category and subcategory bans.** A literal name match (the request contains the item's own name) is an unambiguous instruction. A bare colour word still cannot: `"black"` on Work must not drag in an Occasionwear cocktail dress, and it doesn't. The name must carry two ≥3-char tokens so generic one-word names ("Heels") can't rescue themselves off any request using the word.
- **When the request names specific pieces, force-include exactly those.** An adjective describing a named piece is not a second request. With no explicit name anywhere, the generous matcher still applies, so "include my red blazer" is unaffected.

### Added — hosiery pairing check, `src/utils/styling-validator.js`
- `STYLING_STATIC_PREAMBLE` already stated hosiery is "legwear layered under skirts/dresses", but **nothing enforced it**. New `checkHosieryPairing` hard-fails hosiery in a look whose lower half is a full-length bottom (trousers, jeans, leggings, ponte); skirts, shorts, dresses and jumpsuits are fine. Registered as droppable, so the salvage removes the tights and the look still ships rather than erroring — a shown look always beats an error.
- This needed the force-include fix to land with it: dropping a *force-included* item trips `checkRequestedItems`, so fixing only the pairing rule would have converted "odd tights" into an error wall. Verified in node before shipping.

### Tests
- `scripts/styling-validator.test.mjs`: 26 (was 24) — tights-with-trousers fails and is dropped cleanly; tights with a skirt or jumpsuit pass.
- New `scripts/free-text-rescue.test.mjs` (4, wired as `npm run test:freetext`): the named jumpsuit survives Work's category ban and is force-included alone; the colour adjective doesn't drag the tights along; a bare colour word still can't bypass a ban; the fuzzy path still works when nothing is named.

## [Unreleased] — Fix the Work+Warm error wall: swap offending items instead of dropping them — 2026-08-02

### Why
Owner reported "still getting a lot of errors" after #146. Three `stylist_outfit:validation` rows at 18:22–18:25 UTC, all **Work + Warm**, all terminal. This was NOT the model and NOT the Hot-weather prompt contradiction fixed in #145 — it was our own salvage destroying the look.

`salvageByDroppingItems` removes every item a hard failure names. When the named item holds a **required slot**, dropping it converts a fixable "wrong item" failure into an unfixable "missing piece" one — and only shoes have an add-back path (`salvageByAddingShoes`), so a dropped bottom dooms the whole tap. Replayed both production shapes in node:
- 18:22:41 — ankle boot wrong for Warm + belt on a dress → both dropped → 2 items, no shoes.
- 18:23:36 — wool trousers *and* ankle boot both wrong for Warm → both dropped → 1 item, no bottom, no shoes.

### Added — `salvageBySwappingItems` in `src/utils/styling-validator.js`
- New salvage step **1.5**, ahead of the drop salvage: when a hard failure names an item occupying a required slot (shoes / bottom / dress / top), replace it **in place** with an eligible piece of the same slot instead of removing it, preserving item count and slot coverage. All swaps apply, then the caller re-runs the full suite and ships only if clean — same contract as the drop salvage. Logs `stylist_outfit:item_swap`.
- Swaps are **like-for-like by garment role**. The `lower_half` slot legitimately accepts a dress when building from scratch, but substituting a dress for a trouser in a look that still has its own top merely trades a weather failure for a top-under-dress one.
- Offenders in optional slots (a belt on a dress, a doubled accessory) are deliberately left to the drop salvage, which is still the right tool there.

### Fixed — slot eligibility applied footwear-only weather rules
- `eligibleShortIdsForSlot` hand-rolled "no boots in heat, no sandals in cold", which was fine while only shoes used it but silently wrong for the bottom/top slots the swap salvage needs — it would have happily offered wool trousers as a Warm-weather replacement. It now probes the real `checkWeatherCompliance` / `checkExclusions` / `checkOccasion` with a one-item look, so a candidate must survive exactly the rules the validator will later apply to it. No rule is duplicated.

### Tests
- `scripts/styling-validator.test.mjs`: 24 (was 19). Both production shapes replay as regression tests, plus like-for-like enforcement, the optional-piece hand-off to the drop salvage, declining when the pool has no eligible replacement, and input non-mutation.

## [Unreleased] — Deferred-audit cleanups: weather predicates, look-item resolution, statement detector, Home fetches, PALETTE — 2026-08-02

### Why
The remaining "deliberately deferred by the audit" list from #145 — every item a verified finding, held back only because it needed the full battery behind it. Nothing here changes what the app decides; it removes the duplicate copies that were drifting apart.

### Changed — weather-band predicates now have one source
- The `/hot|85/`-style regexes re-derived in ~6 places across `closet-sampler.js`, `styling-validator.js` and `item-helpers.js` now call a new `weatherMatches(w, ...buckets)` in `taxonomy.js`, built on the previously-unused `WEATHER_BUCKETS`. It tests each named bucket independently (unlike `weatherBucketOf`, which is first-match-wins), so a combined label like "Hot days, cool nights" still satisfies both — exactly what the inline regexes did. Each replacement was checked to match the same label set; falsy weather still matches nothing.

### Changed — look-item resolution extracted
- The "strip an `ID:` prefix → map the short W-ID → find the closet item" chain was restated inline in ~15 validator checks. Now `cleanLookItemId` / `realIdOf` / `resolveLookItem` / `resolveLookItems` in `styling-validator.js`, used everywhere. Pure refactor.

### Changed — statement detector deduplicated
- `isStatementPiece` + `STATEMENT_PATTERNS` moved to `item-helpers.js` and are now shared by the validator's HC8 check and the trip packer, replacing two hand-synced copies and their KEEP IN SYNC comments. The packer's two deliberate differences survive as explicit wrappers: a `fringeCounts` option (fringe is a statement when packing — the "fringe bag + argyle skirt" combo the owner flagged — but only a texture accent for HC8) and the hosiery exemption, so fishnet tights never block a printed skirt.
- One intentional convergence: the packer now also reads `featherwork` as an embellishment, which the validator's copy already did. A featherwork gown genuinely is a statement piece; the packer's copy had simply drifted.

### Changed — Home stopped fetching the same rows three times
- `App`, `HomeView` and `LookBackCard` each fetched `planned_outfits` / `outfit_logs` on a Home visit. App now owns a single `refreshWearData` (in-flight requests are shared, so concurrent callers can't stampede) and passes rows + derived wear stats down; the two children filter their own date windows client-side out of the same `fetchAllPlans` result. A fourth redundant `fetchAllPlans` inside the style-fingerprint refresh is gone too. HomeView still triggers a refresh per mount, preserving the "reflect what I just logged" behaviour.
- `SilhouetteBuilder` is now a `lazy()` import in `LooksView` and `OutfitHistory`. It was already its own chunk, but the Saved tab's chunk **statically** imported it, so opening Saved eagerly fetched ~28.6 kB (9.5 kB gzip) whether or not the builder was ever opened. Confirmed against a baseline build: `import … from "./SilhouetteBuilder-….js"` → `import("./SilhouetteBuilder-….js")`.

### Changed — PALETTE consolidated
- The `PALETTE` const copy-pasted across 6 views now lives in `src/constants/palette.js`, with a new `--color-accent-strong: #6D1A2E` token beside `--color-accent`. Views keep local overrides only where they genuinely differ (VisionPilot's lighter `line` and its ok/warn colors; the builder's burgundy accent). Calendar and TripDetail keep a literal hex because they build alpha variants by string concatenation (`${PALETTE.accent}0A`), which a `var()` can't do — zero rendered change in all six.

## [Unreleased] — Deferred-audit cleanups: model-ID constants, sw.js cache pruning — 2026-08-02

### Why
The #145 audit verified these findings but deferred them; this phase works through that backlog. Model IDs were scattered as 17 magic strings across 11 files, and the service worker's constant cache name (`atelier-v2`) meant every deploy's hashed assets accumulated in Cache Storage forever.

### Changed — `src/constants/models.js` (new), 11 call-site files, `public/sw.js`, `scripts/stamp-sw.mjs` (new), `package.json`
- One tier table (`MODEL_TOP`/`MODEL_STRONG`/`MODEL_STANDARD`/`MODEL_FAST`) now feeds every Anthropic call site — upgrading a tier is a one-line change. No model assignments changed.
- sw.js cache name is now stamped per build, so the existing activate handler prunes the previous deploy's cache instead of letting old hashed assets accumulate in Cache Storage forever. Running tabs are unaffected — hashed assets also sit in the HTTP cache with immutable max-age.
- The stamp runs as a build STEP (`vite build && node scripts/stamp-sw.mjs`), not a Vite plugin: Vite copies `publicDir` into `dist` *after* `closeBundle`, so a plugin's stamp gets overwritten by the pristine `public/sw.js`. The stamp is a hash of the emitted asset filenames rather than a timestamp, so an unchanged build keeps its cache name and doesn't purge caches needlessly. Missing placeholder throws and fails the build — a silent no-op here would regress to one constant cache name and nobody would notice for months.

## [Unreleased] — Dark mode removed + full cleanup audit — 2026-08-02

### Why
Owner asked to remove the dark mode toggle entirely and run a whole-codebase audit: no duplication, nothing counteractive, no dead code, fix everything found. Four parallel audit sweeps (core utils/libs, App/UI/components, feature views, prompts/constants/scripts) plus a production-incident investigation fed three implementation batches; every finding below was verified against the code before fixing.

### Removed — dark mode
- Theme toggle (top-right nav), theme state/effect, `THEME_KEY`, the `[data-theme="dark"]` token block, sun/moon icons. A one-time `migrateLocalStorage` cleanup removes the orphaned `atelier:theme` key from her devices.

### Fixed — Work + Hot "no shoes" error wall (today's 15:17–15:18 UTC `ai_errors` cluster)
- Root cause: Work bans Sandals from the pool while the HOT prompt block declared all other footwear "an automatic failure" — the model obediently omitted shoes, every retry re-sent the same contradiction, and salvage can't drop its way out of a missing slot. Fixes: HOT/WARM footwear+outerwear prompt wording now matches what the validator actually enforces; retries name up to 10 eligible shoe short-IDs; a new `salvageByAddingShoes` step completes a shoe-less look from the pool (logs `stylist_outfit:shoe_salvage`); terminal `:validation` rows carry a `pre_salvage` snapshot so model-omitted vs salvage-removed is distinguishable; the streaming gate now includes `checkShoes` + `checkWeatherCompliance` so incomplete looks no longer stream and get kept by the no-error-wall rule.
- `LooksTool` now explicitly demands `looks` as a raw JSON array — every production tap was paying the `looks_string_parsed` coercion repair.

### Fixed — real bugs from the audit
- `slotForItem` classified Athleisure "Short Sleeve" tops as bottoms (`/short/` regex trap the validator and EditorialCollage had each patched locally); top signals now checked first, `coversLowerHalf` same fix — an "Only Jeans" toggle no longer bans an athleisure top. 4 new filter tests.
- Trip advisor reused `LooksTool`, whose schema forbids the UUIDs its own prompt demands — silent "no outfit for that day". Local `TripLooksTool` fixes it.
- Timezones: Calendar `isoDate` (local-midnight → `toISOString`) shifted every grid key/fetch range/trip default one day east of UTC — replaced with a TZ-safe helper in `lib/time.js`; SilhouetteBuilder's schedule date used UTC "today" instead of `nyToday()`; `friendlyDate` rendered the previous calendar day in browsers east of UTC.
- DayModal assign/generate clobbered multi-outfit days (fresh single-outfit row upsert); both now reconcile+append like the saved-look path. Trip save stamps per-day weather buckets instead of one trip-level bucket.
- InspirationView multi-file upload lost all but the last file (stale closure); builder Schedule multi-tags (occasions/weathers) were silently dropped by App's handlers; `movePicker` now clears on outfit move (index drift).
- "Style 2 more" splice trimmed by final-count instead of streamed-count, eating prior looks when salvage changed the count; `viewRef` initialized to "closet" while view starts at "home" (bogus first scroll restore); rotation-state push is now merge-then-write instead of last-writer-wins across devices.
- Validator now exempts note-rescued comfort-occasion pieces (sampler let them in; `checkOccasion` hard-failed them back out — retry burn). Shoulder-coverage check skips empty/"Any" weather, matching the prompt's stated scope.
- Components: category sort used `indexOf(...) ?? 99` (dead nullish — unknown categories incl. Knits sorted first, now shared `sortByCategoryOrder`); Outfit History months could render out of order; saving a Style Me look dropped `layout_data`; Settings re-detect prompt was missing Swim/Bags/Belts (re-tagged bags as Accessories); phantom `s.settingsBtn`/`s.sectionLabel` style keys; both API-key cards flashed "JUST SAVED" together; Supabase settings writers swallowed 4xx silently.

### Changed — counteractive logic aligned
- Shopping prompts no longer inherit "ONLY use items from her wardrobe… Never invent items" (they exist to suggest things to buy); new `SHOPPING_STYLE_PROFILE`, palette line now agrees with `analyzeColorAI` on warm browns/reds. No brand lists introduced.
- Hot-weather outerwear philosophy unified across filter, prompt, and validator: genuinely light/unlined (linen/cotton) layers pass everywhere; heavy layers fail everywhere. Preamble accuracy: HC2 "3–6 items", HC5 shoes scoped non-Lounge, stale "Travel:" tone line relabeled "Vacation:", duplicated occasion-tone prose trimmed (single cache invalidation, byte-stable again after).

### Removed — dead code
- `OCCASION_SLOTS` unread `required.top/bottom/shoes/dress` + `optional.*` data; phantom Pumps/Mules ban entries; legacy `CATEGORIES` export; `isNonHeelShoe`; `TOTAL_TARGET`; App's legacy `filter` state; dead `onStyleItem` prop; `layoutOverride` per-cell compute; `fetchAllTrips`/`deleteTrip` re-exports; unused icons (`insights`, `shop`) and 13 unused style keys; unused imports across App/stylist/tripAdvisor; `zod-to-json-schema` dependency; obsolete `tokenize-hex.mjs`; vestigial `mood` param in `lookHash`.

### Changed — duplication consolidated
- tripPacker's `itemSlot` now adapts shared `slotForItem` (athleisure packs again; Sets drift gone), heel/boot bans via `HEEL_SUBS`/`isBootItem`, statement detector aligned with validator; shared `outfitCoverageGaps` replaces three hand-rolled coverage checks; `SEASONAL_HIGHS`, `GARMENT_CATS`, `parseMeta`/`formatDate`, `COMFORT_OCCASIONS`, `FILTER_TYPES` matchers, `colorHex`-from-`COLOR_FAMILIES`, shared `SearchInput` + `HeartIcon` components, single base64→Blob upload helper.

### Changed — performance/UX polish
- Fonts load via `<link>` in index.html (was `@import` inside a component `<style>`); `classifyKnitAI` dynamic-imported so Add Items no longer pulls the stylist/zod bundle; pre-hydration body bg matches `--color-bg`; PWA icons precached; geocode negative caching; weather memCache eviction; keyboard/a11y semantics for icon-only buttons, set cards, dismissals, collapsible headers.
- `npm test` now runs the full battery (coerce 42, validator 19, filters 20, rotation 14, weather 65, matrix). PLAN.md marked superseded-historical.

## [Unreleased] — Look-combination anti-repeat: recent combos in the prompt — 2026-08-02

### Why
Handoff item 3 named the lever: item-level rotation (#134) keeps individual pieces fresh, but pieces can still recombine into the same-feeling outfit, and the `previousLooks` param App already passed to `generateOutfit` sat unused.

### Changed — `src/lib/ai/stylist.js`, `src/prompts/styling-system-prompt.js`
- The last 8 distinct previous looks (newest first, deduped on sorted piece set) now render as compact text lines — "[Occasion] color subcategory + …", no W-IDs so history can't pollute item selection, same pattern as loved/disliked looks — into a new 🔁 RECENTLY SUGGESTED COMBINATIONS block in the dynamic body: don't rebuild the same anchor pairing; reusing individual pieces is fine. `STYLING_STATIC_PREAMBLE` verified byte-identical, so the prompt cache is unaffected.

## [Unreleased] — Contact sheets: ~36% fewer vision tokens per tap — 2026-08-02

### Why
The handoff's top efficiency target: 2–3 contact sheets per generation were the biggest per-tap cost, and the old 1300×1184 sheets sat OVER the API's ~1.15 MP downscale cap — ~2.4 tokens/item paid for pixels the API threw away.

### Changed — `src/utils/contact-sheet.js`
- Geometry 130px→90px thumbs, 18px→12px labels, 80→120 items/sheet: a full sheet is now 900×1224 (1.10 MP), under the cap, so every billed pixel is signal and thumbs reach the model sharper than the old post-downscale ~112px. Typical 160-item sample: ~3,067 → ~1,959 tokens (~19.2 → ~12.2/item). ID labels stay bold 10px — effectively larger than before since nothing downscales them. Token math documented in the module header; image cache and timeout logic untouched.

## [Unreleased] — Saved: text search across Looks and Favorites — 2026-08-02

### Why
History gained text search on 2026-08-02; the handoff flagged extending the same pattern to Saved as cheap. Saved's lists fetch their own data (LooksView/FavoritesView), so the search box couldn't filter from SavedView alone.

### Added — `src/components/SavedView.jsx`, `src/components/SavedLookCard.jsx`
- Same search input and match semantics as Outfit History (item names + occasion tags + notes, case-insensitive substring), delivered via a new `LookSearchContext`: each SavedLookCard hides itself when it doesn't match. Filters Looks (All) and Favorites > Outfits; hidden on the History tab, which keeps its own identical box (context fed "" there so nothing double-filters).

## [Unreleased] — Trip planner: move outfits between days — 2026-08-02

### Why
The last F3 leftover. Phone-first PWA, so HTML5 drag-and-drop alone wasn't enough.

### Added — `src/features/planner/TripDetailView.jsx`
- Desktop: ⠿ drag handle per outfit; other day cards are drop targets with an accent highlight. Touch (primary path): ⇄ button opens a compact "MOVE TO" day-pill list. Both share `handleMoveOutfit`, which appends to the target before removing from the source — a mid-move failure can duplicate but never lose an outfit — and resyncs via `refreshPlans()` on error. Persistence reuses `persistPlan`/`deletePlan` unchanged; affordances only render on multi-day trips.

## [Unreleased] — Style Me error wall: streaming restored, item-drop salvage, terminal-failure logging — 2026-08-02

### Why
Owner kept hitting "Couldn't quite land a full set this time" (screenshot taps at 07:51/07:53 UTC line up with paired `stylist_outfit:recovered` rows). Diagnosis: (1) the streaming extractor required a `name` field the looks schema never had (looks carry `vibe`), so no look EVER streamed — the fast-first-look flow and App's "keep what's shown instead of the error wall" safety were silently dead; (2) since 08-01 the model predominantly double-encodes the looks array as a JSON string (`looks_string_parsed`), which the brace-depth scanner can't see into, killing streaming a second way; (3) when all retries hard-fail, the terminal `ValidationError` was never logged to `ai_errors` — the table showed only benign ":recovered" rows while she saw errors, so the failure was invisible to the replay protocol; (4) with single-look generation, ONE bad piece in the look (e.g. winter-tagged Noosh opaque tights on a Warm day — 4 rows in the closet carry `season_weight: "winter"`) doomed the whole tap, because look-level salvage of a 1-look set salvages nothing.

### Fixed — `src/utils/styling-validator.js`, `src/utils/coerce-shapes.js`
- `extractCompleteLooks` accepts real look objects (non-empty `items[]`) instead of the never-present `name`, and handles string-mode output by decoding the escaped string body (new pure helper `unescapeJsonStringPrefix`) and re-scanning it — looks stream again in both well-formed and double-encoded responses.
- New salvage step 2 (`salvageByDroppingItems`): when retries are exhausted and a hard failure names a specific removable piece (weather/occasion/exclusion violations, top-under-dress, belt-on-dress, complete-set extras, doubled Shoes/Bottoms), drop exactly that piece and re-run the full check suite; ship only if the trimmed looks come back genuinely clean. Missing-piece failures (no shoes/top/bottom) are deliberately not "fixable" by dropping. Successful salvages log as `stylist_outfit:item_salvage`.

### Added
- Terminal validation failures now log to `ai_errors` as `stylist_outfit:validation` with the failure list (type/hard/message), a compact item-level snapshot of the rejected looks, and occasion + weather — the next failure is diagnosable from the table instead of invisible.

### Tests
- New `scripts/styling-validator.test.mjs` (13, wired as `npm run test:validator`): unescape edge cases (dangling escapes, partial `\uXX`, close-quote stop), extraction in well-formed / string-mode / wrapped-string variants, and salvage scenarios including the production winter-tights-on-Warm case, doubled shoes, a declined missing-shoes case, and input non-mutation.

## [Unreleased] — Shopping recs: brand hard rules removed; 08-01 failure cluster verified fixed — 2026-08-02

### Why
Owner saw shopping suggestions locked to a fixed brand short-list and asked for the hard rule to go — recommendations should read her taste from what she actually owns. She also reported continued generation fails: replaying all 14 `stylist_outfit:schema` payloads from 2026-08-01 through the current coercion pipeline confirmed 13/14 now recover (the fixes in #131/#136 cover every observed pattern; the 14th lost its item IDs in-stream and correctly falls to the retry path). Every logged failure predates the deploy of the fix covering its pattern; zero `ai_errors` rows since #136 went live.

### Changed — `src/lib/ai/stylist.js`, `src/constants/styling.js`
- Gap-analysis prompt: dropped "Use brands she loves: The Row, Totême, Loro Piana…" — the model now infers taste from the wardrobe summary (which already carries her real per-group brand examples) and recommends the best piece for the gap at whatever maker/price genuinely fits, naming a brand only when it's truly the right make.
- Outfit-completion prompt: same change ("never from a default luxury short-list").
- `STYLE_PROFILE`: removed the hard-coded "Her closet is Totême, Khaite, Max Mara, Theory, COS" enumeration for the same reason. These blocks feed ONLY the two shopping prompts — Style Me's `STYLING_STATIC_PREAMBLE` is untouched and stays byte-stable, so its prompt cache is unaffected.

### Tests
- `scripts/coerce-looks-shapes.test.mjs`: 42 (was 41) — added the `</invoke>` trailing-garbage variant from the real 08-01 08:18 payload, the one production shape not already in the suite.

## [Unreleased] — Coercion case 7: looks array streamed into the items slot — 2026-08-02

### Why
The first post-#131 `stylist_outfit:schema` row (2026-08-01 21:39 UTC) was a genuinely new malformation: the model streamed the entire (truncated) looks array into the `items` parameter. Case 6 parsed the string, case 4 wrapped it as a flat look — nesting a look inside a look — and Zod rejected a generation that was actually complete, burning a retry.

### Fixed — `src/utils/coerce-shapes.js`
- New case 7: a value parsed out of a stringified `items` that is LOOK-shaped (elements carrying their own nested `items[]` — an item never does) is adopted as `looks` instead, covering the array, single-look, and `{looks:[…]}` wrapper variants. Never overwrites a real looks array. Logged as `items_looks_unwrapped`.

### Tests
- `scripts/coerce-looks-shapes.test.mjs`: 41/41 (was 36) — includes a replay of the exact production payload from ai_errors 88e1406d.

## [Unreleased] — Code-split the AI layer out of the initial bundle — 2026-08-02

### Why
The handoff flagged the ~455 kB main chunk and the onnx bundles. Verified: @imgly/background-removal was ALREADY fully lazy (main → bgRemoval → imgly → ort, all dynamic) — the real cold-start weight was the statically-imported stylist pipeline (stylist.js → prompts → sampler → validator → zod).

### Changed — `src/App.jsx`, `src/lib/bgRemoval.js`
- `generateOutfit` and `generateStyleFingerprint` are now dynamic imports at their call sites: ~140 kB (47 kB gzip) of schema/prompt code loads on the first Style Me tap instead of every cold start. Main chunk 457.6 → 317.7 kB (gzip 144.6 → 98.7). Dropped App's unused `classifyKnitAI`/`analyzeColorAI` imports (their real consumers are already lazy views) and bgRemoval's stale `@vite-ignore` comment.
- Trade-off: the first Style Me tap fetches the stylist chunk once per session; a failed fetch surfaces through the existing generation error path.

## [Unreleased] — Trip weather: real conditions + precipitation, layered caching — 2026-08-02

### Why
Handoff item 4 (PLAN.md F3): trip weather was temperature-only and partially estimate-based. Rain/snow is exactly what changes what gets packed.

### Changed — `src/lib/weather.js`, `src/lib/geocode.js`, planner views
- The Open-Meteo forecast fetch now also requests `weathercode` + `precipitation_probability_max`; WMO codes map to condition labels shown only when packing-relevant (Rainy/Snowy/Stormy/Drizzly/Foggy). Trip day headers distinguish real forecast (`62°F · Rainy 70%`) from seasonal estimate (`~62°F (est)`).
- In-memory Maps now front the localStorage caches (weather 6 h TTL, geocode 30 d) so re-renders and tab switches never refetch. Weather cache key bumped v1→v2 for the new day shape.
- Every failure path (geocode miss, network error, bad payload, beyond the 16-day horizon) still silently falls back to the estimate; downstream packing logic consumes the unchanged Hot/Warm/Mild/Cool/Cold buckets. Conditions are display-only.

### Tests
- New `scripts/weather.test.mjs` (65 tests, stubbed fetch; `npm run test:weather`): bucket boundaries, WMO mapping, URL construction, cache dedupe, and every failure shape returning null.

## [Unreleased] — History text search + hearted pieces as a sampler tiebreaker — 2026-08-02

### Why
History had chip filters but no way to find "that black slip dress night"; and hearting an individual piece did nothing for Style Me (only `look_feedback` scores fed the sampler) — handoff item 5 / per-feature notes.

### Added — `src/components/OutfitHistory.jsx`
- Free-text search over item names, occasion tags, and notes — case-insensitive, AND'd with the existing occasion/weather chips, styled like the Closet global search, with a result count line.

### Changed — `src/utils/closet-sampler.js`, `src/lib/ai/stylist.js`, `src/App.jsx`
- Hearted pieces (`favorites` table, type `piece`) get a −0.25 nudge inside the freshness-band comparator only. Bands are whole numbers, so a heart wins ties within a band but can mathematically never jump one — loved-look scores, the 24-look drop, LRU floors, and freshest-first ordering from the anti-repeat work are untouched, so favorites cannot reintroduce repetition. Wired from App's already-loaded favorites state (no new fetch).

### Tests
- `scripts/rotation.test.mjs`: 14/14 (new test: a hearted piece never jumps a band).

## [Unreleased] — Style Me anti-repeat: look-deep rotation memory, freshest-first inventory, cross-device sync — 2026-08-01

### Why
The owner's top complaint: Style Me "continuously gives the same pieces over and over." Three compounding causes found. (1) Rotation memory was counted in *generations* (8) — tuned when every generation returned 3 looks (~24 looks of memory), but the single-look fast path quietly shrank that to ~8 looks, so in a reroll session (five generations in 90 seconds on 2026-08-01 per `ai_errors` timestamps) hero pieces legally cycled back mid-session. (2) A generation whose final validation threw never recorded anything — yet its streamed look stayed on screen, so the very pieces just shown were re-offered on the next tap. (3) The "cold-item ordering bias" the sampler comments promised no longer existed: buckets were pure-shuffled and the cold-boost slice was 0, so a piece suggested 12 times sat as prominently in the prompt as one never suggested.

### Changed — `src/utils/rotation-tracker.js`
- Memory is now counted in LOOKS (window: 24), stored as `{ids, at}` entries — one per look — so depth no longer depends on how many looks a generation returns. Legacy plain-array entries still parse and age out naturally.
- New `getRecencyRank()` (how many looks ago each item was last suggested) and `recordSuggestedLooks(lookIdArrays)` replace `recordGeneration`.
- New `exportRotationState()` / `mergeRemoteRotationState()` for cross-device sync: looks union by timestamp, counts merge by per-id max (idempotent, junk-tolerant).

### Changed — `src/lib/ai/stylist.js`
- Rotation now records what the user actually SAW: streamed looks are recorded even when the final validation pass throws (previously those pieces vanished from memory while staying on screen), and a streamed look replaced by a validated retry is recorded alongside the final set.

### Changed — `src/utils/closet-sampler.js`
- Per-bucket floor backfill now keeps the LEAST-recently-suggested repeats (recency-rank LRU, lifetime count as tiebreak) instead of lowest-lifetime-count — a small pool can no longer resurrect the piece from the tap before last when an older repeat exists.
- After the variety shuffle, each bucket is stable-sorted freshest-first by a coarse suggestion-count band (0 / 1-2 / 3-6 / 7+); a positive feedback score lifts a piece one band, a negative one sinks it. Lifetime heroes now trail the inventory the model reads. Dead cold-boost machinery (slice of size 0) removed.
- The prompt's VARIETY note (dynamic body — no cache impact) now tells the model the inventory is ordered freshest-first and to prefer earlier pieces on ties.

### Added — cross-device rotation sync (`src/lib/supabase.js`, `src/App.jsx`)
- `user_settings` key `rotation_state` mirrors the anti-repeat memory. App boot pulls + merges the remote copy and pushes the union back; every generation ends with a fire-and-forget push. Styling on the phone now rotates around what the laptop suggested this morning, and vice versa.

### Tests
- New `scripts/rotation.test.mjs` (13 tests, `npm run test:rotation`): per-look recording, 24-look window, legacy-shape parsing, recency ranks, merge union/idempotency/junk-tolerance, sampler drop + LRU floor backfill + freshest-first ordering + feedback lift.

## [Unreleased] — Favorites tab now surfaces loved Style Me looks — 2026-08-01

### Why
The Saved > Favorites sub-tab has shown an empty state since launch: it only read the heart-driven `favorites` table (0 rows ever) while her actual "I love this" signal — the thumbs-up on generated looks — accumulated 22 loves in `look_feedback`. `outfit_logs.is_favorite` was confirmed a dead column (no reads or writes anywhere in `src/`). Handoff open item #1.

### Changed — `src/components/FavoritesView.jsx`
- The Outfits tab merges two sources into one occasion-grouped, newest-first list: hearted outfit logs (unchanged behavior) and loved looks (`look_feedback` rating=1), rendered through the same `SavedLookCard` collage via their `item_ids`. All 22 current loved looks resolve 100% of their items against the live closet.
- Dedupe by sorted item set — a loved look that was also hearted as a log shows once, as the log (it carries date/notes/layout).
- Loved cards read "Loved <date> · <occasion>"; the filled heart removes them (deletes the feedback row — the thumbs-up IS the favorite, so un-loving also removes its decayed influence on stylist scores; button title says so).
- Empty state now points at both affordances: thumbs-up in Style Me or heart in History.

### Added — `src/lib/supabase.js`
- `fetchLovedLooks()` (rating=1, newest first) and `deleteLookFeedback(id)`.

### Not consolidated (deliberately)
- The `favorites` table and hearts stay: pieces favorites have no feedback equivalent, and hearting a specific worn log (with its date/notes) is a distinct, still-useful gesture. `outfit_logs.is_favorite` left in place as an inert column — dropping it is a migration with zero user-facing payoff.

## [Unreleased] — Stylist recovery: stringified-items repair + compact recovery logs — 2026-08-01

### Why
`ai_errors` still shows regular `stylist_outfit:schema` failures. Replaying every post-#127 failing payload through the current `coerceLooksShape` narrowed the live gap to one shape: `items` arriving as a string — a raw `<parameter name="items">[{"id":"W099",…}]` fragment holding a perfectly good JSON array. Coercion recovered the sibling fields but never parsed the items string, so Zod rejected the look and a full retry (Opus call + 5–8s) was burned on a generation that was actually complete. Separately, every recovery wrote both the original AND coerced payloads (~1.3 kB/row, 41 rows this week) even though the `:schema` log already captures the full input whenever coercion falls short.

### Fixed — `src/utils/coerce-shapes.js`
- New coercion case 6: a stringified `items` field is parsed with `parseLooseJson` (which skips the XML-ish fragment prefix naturally) and accepted only when it yields a non-empty array — the trapped-array production payload from 2026-08-01 14:51 UTC now fully recovers instead of failing schema validation. A fragment holding only a lone id (item data genuinely lost, 08:29 UTC shape) still passes through to the retry path rather than fabricating a one-item look.
- Replayed all 8 distinct `stylist_outfit:schema` payload shapes from `ai_errors` against the module: 7 recover, 1 (the lost-data shape) correctly retries. The pre-#127 morning-burst shapes were already handled by the deployed code.

### Changed — recovery logging (`src/utils/styling-validator.js`, `coerce-shapes.js`)
- `coerceLooksShape` now reports which repairs fired via `onRecover(original, coerced, cases)` — e.g. `["looks_fragments", "items_string_parsed", "flat_look_wrapped"]`.
- The `stylist_outfit:recovered` log writes only that compact case list instead of full original+coerced payloads (~90% write-volume cut). Forensics are preserved exactly when needed: any input coercion can't fix still lands in `:schema` with the complete payload.

### Tests
- `scripts/coerce-looks-shapes.test.mjs`: 36/36 (was 32) — added the two production `items`-fragment shapes, a plain stringified-items case, and case-tag ordering assertions.

## [Unreleased] — Tri-state Style Me filters: "No X" and "Only X" for every garment type — 2026-08-01

### Why
Owner: "I'd also like to fix the 'don't include' area — what if I WANT to only have jeans?" The old section was exclusion-only with two hardcoded inversions (Trousers Only, Heels Only); there was no way to say "build every look around jeans" (or skirts, dresses, boots, flats…).

### Added — `src/utils/style-filters.js` (new shared module)
- Nine garment types (Jeans, Trousers, Skirts, Dresses / Heels, Boots, Flats, Sneakers / Knits), each toggleable to `no-<type>` (never) or `only-<type>` (within its structural group — lower half, shoes, tops — everything that ISN'T that type is banned). Multiple "only" toggles in one group are a union: Only Jeans + Only Skirts = lower half must be jeans OR a skirt.
- One matcher per type consumed by BOTH the sampler and the validator (previously duplicated as `matchesExclusion` / `EXCLUSION_CHECKS` with "keep exactly in sync" comments — the drift risk is now structural, not disciplinary). Legacy keys (`trousers-only`, `heels-only`) and old display labels still normalize.
- "Only" toggles rescue matching items past occasion SUBCATEGORY bans (Work Dinner bans Jeans, but "Only Jeans" is a direct instruction — same user-intent-wins principle as the free-text override). Category-level bans and taste keywords still hold, and the validator's occasion check exempts rescued items so they never burn retries.
- `scripts/style-filters.test.mjs` (17 tests, `npm run test:filters`) locks the semantics: union groups, set top-half sparing, sneakers-under-Flats carve-out, legacy keys, No-beats-Only on the same item.

### Changed — Style Me panel (`src/App.jsx`)
- "DON'T INCLUDE" section replaced with "FILTERS": one chip per garment type cycling off → ✕ No (red) → ✓ Only (green) → off, with a one-line hint. Per-type tri-state makes a No/Only contradiction impossible; the old mutual-exclusivity special-casing is gone.
- New chips vs before: Trousers, Flats, and Sneakers get both directions; Jeans, Skirts, Dresses, Boots, and Knits gain an "Only" mode.

### Changed — Prompt + validator plumbing
- Prompt block renamed ACTIVE EXCLUSIONS → ACTIVE FILTERS (dynamic body only — static preamble untouched, cache stays warm) and now teaches both directions; same-group "only"s merge into one line ("Jeans or Skirts ONLY for the lower half…") so the model never reads two onlys as a contradiction.
- `generateValidatedLooks` now receives raw filter keys (not display labels) plus `onlyRescueIds`; `runAllChecks` gained a trailing optional `onlyRescueIds` param (existing positional callers unaffected). Retry messages name the specific violated filter.
- Behavior note: "Only Trousers" (né Trousers Only) now also bans dresses/jumpsuits/sets — an "only" means the lower half really is that type. Previously dresses slipped through.

## [Unreleased] — Shopping/gap analysis rebuild + backup-table lockdown — 2026-08-01

### Why
Owner: shopping and gap analysis "do not work as they stand." Root cause found in `ai_errors` (`shopping_gaps:schema`, empty `{}` tool input): the prompt dumped the full 428-item inventory while the tool response was capped at `max_tokens: 2000`, so the model's forced tool call got truncated mid-input — and a coercion added later masked that as a successful run with zero gaps ("0 GAPS FOUND"). Separately, the `wardrobe_items_backup_20260728` table still had RLS disabled (critical Supabase advisory).

### Changed — Shopping recs (`src/lib/ai/stylist.js`)
- Both modes now send a compact wardrobe summary (`summarizeInventory`: one line per category > subcategory with count, color roll-up, and up to 4 example pieces) instead of the 400+-line full-inventory dump — roughly a 60-line prompt, dramatically cheaper and no longer starves the response budget.
- Gap analysis asks for the 5–8 highest-impact gaps, explicitly weighted toward her four priority occasions (Work, Work Dinner, Dinner, Casual) and the season ahead (a `TODAY:` date line was added to both modes); the model must return at least one gap.
- Model moved from `claude-sonnet-4-6` to `claude-sonnet-5` for both modes (better + currently cheaper at intro pricing); `maxTokens` raised to 3000 (gaps) / 2500 (completions).
- Empty or malformed output now retries once and then throws a friendly error instead of rendering an empty result — `coerceRecsShape` (moved to `src/utils/coerce-shapes.js`, shared by gaps and completions) no longer defaults a missing array to `[]`, so schema validation fails loudly and the retry fires. Test copies replaced with imports of the real implementation; 32/32 green.
- `invokeTool` (`src/lib/ai/toolUse.js`) records `stop_reason` in every `:schema` / `:no_tool_use` error log and reports token-exhaustion ("ran out of tokens before completing") distinctly, so the next truncation is diagnosable from `ai_errors` directly.

### Changed — Shopping UI (`src/components/ShoppingView.jsx`)
- "Complete a Look" picker previously showed only the first 30 items with no way to reach the rest of the closet. Now: search box (name / brand / category / subcategory / color), cap raised to 60 with a "showing X of Y" note, and selected items always stay visible even when the filter would hide them.

### Fixed — Supabase security
- `wardrobe_items_backup_20260728` had RLS disabled (anyone with the anon key could read/write it). Enabled RLS with no policies via migration `enable_rls_wardrobe_items_backup_20260728` — table is now service-role-only; no app code references it. The critical advisory is resolved.

### Verified stale (no code change needed)
- Style fingerprint: `user_settings` now has a `style_fingerprint` row (generated 2026-07-26 from 124 outfits) — the PR #90 mount-time auto-refresh fired in production, it re-generates whenever history grows by 10+ logs, and it is loaded on mount and injected into the styling prompt. The handoff's "never generated" item is resolved.
- Dead code: `OutfitBuilder` is already gone and App.jsx is down to ~1,860 lines (from the ~4,200 the handoff cites); an unused-export scan across `src/` found nothing.

## [Unreleased] — Winter hosiery, smarter filters, simpler Style Me, softer rules — 2026-08-01

### Why
Owner direction: "make the app smarter… more stylish without enforcing hard rules that force errors. My biggest concerns are work, work dinner, dinner, and casual… I don't think 'mood' works and I'll never want to dress sporty anyway." Also: after the taxonomy cleanup, live rows store L3 labels (`Mini`/`Midi`/`Maxi` skirts, `Stiletto`/`Kitten`/`Ankle` shoes) directly in `subcategory`, which several exact-match filters predated — e.g. "No Skirts" silently missed all 25 skirts.

### Added — Winter/transitional hosiery
- Accessories > Hosiery taxonomy branch (L3: Sheer / Semi-Opaque / Opaque / Fishnet) + `isHosieryItem` single source of truth (`src/utils/item-helpers.js`).
- Prompt: hosiery styling guidance in the static preamble; Cool/Cold weather blocks now insist skirts/minis/dresses ARE winter-viable with tights instead of being rejected for bare legs.
- Sampler: hosiery weather gate (out in Hot/Warm, in for Mild/Cool/Cold) + a Cool/Cold boost that exempts tights from repeat-rotation and sorts them to the front of the accessories bucket whenever a skirt or dress survived the filters.
- Validator: hosiery never counts as the look's statement (fishnet pattern) nor against the accessory cap / 6-item max; a legwear layer is a freebie, not clothing coverage.
- Seeded 21 Noosh pairs (3 opacities × 7 colorways, `scripts/seed-hosiery.mjs`, idempotent) with season-smart metadata (`season_weight: winter`, opacity-specific notes, generated product-style images).

### Fixed — Category-aware filter hardening (L3 labels)
- "No Skirts" exclusion is L3-aware in BOTH the validator (`EXCLUSION_CHECKS`) and the sampler (`matchesExclusion`), via `getSubcatL2("Bottoms", subcategory) === "Skirts"` — the two are kept exactly in sync so a sampler-offered skirt never burns validator retries. Same fix for the sampler's hosiery-boost skirt detection.
- `HEEL_SUBS` now covers the L3 heel labels ("Block", "Kitten" alongside "Heels"/"Stiletto"); `isBootItem` covers "Knee-High"/"Over-the-Knee" alongside "Boots"/"Ankle" (+ name regex). "Heels Only" / "No Boots" now behave on rows stored under either L2 or L3.
- Weather checks that tested `subcategory === "Boots"` literally (validator hot/warm block, `filterByWeather`) now use `isBootItem`, so L3-labeled boots no longer leak into hot-weather looks.
- Heel bans in Lounge/Active/Travel Day prefilters and OCCASION_SLOTS banned lists extended with "Kitten"/"Block" (Vacation intentionally untouched — block heels are explicitly welcome there). Verified: "Trousers Only" correctly excludes `Jeans` (not in the allow-list) while allowing Trousers/Satin\/Silk/Ponte; "No Jeans" still catches `subcategory === "Jeans"` + denim name regex.

### Changed — Style Me simplification
- New `STYLE_ME_OCCASIONS` (Work / Work Dinner / Casual / Dinner / Occasion / Lounge) drives the Style Me chip picker; Active, Travel Day, and Vacation disappear from Style Me only. The full `OCCASIONS` list, aliases, `normalizeOccasion`, planner, history, and SaveLookModal are untouched.
- Mood feature removed end-to-end: chip row + `mood` state (App.jsx), `moodPromptFor` wiring (stylist.js), `moodPrompt`/moodBlock (styling-system-prompt.js), and the MOODS array itself (moods.js — `VIBE_VOCABULARY` remains). Legacy saved data stays readable: history still displays a stored `meta.mood`, `lookHash` treats missing mood as `""` so new hashes are stable, and `saveLookFeedback` writes `mood: null`.
- "Sporty" dropped from `VIBE_VOCABULARY` (Zod enum + JSON schema + prompt's canonical vibe line all derive from it, so they auto-update). `normalizeVibe` maps legacy "sporty"/"athletic" → "Effortless" so old saves and stray model output degrade gracefully; test fixture updated accordingly. "sporty" also removed from the inspiration-summary mood descriptors.
- Restrained polish pass on the four priority occasion prompt notes (Work, Work Dinner, Dinner, Casual) — sharper, more current phrasing; no new constraints, no material prompt growth.

### Changed — Softer validator (show a look instead of an error)
- `checkStatementCount` (HC8 one-statement rule) demoted to soft — pattern-stacking is taste, and the metadata-driven detector has false positives. The prompt still teaches it; soft failures never trigger retries or drop looks.
- `checkCategoryBalance` split: two Shoes or two Bottoms in one look stays HARD (physically unwearable); extra accessories / doubled outerwear / a second knit demote to soft.
- Unchanged and still hard: inventory-only IDs, lower/upper-half coverage, exclusions, occasion bans, weather compliance, shoes, coord-set integrity, dress/complete-set styling, must-include items, shoulder coverage.
- Verified `node scripts/style-me-matrix.mjs`: all occasion × weather cells satisfiable, all positive/negative probes pass; `scripts/coerce-looks-shapes.test.mjs` 31/31.

## [Unreleased] — Saved tab restoration + smarter search/filters — 2026-08-01

### Why
"All of my saved outfits have been lost." They weren't — PR #117's "save for later" redesign filtered the Saved "All" list to never-worn looks and hid anything pinned on the planner. With 70 of 76 logs carrying a `date_worn` and 67 planner pins, the tab rendered near-empty and read as data loss. One log row genuinely deleted at some point was restored in-place from its planner copy (garment list, date, occasion, weather all recoverable from the pin).

### Changed — Saved (`src/components/LooksView.jsx`)
- "All" shows every saved look again: unworn first (newest saved on top), then worn (most recent first). Worn/scheduled looks get small "WORN <date>" / "SCHEDULED" header chips instead of being hidden.
- New status chip row — All / Ready to wear / Worn. "Ready to wear" (unworn + unscheduled) is the old save-for-later view, one tap away. The row only renders when it would actually split the list.
- "Log as worn" updates the card in place (badge appears) instead of removing it; scheduling badges rather than hides.
- Occasion + weather chips (canonical Style Me vocabulary) now compute over the full restored list. History sub-tab unchanged (#123 already gave it matching filters).

### Changed — Closet search (`src/App.jsx`)
- Search matcher upgraded: whitespace-split terms with AND semantics ("black silk blouse" works), coverage widened to name, brand, color, color_family, category, subcategory, notes, pattern, material, and tags.

### Data (Supabase, no migration)
- Restored outfit_log `64c4792e…` from its planner pin.
- Category cleanup on live rows so everything matches the taxonomy: `Lightweight Knits` → `Light Knit Tops`, Bottoms L2 `Pants` stragglers → `Trousers`, untagged cardigan → `Cardigans`, Loungewear `Pants`/untagged joggers → `Bottoms`, untagged Sets pieces → `Day Sets`.

## [Unreleased] — Stylist output recovery + season/recency-aware styling — 2026-08-01

### Why
The `ai_errors` table showed 28 hard `stylist_outfit:schema` failures (still firing Aug 1): the model returns `looks` as a JSON-encoded string — often malformed with trailing `]}` garbage or a leaked `<parameter name="vibe">` XML fragment — and the old recovery only handled cleanly-parseable strings, so generations burned every retry and died. Also: whole generations failed over a vibe label; auto-detect died when the model omitted `brand`; error rows stored minified stack traces.

### Changed
- New pure module `src/utils/coerce-shapes.js`: `parseLooseJson` (balanced-value extraction + truncated-stream repair), `extractParameterFragments`, `normalizeVibe` (synonym mapping with safe fallback), and the upgraded `coerceLooksShape` (dependency-injected logging, node-testable). `styling-validator` delegates to it; `invokeToolStream` and `coerceGapsShape` use the loose parser before giving up.
- `AutoDetectSchema` tolerates omitted `brand`/`material`/`pattern`/`confidence`; out-of-range confidence degrades to null.
- `logAiError` flattens Zod issues into readable `path: message` pairs; guards undefined.
- Season/date context ("early August — high summer in NYC") injected beside the weather block; loved-looks labeled newest-first and weighted toward current taste; item feedback decays with a 45-day half-life; finishing-touch guidance asks for the specific inventory piece.
- Test suite imports the real implementation with fixtures for every observed production malformation — 31/31.

## [Unreleased] — Builder stylist chat sees the whole closet — 2026-06-02

### Why
In the manual-build "Ask your stylist" chat, asking about a category she'd already placed (e.g. "Why don't my black bags work?") made the stylist insist she owned no such pieces. Root cause: `buildContext` filtered the reference inventory to only the categories of *empty* slots, so any filled-slot category (Bags, once a bag was picked) was dropped from the closet list entirely — the model only "saw" the one assembled bag. The all-slots-filled fallback (`closetItems.slice(0, 80)`) had the same failure mode, arbitrarily truncating whole categories.

### Changed — Builder chat (`src/features/builder/builderChat.js`)
- `buildContext` now sends the **whole closet**, grouped by category, with a per-category cap (40) so a large wardrobe stays within context without ever dropping a category. Empty-slot categories sort first (the most likely ask), then everything else — so the stylist can recommend swaps/alternatives in any category, including ones already filled.
- Closet heading reworded to make clear the listed pieces are available to *complete or refine* the look, swaps included.

## [Unreleased] — Generator audit: kill conflicts, clean up rationale, faster — 2026-05-05

### Why
Recent generations leaked debug-style text into the user-facing rationale ("LOOK 1 follows the TONAL directive…", "TEXTURE HERO:", "VOLUME BELOW:", "Fresh items: W094, W042…") and the orange "Note:" box surfaced internal salvage commentary ("1 look dropped after retries…"). Two root causes:

1. The static preamble re-stated rules already in the dynamic REQUEST block (HC6 weather, HC7 exclusions, HC8 occasion bans, full CASUAL RIDER, full DIFFERENTIATION list, full pre-return BUILD 3 LOOKS checklist). The model was reading every rule twice and parroting the structure back into prose.
2. The STYLING DIRECTIONS block formatted briefs with `LOOK 1:` / `Color approach:` / `Proportion:` / `Hero strategy:` headers, and the strategy strings themselves started with all-caps labels (`TONAL:`, `VOLUME BELOW:`, `TEXTURE HERO:`). The model literally copied those into rationales.

### Changed — Prompt (`src/prompts/styling-system-prompt.js`)
- Static preamble rewritten and cut roughly in half. Removed: HC6/HC7/HC8 weather/exclusion/occasion repeats (the dynamic body already enforces them), CASUAL RIDER block, DIFFERENTIATION list, and the BUILD 3 LOOKS pre-return checklist (the validator catches all of those). Vibe descriptions condensed to a single line listing the canonical names.
- Hard rules collapsed from HC1–HC9 to HC1–HC7. HC6 is now one line that points at the REQUEST blocks instead of restating them.
- New, much stricter `RATIONALE WRITING STYLE` section with a concrete GOOD/BAD example so the model has a positive target.
- `STYLING DIRECTIONS` block rewritten as flat prose ("For the first look — color: …  | proportion: …  | hero: …"). No `LOOK N:` headers, no per-row `Color approach:` labels.
- New `stripStrategyLabel` helper trims the all-caps label prefix (`TONAL:`, `VOLUME BELOW:`, `TEXTURE HERO:`, etc.) off every strategy string before injection so those tokens never reach the model.
- Top-level `notes` field is explicitly told to stay empty.

### Changed — Validator (`src/utils/styling-validator.js`)
- `normalizeResponse` now scrubs `look.rationale` and deletes the top-level `notes` field on every response. New `scrubRationale` strips leftover `LOOK N:` prefixes, all-caps section labels, leading bullet markers, and W-ID parentheticals (`(W055)`, bare `W093`) — defensive layer in case the model still slips up.
- Salvage path no longer writes a `notes` field on the returned object — drop reasons are logged via `console.warn` only.
- `maxTokens` cut from 4500 → 3500 on both streaming and retry calls. The looks fit comfortably in the smaller budget; this trims a couple of seconds off cold generations.

### Changed — App (`src/App.jsx`)
- Removed `outfitNotes` state, `setOutfitNotes` setter, and the orange "Note:" box that rendered them. Notes were always internal-debug content; the user-facing UI no longer leaks them.
- `LookCard` no longer receives the now-unused `apiKey` prop (the elevate flow that needed it was removed earlier in this branch).

### Changed — Collage (`src/components/EditorialCollage.jsx`)
- Top + Bottom layout rebalanced: the bottom slot got taller (52% h) and slightly narrower, the top got smaller (42% h). Pants and long skirts are mostly portrait, so a tall slot keeps them on visual par with a wide blouse instead of looking stubby — fixes the "blouse is huge, pants tiny" effect from the Teal Tonal Volume look.

### Performance
- Static preamble shrinks roughly 40% (fewer cached tokens, faster prompt-cache hits).
- maxTokens 4500 → 3500 trims output time on every call.
- Net main-bundle: 495.99 kB → 484.71 kB (−11 kB after this audit + the earlier Elevate removal).

## [Unreleased] — Remove "Elevate this Look" — 2026-05-05

### Removed
The Elevate flow on each look card never produced reliably useful suggestions — the model invented brand/price combos that didn't anchor in the closet, and the swap/add UI competed with the simpler Save flow. Pulling the whole feature.

- `generateElevation` (caller in `src/lib/ai/stylist.js`)
- `ElevationSchema`, `ElevationEntrySchema`, `ElevationTool` (`src/lib/ai/schemas.js`)
- `LookCard` elevate state + handler + "✦ Elevate this Look" / "ELEVATED" / suggestion-card UI
- `EditorialCollage` `suggestionSlots` parameter and the `isSuggestion` placeholder branch
- `s.elevate*`, `s.elev*`, `s.elevSlot*`, `s.elevSug*`, and `s.elevatedSection` style entries
- `icons.elevate` SVG path
- `App.jsx` import of `generateElevation`

### Changed
- Renamed shared spinner style `s.spinnerElevate` → `s.spinnerSm` (it was always a generic small spinner; the elevate-specific name was misleading). Updated callers in `LooksView` and `OutfitHistory`.
- `LookCard` now shows a single full-width Save button under the look meta instead of the split Elevate/Save row.

### Notes
- No data migration. The feature touched no persistent state.
- Backend `STYLE_PROFILE` import in `stylist.js` is still used by other helpers, so nothing else to clean.

## [Unreleased] — App.jsx refactor (phase 2: AI helpers) — 2026-04-17

### Changed
Second mechanical extraction pass. Moves every Anthropic-API caller out of `App.jsx` into `src/lib/ai/stylist.js`. No behavior change.

- `generateOutfit` — the 3-look validated generator (~140 lines)
- `generateElevation` — 3-piece elevation suggester (~85 lines)
- `classifyKnitAI` — knit weight/fit vision classifier
- `analyzeColorAI` — undertone + Dark Winter verdict + optional pairings
- `generateStyleProfile` — monthly editorial snapshot
- `generateShoppingRecs` — gap analysis or outfit-completion
- `buildImgSource`, `colorHex` — small utilities pulled along for the ride

App.jsx drops from 4704 to **4225 lines** (−479). Combined with phase 1 that's −1683 from the original 5908 (−28%).

### Not in this PR
- Component extraction (`BulkAddView`, `EditItemView`, `LookCard`, `SettingsView`, `ColorAdvisorView`, `StyleInsightsView`, `ShoppingView`) — these depend on App-level hooks and are safer as a third phase.

## [Released] — App.jsx refactor (phase 1: shared infra) — 2026-04-17

### Changed
Mechanical extraction of shared infrastructure out of the single `App.jsx` file. No behavior change, no new features, no migration.

- `src/ui/styles.js` — the three style objects (`s`, `si`, `ss`, ~430 lines)
- `src/ui/icons.jsx` — icon SVG paths + `Icon` component
- `src/constants/taxonomy.js` — category hierarchy, `getSubcatL2`, `SET_TAGS`, `OCCASIONS`
- `src/constants/styling.js` — `STYLE_PROFILE`, `CASUAL_STYLE_PROFILE`, `STYLING_PRINCIPLES`, `STYLE_PREFS`, `OCCASION_SLOTS`, `STYLING_STRATEGIES`
- `src/constants/color.js` — `COLOR_FAMILIES`, sort orders
- `src/utils/item-helpers.js` — `getSleeveType`, `filterByWeather`, `colorSortIdx`, `defaultSortComparator`, `normalizeItem`, `mergeItems`, `shuffle`
- `src/utils/storage.js` — `loadLocalItems`, `saveLocalItems`, API-key helpers, sets-meta helpers
- `src/utils/images.js` — `compressImage`, `imageToBase64`, legacy `removeBackground`
- `src/lib/supabase.js` — Supabase config + the entire `sb.*` client object (~230 lines)

`App.jsx` drops from ~5908 to ~4704 lines. Build is green; preview boots clean with zero warnings.

### Not in this PR (follow-up)
- AI helper extraction (`generateOutfit`, `generateElevation`, `classifyKnitAI`, `analyzeColorAI`, `generateStyleProfile`, `generateShoppingRecs`)
- Component extraction (`BulkAddView`, `EditItemView`, `LookCard`, `SettingsView`, `ColorAdvisorView`, etc.)
- Old unused `OutfitBuilder` cleanup

## [Released] — F7 Home weekly strip — 2026-04-17

### Added
- **Home is now the default landing view.** New top-nav order: Home · Closet · Style Me · Planner · Saved.
- **7-day strip** (today ±3, today highlighted, scrollable). Each cell shows a 2×2 mini-collage of that day's planned look; tap any cell to jump into the planner.
- **Today's weather** via Open-Meteo (tap to locate) and a quick-stat line showing closet size + neglected count.
- **"✦ Style me for today"** CTA jumps straight into the Style Me flow with the panel expanded.
- **Most-worn micro-widget** — inline strip of the top-5 items with wear counts.
- New module: `src/features/home/HomeView.jsx`. No migration needed.

## [Released] — F6 Wear tracking — 2026-04-17

### Added
- **Wear sub-tab under Saved.** Three sections: top-5 most-worn strip, average cost-per-wear across priced items, and a neglected-items grid (last worn > 60 days, or never worn and ≥60 days old).
- Each neglected card has a "✦ Style this" CTA that jumps into Style Me with the piece pre-seeded into the request field.
- **`wear_count` is now persisted** — bumped on every new outfit save with a date, every "Wear again", and every log-as-worn; decremented on unlog. Uses a fetch-and-patch pair; fire-and-forget so a flaky network never blocks the save.
- **Purchase price** field added to the Edit Item form. When both price and a wear count exist, cost-per-wear surfaces inline on the edit form.
- New modules: `src/features/wear/WearView.jsx`, `src/features/wear/wearApi.js`.

### Notes
- No migration needed — `wear_count`, `price_paid` columns already exist from F1 and earlier setup.

## [Released] — F5 Mood boards — 2026-04-17

### Added
- **Boards sub-tab in Saved.** List of moodboards with a cover preview + a new-board button.
- **Canvas editor:** absolute-positioned layers with drag / resize / rotate via pointer events (no external DnD lib). Each layer is a wardrobe item, an inspo image, or both composed into a single board.
- Items added from the closet via a bottom-sheet picker. Inspo images upload through the existing `wardrobe-images` bucket under a `moodboard-` prefix.
- Layers persist as jsonb in new `moodboards` table; re-opening a board restores every layer's x/y/w/h/rotation/z.
- New modules: `src/features/moodboard/MoodboardView.jsx`, `src/features/moodboard/BoardCanvas.jsx`, `src/features/moodboard/moodboardApi.js`.
- Migration `supabase/migrations/0004_moodboards.sql`.

### Notes
- Touch-tested on iPhone viewport via `touchAction: none`. Handles are 14px tap targets.
- Zero new dependencies.

## [Released] — F4 Silhouette outfit builder — 2026-04-17

### Added
- **Silhouette builder** replaces the old search-grid OutfitBuilder. Minimalist SVG figure with 4+ slots (top/bottom/dress/outer/shoes/bag/accessory). Tap a slot, swipe the horizontal deck, tap to lock a piece in. Live preview composites items on the figure.
- **Save without the figure:** on save, a white-background composite of just the items is rendered to canvas and uploaded as `collage_url`, so the silhouette itself never ships to Supabase.
- **AI "Evaluate look"** button → Claude Haiku returns `{score/10, headline, tips[]}`. Narrower than the existing `generateElevation` — it rates what you've built rather than proposing purchases.
- New modules: `src/features/builder/SilhouetteBuilder.jsx`, `src/features/builder/evaluateLook.js`.

### Changed
- `SavedView` and `LooksView` forward `apiKey` so the builder can call the evaluator.
- The old `OutfitBuilder` function is retained in `App.jsx` for now (unused by the UI) to avoid touching anything beyond the call site in this PR.

## [Released] — F3 Outfit planner calendar — 2026-04-17

### Added
- **Planner tab** in the top nav. Month grid, swipe between months, today highlighted, days with a plan show a 2×2 mini collage of the planned pieces.
- **Tap a day** → sheet modal with two tabs: "From saved looks" (picks any outfit_logs row and pins it) or "Generate new" (jumps to Style Me).
- **Plan a trip** button on the calendar opens a trip sheet: pick start/end + destination, preview a ≤20-item packing list from a greedy set-cover against a seasonal high estimate, then "Pin these days" writes a plan to every day in the range.
- New modules: `src/features/planner/CalendarView.jsx`, `src/features/planner/plannerApi.js`, `src/features/planner/tripPacker.js`.
- Migration `supabase/migrations/0003_planned_outfits.sql` adds the `planned_outfits` table (one row per date).

### Known limitations
- Drag-and-drop between days is not in this PR — use the day modal to re-assign.
- The trip forecast is a naive seasonal estimate (NYC-ish by month). A real per-destination forecast fetch is a follow-up.

## [Released] — F2 AI Stylist upgrade — 2026-04-17

### Added
- **Mood tags** — 5 chips on the Style Me panel (Quiet Luxury / Romantic / Edgy / Sporty / Effortless). Each mood injects a short creative direction into the styling prompt so the same occasion generates visibly different looks.
- **Auto-location weather** — "✦ use my location" link next to the weather chips. Uses `navigator.geolocation` + Open-Meteo (free, keyless) to set today's bucket automatically. Manual override always wins.
- **Thumbs feedback on every look** — heart / ✕ buttons on each generated LookCard write to a new `look_feedback` table. Up-votes promote items in the sampler's cold-boost ranking; items with ≤ −3 aggregate get filtered out of future samples entirely.
- **3-day anti-repeat** — items worn in the last 3 calendar days are dropped from the sample pool (unless doing so would starve the generator, in which case the filter is skipped).
- New modules: `src/lib/weather.js`, `src/features/stylist/moods.js`, `src/features/stylist/feedback.js`.
- Migration `supabase/migrations/0002_look_feedback.sql` adds the feedback table with RLS permissive policy.

### Changed
- `filterByWeather` now bans boots in Warm (70–84°F) too, matching the spec's ~60°F boot cutoff more tightly.
- `buildStylingPrompt` takes a new `moodPrompt` argument rendered right under the OCCASION block.
- `sampleClosetItems` takes `recentlyWornItems` and `feedbackScores` and factors them into both the pre-filter and the cold-item ranking.

### Safety
- Migration is additive-only and re-runnable. The anon key's existing permissive policy is used for `look_feedback` writes; tighten once multi-user lands.

## [Released] — F1 Closet auto-detection — 2026-04-17 — [PR #4](https://github.com/EJMS-case/atelier/pull/4)

### Added
- **AI auto-detect on upload** — every new photo runs through `claude-haiku-4-5` and auto-fills category, subcategory, primary + secondary color (with hex), brand (when a logo is visible), material, pattern, and up to four styling tags. User edits made during detection are never overwritten.
- **Layered background removal** — new `src/lib/bgRemoval.js` pipeline: Remove.bg → `@imgly/background-removal` (free, in-browser WASM, lazy-loaded) → keep-original + `has_bg: true` flag. A small BG badge appears in the upload queue when the original background is still present, flagging items for later cleanup.
- **New wardrobe fields** — migration `supabase/migrations/0001_closet_autodetect.sql` adds `primary_color_hex`, `secondary_color`, `secondary_color_hex`, `material`, `pattern`, `tags[]`, `wear_count`, `thumbnail_url`, `has_bg`, `detected_at`, `detection_confidence`. Indexes on `last_worn` and `created_at` for downstream features.
- **Edit form fields** — all new detection fields editable inline on the Edit Item screen, including a color-swatch preview next to the hex input and a pattern select.
- New module `src/lib/anthropic.js` as the single entry point for Anthropic API calls going forward.
- `src/features/closet/applyDetection.js` — merges AI results into a queued upload only when the user hasn't manually set that field.

### Changed
- `BulkAddView` now runs BG strip + AI detect in parallel on every upload; the status overlay shows a single spinner until both finish.

### Safety
- Migration is additive-only (`add column if not exists`) and never rewrites existing rows. The PGRST204 self-heal in `sb.upsert` keeps old clients working before the migration runs.
- No AI calls run against the existing ~400 items in the closet — detection is opt-in for new uploads only.
