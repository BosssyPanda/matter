# How a MATTER part is made

A part is one folder: `parts/<library>/<slug>/`. The site, the canvas, the copy buttons and the Claude Code connection all read the same four files, so what a visitor sees is exactly what a visitor copies.

```
meta.json     what it is, its controls, where it came from
index.html    the markup, one root element
style.css     every rule under .mt-<slug>
script.js     only if it needs behaviour
```

Read two of these first, they are complete and passing, and they set the bar: `parts/controls/scale-basket` (a scripted control), `parts/type/elbow-room` (text and type), `parts/backgrounds/pool-floor` (a live shader background), `parts/interaction/heavy-tilt` (wraps any other part).

## 1. The bar

- **Beautiful.** Somebody who judges by eye should stop scrolling. Every part has a strong idea, real craft in proportion, type, colour, light and timing, and its own style. If it could come from a template or a component kit, it is not finished.
- **Accurate.** It looks and behaves like the thing it says it is. A dial turns like a dial, with stops you can feel. Letterpress ink sits in the paper, not on it. A halftone is made of real dots whose size follows the picture. Write this down as `meantToBe` before you start, then check the finished part against it.
- **Different.** The parts of a library must not share a skeleton, a palette or a mood.
- **Laptop first.** Judge it at 1440 wide. It must still hold together at 360, but spend no design time there.

**Read `docs/QUALITY-BAR.md` now.** It says how a part is judged, against which real websites, and what fails.

Banned because they read as machine-made or were rejected by the founder: frosted glass, blurred translucent panels, pill buttons by default, system fonts, Inter, Space Grotesk, Geist, cream paper with a serif, white cards on grey, purple or blue gradients, neon glow, gradient text, emoji, badge above a headline, three equal cards, rows of statistics, thin grey 1px card borders with a soft drop shadow, blobs, dot grids as decoration, things that only bob or float, fake companies, invented numbers, awards, quotes or people.

**The first four parts all failed their first judging, on these points. Get them right before you hand over:**

- **Words of any length.** One letter, nothing, forty characters, eight names such as "Unfinished marble". Never stretched, cut off, overlapping or outside the part. If the design needs a limit, shrink or wrap, and say the limit in the control's label.
- **Colours a visitor will pick.** Set the ground to dark blue: every word and mark must still be readable. Let the ink follow the ground: `--ink: var(--mt-ink, oklch(from var(--ground) clamp(.14, (.62 - l) * 100, .97) .02 h))`, or do it in the script.
- **Every slider at its end, all at once.** Nothing leaves the box, nothing looks broken. Set limits that keep it good.
- **One lamp, top left.** On things that turn or tilt, the light stays where it is: put it on a layer that does not move. Lit sides and shadow sides differ. The shadow lies on the ground, so it does not turn with the thing, and it gets tighter and darker as the thing comes down.
- **The main action, frame by frame.** Film it and look at each frame at real pixels: no corners in curves, no stair steps, no hard blob at the start, no flash.
- **Lines of type** never touch or show a hairline between them by accident.
- **A page typeface may have one fixed width.** The part must still hold together (`--mt-display` can be any of the 46). If the idea depends on one typeface, use that one and leave `--mt-display` out.
- **Focus ring** only for the keyboard: never call `focus()` on pointer down. Dragging must not select text (`user-select: none` on what is dragged).
- **A calm third.** If everything is equally loud, nothing is seen.

## 2. meta.json

