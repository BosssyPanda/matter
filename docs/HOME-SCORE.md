# Home score

Layout A, 1440x900, one screen. Every number is a starting value to tune by eye and trace; none is measured yet.

## The rule

Every touch is a hit. A hit sends a floor wave at 3600 px/s. Each object changes when the wave reaches it, in its own kind of move. The opening is this rule played once; every library swap is it played again. Words never change. Nothing fades, floats or bobs. Freeze ranks by size: the frame holds longest, the rack not at all.

## Engine calls and the smallest additions

Existing in `stage.js`: `put`, `drop`, `leave`, `flip`, `lift`, `hop`, `whenStill`. Wave 3600 px/s, fall 150 ms from 900 px, kick capped at 9 px.

| Addition | What it is |
|---|---|
| `strike(x, y, force)` | A wave with no falling block (one `waves.push`). |
| `after(sec, fn)` | Timer counted in `step(dt)`, so it freezes with the hold. Cuts text when the wave arrives. |
| `drop`/`flip`/`leave` option `{hold, quiet, kick}` | Replaces the fixed hold. Holds take the max, never add. `quiet`: no hold, no kick, 10 grains. |
| Queue on busy | A verb sent to a block in `fall`, `flip` or `leave` runs when it lands. One pending verb per block. |
| `slide(id, {to, time, delay})` | Face moves to a new rect, ease-out, no overshoot. Falls back to `leave` + `drop` if the path crosses another final rect. |
| `tilt(id, ax, ay)` | The wobble spring restores to a target angle, not 0. |
| Letter hit areas | Six transparent real-text spans over the letters. |

## Opening (T = first painted frame)

| At | What | Call |
|---|---|---|
| T | Whole page printed flat: MATTER in #5E6468, carved lines, red #DE2A17 Start plate, 12 rack faces in flat finish colours, frame showing the sample page. Each object has a 2 px #7D878E outline "decal" on the floor. Real text from byte one. No loader or banner. | Plain HTML/CSS, one preloaded display font subset, `font-display: swap`. |
| T to T+120 ms | Nothing moves. Gate: canvas and basalt map ready; after T+400 ms start anyway. Never wait for the iframe. | `whenStill()` |
| T+120 to T+545 | M A T T E R fall 55 ms apart. Lands 270, 325, 380, 435, 490, 545 ms. Hold 33 ms on M and R only. | `drop(id,{delay:.12+.055*i, quiet:i%5!=0, hold:.033})` |
| T+270 to T+420 | Four carved lines cut as the wave passes: 5 hard steps top to bottom, about 30 ms apart. A class swap, no animation. | `after(d/3600, cut)` |
| T+300 | Start falls, lands T+450, hold 33 ms. | `drop('go',{delay:.3,hold:.033})` |
| T+400 | Frame falls, lands T+550. One combined freeze 67 ms, kick 9 px, 60 grains. The live page is on its face already. | `drop('live',{delay:.4,hold:.067,kick:9})` |
| T+560 to T+1150 | 12 rack blocks land left to right 40 ms apart, quiet, 1 to 2 px hop ripple. | `drop(id,{delay:.56+.04*i, quiet:true})` |
| about T+1450 | Still. No frames drawn. Usable from T. | `busy()` false |

Input during the opening: waiting objects land together 150 ms later, the pressed one first. Repeat visit (localStorage flag): letters and frame land together at T+120, 420 ms total, one 33 ms hold, kick 5 px. Always opens plain, never a restored build.

## Rest

Nothing is drawn. One exception: a distant tremor once per visit after 60 to 110 s without input, never while hidden. `strike(1640,1100,.25)`, rack hops 1 to 3 px, kick 3 px, silent.

## Hover, press, focus

| Target | Hover | Press | Keyboard focus |
|---|---|---|---|
| Letter | `lift` 3 px in 90 ms | On release `hop(id,260)`, `strike` force .25, neighbours hop 1.5 px. Not a tab stop. | none |
| Start | `lift` 6 px | Down: `lift(0)` in 60 ms, shadow collapses. Release: hop, then page leave. | 6 px lift plus ring |
| Frame | Nothing. The part inside answers. | Passes through. | Ring on the frame (`:focus-within`) |
| Rack block | `lift` 6 px; also `world.prepare()` and prefetch the part iframe | Down: `lift(0)`. Release: swap. | 6 px lift plus ring |

Ring: 3 px #FFC400 plate, 2 px #101112 outer edge, offset 3 px, square, `:focus-visible` only. The dark edge carries 3:1 on concrete.

Start chosen: it hops, the other 19 objects `leave` 15 ms apart, navigate after the last, about 330 ms. Reduced motion: instant.

## The swap (T0 = release)

1. T0: chosen block hops, `strike` at its centre. Wait at most 250 ms for assets warmed on hover; no spinner.
2. Each object changes at T0 + distance / 3600: letters and Start `flip` 0.30 s, rack 0.26 s. The face changes in `onTurn`, read from the newest target.
3. The frame never flips in 3D. On the last landing's 33 ms hold it takes tokens (`matter:tokens`, `matter:values`) or, when the part replaces the content, does `leave` + `drop`.
4. Chosen block stays raised 8 px; its label flips to the part name.
5. Done by about 700 ms (farthest object 1300 px: 361 + 300 ms).

