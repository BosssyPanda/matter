# A website is twelve choices

This is the rule book for the mash-up, the finished websites, the pairing, the intro and the AI connector. They all use the same small format, so a website made in one place opens in every other.

What the founder asked for: "mash up and try out different features and the 12 different parts, like the avatar catalog from Roblox". What "easy to use" means here, in the founder's own choice: **tap it, wear it** (tap a part and the website in front of you changes at once, no settings and no code first) and **it starts for me** (you say what you are making, MATTER fills in a good start, you change what you do not like).

## Words we use on the site
Part (one component), Type, Colour … (the twelve kinds), Website (a complete set of twelve choices), Wear (put a part on the website), Take off, Pair (make one website out of two), Take the code.

## The format: `outfit`

```json
{
  "v": 1,
  "slug": "stair-towers",
  "name": "Stair towers",
  "kind": "launch",
  "line": "One plain sentence: what this website is for and what it feels like.",
  "choices": {
    "type":        { "part": "elbow-room", "values": {} },
    "colour":      { "part": "swiss-poster", "values": {} },
    "materials":   { "part": "hammered-copper" },
    "backgrounds": { "part": "pool-floor" },
    "layout":      { "part": "tall-doors" },
    "sections":    [{ "part": "wide-open" }, { "part": "fence-holes" }, { "part": "lit-hours" }],
    "navigation":  { "part": "awning" },
    "controls":    { "part": "scale-basket" },
    "imagery":     { "part": "letter-windows" },
    "effects":     { "part": "reeded-glass" },
    "motion":      { "part": "blast-doors" },
    "interaction": { "part": "heavy-tilt" }
  },
  "words": { "name": "", "kicker": "", "title": "", "text": "", "action": "", "caption": "", "image": "/assets/pictures/….webp", "more": {} }
}
```

- `kind`: launch, shop or portfolio. These are the three starters.
- Any of the twelve may be missing (nothing worn there; the fitting room calls it **Its own**, never "Nothing"). The page must still look whole.
- `sections` is a list: like hats in the avatar shop, several can be worn at once, one per role, always in the order of `ROLES` in `lib/outfit.mjs`: notice, opening, article, names, story, how, details, compare, gallery, numbers, voices, team, history, price, articles, events, jobs, questions, letter, contact, cookies, lost, ending, footer.
- `values` only holds settings that differ from the part's own defaults.
- **A section with the role `opening` changes the whole page** (since 2 January 2027): it stands first, at full size, and everything after it runs from edge to edge without gaps, in the colours each part was made with. The finished websites in `content/websites.json` are made like that. Five blocks at most, two or three colours set by hand in every block.
- `words` belong to the website, not to the parts. They stay when a part is swapped (`carry()` in `lib/export.mjs` and the shared names kicker, title, text, action, caption, image).
- `more` holds words for a part that has its own text controls, by slug.

## Addresses
`/mix#o=<pack(outfit)>` opens exactly this website in the fitting room · `/mix#wear=<slug>` puts one part on the website you had (or on the launch). The AI connector, the pairing and the pages of single parts all use these. All other addresses: `docs/SITE.md`.

Reading an address: a setting can only be judged when its part is loaded. `unpack(text)` without `find` keeps settings and words as plain text; `unpack(text, find)` checks them. `lib/wear.js` reads the address twice, the second time with the parts at hand. A mix packs to at most 300 characters, a finished website with the words of its parts to at most 2000; a link leaves out whatever is the part's own default (`scripts/test-outfit.mjs` checks both).

## What each choice does to the page
Every one of the twelve must change something a person sees at once.