```json
{
  "slug": "brass-rotary-dial",
  "name": "Brass rotary dial",
  "library": "controls",
  "std": "Dial",
  "links": ["interaction", "materials"],
  "line": "One plain sentence a non-designer understands. 140 characters at most.",
  "why": "One or two sentences: what makes this worth reusing.",
  "meantToBe": ["Three to six short, checkable statements about how it must look and behave."],
  "fit": "hug",
  "size": { "w": 4, "h": 4 },
  "stage": { "bg": "#1b1c1a", "ink": "#efe9dc" },
  "fonts": ["Michroma"],
  "deps": {},
  "controls": [
    { "key": "title", "label": "Heading", "type": "text", "default": "Volume", "target": "text" },
    { "key": "knurl", "label": "Grip size", "type": "range", "min": 2, "max": 12, "step": 1, "default": 6, "unit": "px" },
    { "key": "brass", "label": "Metal", "type": "color", "default": "#c8a14b" },
    { "key": "stops", "label": "Stops", "type": "select", "options": ["8", "12", "24"], "default": "12", "target": "js" }
  ],
  "demo": [{ "drag": [".mt-brass-rotary-dial__knob", [60, -40]], "ms": 500 }],
  "slot": false,
  "page": null,
  "source": {
    "kind": "observed",
    "site": "Site name", "studio": "Studio", "url": "https://…",
    "observation": "What was actually seen there, in one or two sentences.",
    "evidence": "Seen live in Chrome at 1440 wide on 23 December 2026",
    "changed": "What is different in this original implementation.",
    "award": { "name": "Awwwards Site of the Month, April 2026", "proof": "https://…" }
  },
  "views": { "standout": "Reason, or null", "pattern": "pattern-id, or null" }
}
```

- `library` is one of the twelve foundations of a website. **Look:** type, colour, materials, backgrounds. **Build:** layout, sections, navigation, controls. **Life:** imagery, effects, motion, interaction.
- `"std"`: the plain name everybody knows it by, for example "Testimonials". People and AI tools search for that word.
- Sections also need `"role"`: notice, opening, article, names, story, how, details, compare, gallery, numbers, voices, team, history, work, price, menu, shop, articles, events, soon, jobs, questions, letter, contact, cookies, lost, ending or footer (`ROLES` in `lib/outfit.mjs` is the truth). They are real page sections: a visitor changes the words and has a finished piece of website.
- Colour parts also need `"mix": { "why": "…", "feeling": "…", "fits": "…" }`: why the colours work together, what they feel like, what they suit. The library is about how colours act on each other, never a list of colours.
- `fit`: `fill` stretches to its box (scenes, layouts, backgrounds, pictures). `hug` keeps its own size and is centred in its box (buttons, dials, inputs).
- `size`: the box it wants on a 12-column grid. One column is about 100 px, one row 80 px, 16 px between them. `w` 3 to 12, `h` 1 to 10.
- `stage`: the colour the preview puts behind a `hug` part.
- `preview` (optional): `{ "under": "raw-stack 50% 40%" }` chooses the picture that lies under a menu or a notice, `{ "zoom": 1.9 }` shows a small part larger. `{ "values": { "now": 12.5 } }` are settings for the picture only, such as an hour of the day for a part that follows the clock. The part is shown alone; there is no sample headline, menu or sentence (docs/NOT-AI.md).
- `settle`: milliseconds until the opening movement is over (900 if left out). `demoMs`: length of the demo film (1100 if left out). `"continuous": true` only for things that never rest, such as water.
- `sets` (on a `select`): one choice that stands for several settings, for example `"sets": { "Fresh": { "first": "#FFE600", "second": "#0078BF" } }`. The page colours use them unless the visitor gives those settings by name. A name that starts with `_` is no setting: it is a private number that only the page colours use (`colour/coloured-shadows`: which lamps reach the page).
- `demo`: the one action that shows the part at its best. Start drags where a hand would grab. Steps: `hover`, `click`, `drag`, `move` (the pointer travels through points), `wheel`, `scroll`, `key`, `type`, `focus`, `set`, `eval`, `wait`. A step the camera does not know makes the check fail.
- `simplified`: only if something in the brief was left out to finish the rest properly: one plain sentence saying what and why. It is reported to the founder, so be exact.
- `source.kind`: `observed` (seen on a real site, all fields required) or `original` (designed for MATTER; then only `observation` is needed, saying which gap it fills). Never claim more than was seen. `award` only with a proof link that was opened.
- 3 to 7 controls. Every one must visibly change something. Choose what a designer would really want to change. **Effects** always have a range control `amount` (0 to 100) where 0 is the untouched original.

**Controls.** `type`: range, color, select, toggle, text, image. `target`: leave out for a CSS variable named `--<key>` on the root; `attr` for `data-<key>` on the root; `text` for elements with `data-text="<key>"`; `image` for `<img data-image="<key>">`; `js` for `options.<key>` passed to `mount` and `update`. A toggle is `true` or `false`.