| Library | Letters | Rest of stage | Frame |
|---|---|---|---|
| Type (elbow-room) | Re-cut in the part's letter set (anybody, bagel, big-shoulders) while off stage: each leaves 55 x i ms, new one drops, M at 320 ms, R at 595 ms with hold | Carved lines, Start label and rack labels re-cut as the wave passes | Takes the part's type tokens on R's hold |
| Colour (enamel-chart) | Turn to red enamel in the part's accent | Start and the Colour and Motion blocks re-tint | Takes `--mt-bg`, `--mt-ink`, `--mt-accent` |
| Materials (hammered-copper) | Turn to the part's material | Start, frame body and 11 rack blocks all flip; chosen block stays pale granite | Hops, takes tokens |
| Backgrounds (pool-floor) | Stay basalt | Ring of live floor grows from the block at 3600 px/s, hard edge, about 390 ms. Blocks hop as the edge passes. Stage shadows keep falling on the water. | Goes to flat ground so there is no pool twice |
| Layout (shifted-plates) | Stay, turn to brushed steel | Start, frame, rack `slide` to a hand-authored rect plan | Moves with the plan |
| Sections (grand-launch) | Weathered steel | Wave hop | `leave` + `drop`, 67 ms hold, 9 px kick |
| Navigation (hanging-signs) | Galvanised steel | Wave hop | Hops; the part's nav replaces the sample nav on the hold frame |
| Controls (rotary-selector) | Black rubber | Wave hop | Control mounts in the call-to-action slot, usable at once |
| Imagery (letter-windows) | Bottle-green glass | Wave hop | Swaps on the hold frame; headline is windows onto the image |
| Effects (reeded-glass) | Smoked glass | Wave hop | Effect amount jumps to 100, decays to default in 420 ms, squared curve |
| Motion (dead-drop) | Cobalt enamel | Whole page leaves in 3 groups (rack, frame and Start, letters), 40 ms apart, and re-arrives in reverse | Part supplies the verb (rise, slide, close) |
| Interaction (heavy-tilt) | Oxide rubber | All blocks rock 1.6 degrees toward the chosen block, then answer hover with `tilt` 1.5 degrees (letters 0.6) | Part inside as built |

Press the chosen block again: next built part in `ORDER` (`content/plan-4.mjs`), up to three; then plain.

## Interruption and plain

Newest choice wins; nothing restarts from zero. A generation counter is read by every `onTurn`. Moving objects finish, then are re-struck on landing. Running waves continue; a new one starts. After the third swap within 2 s: no hold, half kick, half dust. Escape or the fourth press: a fresh wave re-strikes only what changed, never rewound. Plain is the opening's final state, no decals.

## Reduced motion

`still:true`: no fall, flip, slide, dust, kick, hold, tremor, tilt, lift. A choice changes faces in place with one 120 ms opacity crossfade on changed faces only, never white or inverted. The opening is the printed page. Hover shows a 2 px #101112 inset edge.

## Sound

Off. A 44 x 28 px steel key right of Start, remembered. `AudioContext` is created on the first press, so the opening is silent. Synthesised: sine 110 Hz falling to 50 Hz over 120 ms plus 40 ms noise near 400 Hz. Stone dull, steel adds a 1.8 kHz ring, rubber 70 Hz no noise, glass a 3.1 kHz tick, enamel a 1.2 kHz clack. Pitch plus or minus 8 percent, gain 0.3, one sound per swap on the hold frame. Never on hover.

## Budget

| Item | Limit |
|---|---|
| Frame, JS plus draw | 8 to 11 ms; none over 20 ms |
| Governor | 5 frames over 20 ms in a row: DPR 2, 1.5, 1.25 |
| Frames at rest | 0 (pool floor: 30 fps, DPR 1, frozen when hidden) |
| Live iframes | 1; the floor layer is not an iframe |
| Script | under 150 KB gzip |
| Textures | basalt, red, then rack faces, after T; report total bytes against the 1.2 MiB goal |

Below the screen: nothing. The composition scales as min(W/1440, H/900).

## Against the twelve checks and SITE.md

| Check | Status |
|---|---|
| 1 whole page | Passes. Weakest on Sections, Navigation, Controls, Effects: letters re-finish, the frame carries the change. |
| 4 never fade | Broken only by reduced motion. Required by accessibility. |
| 6 no invented company | Frame labelled "Sample website", as drawn. |
| 8 sound | Needs one key; layout A has none, so the key is an addition. |
| SITE.md "at rest nothing moves" | Broken by the chosen pool floor and the optional tremor. |
| Heights | SITE.md: buttons 22. Look: frame 56, Start 44, rack 40, letters 110 to 130. Home follows the look. |

## Twelve camera checks (screen recording at 60 fps, pass or fail)

1. First recorded frame shows all five words, MATTER and Start building, readable.
2. Still within 1.5 s of that frame; no frame drawn for 2 s after.
3. A press 100 ms after the first frame produces motion within 100 ms.
4. Six letter landings 55 ms apart, plus or minus 1 frame; the frame landing freezes 4 identical frames.
5. Hover: a rack block rises 6 px in 90 ms plus or minus 2 frames, a letter 3 px; press sinks to the floor.
6. For each of 12 libraries, before and after differ in at least two of letters, stage, frame; the words match by OCR.
7. Release to last moving pixel is 800 ms or less; trace p95 frame under 11 ms, max under 20 ms.
8. Three different choices in 1 s end on the third within 700 ms of the last click, with no mixed state.
9. Plain returns within 0.5 percent pixel difference of the opening's final frame.
10. Keyboard only: reach all 12 blocks, choose, Escape; the ring is visible in every frame.
11. Reduced motion on: no object moves; the only change is a 120 ms opacity swap.
12. Sound off: silent throughout; on: one sound per swap within 40 ms of the hold frame; none before the first press.

## Open decisions for the founder

1. The sound key and an "All parts" door to the gallery both add to layout A. Recommend: key yes, door after the first choice.
2. Tremor at rest. Recommend: yes, once per visit.
3. Hammered copper has no finish in `BODIES`. Three webp maps are needed before the Materials swap can be shown.
