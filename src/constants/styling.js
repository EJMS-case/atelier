// ── STYLING PROMPT CONSTANTS ─────────────────────────────────────────────────
// Prose blocks and slot structures injected into the AI styling prompt.

// Shared palette line — kept in one place so the styling and shopping
// profiles can never drift apart. The warm-brown/warm-red exception matches
// analyzeColorAI's WARM EXCEPTION RULE (stylist.js): warm browns (chocolate,
// espresso, caramel, cognac, tan, taupe, mocha) and warm reds (brick, rust,
// terracotta, tomato) are fully approved, not flagged.
// A PREFERENCE, not a palette restriction (owner, 2026-09-10: "hard rules
// should not be set — only preferences"; and on colour, 2026-08-20: only the
// garment nearest the face needs to flatter her colouring). The old line
// banned "yellow and other warm/muted tones" outright — a rule the closet
// itself contradicts.
const PALETTE_LINE = `COLOUR (a preference, never a restriction): Dark Winter colouring — the piece nearest her face flatters in cool, deep, or icy tones (navy, black, cool reds, burgundy, deep teal, cobalt, icy pastels, crisp white); warm browns (chocolate, espresso, caramel, cognac, tan) and warm reds (brick, rust, terracotta, tomato) suit her fully. Away from the face any chic colour goes — grey trousers under a burgundy top is exactly right. Every colour in her closet is approved; steer, don't ban.`;

// Shopping-safe variant: same client, palette, and taste register — WITHOUT
// the "inventory only / never invent items" rule and without the look-building
// method. The shopping prompts (generateShoppingRecs gap/completion) exist to
// recommend NEW products to buy, so prepending the styling profile's
// never-invent line directly contradicted their task. Use THIS for any prompt
// that recommends purchases. (The old STYLE_PROFILE styling variant lost its
// last consumer when the stylist moved to STYLING_STATIC_PREAMBLE and was
// removed in the 2026-08-07 audit.)
export const SHOPPING_STYLE_PROFILE = `
You are Elyce's personal shopper — the same senior editorial eye as her stylist, now advising her on what to buy next. Her closet is contemporary and considered (Favorite Daughter, Theory, Ripley Rader, Quince, Mango, Mansur Gavriel), with the occasional investment piece; you shop at HER tier and price, which the request states from her own records. You are not the styling director at a luxury house, and she is not shopping like one.

CLIENT: Dark Winter coloring, NYC private equity; she dresses in womenswear only. Read her actual taste from the wardrobe summary itself, not from any assumed brand list.
${PALETTE_LINE}
TASTE: fitted × relaxed silhouette tension, tight 2-3 color stories, real texture contrast (silk × wool, leather × cashmere, matte × sheen). Editorial and considered, never basic, never loud.
`;

export const STYLING_PRINCIPLES = `
OUTFIT STRUCTURE: fitted top + wide bottom, OR oversized top + slim bottom, OR dress + structured outerwear.
TEXTURE MIXING: silk × wool, leather × knit, satin × cotton. Same fabric weight = flat look.
COLOR: 2-3 color story. Shoes + bag in same color family. No random pieces.
BELT: Only when it improves the silhouette. Never on fitted/structured dresses.
LAYERING: blazer over blouse, cardigan over tee, coat over knit.
`;

// ── STANDING PREFERENCES — how she wears things ─────────────────────────────
// Seed list for the "How I wear things" card in Style Profile. Every line is
// something she has SAID — to the app, in a report, or in a session — not an
// inference from history (the fingerprint carries those). Stored cross-device
// in user_settings once she edits the list; this array is only the first
// fill. Read by every AI surface as PREFERENCES, never as rules (owner,
// 2026-09-10: "I do not want hard rules in this app … only preferences").
// Written to her, in the second person, because she reads them.
// A seed whose wording changed: the old line in her saved list becomes the new
// one in place (mergeNewSeeds). Without it both would stand, contradicting.
export const REWORDED_PREFERENCES = {
  "Skirts and dresses are winter-viable with tights: opaque for daytime cold, sheer for evening.":
    "Mini and midi skirts and dresses are winter-viable with tights: opaque for daytime cold, sheer for evening. A maxi never takes stockings.",
};
export const STANDING_PREFERENCES = [
  "You always wear a blazer open — never buttoned, never belted closed. What's under it is meant to be seen.",
  "Your office is business professional. A long-sleeve top stands on its own; short sleeves or a tank take a knit or blazer over them — in every weather, the lightest layer you own when it's hot, worn open.",
  "Clean, dark, well-fit jeans are fine for Work; ripped, distressed, or shorts are not.",
  "In cool and cold weather a blazer under a coat or jacket is a move you wear — one blazer, one coat.",
  "Mini and midi skirts and dresses are winter-viable with tights: opaque for daytime cold, sheer for evening. A maxi never takes stockings.",
  // Owner, 2026-11-22: "MAKE SURE booties never get shown with skirts." Held
  // in every builder by completion (utils/hemShoes.js); this line is the why.
  "Booties (ankle boots) never go with a skirt or a dress: the break at the ankle shortens your leg. Under a hem you wear a knee or over-the-knee boot, a pump or slingback, or a flat.",
  "No heels on a Travel Day — Lounge and Athleisure lead there.",
  "A color story carries real color; an all-neutral pairing isn't a story.",
  "You'd rather be challenged than flattered: a safe look should be called safe, and the braver version named.",
];

