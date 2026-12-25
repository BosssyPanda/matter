# Gallery score

Layout D is fixed. This file says how it arrives, answers, changes and feels. Every number is an estimate to be measured on the M2.

## The idea

The gallery is one poured floor under a fixed sun. Scrolling is walking: native scroll, no smoothing, parallax or reveal. Everything you pass is already laid. Hits happen when you cause them (rail key, opening a part, coming back), plus one gift: each library plate slams down once per browser the first time you walk into it.

**The moment:** press the Motion key. It sinks flush. 40 ms after release the cobalt Motion plate falls 900 px in 150 ms, the screen holds two frames, dust blows out, and the first row of live parts hops 3 to 4 px while their own dials keep running. Quiet in 550 ms.

## Floor rules

- Grid: 12 columns, 16 px gutters, 24 px margin, content max 1680. Column = (W-48-176)/12 = 101.3 px at 1440. Row unit = 0.77 x column (78 px), plus 16 px per extra row. 8x6 = 922x548, 4x5 = 453x454 (measured from picture D). Below 1100 px: 6 columns, spans halved and rounded up. Below 720: one column, rail becomes a 44 px strip.
- Packing: shelf, top-aligned, first fit with lookahead 3, by arithmetic from registry sizes. Gaps stay bare concrete. No `getBoundingClientRect` while scrolling.
- Heights (SITE.md): slabs 40, plates 22, rail keys 40 (face 52 px tall, 108.7 px wide, 8 px joints), pressed 4. Shadow 1.02 x height, colour #7D878E.
- Names carved on the floor under each slab: ink #2A2E30 (8.3:1), not the picture's grey. Headline "Everything works. Go on." ink #5B6264 (3.7:1, large text). Both engraved (dark line upper left, light line lower right). Deliberate change: contrast.
- Slab = the part's face plus a 48 px apron: carved name, one link.
- Counts "07 / 09": Science Gothic, width 125, tabular figures.
- Home: engraved "MATTER" link at the right end of the headline row.

## Slab life (never empty)

| Tier | Distance outside viewport (d) | Shows | Engine block |
|---|---|---|---|
| COLD | d > 1800 | exact footprint box, library finish as background | no |
| LAID | d <= 1350 | finish, then still (webp, 1.5x, decoding async) | yes, at rest |
| WARM | d <= 450, max 3 | iframe loaded, hidden, `matter:pause` sent | yes |
| LIVE | in view, max 10 | iframe shown, `matter:resume` sent | yes |

Leave LIVE/WARM only past d > 900; leave LAID only past 1800 (hysteresis). Tiers recomputed per rAF by binary search over precomputed top edges; DOM written only on a change. Swap still to iframe on `matter:ready` plus one rAF, same pixels; no ready in 1500 ms means keep the still, retry once at 3000 ms. Over 10 in view: nearest the centre run, the rest keep stills. Wake only below 1500 px/s. A flick never waits. Sleeping: iframe removed, still kept. Hand-used values persist in `sessionStorage`, resent as `matter:values`. Each library section: `content-visibility:auto` with arithmetic `contain-intrinsic-size`.

## The beats

