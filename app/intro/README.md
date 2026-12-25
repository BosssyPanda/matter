# The home page intro

One fixed stage, cranked by the scroll position. Scenes: first screen, what it is, 12 worlds, ending (doors).
Between two scenes lies a passage (0.75 screen). `engine.ts` runs it; scene 0 holds 0.15 screens, what 0.6, each world 0.5, the ending 1.0.
Phones, short windows and reduced motion get no film: the same markup stands as a column (everything film-only is under `.film`).

## Who edits what
| You | Files (nobody else touches them) |
|---|---|
| A world | `worlds/<kind>.tsx` + `.css`, `passages/<kind>.ts`, the part and words in `worlds.ts` |
| The first screens | `first/` |
| The ending | `ending/` |
| Shared | `kit.tsx`, `act-kit.ts`, `types.ts`: add, never change |

## What a world gets
- **enter**: the world is server-rendered, `WorldProps {def, lib, part, index}`. Use `WorldRoot`, `Frame` (a part in a block), `Say` (words). The part is mounted by the engine into the `.slot` (iframe, at most 3 awake).
- **act**: `export const act: Act = async (c) => {...}` runs on arrival, 3.2 s at most. `c.part` moves the pointer in the part (`move down up click press at find box send replay`), `c.wait(ms)`, `c.frames()`, `c.hit({x,y,amp,dust})` for a kick, `c.signal`, `c.cleanup(fn)`, `c.go(href)`.
- **pointer**: slots ignore the pointer while `data-state="acting"`. After the act (`live`) pointer, click, drag and keys reach the part. The wheel always scrolls the page, over a part too. `c.forwardPointer()` makes the part follow the pointer anywhere on the screen.
- **leave**: `c.cleanup` runs, the part is dropped from the DOM when it is two scenes away.
- **size**: `c.size` is the box, `c.fast` is true when the visitor scrolled in fast (do the end state at once, no waiting), `c.still` is reduced motion.
- A world may do: anything inside its own scene and its `.fx-host`. It may not: read or write another world's markup, scroll the page, call `matter:*` on other parts, add a script tag, use text under 17 px, use a frosted or glowing look.

## Passages
`passages/<kind>.ts` default-exports `{ build?(host), draw(t, c), hits? }`. t runs 0 to 1. `c.from` and `c.to` are the two scenes, `c.rack(i)` gives the key box of kind i, `c.put(el, style)` styles an element and the engine clears it on the next frame. `hits` are moments (0 to 1) that kick the stage when you scroll forward. Draw must be pure: same t, same picture.

## Swap a part
`worlds.ts` is the one place: `part` (slug) and `view` (`alone` or `site`). Missing slug falls back to the first part of the kind.

## Look at it (one command each, from the project folder, dev server on 4409)
- One world after its act: `node .cache/intro/cam.mjs world colour --out .cache/intro/colour.jpg`
- One passage at 40%: `node .cache/intro/cam.mjs passage colour 0.4 --out .cache/intro/p.jpg`
- Speed through everything: `node .cache/intro/cam.mjs measure`
  Options `--size 1920x1080`, `--reduced`, `--url`. The address `/#colour` jumps to a world, `/#doors` to the ending.