// STYLE_PREFS lives in stylePrefs.js — utils/storage.js reads it at boot,
// and importing it from here pulled this whole module into the boot chunk.
export { STYLE_PREFS } from "./stylePrefs.js";

// Consumed fields ONLY (verified against every caller):
//   · banned.categories / banned.subcategories — read by the closet-sampler's
//     pre-filter and the validator's checkOccasion.
//   · banned.keywords — read by the sampler's step-1 room gate only (whole
//     words against her stylist line; a line that names the room wins — see
//     closet-sampler.js). The validator never re-checks keywords.
//   · banned.sandalForms — form-aware sandal ban (shared isSandalFormItem):
//     also drops open sandal-form shoes FILED elsewhere (her heeled thongs
//     live under Kitten/Block, so the literal "Sandals" subcategory ban
//     missed them — owner screenshot 2026-08-19). Work contexts only; Dinner
//     deliberately keeps the literal ban (her notes vouch heeled thong
//     sandals "for dinners in warm weather").
//   · promptNote — injected into the styling prompt's REQUEST block.
//   · required.bag — read by the validator's (soft) checkBag.
//   · required.layer — marks the occasions whose brief carries the office
//     layer. Read by weatherAdjustedSlots (features/stylist/standard.js),
//     which in Hot/Warm appends the "lightest layer she owns" note — it no
//     longer demotes the layer (2026-09-10: her dress code holds in every
//     weather) — and by completeOfficeCoverage via the Work / Work Dinner
//     occasion names.
// The old required.top/bottom/shoes/dress arrays and optional.* maps were
// never read by any code — slot COMPOSITION is enforced by the validator's
// structural checks (lower/upper half, shoes) and described by promptNote.
export const OCCASION_SLOTS = {
  Work: {
    // The user wears JEAN PANTS to work (denim shorts never). The sampler's
    // OCCASION_PREFILTERS handles the "no shorts" rule at the pool stage; the
    // banned list below no longer drops "Jeans" so denim pants reach the AI.
    required: { layer: ["Blazers","Coats","Jackets","Cardigans"], bag: true },
    banned: { categories: ["Athleisure","Loungewear","Swim","Jumpsuits","Occasionwear"], subcategories: ["T-Shirts","Shorts","Sandals","Cocktail Dresses","Gowns","Formal Separates","Evening Accessories","Printed"], sandalForms: true, keywords: ["evening","cocktail","gown","formal","ripped","distressed"] },
    // HOW SHE DRESSES FOR THE OFFICE is weather-independent by her own
    // instruction (2026-09-10: "My office is business professional. Long
    // sleeves, or if short sleeves or tank, I need a knit or blazer … Why is
    // it not obvious?"). It was not obvious because the heat branch used to
    // rewrite this note to "layers are OPTIONAL" and the shoulder check stood
    // down in Hot/Warm — a 2026-08 workaround for retry walls that quietly
    // deleted her dress code every summer. The office is air-conditioned; heat
    // changes WHICH layer, never whether.
    promptNote: "WORK: Business professional office — polished and current, never stiff or corporate; everyday office through executive meetings and interviews. She should read powerful and effortless: sharp tailoring, considered layering, one quiet point of interest. HOW SHE DRESSES FOR THE OFFICE, in every weather: a long-sleeve top or a long-sleeved dress stands on its own; a short-sleeve top, a tank, or anything sleeveless takes a knit or a blazer over it — worn open, always — and in heat that means the lightest layer she owns (a fine cardigan, an unlined or linen blazer), never no layer. A blazer or structured layer is the office default; a long sleeve alone is the one look that doesn't need it. Tailored trousers, pencil/midi skirts, ponte pants. Clean, dark, well-fit jeans ARE allowed (NOT ripped, distressed, or shorts). NO evening or cocktail dresses, NO gowns, NO formal-separates. No casual fabrics, no sneakers, no shorts of any kind. Check each piece's own notes for how she wears it.",
  },
  "Work Dinner": {
    // No Occasionwear pulled here per the user — Work Dinner stays this side
    // of evening polish, so cocktail dresses (which live in Occasionwear) and
    // gowns are all dropped at the sampler stage.
    required: { bag: true },
    banned: { categories: ["Athleisure","Loungewear","Swim","Jumpsuits","Occasionwear"], subcategories: ["Jeans","T-Shirts","Shorts","Sandals","Gowns","Formal Separates","Cocktail Dresses","Evening Accessories"], sandalForms: true, keywords: ["gown","formal","cocktail"] },
    promptNote: "WORK DINNER: Desk to restaurant without changing — client dinners, after-work events, evening meetings. Tailored separates or a midi dress that still reads professional, sharpened with ONE evening cue: satin sheen, leather, a finer heel, a stronger earring. Mix fabric weights (wool, leather, silk, satin, fine knit, structured cotton). Heels or a refined boot. NO jeans, NO sneakers, NO athleisure, NO occasionwear (this is still work-adjacent, not a party). HOW SHE DRESSES FOR THE OFFICE holds here too, in every weather: a long-sleeve top or long-sleeved dress stands on its own; a short-sleeve top, a tank, or anything sleeveless takes a knit or a blazer over it, worn open — the lightest layer she owns when it's hot. Check each piece's own notes for how she wears it.",
  },
  Casual: {
    // Athleisure + Loungewear are explicitly allowed per the user. Denim
    // pants, denim shorts, regular shorts, skirts all fair game (the weather
    // pass will surface shorts only when it's warm). The banned list is
    // intentionally minimal — only occasionwear-formal stuff is out.
    banned: { categories: ["Occasionwear","Swim"], subcategories: ["Cocktail Dresses","Gowns","Formal Separates","Stiletto"], keywords: ["cocktail only","evening only","boardroom only"] },
    // Owner, 2026-10-01: "it continues to suggest blazers … every option
    // shouldn't be trousers and blazers — those are worn clothes." The brief
    // now says what Casual IS (denim-led, current, easy) and names tailoring
    // as the exception, not the default; the creative briefs (STYLING_
    // STRATEGIES.occasion.Casual) and the sampler's Casual ordering carry
    // the same read, so the model's salient options are the right ones.
    promptNote: "CASUAL: Daytime out — brunch, lunch, friends, errands, weekend wandering; every look needs a top + bottom (or a dress). This is her off-duty register and it should read CURRENT and easy, never like the office with the blazer left on: denim leads (a great jean, a denim skirt, shorts in the heat), with a tee, a tank, a knit, a shirt worn open, a slip dress, a sundress. The third piece here is a denim or leather jacket, an overshirt, a cardigan, a scarf, or one real piece of jewelry. Tailoring is the exception, not the default — a blazer or a tailored trouser appears in at most ONE of the looks, only over something plainly casual (a tee, a tank, jeans), and never blazer + tailored trousers together; that is her Work look. Polished but never trying: one piece a little elevated (a sharp flat, a loafer, a great sandal when it's warm, one real accessory, a structured bag, an interesting texture) while the rest stays easy — save the good knits and low boots for cooler days. Athleisure and lounge pieces (hoodies, joggers, sport tops paired with denim) work here; skirts and shorts surface naturally in warm weather. The vibe is real life, not a costume.",
  },
  Active: {
    // Athleisure + sneakers only. The OCCASION_PREFILTERS.Active keepCategories
    // already narrows the pool; the banned lists below back that up at the
    // sampler pre-filter and checkOccasion.
    banned: { categories: ["Tops","Knits","Bottoms","Dresses","Sets","Jumpsuits","Outerwear","Occasionwear","Bags","Belts"], subcategories: ["Heels","Stiletto","Kitten","Block","Loafers"], keywords: ["formal","cocktail","evening","tailored","structured"] },
    promptNote: "ACTIVE: Gym, hike, pilates, run, yoga, biking. ONLY pull from Athleisure pieces (leggings, sports bras, performance tops, athletic shorts, technical tanks) and sneakers/trainers. NEVER a heeled shoe, NEVER a structured top or tailored bottom. Build a performance-functional silhouette: supportive bra, technical top, leggings or athletic shorts, training shoes. Layer a light zip-up or hoodie if cool.",
  },
  Dinner: {
    // Dinner = the catch-all for evening outings — dinner parties, dinners
    // out, date night, drinks. (Date Night used to be its own bucket; users
    // told us they were treating them identically, so the alias in
    // taxonomy.js routes legacy "Date Night" data here.)
    required: { bag: true },
    banned: { categories: ["Athleisure","Loungewear","Swim"], subcategories: ["T-Shirts","Shorts","Sandals"], keywords: [] },
    // Owner, 2026-10-31: "It keeps giving work outfits for both [Casual and
    // Dinner] — trousers etc and items that are labeled for work in
    // formality." The brief used to invite the office in ("structured wool",
    // "a polished loafer", every tank "under a blazer") and the default
    // briefs handed Dinner "bold trouser" and "blazer hero". It now says what
    // Dinner IS and names the office uniform as the thing it is not; Dinner
    // has its own hero / proportion briefs (STYLING_STRATEGIES.occasion), and
    // the sampler keeps the pieces she filed "work" out (readsAsOffice).
    promptNote: "DINNER: Evening out — dinner parties, dinners with friends, date night, drinks. Elevated and feminine with a little sharpness: show silhouette, let one texture do the talking. This is her evening register and it must NEVER read as the office with lipstick on: no blouse + tailored trouser + blazer, no work sheath with a pump. Lead with a dress, a skirt, or a trouser that is itself an evening piece (silk, satin, leather, lace, a dramatic flare) — at least one of the 3 looks should be a dress when the closet allows. Every look MUST have a bottom (pants/skirt) OR a dress — never just a top alone. Lean into texture and sheen: silk, satin, leather, suede, velvet, fine knit, lace. The third piece is a leather or suede jacket, a sharp blazer worn open over something with sheen or skin (never over a work blouse and trousers), a great coat, or one strong earring. Heels, a refined boot, or a strappy sandal when it's warm. A real bag, smaller than her work tote. Tanks and sleeveless shells work as layering bases — check each piece's own notes. Many of her pieces say \"work, dinners\" — the ponte tops and pants, the woven blouses: at Dinner those are the supporting cast. Use at most ONE per look, and only beside a piece that is evening in itself (sheen, lace, leather, skin, a slip, a dramatic flare); a work top with a work bottom is the office, whatever the lines say.",
  },
  Occasion: {
    // Cocktail parties, weddings, galas, black-tie events. The sampler's
    // OCCASION_PREFILTERS.Occasion drops every non-event piece up front —
    // only Occasionwear items and dresses whose notes describe evening/
    // cocktail/event/wedding/formal/gown wear reach the inventory. The
    // dress-led composition lives in the promptNote.
    required: { bag: true },
    banned: { categories: ["Athleisure","Loungewear","Swim"], subcategories: ["Jeans","T-Shirts","Shorts","Sandals"], keywords: ["casual only","sneakers","athletic","weekend only"] },
    promptNote: "OCCASION: Cocktail parties, weddings, galas, black-tie events. Lead with a dress when one is available — the sampler has already narrowed the inventory to Occasionwear pieces (Cocktail Dresses, Gowns, Formal Separates, Evening Accessories) and dresses whose notes describe evening/cocktail/wedding/event wear. If no qualifying dress is available, build with formal separates (silk blouse + satin skirt, tailored trouser + occasion top). Heels REQUIRED. A refined evening or structured bag. NO jeans, NO casual fabrics, NO sneakers, NO athleisure. Tanks and sleeveless shells work as layering bases (under a blazer, jacket, or knit) — check each piece's own notes.",
  },
  "Travel Day": {
    // The transit/airport/road-trip day. Comfort-first, no heels. The user
    // explicitly asked for Lounge + Athleisure to lead here. Heels and dress
    // sandals don't survive long flights or rental-car ankles, so they're out.
    banned: { categories: ["Occasionwear"], subcategories: ["Heels","Stiletto","Kitten","Block","Cocktail Dresses","Gowns","Formal Separates"], keywords: ["boardroom only","office only","evening only","cocktail"] },
    promptNote: "TRAVEL DAY: Airports, road trips, long-haul transit. Comfort wins. Lean into Athleisure + Loungewear — joggers, soft leggings, oversized sweatshirts, knit sets, soft cardigans. Slip-on sneakers, low boots, or comfortable flats. A roomy tote. NO heels (the user explicitly excluded these). One layer for plane temperatures. This is the comfortable-but-presentable bucket — not a costume, not pajamas.",
  },
  Vacation: {
    // On-trip resort/beach mode. Weather decides the silhouette — hot/warm
    // = swim + cover-ups + sundresses + sandals; cool/cold = layered knits
    // + boots + lightweight coat. Athleisure stays in for active travel
    // days (hike, paddleboard).
    banned: { categories: [], subcategories: ["Stiletto","Cocktail Dresses","Gowns","Formal Separates"], keywords: ["boardroom only","office only"] },
    promptNote: "VACATION: On-trip resort/beach/holiday wear. Weather is the entire game. HOT/WARM = swim, cover-ups, breezy dresses, sundresses, strappy sandals, raffia/canvas bags, lightweight fabrics. COOL/COLD = knit layers, athleisure, boots, lightweight coat or jacket. Athleisure is welcome for active vacation days (hike, beach walk, paddleboard). Sexy dresses + heels are welcome for evening vacation moments — but skip pumps and stilettos in favor of block-heel sandals or strappy mid-heels that handle uneven ground. Never a generic 'travel outfit' (jeans + blouse + sneakers) — build for what the destination actually feels like.",
  },
  Lounge: {
    // Lounge = athleisure / chilling at home / running quick errands without
    // changing. Athleisure category items should be the backbone here, not
    // an edge case.
    banned: { categories: ["Occasionwear","Swim"], subcategories: ["Heels","Stiletto","Kitten","Block","Cocktail Dresses","Gowns","Formal Separates"], keywords: ["structured","tailored","suit","cocktail","formal"] },
    promptNote: "LOUNGE: Athleisure and casual chilling — at home, dog walk, coffee run, low-stakes errands. Heavily favor Athleisure items (matching sets, leggings, joggers, sweatshirts, hoodies, soft tees). Soft knits, oversized cardigans, slip dresses, joggers, pajama-set separates all welcome. Sneakers, slides, or barefoot-equivalent flats. Nothing structured, nothing tailored, no heels, no statement bags.",
  },
};