| At | Length | What the visitor sees | How (engine calls) |
|---|---|---|---|
| 0 ms | until 300 ms | Concrete, real-text headline, rail keys as `#lib-x` links, two stills. Works without script. | SSR + CSS. Preload concrete, one Science Gothic subset (`font-display: swap`), two stills `fetchpriority=high`. CSS stand-in shadow `41px 41px 0 #7D878E` on first-screen slabs. Target: LCP < 1.5 s. |
| ~300 ms | 1 frame | Lights come on: true shadows and worn edges replace the stand-ins in one frame. | `put` rail keys + first slabs; remove stand-ins in the frame of the first `paint`. dpr cap 1.5. |
| first visit ever | 850 ms | Rail keys fall left to right, one hit each. Later visits: no drop. | `drop(id,{delay:40*i})`. 150 ms fall, 33 ms hold (engine), grains scaled by `weight`. Flag `matter.walked`. |
| walking | continuous | Nothing arrives. The rail's 41 px shadow slides over slabs beneath. | One passive scroll listener; per rAF read `scrollY` once, `scrollTo(y)`. Rail is `position:sticky; top:12px`, re-fed as scroll+12. |
| plate top crosses 85% of viewport, first time in this browser | 190 ms fall + 450 ms dust | The library plate slams onto its slot; the key hops. | `drop(plate,{delay:0,weight:.5,kick:0})`, `hop(key,260)`. Hidden only while below the line. Bit mask `matter.seen`. Velocity > 1500 px/s at crossing: plate just lies there, bit not set. |
| plate top crosses 40% of viewport | 1 frame | Key presses flush (4 px), previous key hops once. "NN / NN" on the pressed key. Count follows the slab centre crossing 45% of height; digits do not animate. | `put(key,{height:4})`; `put(prev,{height:40})`; `hop(prev,260)`. If `put` rebuild costs > 1 ms, add negative `lift` (below). |
| rail key pointerdown | 60 ms | Key sinks. Leaving the key before release cancels. | `put(key,{height:4})`; on cancel `put(key,{height:40})`. |
| rail key release | 40 ms delay, 150 fall, quiet at ~520 ms | Instant jump (never smooth): plate top lands at y = 112, clear of the rail shadow. Plate slams; first row hops. | `scrollTo`, register LAID window synchronously, `drop(plate,{delay:40,kick:1})`. Always plays, also on repeat visits (user caused). New press mid-fall: `remove` + re-`put` plate, last press wins. URL `replaceState('#motion')`. |
| apron hover | 90 ms | The whole slab lifts 6 px, name gains an engraved arrow. Slab face: nothing. Hover media only. | `lift(slab,6)`; leave: `lift(slab,0)`. |
| apron press | 60 ms | Slab sinks back to rest. Opens on release inside; sliding off cancels. | `lift(slab,0)`; navigate on `click`. |
| open | ~160 ms to route, <600 ms to usable | Wall lifts away: pressed slab first, others after `min(120, distance/10)` ms. Router fires at +160 ms; destination big block drops. | `leave(clicked,{delay:0})`; `leave(id,{delay})` for each engine block; route prefetched on apron `pointerenter`/focus; destination `drop('big',{delay:0})`. Save `history.state={y,lib,slug}`. |
| return (Back, Escape, "Gallery") | quiet at ~330 ms | Wall back at the same pixel, already laid; only the slab you came from falls into its slot. Dial is where you left it. | `history.scrollRestoration='manual'`; `useLayoutEffect` `scrollTo(y)` before paint; all blocks `put` at rest (still-mode path), `drop(slug,{delay:80})`. |
| deep link `/gallery#slug` | same | Slab centred at 40% of height, one drop. | y computed arithmetically. |
| tab hidden | n/a | Nothing runs. | `visibilitychange`: `matter:pause` to all. |

## Sound

Off until the visitor presses the one Sound key (right end of the headline row, remembered). Synthesised, one sound per hit, never per hover or scroll: plate slam = sine 110 Hz falling to 50 Hz over 120 ms plus 40 ms noise at 400 Hz, pitch +/-8%, volume 0.3, noise band by finish. Key and apron presses: quieter 40 ms knock.

## Interruptions

| Event | Result |
|---|---|
| Second rail press during a fall | First plate removed; new one starts; last press wins; nothing restarts from zero. |
| Rail press or Back during open | Ignored or queued; navigation always completes, then the return beat plays. |
| Resize | Rects recomputed, `resize(w,h,dpr)`, same scroll fraction. |
| Two frames > 20 ms | WARM cap 3 to 0, dpr 1.5 to 1.0; recover after 3 s under 14 ms. |

## Keyboard

Skip link first. Rail is one tab stop; arrows, Home, End move; Enter jumps. Per slab: the part's own controls, then the apron link. A sleeping slab is focusable and wakes at once on focus. Focus ring everywhere: `:focus-visible`, 3 px #FFC400, offset 3 px, 2 px #101112 gap, square. Focus inside an iframe: ring drawn on the slab (`blur`, `document.activeElement`). `aria-current="location"` on the current key. Escape is not heard inside an iframe: exit by Tab to the apron. On the component page Escape goes back.

