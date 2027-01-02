# How an app part is made

**First read `docs/NOT-AI.md`. Nothing may look made by AI: count, swap and blind check every part before you hand it in.**

App parts are the working parts of an app: fields, choices, dates, buttons, tables, dialogs, messages, frames, pieces, charts, chat, shop, people, media, screens, icons, sounds. Each one is built once, solid, in the look **Signal**, which the founder picked on 2 January 2027 (it took the place of Keys: a dark housing with ivory keys, which judges took for AI work). All parts wear the same style at the same time, so a whole app fits together. Finished example, read it completely first: `parts/choices/select`.

A part is the same folder of four files as every part (`docs/PART-CONTRACT.md` counts, except what is said here). What differs:

## 1. The look: Signal

Like the signs at a station: **black boards on one strong colour** (every kind has its own, `lib/keys/looks.mjs`), large narrow letters, thick rules, **square corners, no shadow, no gradient**. What is chosen or pressed turns round: white on black, or the loud colour. One level of box at most. Nothing else: no thin outlines round things, no glow, no see-through panels, no pills, no little badges for decoration.

You never write a colour, a shadow, a corner or a typeface by hand. You write the word:

```css
.mt-tag-field { @keys part; width: min(calc(420 * var(--u)), 100%); }
.mt-tag-field__key { @keys key, small; }            /* key, then what kind: strong, quiet, danger, small, large, round */
.mt-tag-field__box { @keys well; }
.mt-tag-field__box input { @keys input; }
```

`lib/keys/looks/signal.css` holds the recipes (`lib/keys/recipes.css` is the grey kit under it, kept for comparison; `MATTER_LOOK=` with another name builds another look for a picture): **part** (always on the root) · **key** with **strong, quiet, danger, small, large, round** · **word** (words that can be pressed) · **thumb** (the grip of a slider) · **well, input, window** (large black place), **slot** (rail of a slider or a switch) · **panel, pop** (what comes in front), **line** (a rule), **row, picked** · **big, title, name, label, help, wrong, number, icon, lamp, disc** (a square in `--lamp`), **code** (Sometype Mono), **hidden**. Read that file; a recipe brings its own hover, press, focus and switched-off states. If something is missing in it, say so in your report, do not invent a second look.

- Whole pieces that several parts share come with one line at the top level of style.css: `@sheet menu;` (also `wait, field, options, month, table, modal, chart, rich`; `lib/keys/sheets.css`). They write classes that start with your own.
- `lib/keys/expand.mjs` turns recipes, sheets, signs and helpers into plain code; a part that leaves this site needs nothing of ours.
- Colours only as the names that `part` sets: `--ink, --soft, --faint, --key, --key-ink, --quiet, --quiet-ink, --strong, --strong-ink, --mark` (what is chosen, numbers, the caret), `--loud` (the colour of the kind, on black), `--rule`, `--hot`, `--hot-ink` (pointed at), `--good, --bad, --wait, --danger, --well, --panel, --house, --focus`. Text on a panel: `--soft` gets lighter by itself.
- **Every length is `calc(n * var(--u))`**: `--u` is one px of the design at 17 px letters. Then the same part is right at 14, 17 and 26 px. Only hairlines are `1px`. In a script: `9 * unit(root)`.
- Type: **Saira**, narrow, comes with the look: never name a typeface yourself. Text at work is 18, labels 15, never below 13. Numbers with `@keys number`.
- The look takes ring shadows, plain gradients and hard white or grey out of your own rules. So: edges are borders or `outline: … solid var(--focus)`, colours are names.
- Signs: `{{icon:calendar}}` in the HTML, `'{{icon:check}}'` in the script, with `@keys icon;` on the svg. Names: `lib/keys/icons.txt`. A sign without words needs an `aria-label` on its button.
- Movement is short and heavy: 90 ms down, 160 to 260 ms for things that come and go, `var(--go)` or, for something that drops into place, `var(--drop)`. A thing comes from where it was called. Nothing moves by itself, except what shows waiting.

## 2. It really works