export const STYLING_STRATEGIES = {
  color: [
    "TONAL: One color family, 3+ texture variations. Richness from fabric, not contrast (e.g. head-to-toe navy in silk/wool/satin/leather).",
    "TWO-TONE: Exactly 2 colors, one dominant + one accent (black+deep red, navy+ivory, burgundy+cream).",
    "NEUTRAL + POP: Neutrals (black/charcoal/navy/ivory) + ONE deliberate color hit — cobalt bag, burgundy shoe, teal silk top.",
    "DEEP JEWEL: Rich jewel-tone anchor (emerald, sapphire, burgundy, deep teal) + black or charcoal. Saturated and luxe.",
  ],
  proportion: [
    "VOLUME UP TOP: Oversized/relaxed top (oversized blazer, cocoon coat, slouchy knit), fitted/tapered below. Drama in the shoulder line.",
    "VOLUME BELOW: Fitted/structured top, wide/fluid below (wide-leg trousers, midi skirt, palazzo). Movement in the bottom half.",
    "COLUMN: Slim and streamlined head-to-toe. Interest from TEXTURE and COLOR, not volume. Toteme editorial.",
    "CONTRAST: One dramatically oversized piece vs one dramatically fitted piece. The tension IS the look.",
  ],
  hero: [
    "OUTERWEAR HERO: Coat/blazer/jacket is the star; everything underneath supports.",
    "BOTTOM HERO: Trousers/skirt is the statement — bold trouser, satin skirt, leather pant. Top plays second.",
    "TOP HERO: Blouse/knit/cami is the focal point — exceptional silk, interesting texture, killer color. Bottom quiet.",
    "DRESS HERO: One perfect dress does the work. Outerwear + accessories just frame it.",
    "TEXTURE HERO: Fabric is the star — leather, silk, cashmere, satin. Luxury is tactile.",
  ],
  // Per-room rewrites of a dimension. The briefs above are written in the
  // tailored register ("oversized blazer", "bold trouser", "Coat/blazer")
  // and were handed to EVERY room — which is how a Casual tap kept coming
  // back as blazer + trousers (owner, 2026-10-01). A room listed here swaps
  // in its own list for that dimension; dimensions it leaves out keep the
  // default. Comfort rooms skip the briefs entirely (stylist.js comfortMode).
  occasion: {
    Casual: {
      proportion: [
        "VOLUME UP TOP: Oversized/relaxed top (a slouchy knit, an oversized shirt, a boxy tee, a denim or leather jacket), fitted or straight below. Ease in the shoulder line.",
        "VOLUME BELOW: Fitted top (a tank, a slim tee, a cropped knit), wide or fluid below — a wide-leg jean, a long denim skirt, a flowing midi. Movement in the bottom half.",
        "COLUMN: Slim and streamlined head-to-toe — a straight jean and a fitted knit, or a slip dress. Interest from TEXTURE and COLOR, not volume.",
        "CONTRAST: One dramatically oversized piece vs one dramatically fitted piece — an oversized shirt over a mini, a cropped tee over a wide jean. The tension IS the look.",
      ],
      hero: [
        "JACKET HERO: A denim, leather, or utility jacket, an overshirt or a great cardigan is the star; everything underneath supports.",
        "DENIM HERO: The jean, denim skirt, or shorts is the statement — the wash, the cut, the length. Top plays second.",
        "TOP HERO: A tee, tank, knit, or shirt is the focal point — interesting texture, killer color, a stripe worn well. Bottom quiet.",
        "DRESS HERO: One easy dress does the work — a slip, a sundress, a knit dress. A jacket + flat sandal or sneaker just frame it.",
        "SHOE HERO: The sneaker, the loafer, the sandal, the ballet flat is the point — the rest stays quiet so the shoe reads.",
      ],
    },
    // Dinner's own hero / proportion briefs (owner, 2026-10-31): the
    // defaults are the tailored register — "bold trouser", "Coat/blazer is
    // the star" — and every Dinner tap drew one of them.
    Dinner: {
      proportion: [
        "VOLUME UP TOP: A blouson sleeve, a dramatic collar, a cropped leather jacket over a slim skirt or slip — drama in the shoulder line, sleek below.",
        "VOLUME BELOW: A fitted top or bodysuit over a fluid skirt, a wide silk trouser, a full midi. Movement in the bottom half.",
        "COLUMN: Slim and streamlined head-to-toe — a slip or sheath for evening, a tonal knit and satin skirt. Interest from TEXTURE and SHEEN, not volume.",
        "CONTRAST: One dramatically fitted piece vs one dramatically fluid one — a body-skimming knit over a bias skirt, a corset top over a wide leg. The tension IS the look.",
      ],
      hero: [
        "DRESS HERO: One great dress does the work. A jacket, a heel and one earring just frame it.",
        "TEXTURE HERO: Fabric is the star — satin, silk, leather, velvet, lace. Luxury is tactile.",
        "SKIRT HERO: The skirt is the statement — satin, leather, a slit, a bias cut. Top plays second.",
        "TOP HERO: A camisole, a sheer blouse, a corset, a one-shoulder knit is the focal point. Bottom quiet.",
        "JACKET HERO: A leather or suede jacket, or a sharp blazer worn open over sheen or skin, is the star — never over a work blouse and trousers.",
      ],
    },
  },
};

// The briefs for a room: its own list for a dimension where one exists, the
// default otherwise. The one reader — stylist.js picks per-look directions
// from this.
export function strategiesFor(occasion) {
  const over = STYLING_STRATEGIES.occasion[occasion] || {};
  return {
    color: over.color || STYLING_STRATEGIES.color,
    proportion: over.proportion || STYLING_STRATEGIES.proportion,
    hero: over.hero || STYLING_STRATEGIES.hero,
  };
}

// The occasion notes speak to a three-look generation ("at least one of the 3
// looks should be a dress"). A surface that reads or builds ONE look — an
// advisory read, and Style Me's own single tap — gets that phrasing re-cut:
// left as written it pushed every single Dinner look toward a dress.
export function singleLookPhrasing(note) {
  return String(note || "").replace(/\bat least one of the 3 looks should be a dress\b/i, "a dress is a strong option");
}