**Shared content names**, so content survives when a visitor swaps one part for another: `kicker`, `title`, `text`, `action`, `caption`, `image`. Use them for text and image controls whenever they fit.

## 3. index.html

One root element with `class="mt-<slug>"`. Semantic HTML: real buttons, labels, headings from h2 down, alt text. Ids only as `id="{{uid}}-name"`, and references to them the same way. No `<style>`, no `<script>`, no inline event handlers, no comments except the slot markers. Pictures come from `/assets/pictures/…` (see `public/assets/pictures/index.json` for the list with descriptions and credits); vector art is written by you as inline SVG.

**Real things are rendered, not faked.** If the part needs iron, brass, stone, glass, cloth or any solid object that must look real, model and render it in Blender instead of stacking CSS gradients: write `studio/parts/<slug>.py` with the helpers in `studio/kit.py` (read `studio/test_block.py` for the pattern), run `node scripts/blend.mjs studio/parts/<slug>.py` (one job at a time on this Mac, so make a small `quick()` test first and keep a render under a minute), and save WebP files with alpha to `public/assets/parts/<slug>/`. Reference them as `/assets/parts/<slug>/…`. At most 600 KB per part. Leave out any words: words stay real text on top, set and shaded in CSS. Light from the top left, like the rest. Parts that turn or fall need the object rendered so that its light still makes sense when it moves, or drawn live.

**Words.** The visitor's own product is unknown, so write short copy about design, material, light, making things, or MATTER itself. No lorem ipsum, no company names, no fake numbers.

## 4. style.css

- Every selector starts with `.mt-<slug>`. Children are named `.mt-<slug>__thing`. Keyframes and custom counters are named `mt-<slug>-…`. No bare element selectors, no `:root`, no `body`, no `@import`, no `@font-face`.
- The root reads the shared role tokens with its own values as fallbacks, so a page palette or type choice re-dresses it, and alone it keeps its own character:

```css
.mt-foo {
  --ground: var(--mt-surface, #f04e23);
  --ink: var(--mt-ink, #17110d);
  --ink-soft: var(--mt-ink-2, #5d2616);
  --hit: var(--mt-accent, #17110d);
  --on-hit: var(--mt-on-accent, #ffd9c7);
  --rule: var(--mt-line, #17110d);
  --focus: var(--mt-focus, #17110d);
  background: var(--mt-surface-image, none) var(--ground);
  color: var(--ink);
  font-family: var(--mt-display, "Anybody");
  container-type: inline-size;
}
```

| Token | Meaning |
|---|---|
| `--mt-bg` | page behind everything |
| `--mt-surface`, `--mt-surface-image`, `--mt-surface-shadow` | a block's own face: colour, picture or texture, edge light and shadow |
| `--mt-ink`, `--mt-ink-2` | main and quieter text |
| `--mt-accent`, `--mt-on-accent` | the one colour that means "act here", and text on it |
| `--mt-line`, `--mt-focus` | rules and edges, focus ring |
| `--mt-display`, `--mt-display-weight`, `--mt-display-stretch`, `--mt-display-spacing`, `--mt-display-case` | headline type |
| `--mt-text`, `--mt-text-weight`, `--mt-mono` | reading type, code type |

- A `hug` part must give itself a width, for example `width: min(420px, 100%)`, because `container-type` alone would collapse it.
- Size with container units (`cqi`) and `clamp()`, never with viewport units: the part may sit in a small box on a big page. Use `@container` for reflow.
- Typefaces: only names from `lib/fonts.mjs`, listed in `meta.fonts`. Always end the stack with `sans-serif`, `serif` or `monospace` after the named face. No system fonts by name. Set width with `font-stretch`.
- Motion: animate `transform` and `opacity` (also `filter`, `clip-path` and `mask` when the effect needs it). Easing chosen by hand, never the default `ease`. Every state change is interruptible.
- `@media (prefers-reduced-motion: reduce)`: same result, no travel, 150 ms at most, nothing looping.
- Visible `:focus-visible` on everything that can be focused, in the part's own style.
- Text contrast 4.5:1 (3:1 for text over 24 px). Touch targets 40 px or more.
- **Your colour is a fallback, the page wins:** `--ground: var(--mt-surface, var(--your-setting, #hex)); --signal: var(--mt-accent, var(--your-other-setting, #hex))`. Scripts read the derived variable (`--ground`), never the setting.
- **Ink that turns by itself:** `oklch(from var(--ground) clamp(.06, (.565 - l) * 100000, 1) 0 0)`. The steep factor matters: with 40 or 100 a ground near the middle gives grey letters on grey. For small text use pure black or white and the turning point .565; tints only on large text. A tinted ink reads safely only when the ground is below .45 or above .68.
- An accent used for letters can sit too close to the page's surface. Shift its lightness (`calc(l + var(--lift, 0))`, the script measures and sets it), never mix it with black: that kills the colour. `type/tucked-captions` shows how.
- A custom property holding `cqw` or `cqh` is worked out where it is USED, not where it is written: do not nest size containers around it.
- A rule that hides something in a small block has to be as specific as the rule that shows it: `.x__stamp > span { display: grid }` beats `.x__count { display: none }`.
- An element that moves on hover must not be its own hover target. Its `outline` hides behind an absolutely placed canvas: draw the focus ring with `::after`.
- Never the shorthand `font:` in a rule that also sets `font-stretch`.

