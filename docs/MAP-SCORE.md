# Map score: finding parts and mixing a website

Picked by the founder on 23 December at 23:20 from pictures and films of three versions: **version 1, The map**. Working sketch: `.cache/world/system-1/` (all rectangles are in `findRect`, `slotRect`, `mixRect`). Pictures: `/Users/ps/Desktop/Desktop - David T (2)/MATTER/choices/System 1 The map*.jpg` and `.mp4`. What they saw is what they get, only better.

The founder's words: "have the components, like the different categories in different parts of the screen, because right now just one continuous scroll may be kind of confusing to some." · "mash up and try out different features and the 12 different parts, like the avatar catalog from Roblox." · easy to use = "tap it, wear it" and "it starts for me". · "a brand new person… vibe coders". · "This website should be spectacle."

Two real pages with one set of twelve places: `/parts` and `/mix`. Base size 1440x900, one screen, no page scroll, right from 1280x720 to 1920x1080 (scale the whole board, as the sketch does). Below 900 px wide: one simple column that scrolls.

## `/parts`: the map
- Three columns of four plots (Look, Build, Life), every plot in its own finish, its best part **live** in it at 262x157 or larger. Plate with the name, the question, and how many parts (`4 parts`). Four or five small signal-yellow studs show the parts of the kind; pointing at a stud puts that part in the window, so a visitor can leaf through a kind without opening it.
- First line, top: **Every part, by kind. Press a kind to open it.**
- Press a plot: it grows into the middle (1128x666) with a hit, the other eleven are shoved to the edges as stones (Look left, Build bottom, Life right) and stay pressable. **No scrolling inside:** one part stands large and live at the left, usable, about 800 px wide; the other parts of the kind stand beside it as live tiles, pressing one swaps it in with a slam. Under it: its name, large; one plain line; three keys: red **Wear it**, steel **Its page** (`/parts/<slug>`), steel **Back to the map**.
- The address follows: `/parts#type`, `/parts#type/elbow-room`. Back in the browser closes it.

## `/mix`: the fitting room
- The website stands in the middle on a bolted steel frame, as large as possible: at least 860 px wide at 1440. The twelve kinds around it in the same places: Look left, Build bottom, Life right. Each shows its name, its question, and the yellow plate **Worn now** with the part's name.
- The website is `public/wear.html` (engine `lib/wear.js`, format and messages in docs/MASHUP.md): real page, live, scrolls inside its frame, twelve parts on it.
- **It starts for me.** First visit: *What are you making?* and three slabs, each with a small live finished website on it: **A launch · A shop · A portfolio.** Press one: it drops into the frame, dressed.
- **Tap it, wear it.** Press a kind: its plot opens in its own place, the others of its group make room. Its parts are live tiles. Tap one: the tile sinks, the website is hit from exactly that side of the screen and changes as a wave, done in 700 ms; the yellow plate turns over to the new name; the part worn before keeps a small steel mark **Before**, so one tap brings it back. Tap the worn one: it comes off.
- Sections can be worn several at a time (opening, story, price, questions, ending), always in that order.
- `#wear=<slug>` (from a part's page or the map) puts that part on at arrival, on the website you had, or on the launch if you had none. Your website is remembered on this computer and travels in the address, so it can be opened again or sent to somebody.
- **See it alone:** the frame grows until the website fills the window at its real size; one key brings the room back. Escape too.
- **Take the code:** the steel frame turns over, as on a part's page, and the code is on its back: Plain or React, the list of the twelve parts, one Copy key, one Save key (one file).
- **Start over:** back to the three slabs.
- First line, top: **Press a kind. Tap a part. Your website wears it.**

## Faults of the sketch to leave behind
Tabs and the first line overlap the shadows of their neighbours. The group name stands double under every kind. Empty dark space under few parts. Plots that sleep ("Hover to wake"): every plot on screen runs. Sections shows a finished page but nothing says you can wear more than one. Focus was hard to see on yellow.

## Speed
`/parts` with twelve live parts: under 300 KB of script zipped of our own, first screen drawn under 2.5 s, 60 pictures a second while a plot opens, nothing drawn at rest except what a part itself draws. Parts wake one after another (best first), never in one block of work over 50 ms. `/mix`: a tap answers within 100 ms, whole change within 800 ms.

## Proof
Film of: open a kind, leaf, wear, arrive in the fitting room, change three kinds, take one off, see it alone, take the code. Pictures of every state at 1440x900, of the map at 1280 and 1920. Keyboard walk (Tab, arrows, Enter, Escape), reduced motion, reload keeps the website, the copied page opened on its own from a file.