## Reduced motion

`createStage(..., {still:true})`: drop, leave, hop, lift, kick resolve at once; no dust, no hold. Jump, open and return are hard cuts. Key heights still snap (state, not motion). Self-running parts (Motion, Effects, Backgrounds, flagged others) show their still and a 44 px engraved "Run" key that posts `matter:replay` once. Hand-used parts run.

## Budget per frame (60 fps = 16.7 ms)

| Slice | While walking | At rest |
|---|---|---|
| Engine | <= 9 ms (home hero: 8 to 11 with fewer blocks; prove it) | 0 |
| Parts | <= 4 ms | own only |
| DOM writes | <= 1 ms | 0 |
| Main thread p95 | <= 14 ms, none > 20 ms | idle |
Caps: blocks <= 28 (12 keys, 1 to 2 plates, ~14 slabs), live <= 10, warm <= 3. Stills ~60 KB; first screen images < 150 KB. Script < 300 KB gzip. CLS 0.

## Against the twelve looks and SITE.md

| Check | Status |
|---|---|
| 1 One swap re-dresses the page | **Broken here, on purpose.** The wall has no swap; type and colour parts stay inside their slab. The component page keeps the swap. |
| 3 and 4 | Jump quiet < 550 ms, open usable < 600 ms, neighbours hop; no fades, wake is pixel-identical. |
| 5 to 8 | Yes: materials, own site, picture first, sound off. |
| 9 Name as blocks | **Not on this page** (picture D has none); engraved text link to home. |
| 10 to 12 | None of the rejected looks; laptop first; name, question, count only. |
| SITE.md contrast 4.5:1 | Picture D's grey carving fails; darker ink used. |

Left out: smooth-scroll library, custom cursor, face hover lift, iframe morphing, consent banner.

## Engine and project additions (smallest)

1. `drop(id,{delay,weight=1,kick=1})`: scale grains and kick for plates and keys.
2. Negative `lift` (spring below rest, clamped to height minus 4) so a pressed key does not rebuild its mesh. Only if a `put` height change costs > 1 ms.
3. Shared preview bridge in `public/parts/<slug>.html` answers `{type:'matter:pause'}` / `{type:'matter:resume'}` (gate `requestAnimationFrame`, pause CSS animations). Add to `PART-CONTRACT.md`.
4. 106 stills at 1.5x of each slab do not exist. A build script renders them from the iframes.
5. Registry flag `selfRuns` per part (default by library).

## Twelve checks a judge runs with a camera

60 fps screen recording, M2, 1440x900.

1. **First frame.** Reload: headline and two slabs readable by 1.0 s; no loader or cookie box.
2. **Lights on.** At ~300 ms shadows change in one frame; no blank slab in any frame.
3. **Fling.** Drag the scrollbar top to bottom in 3 s: no frame with a slab that is neither finish, still nor live; CLS 0.
4. **Shadow lag.** At 1000 px/s the canvas shadow edge is within 2 px of its slab, or the CSS stand-in is on.
5. **Rail press.** Release to impact <= 220 ms, quiet <= 550 ms, two held frames, first row hops.
6. **Where am I.** 20 random pauses: one pressed key, right name, right "NN / NN", 20 of 20.
7. **Use, not open.** Drag the Rotary selector past the slab edge: dial turns, slab moves 0 px, no navigation.
8. **Door.** Apron hover lifts the slab 6 +/- 1 px in 90 +/- 30 ms; slide-off cancels; release opens.
9. **Round trip.** Dial to Gloss, open, Back: same scrollY to the pixel, dial still Gloss, only that slab falls, quiet <= 330 ms.
10. **Budget.** 10 s trace with 8+ live parts: p95 frame <= 14 ms, at most 1% over 20 ms, <= 28 blocks, <= 10 iframes.
11. **Less motion.** OS setting on: zero travel frames in every action, every state still changes.
12. **Keys and silence.** 30 Tab stops: #FFC400 ring in every frame, no trap, rail is one stop; audio silent until Sound is pressed.