## 5. script.js

```js
export function mount(root, options = {}) {
  let o = { stops: 12, ...options };
  // Build what is needed, listen on root, keep every listener, observer and frame request.
  return {
    update(next) { o = { ...o, ...next }; /* apply live, without a restart where possible */ },
    destroy() { /* remove everything, and put the markup back as it was found */ },
    replay() { /* motion parts only: play it again from the start */ },
  };
}
```

- `mount` may run twice (React does this in development): after `destroy` the DOM must be as it was, so a second `mount` works.
- Plain JavaScript, no libraries by default. `three` (0.188.0) only when real 3D geometry is needed; `gsap` (3.15.1) only when it earns its size. Declare in `deps` and import with a normal `import` line at the top. For shaders write raw WebGL2.
- Draw frames only while something moves and the part is on screen (IntersectionObserver). At rest, no loop, unless the thing itself is continuous, such as fire or rain. Cap canvas resolution at 2x.
- Size canvases from the root with a ResizeObserver, never from the window.
- **Never take a size from `getBoundingClientRect()`.** Blocks fly, stretch and turn on this site (the fitting room, the intro), and a part that measures itself at that moment keeps the wrong size for good: nothing tells it that the movement is over. For the size of a box use `parseFloat(getComputedStyle(el).width)` / `.height`, `offsetWidth` / `offsetHeight`, or the size the ResizeObserver hands over. For the width of words divide by `root.getBoundingClientRect().width / root.offsetWidth`. `getBoundingClientRect()` is only for where the pointer is. Test: `node scripts/moving.mjs <slug>` must print ok.
- **The block decides the height.** On a website your part stands in a block of any height from 200 px up; its own `min-height` only counts when it stands alone. Scale with the smaller of width and height, so nothing is cut off at the bottom.
- **A block can have no size yet** when `mount` runs (a tab in the background, a page that is still being laid out). Then do nothing and wait for the ResizeObserver; never divide by a width of 0.
- **A part starts when it comes near the screen.** On a website the engine calls `mount` only when the block is within about half a screen of the view, so nothing may depend on having run before.
- If WebGL is missing, show a still version in CSS. Free the context in `destroy` (`WEBGL_lose_context`), and draw on a fresh canvas at every `mount`. A browser keeps 16 live 3D drawings for a whole tab and takes the oldest away after that: at most two per part.
- **The page always keeps its wheel.** A wheel listener is `{ passive: true }` and never stops the page from scrolling. Where the page scrolls (`document.scrollingElement.scrollHeight > clientHeight`), follow the scroll; where there is nothing to scroll, as in a small preview, a turn of the wheel may move the part.
- **Work longer than about 8 ms is cut into slices** (a generator run for a few milliseconds per frame), painted beside the page and put on it in one go. Nothing else on the page may wait for a part that is getting ready.
- `update` runs after any control changes and after the page palette or typeface changes, so read colours and fonts again there (`getComputedStyle(root)`). When a text control changes, the bridge has already replaced the text of the `data-text` element: if your script had split it into letters, split it again. When a picture changes, its `load` event fires on the same `<img>`.
- When a visitor changes one of your settings on the part itself (drags the sun, turns the dial), say so: `root.dispatchEvent(new CustomEvent('matter:value', { bubbles: true, detail: { values: { hour: 57 }, own: true } }))`, at most once a frame. The dial on MATTER's page and the page colours that use `{hour}` follow. Send `own: false` while you only move towards a value that came from `update`. See `parts/colour/colour-by-the-hour/script.js`.
- Text you split into letters: keep the original words in a variable, never read them back from your own pieces, and leave one readable copy for screen readers.
- A page typeface may have no width axis. Measure again when the family changes, and still fit.
- Pointer and keyboard reach the same result. (A purely decorative reaction to the pointer needs no key.) Dragging something also works with arrow keys. State is announced with the right ARIA.
- **Your code will run on somebody else's site.** Pictures then come from another address: write `new Image()` with `crossOrigin = 'anonymous'` before `src` whenever a picture goes into WebGL or is read from a canvas. `npm run test:copies -- <slug>` opens the copy from another address.
- **Two things that cost whole frames without showing up in the script's own time.** (1) Drawing a photograph from its `<img>` on a canvas again and again at changing sizes: the browser unpacks and rescales the file each time (annotated-object: 233 ms a frame, 17 after). Draw it once into a canvas of its own and draw from that, with `imageSmoothingQuality = 'low'` while it moves. (2) `clip-path` or a mask round elements that have layers of their own (`will-change`, a canvas) inside a 3D scene: every one is drawn off screen first (shatter: 12 late frames a run, 1 after). Cut only what lies still; draw a moving shape once into a canvas and fade that.
- No `console`, no global variables, no network requests, no `innerHTML` from options, no timers left behind.