| Kind | Place on the page | How |
|---|---|---|
| Type | the big headline is drawn by this part, and every other text takes its typeface | cell `headline` + page tokens |
| Colour | the whole page | page tokens |
| Materials | the body of every block: a thick rim of the live material around each block, the words on an inlaid panel | one canvas behind the page, cut to the blocks (below) |
| Backgrounds | behind everything | page layer |
| Layout | where everything stands: the whole page moves to this part's plan, and the part itself carries the second screen | `content/plans.json` + cell `arrangement` |
| Sections | the finished pieces below | cells `section-1…` |
| Navigation | the menu | cell `menu` |
| Controls | the thing you use on the page | cell `control` |
| Imagery | the picture | cell `picture` |
| Effects | what happens to the picture | around the picture (slot) |
| Motion | how the pieces come in | around the first section, or its own cell when the part has no slot |
| Interaction | how the card or button answers | around the card (slot), or its own cell |

`content/plans.json`: for every layout part the place of each cell on the 12-column grid (`col,row,w,h`), made by hand and checked by eye. One `plain` plan is used when no layout is worn.

## Code
- `lib/outfit.mjs` (pure, works in the browser and in Node): `KINDS`, `STARTERS`, `toPage(outfit, find, plans)` → the `state` that `layoutPage` and `exportPage` in `lib/export.mjs` take, `wear(outfit, kind, choice)`, `takeOff(outfit, kind, part?)`, `pair(a, b, from)` where `from` says per kind (or per group look, build, life) `"a"` or `"b"` and the words come from `a` unless told otherwise, `pack(outfit)` and `unpack(text)` for a short link after `#`, `check(outfit, find)` → list of problems.
- `lib/wear.js` (browser, runs inside the page's iframe): keeps the real page alive and changes only what changed, each kind in its own heavy way (below). Same HTML, CSS and scripts as the copied code, so what you see is what you take.
- `public/wear.html` holds it. Messages in: `{type:'wear:set', outfit, at?:{x,y}, still?:true}`, `{type:'wear:replay'}`, `{type:'wear:rest', on}` (nobody can see this website: the browser skips the page and every part stops; `wear:set` wakes it by itself), `{type:'wear:show', place}` (scroll that place into view). Out: `{type:'wear:ready'}`, `{type:'wear:done', changed:[kinds], cells:[cell names], ms}`, `{type:'wear:height', h}`. `cells` are the names of the blocks of the website that the change is about (`menu`, `headline`, `words`, `action`, `picture`, `control`, `arrangement`, `section-<role>`): a page that holds this website can bring them into view without guessing. The engine also moves the page to the first of them by itself, at once, when none is in view (`wear:show` scrolls in 140 ms).
- `content/websites.json`: the finished websites (list of outfits), best first.

## Materials are the body of every block
A Materials part that can lie behind the page (`page.layer`) is worn like this, in the live page and in the copied page alike:
- the page keeps its own ground (a Backgrounds part, else the Colour part's ground, else plain) and its own face colours; the material keeps its own colour (copper stays bright on a dark page);
- every block stands in a hole of the page layers: the material layer is cut to the blocks (`page-holes` in `lib/outfit.mjs`, a clip-path made of one rectangle per block, redrawn while blocks move). The material is **one canvas** behind the page, however many blocks there are;
- around the content of every block (`_inlay`) the material shows as a rim: 18 px (menu, button), 22 px (headline, words, control), 28 px (picture, second screen, sections), 12 to 14 px under 1200 px wide. One lit edge, one hard shadow, a sunk panel in the page's face colour (`--mt-surface`) carries the words. Without a material the rim is 0 and the frame is invisible.
Layer order, bottom to top: ground, Backgrounds layer, cut, material. Tokens `--mt-rim-k`, `--mt-inlay`, `--mt-clip` switch the rim on. A material that is a sheet and not a plate (paper, cloth) sets `"edge": 0` in its page block: the rim stays, its lit edge and hard shadow go.

## The first screen (1440 by 900)
- Row 1 of the grid is the menu: its height is the token `--mt-menu-h`, never more than 236 px (28 percent of 900 less the 16 px above it; with a material the rim is inside that). A worn menu with a `height` setting in px is scaled to fit (the shutter menu: 236 px closed, 200 inside a rim); it opens over the page (its cell is not clipped and stands above the others).
- The 8 rows of the plan after it share what is left of the screen: `clamp(44px, (100svh - menu - 16 px x (rows + 2)) / rows, 80px)`, so headline, picture and main button always end inside the first screen. Under 1200 px the rows are 52 px; under 760 px the page is one column.
- Text of the page itself is at least 17 px at 1440 (15 px under 1200). The headline is set as large as its block allows (`page-headline` fits it; `kicker` stands only on a notice strip, never above a headline); the words are set as large as 28 px and as small as 17 px so that the plate ends 18 to 30 px after its last line and never overflows; the button fills its plate.
- Plain links (no Navigation part) and every piece of the page get a solid face plate whenever the ground is busy (a Backgrounds layer or a material).

## How a change moves (the big moment)
One rule: a tap is a hit. The hit sends a wave through the page at **5500 px a second** from the point where the part comes in, **at most 260 ms** to reach anything; the nearest block moves at once (the wave is counted from the first thing it touches). Everything changes when the wave reaches it. Fast and physical: first movement within 100 ms, at rest by 700 ms, never a fade, smooth wins. Newest choice wins and nothing restarts from zero (a new change finishes the old one first). Pieces that come and go (replaced blocks) use at most 140 ms of the wave so the whole change stays under 700 ms.
- Type: the headline lifts out and the new one slams into its place; all other text changes face as the wave passes.
- Colour: each block takes its new colour as the wave reaches it, hard edge, no crossfade. The ground (when it is flat) grows as a ring.
- Materials: each block turns over once (290 ms); the material arrives, or leaves, block by block at the middle of the turn. The rims follow the turning blocks.
- Backgrounds: the new ground grows as a ring from the hit and covers the page.
- Layout: every block slides to its new place (380 ms, the big ones first); replaced blocks drop in.
- Sections, Navigation, Controls, Imagery: the old one is lifted away, the new one drops in, dust and a small hop around it.
- Effects: hits at full strength, then settles at its normal amount.
- Motion: **the pieces of the page arrive again in the way of the worn part**: at the first frame every piece is already out of place (fall: from above, accelerating; slam: from large, hard stop; slide: from the left; rise: from below) and arrives, 340 to 420 ms plus a stagger of at most 100 ms. Opacity is never touched.
- Interaction: the card answers once by itself, as if touched.
- A change whose blocks are out of view first moves the page to them, at once; the same change names them in `wear:done.cells`.
Reduced motion: everything changes in place at once.

## The rules of the page itself
- Laptop first, judged at 1440 wide, must hold at 1280 to 1920. Phone: one simple column. There a menu made of parts gets 190 px, a section 92 px per row, and a section stands without the Motion part around it (`PHONE` in `lib/export.mjs`, CSS only, so the copied code does the same).
- Blocks start their scripts when they come near the screen (`mount` in `lib/wear.js`): a browser keeps only 16 live 3D drawings per tab.
- 1.5 to 4 screens tall. The first screen holds menu, headline, text, action and picture.
- Any mix must look good, not only the curated ones: room around every piece, readable text on every ground, nothing cut off.
- Colour first: when a part brings its own strong palette it follows the page tokens.
- Nothing pretends to be a real company. Words are about the thing being made; no invented numbers, quotes or awards.

## Words that belong to one part
`words.more.<slug>.<key>` carries the text settings of a single part (the questions in the five drawers, the prices on the receipt). They travel with the part: `pair()` brings them along when a part comes from the other website.

## Settings a part takes when it is worn

`"worn": { "showkey": false }` in a part's meta.json: these settings apply when the part is worn by a website (something else is its content), unless the visitor sets them. Used for keys and labels that only make sense when the part stands alone.

## A Motion part with a frame of its own
`"opening": 0.71` in meta.json says which share of its height a Motion part leaves to the section inside it (a billboard has lamps above and a rail below). The engine makes that block taller, never more than 9 rows, so the section keeps its own room.