- The right HTML first: real `button`, `input`, `label`, `table`, `dialog`, `fieldset`. A part inside a form gives its value to the form (`name`, a hidden input if needed).
- The keyboard follows the ARIA Authoring Practices for that pattern exactly: which key does what, where the focus goes, what is announced. Write the pattern's name into `source.observation`.
- What comes in front opens in the browser's top layer: `popover="manual"` with the helper `float`, or `<dialog>` with `showModal()`. Never z-index fights, never cut off by a box.
- Helpers: `import { float, leave, rove, typed, drag, run, flip, days, tell, say, unit, names, parts, calm } from 'keys';` as the first line of script.js. They are written into the part when it is built (`lib/keys/helpers.js`, read it). No other imports, no renaming. More of them: `menu, readMenu` (lists of actions), `pickList` (options with search), `month` (a month to pick from), `readTable, cellText, tints` (tables), `carry` (move a row with pointer and keys), `modal` (what stands in front of everything), `places` and `signs` ("Group: Name =number (sign), …; next group"), `paint` (colours code), `readRows, scale, figure, chart` (charts, with their table for readers), `rich` (a little writing with **fat**, `code`, lists and links → real elements, never markup from outside).
- Every change of value: `tell(root, value)` (the event `mt-change`), at most once a frame.
- All states exist and are looked at: empty, filled, wrong (with a sentence that says what to do), busy, switched off, very long words, very many entries, one entry, none.
- Text from settings goes in as text (`parts('span', {}, text)`), never as markup.
- Contrast 4.5 to 1. Keys at least 40 px high at work, 24 px in dense tables. Focus is always visible.
- Works at 320 px width: it wraps or scrolls inside itself, nothing is cut off.
- Safari: `popover`, `dialog`, `color-mix`, `:has()` are fine. `AbortSignal.any` is fine. No `field-sizing`, no anchor positioning, no `interpolate-size`.

## 3. Words

Every part shows another piece of plain working life: a tyre shop, a ferry line, a school kitchen, a driving school, a swimming club, a hardware store, a car park, a moving firm. Never pottery, kilns, glazes or a workshop (the library was full of them), never the word "sample". Prices in euros or dollars, days in January 2027. No company names, no invented persons with full names (first names only: Ada, Bo, Cleo, Dan, Edda, Finn, Gus, Hana), no figures that pretend to be real results. Short, plain, friendly. Buttons say what happens: "Add order", not "Submit".

## 4. meta.json

As always, with these differences: `library` is one of the app kinds, `std` and `name` are the plain name ("Date picker"), `fit` is `hug` (the part has its own width) or `fill` (tables, frames, calendars that take the room), `stage` is always `{ "bg": "#222326", "ink": "#ebe8df" }` and `fonts` is `["Schibsted Grotesk"]` (both are left from the old look and are overruled by Signal, keep them as they are), `page` is `null`, `slot` is `false`. Three to seven controls: what somebody who builds an app would really set (label, entries, state, limits). Never colours: the style does that for all parts at once. Each setting changes something you can see at rest; one that only shows in movement is named in the bundle's `moves` (in meta.json: `"acts": "motion"`) and is filmed instead. What changes nothing you can see is an option with a good default, explained in the comment above `mount`. Lists are written in one line: `;` between rows, `,` between small things, ` / ` between fields, `=` for a value, brackets for a state.

`preview` is the picture of the part, alone and large on the colour of its kind:

```json
"preview": { "size": 26, "at": "start center", "room": "84px 56px 48px", "values": { "open": true } }
```

`size`: its letters in px, so that the part fills 55 to 80 % of the picture's height or width (small things 30 to 44, whole tables 17 to 20). `at` and `room`: where it stands. `values`: settings only for the picture, such as an open list or a filled form. The picture shows the part at its best moment: open, filled, something picked.

## 5. Prove it

`node scripts/site.mjs <kind>/<slug> --size 1440x900 --wait 2500` and open `.cache/look/<slug>-site.jpg`; use it with the keyboard and look at the states; then `node scripts/check.mjs <kind>/<slug>` until PASS and CONTROLS WORK. Budget: 25 KB for the script with its helpers, 12 KB of your own code is normal.

## 6. What went wrong once and need not again

- `tabular-nums` makes commas, points and colons wide in Schibsted Grotesk: not on "1,220" or "08:10". `<i>` and `<em>` with words are slanted: `font-style: normal`.
- A part that is `hug` uses no `container-type` and no width in per cent; it needs `max-width: 100%` against long names. A root that is a grid needs `minmax(0, 1fr)`. Nothing sticks out of the root's box: badges need padding there.
- Words may not be half faded 500 ms after opening (the check reads their contrast then): let them glow in the mark's colour and cool down.
- A rule for reduced motion repeats the very same selector, or it loses.
- When somebody opens or shuts a part by hand, `o.open` follows, so that `update({ open })` still works.
- Outside of the part look with `root.getRootNode().querySelector(…)`, never `document.querySelector`.
- A picture that a script draws from needs `crossorigin="anonymous"`; no `<img>` without a real address in the HTML; an image setting has target `image` and an `<img data-image="key">`.
- An address may not be the name of a kind (`/parts/messages` is the kind Messages).
- One axis in a chart, never two. A colour belongs to a line, not to its rank. Words are never written in a line's colour. Dashes are only for goals.