## 6. Parts that wrap or dress other things

- **`"slot": true`** for treatments that work on anything: most effects, motion, interaction, and materials. The markup marks the replaceable content, and the root's own rules must only do the treatment, never set the demo's padding or colours:

```html
<div class="mt-tilt"><!--slot--><img …demo content…><!--/slot--></div>
```
  On the canvas the visitor puts any other part inside. The root must pass its size through: `display: grid; width: 100%; height: 100%`, child `min-width: 0; min-height: 0`.

- **`"page"`** for parts that can dress a whole page: every type and colour part, most materials and backgrounds.
```json
"page": { "tokens": { "--mt-bg": "{ground}", "--mt-ink": "{ink}" }, "layer": false }
```
  `{key}` is replaced with that control's value plus its unit. `layer: true` (backgrounds) places the part's own markup behind the page. Set the ink tokens too, so text stays readable on it.

## 7. Prove it

```
node scripts/look.mjs <library>/<slug>
```
**The tool finds broken things. It cannot see ugly things.** One of the samples passed while it showed "ROOMMAKESOMERO". Only your eyes catch that, so open every sheet.

One command checks the rules, renders the part, its React copy, a narrow box, two page palettes, the demo action frame by frame, reduced motion, and a double mount, then writes one contact sheet to `.cache/look/<slug>.jpg` and prints what is wrong. Open the sheet and judge it honestly against `meantToBe`. Fix, look again. A part is finished when the tool prints `PASS` and you would sign it.

Then run `node scripts/controls.mjs <library>/<slug>`: it moves every control to its limits and shows what each one does (`.cache/look/<slug>-controls.jpg`). A control that only shows while something moves gets `"acts": "motion"` in meta.json and is filmed instead. One that only shows in a certain state names it, `"with": { "state": "Over" }`, and is tried there. Then `node scripts/look.mjs <library>/<slug> --close`: real pixels, and the part beside the award sites (`-close.jpg`, `-versus.jpg`). Open all four pictures.

While working use `--quick` (the part and its demo action only, a few seconds). `--steps '[…]'` runs your own steps and frames, and `{"crop":[x,y,w,h]}` shows a piece at real pixels (see the top of the file). `--fps` measures the demo action: `workPerFrame` is the page's own processor time per frame (8 ms or less is good) and is true even while the Mac is busy; frames per second are measured for all parts at the very end. Use it once, at the end, for anything that draws on a canvas.

The Mac is small and shared. Never run more than one check at a time, never start a server, never install anything, never edit files outside your own part folders, `studio/parts/<slug>.py` and `public/assets/parts/<slug>/`.
