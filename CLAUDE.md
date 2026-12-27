# Atelier — working notes for Claude

Private wardrobe app: a React + Vite single-page app that stores clothing in
Supabase and calls the Anthropic API directly from the browser to generate
styled outfits. Deployed on Vercel from `main`.

## Getting oriented

Read these in order when you pick up unfamiliar work:

| File | What it holds |
|---|---|
| `OPEN_ITEMS.md` | **Start here.** Only what is still open: what waits on her, the work queue in priority order, phone watch-items, known limits. Close an item by deleting it there. |
| `HANDOFF.md` | Current state, open watch-items, and what the last few sessions shipped. The newest entry is at the top. |
| `CHANGELOG.md` | One entry per merged PR, newest first. Use it to find when a behaviour changed. |
| `PLAN.md` | Historical (2026-07) parity plan. Superseded; useful only for background. |
| `ATELIER_STATE.md` | Self-contained description of the app and every feature as of 2026-11-22 (#308), written to be shared outside the repo (e.g. with Claude chat). Refresh it when a feature lands or moves. |

Both `HANDOFF.md` and `CHANGELOG.md` are large. Search them rather than reading
them whole.

## Commands

```bash
npm install        # dependencies (the session-start hook does this for you on the web)
npm run dev        # local dev server
npm run build      # production build + service-worker cache stamp
npm test           # full suite (61 suites, no network)
npm run test:taxonomy   # any single suite; see package.json for the list
npm run smoke      # build, then a blank-screen check AND the signed-in render walk
npm run test:render     # just the render walk (63 steps, headless, mocked REST)
npm run doctor     # check the LIVE data against the app's own invariants
```

**Run `npm run build` and `npm run smoke` before every push, not just `npm test`.**
The unit suites test pure functions; they cannot see a bad identifier or a
component that throws on render. A duplicate declaration once passed all 451
assertions and failed only at esbuild, and a stale prop reference passes both —
only `test:render` catches that one.

A prop reference that goes stale WITHOUT throwing — the call site renamed, the
component not — passes even the render walk unless the walk opens that screen.
`npm run test:props` (in `npm test`) is the check for that class: it pairs every
JSX call site against the component's declared props, both directions. Run it
after any rename, and add a walk step whenever a new screen or modal lands.

The other half of a rename — the declaration changes, a READ of the old name
survives in the body — passes `test:props` and the build, and throws only when
that code runs (`TripModal` read `wardrobe` for fifteen days after #217 renamed
it, 2026-09-22). `npm run test:undeclared` (in `npm test`) is the check: every
identifier read under `src/` must be bound in scope or a known global.

A hook below an early return ("still loading — stay quiet") passes all of
the above and the walk too, then throws React #310 on the render after the
data lands. `LookBackCard` crashed Home that way 35 times (2026-10-04 →
10-20). `npm run test:hooks` (in `npm test`) fails it. When she reports
"Something hiccuped", read `ai_errors` `render:%` first: it holds the build id
and the stack.

There is no linter or formatter configured — match the style of the file you
are editing.

Tests are plain `node:test` files in `scripts/*.test.mjs`, one per feature area.
They run offline. `npm run test:matrix-live` is the exception: it calls the real
Anthropic API and needs a key, so it is not part of `npm test`.

## Layout

```
src/
  App.jsx            # shell: routing, top nav, shared state
  lib/               # supabase REST client, anthropic wrapper, weather, geocode
    ai/              # stylist, tool-use plumbing, Zod schemas, error logging
  features/          # one directory per feature: closet, stylist, planner,
                     # builder, wear, inspiration, discovery, profile, recap,
                     # home, vision, images
  components/        # shared UI
  constants/         # taxonomy, model IDs, palette, styling rules
  utils/             # samplers, validators, image helpers
supabase/migrations/ # numbered SQL, applied by hand to the live project
scripts/             # tests + one-off maintenance scripts
```

Conventions worth knowing:

- **Anthropic model IDs live only in `src/constants/models.js`.** Call sites
  import a tier (`MODEL_TOP`, `MODEL_STRONG`, `MODEL_STANDARD`, `MODEL_FAST`);
  changing a tier there moves every call site at once. Don't hardcode a model
  ID anywhere else (`test:models` fails one). **What a model accepts lives
  there too** (`MODEL_RULES`), and `prepareRequest` in `lib/ai/toolUse.js`
  applies it to every body `anthropicFetch` sends: the 5.5 generation thinks
  by default (effort is the lever; `DEFAULT_EFFORT` is `low`, a site that
  needs more says so), rejects the sampling params, disabled thinking and
  forced `tool_choice` (the tool is steered from the prompt instead), and
  thinking rides `max_tokens` (`THINKING_HEADROOM`). A site never carries a
  per-model branch of its own.
- **Two words for a set of clothes, and only two.** `wardrobe` = everything she
  owns that can be styled (Misc excluded) — use it to RESOLVE something already
  committed (a saved look's ids, a suitcase, a set's members). `available` =
  what she may pick from right now (active closet, or during a trip the
  destination closet plus what she's carrying) — use it to OFFER a choice. A
  `<x>Pool` is an `available` widened for one surface. The full rule, and the
  two documented exceptions, are in the header of
  `src/features/closet/useVisibleWardrobe.js`. Read it before naming a variable
  that holds garments; `src/features/closet/poolInvariants.js` turns the rule
  into a check that runs in tests and against live data (`npm run doctor`).
  **A trip day's `available` comes from `features/planner/tripPools.js`**
  (owner, 2026-09-22): a build (`pack`) may pick from destination ∪ home, an
  edit (`edit`) from destination ∪ suitcase ∪ the look, and a Travel Day on
  the first or last day from home (the ends of a trip default to Travel Day). Every surface that builds or edits a trip
  day calls `poolForTripDay`; don't compose a trip pool by hand.
- **The stylist line is the one text field a piece has** (owner, 2026-09-18).
  Edit and Bulk Add write `stylist_line`, capped at `CURATED_NOTES_MAX`;
  nothing writes `notes` any more (the column is an archive). Prompts read
  the line (`promptNotes`); classifiers read the line plus a short note it
  does not carry, through `notesBeyondLine()` — the same helper the Edit
  screen uses to quote that note to her. Don't read `item.notes` in the AI
  path any other way: what the app reads must be what she can see.
- **Her stylist line lists ROOMS, and a room she names is a room she wears
  the piece to** (owner, 2026-09-24). `ROOM_WORDS` in `closet-sampler.js` is
  the one vocabulary: `noteNamesOccasion` reads "work" as Work,
  `noteVetoesOccasion` reads "not for work" / "non-work" as never Work. A
  room's keyword ban (`banned.keywords` ∪ `removeKeywords`) runs once, as
  whole words, and yields to a literal name, to a line that names the room,
  and to hosiery. "semiformal" is not "formal" and "work or evening" is a
  Work piece — reading her lines as substrings hid 23 work pieces from Work.
  **Which pieces a request names is answered by `utils/free-text-match.js`**
  — the sampler forces what it returns and the Style Me panel shows her the
  same answer; don't write a second matcher.
- **Structured AI output goes through tool-use + Zod**, not JSON parsing — see
  `src/lib/ai/schemas.js` and `src/lib/ai/toolUse.js`. A bracket-regex parse
  of a prose reply is how the look-back judge broke on her phone (the reply
  carried its own "[❤ hearted]" flags, 2026-10-01); `invokeTool` is the path.
  The last two holdouts (Evaluate's `evalParse.js`, the Visual AI read) went
  across in the 2026-10-05 audit; `invokeTool` takes an optional `system` so
  a surface that shares a cached block (Evaluate shares the chat's) keeps it.
- **Every surface that gives her an OPINION on a look composes in
  `src/features/stylist/standard.js`** — the persona, THE STANDARD, the
  opinion rules, the occasion + weather briefs, and `readLook()` (the app's
  computed read of the canvas). Don't write a new advisory prompt with a
  pasted persona and no rubric: that is exactly how the builder chat ended up
  agreeing with everything (2026-09-10). Add the new file to the source
  contract in `scripts/stylist-standard.test.mjs`. **The surface that BUILDS
  a look reads the same rubric** (owner, 2026-10-20: "the evaluator doesn't
  speak the same language as the builder"): Style Me's preamble carries
  `STANDARD_LINES` (`standardLines.js`), a number on a look means
  `SCORE_SCALE`, and Evaluate and the chat read the look's own history
  through `originBlock()`. Never give the generator a method of its own.
- **Background removal is `stripBackground()` and runs on her device**
  (2026-12-26, after Remove.bg closed). A photo already cut out is kept, then
  `utils/flat-backdrop.js` cuts a plain store backdrop, then the @imgly model.
  The cutter must decline when unsure: a wrong cut replaces the only copy of
  her photo. Loosen a threshold there only after measuring it on her cutouts
  placed on plain backdrops. A failure logs to `ai_errors` as `bg_removal`.
- **The closet list has one writer, and a failed read is never "empty"**
  (2026-12-26 audit). Change the list with `commitItems(fn)` and save a piece
  with `saveRow(id)` (`features/closet/useClosetItems.js`); never rebuild it
  from a captured `items` after an `await`. An `sb` read that a save builds on
  throws on failure; a `user_settings` list a screen saves whole goes through
  `useSettingCopy` (`lib/settingCopy.js`) with a function of the current value.
- **Never stockings under a maxi skirt, maxi dress or gown** (owner,
  2026-12-27: "This is a hard rule!"). `isMaxiHem` / `withoutMaxiStockings` in
  `item-helpers.js` are the one reader and the one fix; every builder of a look
  runs it. The cut-out skirt is her exception to add by hand: the app never
  adds stockings there, and never criticises hers.
- **Style Me's looks get a second look before she sees them**
  (`utils/second-look.js`, 2026-12-27): scored on `SCORE_SCALE`, fixed once
  when under 8. It must keep the generation's model, tool, effort and leading
  blocks, or the whole closet is re-sent. It may improve a look, never cost
  her one: anything unsound ships the original.
- **Navigation is fixed (owner, 2026-09-17): ATELIER = Home; the closet
  chip's NAME opens the closet grid and the ▼ beside it opens the switcher;
  every top-level Back lands on Home.** The nav is Style Me · Planner ·
  Saved · ⚙; Inspo is Saved's third tab (All · History · Inspo — Favorites
  is the ♥ chip on All since 2026-10-01: a favorite is a saved look with a
  heart, and a Style Me ♥ saves + hearts; a worn Planner day's ♥ does the
  same through `features/planner/wornHeart.js`, 2026-10-25). Settings holds plumbing only
  (account, keys, photo tools, sync). Anything else she uses — Style Profile,
  Style Intelligence, Color Advisor, Visual AI, Brand Atlas, Shopping — is a
  row on Home. Don't add a pointer card to Settings again.
- **Shopping lives in `src/features/shopping/`, and HER LIST is the centre
  of it** (owner, 2026-09-17: "an area I write and check off etc myself").
  `shoppingList.js` is the list she writes (since 2026-11-22 her wish list:
  photo, brand, price, ★, Safari bookmarklet, a share link for Mike via
  migration 0040, ✦ Atelier's read). **Only the shopping surfaces read an
  unbought wish** — `personalGrounding({ wishes: true })` in the ideas run,
  Complete-a-Look, the wish read and Brand Atlas; the default is `false`, so
  Style Me, trips, the chat and Evaluate are dressed from what she owns and
  never suggest a wish (owner, 2026-11-22). A closet add that answers an entry checks
  it off with the piece named (`answerList`, called from `App.addItems`),
  and the two idea sources — the numbers panel and Atelier's ideas — ADD to
  it, never replace it. `shoppingListStore.js` is the load/save half Home
  reads at mount (boot chunk); the matcher stays out of boot. A buy
  decision reads the WARDROBE (both closets), prices come from her own
  `price_paid` bands and brands from her tier (`spend.js`), and every model
  pick is verified against the closet, her verdicts, and a womenswear-only
  line before she sees it (`verifyGaps.js`). A shopping instruction in a
  prompt with no check behind it is how "don't suggest duplicates" shipped
  a blue tote she owned (2026-09-17). Her brand finds and verdicts are
  `user_settings` keys read by the ideas run, Complete-a-Look, and Brand
  Atlas. Price bands come from her most recent 50 priced pieces (her range
  rises with her career), all-time where thin, one extraordinary stretch
  per run. **Every number the app shows her about her closet counts the
  pieces she styles** — `coverageEligible` in `utils/wardrobe-coverage.js`
  (gym, lounge, swim and metal-coloured jewellery out) — and says the count
  it rests on; "zero charcoal" to a woman with three charcoal sweatpants is
  how "What the numbers say" read as wrong (2026-09-17).
- **A look is built in three places, and a preference reaches all three:**
  Style Me's sampler (`closet-sampler.js`, also a calendar day), the trip
  packer (`tripPacker.scoreForOccasion`), and the trip's AI looks
  (`tripAdvisor.eligibleForTripDay`, which gates both a single day's look and
  the whole-trip pass in `features/planner/tripStylist.js`). The packer is
  the instant draft and the fallback; Atelier's one-call trip pass (a colour
  story, a capsule, every look to THE STANDARD) replaces it on every day she
  hasn't touched (owner, 2026-11-02: "really ugly outfits"). `readsAsOffice` (`item-helpers`) is
  the pattern: one reader, applied in each (owner, 2026-11-01: "Are you
  thinking big picture?" after #278 reached only the sampler). A pin or a
  named piece wins in every one of them.
- **Every count she reads comes from `countCloset()`** (`constants/taxonomy.js`,
  owner 2026-10-20: "the count of garments in my closet is inconsistent
  throughout the app"), and uses its four words only: *pieces* (everything),
  *garments* (`isGarment`: clothing, lounge/gym/swim included), *finishing*
  (shoes, bags, belts, accessories), *everyday* (garments minus
  `COMFORT_CATEGORIES` — the wear record's set, labelled "lounge, gym and swim
  aside"). The list is `available` (the closet she is in) unless the label
  says "both closets". Don't type a category list to count with.
- **A colour is read by `effectiveColorFamily()`, and a pairing side by the
  `SHADE` vocabulary in `fashion-combos.js`** (owner, 2026-10-20: "I'm
  inputting the name of the color per the brand. Cacao, espresso"). A brand
  shade that resolves to no family is a gap in `resolveFamily`'s keyword
  lists — add the word there, once. `matchesComboSide` (Home),
  `pairingInRequest` (Style Me) and `matchesPairSideText` (the chat and
  Evaluate) are the three askers; don't write a fourth regex per pairing.
- **A small picture of a piece names the PIECE, never the photo** (owner,
  2026-10-04: "the planner runs extremely slow to load"). Every tile under
  ~100px — a calendar cell, a packing row, a picker card, a Home strip — is
  `<Thumb item={it}>` (a cover tile) or `<TrimmedImage item={it}>` (a tile
  that trims its piece); both read the 256px thumb the bucket holds through
  the one registry in `components/Thumb.jsx` and fall back to the photo only
  while a thumb does not exist yet. `<TrimmedImage src={…}>` with the full
  photo is for a composite that fills the screen (the builder canvas, Style
  Me's result, the day sheet); a LIST of look cards passes `thumbs` to
  `EditorialCollage` (2026-10-20). A device with an empty registry is seeded
  from the bucket once (`primeThumbs`, called by AuthGate before App mounts). A raw `<img src={it.image}>` on a tile is the regression:
  the month grid was downloading ~160 full photos and alpha-scanning each on
  the main thread to paint 20px squares.
- **The collage never drops a piece.** `components/collageLayout.js` is the
  pure engine behind every look card; recipes place the first of each role
  and `placeOverflow` places the rest. There is no per-role cap: three
  one-exception fixes (second layer, loungewear halves, a bikini) each left
  the next case to be found on her phone as "some pieces are missing".
  `test:collage` holds the contract — every id in, one slot out.
- **A list of look cards is paged** (`components/ShowMore.jsx`, twelve at a
  time) and searched at the LIST, through `lookMatchesSearch` in
  `lib/lookFilters.js`, before paging — a card never filters itself.
- **A planner square draws the day's look as she built it** (owner,
  2026-10-04): `<EditorialCollage tile layoutOverride={layoutFor(plan)}>` —
  her saved arrangement, every piece from its thumb, the portrait recipe when
  a row has none. `compact` (the grid of tiles) is for the trip screen's day
  cards only. **The planner loads what the grid shows and keeps it**
  (`planStore` in `CalendarView.jsx`): a visit fetches the month's 42-cell
  grid (the month plus its spill-over days), then warms the month before it
  once that has landed (`warmPriorMonth` — owner, 2026-10-04: "the month
  prior so I can toggle in the early weeks of the month"); a month further
  off is not fetched until she opens it, and ‹ › in the day view fetch the
  next month on the way (`stepBeyond`) rather than dead-ending ("I don't
  need the whole history to load until I select that month"). A filter is
  the one thing that loads the whole history; the walk reads the REST log
  to hold that a visit reads ranges only. Which days match an
  occasion / weather pick is one reader, `planFilters.js`. **A look owns its
  occasions; the day's are derived** (owner, 2026-11-12: "working all day and
  traveling all night they both read as the outfit I made most recently"):
  `occasionsOfLook` / `dayOccasions` in `outfits.js`. Never pass a day a list
  of occasions — put the tags on the look.
- **A piece's formality is read through `formalityOf()`** (`utils/item-helpers.js`) — what she filed, else what her stylist line's rooms say (`formalityFromLine`, 2026-12-08: "Can the app read what's in style notes for now??"); a screen that FILES the column reads `formalityFiled()` so a derived value never pre-fills a select:
  null, undefined and "" are *unknown*, never f0. `Number(null)` is `0`, and
  a bare `Number(it.formality) <= 2` read every unfiled piece as loungewear —
  227 of her 294 garments — and hid them from every resting surface for
  weeks ("it is mostly shorts", 2026-10-04). Any gate that reads the column
  reads it through this — `test:recap-data` fails a raw read by file. The
  Edit screen files it on `FORMALITY_SCALE` (1 active … 8 black tie, the
  packer's bands in words); 376 pieces were flagged "no formality" with no
  field to set it until the 2026-10-05 audit. Add Items carries the same
  select, pre-filled by the photo read as a proposal she confirms, and the
  closet's Select mode files one value across a selection (*Select unfiled*
  → Formality → File, one `sb.patchItems`), 2026-10-07. A value someone
  PROPOSES for the column goes through `onFormalityScale()` (an integer on
  the scale or null). **A room her line names outranks the number**
  (owner, 2026-10-10: "good for work and elevated casual"): every reader that
  compares formality to a room asks `lineWearsTo(item, room)` first — the
  Casual ordering, LOOK FACTS' band notes, the packer's distance. She files
  the dressier step and names every room in the line; a bulk edit of any column is a `patch` on
  `sb.patchItems` and a control on the select bar, never a loop of upserts.
  **A knit's weight is read by
  `readKnitWeight()` everywhere, prompts included** — the inventory tag used
  to read the raw column while the gates read her words.
- **A wear-it-this-week nudge dresses for `resurfaceBucket()`** — the colder
  of today's forecast and the month (Back in Rotation, the recap's swaps and
  challenge). Style Me reads the live forecast alone: a request is one day.
  **A "try instead" swap keeps the job and the colour** (`swapShelf` /
  `swapTier` in `recapData.js`): trousers never become jeans, a navy blazer
  never a red one, a navy blazer may become a navy cardigan. **Most worn
  ranks garments only, in her order** (`wornGroupOf`): shirts, blazers,
  pants, skirts, dresses; the wear record's rooms are Work (Work Dinner
  folded in), Casual, Dinner. **A worn look drawn small is `LookTile`**
  (her layout, thumbs, one pair of shoes) and opens the whole canvas.
- **The evaluator's score is a stylist's, on two clocks** — current, judged
  against the researched trend brief, and timeless — and the app's LOOK FACTS
  are notes that never move the number by themselves (owner, 2026-10-04:
  "the ranking I get may be based on hard rules"). Her two fixed points are
  the only preferences that are verdicts. THE STANDARD itself (`standard.js`)
  is written as taste — a preface that no single line decides a look, and
  line 9 is the two clocks — and every opinion surface composes from it. It
  runs as `RUN_KEYS.builderEvaluate` at `medium` effort, the chat too (owner,
  2026-10-04: "I do want the reads to be deliberate" — both ran `low` for a
  few hours and went back on her call; the background run hides the wait); a
  surface that shows its card binds to the run first (`canvasKey`), so a
  card never appears over a different look.
- **Her worn record is the calendar plus the logs, read through
  `lookHistory` / `wornLooks` (`features/wear/wearApi.js`)** — every planner
  look with its OWN tags, a pin and its log for the same day counted once.
  `outfit_logs` alone stopped being the record in August (10 looks from
  August to December against ~70 calendar days); reading it alone froze the
  fingerprint's auto-refresh, emptied Style Me's 3-day anti-repeat and its
  occasion memory, and aged Style Insights (2026-12-08 sweep). `outfit_logs`
  is still the table of SAVED looks (hearts, the builder, Saved) — read it
  directly only for that.
  **A piece's wear count and last-worn date are the record's** (`applyWearStats`):
  the stored `wear_count` / `last_worn` columns are an archive nothing writes
  (2026-12-08; 252 of 303 had drifted). **A day's looks are `outfits`, the one
  copy** — read them through `outfitsOf`; the top-level `items` mirror is no
  longer written and is read only for the 24 pre-`outfits` rows.
- **Style Me's inventory is cached; anything per-tap rides the request**
  (2026-12-08). `sampleClosetItems({ stable: true })` returns the room's whole
  pool in a fixed order, and it is sent with the contact sheets before a second
  cache breakpoint. Rotation is three W-ID lines in the request (`restIds`,
  `recentRepeatIds`, `leadIds`). Never add a per-tap tag, a shuffle or a
  per-tap removal to the inventory: one changed byte re-sends ~20k tokens on
  every tap (`rotation.test` holds byte-identity).
- **Every signal Atelier learns from has a line on Style Profile's learning
  card** (`features/profile/learningHealth.js`, 2026-12-08): its numbers, and
  a ◦ when it has gone quiet. A new signal in `personalGrounding()` gets a row
  there and a case in `learning-health.test` — a signal nothing displays is
  how the August freeze went unseen for four months.
- **A long AI call runs in `src/lib/backgroundRun.js`, never in a screen's
  state.** `startRun(key, task)` once, `useRun(key)` anywhere; the last
  result persists per device. A run she can navigate away from and lose is
  the bug she reported as "didn't run in the background".
- **Her word is "preferences", never "rules."** *"I do not want hard rules in
  this app … only preferences."* Nothing she reads — a rationale, a tip, a
  chat reply, a Style Profile label — may call anything a rule or a
  violation. The validator's structural checks stay (they are what makes a
  look a look); taste-level checks are soft and phrased as what she keeps out
  of a room. **A blazer is always worn open** — never suggest buttoning or
  belting one closed. **Her office is business professional in every
  weather**: a long sleeve stands alone; short sleeves or a tank take a knit
  or blazer over them, the lightest she owns when it's hot. A weather branch
  must never delete an occasion preference — heat changes *which* layer,
  never *whether* (that exact bug survived a year, 2026-09-10). **The
  advisory surfaces never cite the standard to her** — no "line 4", no "the
  standard says", no "rule" or "violation" (2026-09-17: the prompts asked
  the model to name the line it applied, and it did). The standard is the
  stylist's eye; her only two fixed points are office dress and the open
  blazer; everything else is spoken as taste. `advisoryPhrasing()` in
  `standard.js` strips the validator's retry-loop voice before the chat or
  evaluator reads a finding.
- **A soft validator check on its own changes nothing at generation time.**
  Soft failures only reach the model inside a retry prompt, and retries only
  happen for hard failures. To hold a preference without a rule, pair the
  soft check with a **completion** step that fixes the look before it ships
  (`completeOfficeCoverage`, `salvageByAddingShoes`,
  `salvageByAddingIncludes`) — and run it on streamed looks too, since a
  streamed look survives to the screen. **When a completion has to CHOOSE a
  piece, it chooses what reads now** (owner, 2026-11-22: "pulling from live
  trends and styles than hard rules"): `trendWordsFor` / `trendPieceScore` in
  `utils/hemShoes.js` read the researched trend brief's lines for the piece's
  vocabulary, and a fixed order is only the fallback when the brief is
  silent. The bootie swap and the office layer both do this.
- **Everything the app knows about her comes from
  `src/features/stylist/learning.js`** — standing preferences (Style Profile
  → How I Wear Things), lessons distilled from her chats, fingerprint, loved
  and disliked looks, her edits, what she returns to, what she's drawn to
  (her saved inspiration), her shopping list (finds + want-it verdicts), and
  what her closet is missing (the last gap analysis). **Every AI surface
  reads it** — chat, Evaluate, trips, Style Me (its slice), shopping, Brand
  Atlas, the monthly profile, the recap. New AI surfaces call
  `personalGrounding()` and get all of it; don't hand-copy a fingerprint
  block. `learning.js` imports feature modules, never the reverse: a screen
  that saves a signal calls `invalidateLearning()` itself. A module that
  rides Home's chunk imports `standard.js` on call, never at the top. Every
  word she reads is written to her: "you", never "she".
  **Every save teaches**: a builder save over a saved look, an applied
  evaluator swap, and a chat turn all record lessons — a new surface that
  lets her change a look should too. What reads current comes from the
  researched trend brief (`features/stylist/trendBrief.js`), never from a
  trend list typed into a prompt.
- **Supabase data access is a hand-rolled REST client** (`src/lib/supabase.js`).
  Every table and storage operation hangs off the `sb` object. The only
  Supabase SDK dependency is `@supabase/auth-js` (the `GoTrueClient`), used
  **only** in `lib/auth.js` for the token lifecycle. Don't add
  `@supabase/supabase-js` back: `createClient()` drags the PostgREST, Realtime,
  Storage and Functions clients (~110 kB) into the boot chunk for nothing.
- **Migrations are numbered and applied manually** to the live Supabase project.
  Adding a file under `supabase/migrations/` does not apply it; say so in the PR
  when a change needs one run.
- New feature work should land in `src/features/<area>/` with its own
  `scripts/<area>.test.mjs`, rather than growing `App.jsx`.

## How to think about every change (owner, 2026-09-10)

Her standing instruction, in her words, for every Atelier session and for
every way she and Atelier interact:

> *"Consider any downstream implications in the code — specifically as it
> relates to efficiency, effectiveness, speed, and overall education of
> Atelier, on every turn. Remember this and save it. Make it commonplace for
> any and all changes moving forward."*
>
> *"Atelier should learn from all discussions within the app, all saves, all
> outfits, all items in my closet, and all conversations, but hard rules
> should not be set — as often as possible, avoid hard rules because that is
> where the app sucks. Be smart about the 'rules' put in place. That is when
> Atelier breaks."*
>
> *"I need you to be an exceptional stylist AI, not only in the app but in
> everything the app does, how you code it, how it thinks, what it gives me,
> how you dispose of bad code … I want to be challenged in my style. I want
> thoughtful advice. I want you to be more innovative and smart about how
> Atelier is written."*
>
> *"If the AI notes are missing, take it upon yourself during a full audit or
> sweep to summarize my existing notes and move them to the AI notes in the
> way Claude can best understand them. You have all the information and
> details — make sure they all work for you. Do not guess or make things up,
> use what I have already given you. If knit weight is unclear, check my
> notes. Be SMART. Think BIG PICTURE."*

What that means in practice — run this list on every change, not just the
ones that feel big:

1. **Downstream, four ways, every turn.** Before the diff is done, answer for
   it: *Efficiency* — tokens (is the cached preamble still byte-stable? does a
   new block ride the uncached body?), bundle (does a static import undo the
   code split?), round-trips. *Effectiveness* — does the preference actually
   reach generation (a soft check alone changes nothing; pair it with a
   completion step), and does it reach EVERY surface that builds or judges a
   look (Style Me, builder chat, Evaluate, trip days, the packer)? *Speed* —
   latency she feels on the phone: thinking effort, model tier, an extra call
   per tap. *Education* — does Atelier learn something from this, and does
   that learning flow through `learning.js` so every surface gets it? Write
   the answers into the CHANGELOG entry.
2. **Preferences, not rules — and be smart about the ones that must exist.**
   The structural checks (a look has a lower half and shoes) stay hard. A
   taste-level check is soft, phrased as what she keeps out of a room, and
   held by completion, never refusal. Before adding any gate ask: what does
   this do to a Hot Work pool, to a small trip pool, to a look she built by
   hand? A rule that can empty a pool or wall her with errors is a bug.
3. **Learn from everything.** Chats (`stylist_chats` + `chat_lessons`),
   saves, wears, loved/disliked, edits, her closet notes — all of it flows
   through `personalGrounding()`. A new signal is added there, once, and
   every surface inherits it. A surface with a hand-copied fingerprint is a
   regression.
4. **An exceptional stylist, in the code too.** The persona challenges her
   (`OPINION_RULES`); the code should be held to the same bar: name the
   trade-off, pick, delete what is dead, and never leave a stale comment or
   a second copy of a predicate behind. "Right the first time" means
   sweeping the family, not the screenshot.
5. **Her data is the ground truth; derive, never invent.** When a field the
   stylist depends on is empty, read what she already gave — name, material,
   notes, stylist line — with ONE reader that every site uses (pattern:
   `readKnitWeight`, `getSleeveType`, `classifierNotes`). Surface the
   evidence to her (the Edit screen quotes the phrase it read). Write a
   derived value back to a row only when her words state it outright, and
   list every row + evidence in the PR. Never fill a field from a guess, a
   default, or a fibre that merely suggests it.
6. **Audits are sweeps, not reports.** A readiness flag she cannot act on
   (the audit said "add a knit weight" and the Edit screen had no field for
   it) is a bug in the app, not a data problem. Fix the field, the reader,
   and the flag together.
7. **A field the app designed to be read gets filled, not bypassed.** The
   stylist line is "what the AI reads"; it sat empty on two thirds of the
   closet because the notes fallback happened to work, and the first pass
   at her instruction stopped at "nothing to backfill" for that reason.
   Owner: *"why would you not update the stylist line anyway? Isn't that
   what the code reads? … That should be common sense at this point."* When
   a fallback is doing a designed field's job, that is the gap — fill the
   field from what she already gave (her fields, her notes verbatim, the
   photo) and make the fallback the exception. Ask this of every
   `x || fallback` in the AI path.

## Before every merge — the gate (owner, 2026-12-08)

> *"I'm really disappointed … that you're still not thinking, or looking, big
> picture every time we make edits to this app. How do we make sure this isn't
> the case moving forward?"*

Said the same day four PRs each fixed one surface and a fifth quietly
weakened an earlier one (the Style Me cache made "don't re-suggest what you
wore in the last 3 days" a request instead of a guarantee, hours after it was
fixed). The list above is the thinking; this is the procedure, and a test
holds the paper trail. Every PR that touches `src/`:

1. **Readers checked.** For every function, field, column or data shape the
   diff changes, `grep` every reader in `src/` and name them in the CHANGELOG
   entry under `### Readers checked`, with what each now does. "No other
   readers" is an answer; a blank is not. `test:changelog-gate` fails the
   newest entry without the section.
2. **Nothing undone.** Read the CHANGELOG entries and the OPEN_ITEMS
   watch-items of the last 30 days for the same area (sampler, prompts,
   validator, wear record, planner shapes, counts) and say in the entry which
   earlier fix this one leaves intact — or which it changes, and why she
   agreed. A guarantee may not quietly become a preference.
3. **Live rows.** Any change that reads, counts or reshapes her data runs at
   least one query against the live project first, and the entry carries the
   number.
4. **An unanchored review.** A change to how a look is generated or judged
   (sampler, prompts, validator, completions, the wear record, plan shapes)
   gets a second review by a fresh agent given the diff and the code, not
   your conclusions, before merge. Fix what it confirms; list what you
   decline and why.
5. **Her looks, not just the suite.** The suites prove the plumbing; they
   cannot say whether a look is good. After a generation-path change, say in
   the entry how quality will be seen (the learning card's lines, a timing
   field) and add a watch-item telling her what to look for.

## Working with the owner

Her standing instructions, in her words. These are decisions already made —
follow them rather than re-asking.

- **Merge without waiting.** *"Merge now. Moving forward do not wait for me."*
  Branch → PR → squash-merge to `main` once `npm test`, `npm run build` and
  `npm run smoke` are green. Don't park a verified change waiting for approval.
- **Right the first time.** *"I want things to be right the first time."* A fix
  that only addresses the screen she screenshotted is not a fix. Find the bug's
  family and sweep every site — `grep` for the call, fix all of them, and add
  the check that would have caught the whole class.
- **Think bigger picture.** *"think bigger picture and plan ahead for things
  like this when making all changes moving forward, please."* Said after the
  same pool bug reached her a **fourth** time, each previous fix having stopped
  at the reported surface.
- **Check before calling her data wrong.** *"Moving forward be smarter about
  errors like that."* The doctor's first run against live data was wrong three
  times out of three: one "anomaly" was already folded by `normalizeItem`'s
  alias map, one compared against a distinction nothing in the code makes, and
  one was her deliberate filing. **Read the normalizer and the alias maps before
  reporting a data problem.**
- **One vocabulary, every time.** *"the correct language for a set of clothes
  and everything else, every single time."* See the `wardrobe` / `available`
  rule above; hold the same standard for any new concept.
- **Verify against the live rows before believing any bug report — hers, mine,
  or a test's.** One SQL query has settled every dispute this project has had,
  in both directions: it proved her suitcase report right, and it proved my
  cross-closet "fix" wrong. When she pushes back on a change, she has been
  right every time.
- **Her data is hers.** She reports bugs from her phone, mid-use, with
  screenshots, and she builds looks on the phone. Deleting rows, dropping
  tables, clearing a trip pin that names a deleted garment — surface it and let
  her decide. Never action it unilaterally.

## Keys and data

**The anon-key hole is closed.** As of migrations 0026–0031 (all applied live,
2026-08-28/29) every application table is `FOR ALL TO authenticated` pinned to
the owner's user id, and the photo bucket accepts writes only from
`authenticated`. Verified by querying as each role: `anon` returns **0 rows**
from every table; the owner returns the full 515-item wardrobe. Do not
reintroduce a `USING (true)` policy.

- The **Supabase anon key is still committed** in `lib/supabaseConfig.js`, and
  that is fine now — it identifies the project and cannot be kept secret in a
  browser app. It is no longer an access-control boundary. Don't "fix" it by
  moving it to an env var: it is extractable from the built bundle either way,
  and rotating it invalidates every deployed client at once.
- **Never store a secret in `user_settings`** (or any table). The app used to
  sync the Anthropic and Remove.bg keys there under the `api_keys` row, which
  made them world-readable. Migration 0026 hides that row from `public`, 0030
  keeps the carve-out alongside the owner pin, and the client no longer reads or
  writes it. Keys are per-device in `localStorage`. Don't "restore cross-device
  key sync" — that is the bug.
- **Auth is live.** `lib/auth.js` owns the token lifecycle via
  `@supabase/auth-js` (auth only; data stays on the hand-rolled REST
  client). `lib/supabaseConfig.js` exists solely to keep `auth.js` and
  `supabase.js` from importing each other.
- **Headers are built per request** — `sbHeaders()` / `storageHeaders()`, at all
  64 call sites. Never hoist the result into a module-level constant: that
  captures the signed-out headers forever. `features/wear/wearApi.js` did
  exactly that, and because its writes are fire-and-forget it failed silently.
- `components/AuthGate.jsx` wraps `App` at the root so `App` never **mounts**
  signed out. That is load-bearing: an unauthenticated read returns `200 []`,
  and `reloadFromSupabase` treats an empty result as "Supabase is empty, sync
  the local cache up", re-upserting the whole wardrobe. Don't move the gate
  inside `App`.
- Break-glass rollback for every policy change is written at the top of each
  migration file. `0030` and `0031` are the ones that can lock the owner out.
- **Photos and thumbs are uploaded with `Cache-Control: max-age=31536000`**
  (`PHOTO_CACHE_CONTROL`, sent by every upload in `lib/supabase.js`; migration
  0037 backfilled the bucket). The raw storage REST API stores `no-cache`
  unless told otherwise, and for six months every `<img>` mount re-downloaded
  the full photo — "Nothing is really loading here" (2026-09-22). A year is
  safe only because the URL changes with the bytes: `uploadImage` stamps
  `?v=<now>`, `thumbUrl` hashes the photo URL. Never mint a photo URL without
  the stamp; `test:storage` fails an upload path without the header.
- **Every closet photo lives in her bucket.** 53 still loaded from the
  Cloudinary account of the app the closet was imported from until
  2026-11-22, and one had already vanished. They were copied in
  (`supabase/backfills/2026-11-22-cloudinary-photos.json` has the old URLs);
  `npm run doctor` §0 flags any photo on another host. Duplicating a piece
  into the other closet is no longer in the app (she asks a session): copy the
  storage object to the new id first, then insert the row with `duplicate_of`.

Still open, deliberately:

- `gn_games` / `gn_players` carry their own `TO anon` allow-all policies and
  grants. They belong to a different app sharing this Supabase project and
  were left alone.
- Seven backup tables (~1,700 rows of duplicate wardrobe data) and the empty
  `shopping_collages` have RLS on and no anon grant — deny-all, read by
  nothing. **She chose to keep them** (owner, 2026-10-10: "I'd rather not",
  after the connector could not run the drop). Don't propose dropping them
  again; if she raises it, the eight lines are in HANDOFF (2026-10-10).

Done in the 2026-10-05 audit: **the `anon` role holds no table grant on any
Atelier table** (migration 0038, applied live; verified with
`has_table_privilege`). A new table needs `revoke all on public.<t> from anon`
in the migration that creates it — Supabase grants anon on new public tables
by default, and the default privileges were left alone for the other app.

## Session setup

`.claude/hooks/session-start.sh` runs `npm install` at the start of every remote
session (Claude Code on the web / Cowork) so tests and builds work immediately.
It is a no-op on local checkouts. Registered in `.claude/settings.json`.

The same file sets `permissions.defaultMode` to `bypassPermissions` with an
allow list for every tool the session uses (owner, 2026-10-01: *"allow all,
do not ask again"*). A session runs without approval prompts; the owner's
standing instructions above are the guardrails, not the prompts.
