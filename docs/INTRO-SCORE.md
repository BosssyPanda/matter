> The old look. Black water replaced it on 26 December 2026 (see `docs/SITE.md`). The files named here are saved in git, in version `3feb389`.

# Intro score: twelve worlds, then one website

Picked by the founder on 23 December at 23:20 from films of three versions: **version 2 "Twelve worlds"** with **the ending of version 3 "Out of the rack"**. Working sketches: `.cache/world/intro-2/` (worlds, passages) and `.cache/world/intro-3/` (blocks lay themselves into a website). Films: `/Users/ps/Desktop/Desktop - David T (2)/MATTER/choices/Intro 2 Twelve worlds.mp4` and `Intro 3 Out of the rack.mp4`. What they saw there is what they get, only better: keep every idea named here.

The founder's own words: "a scroll-through opening that says exactly what it is, introduces everything and all the parts, and shows each part in action", for "a brand new person… vibe coders". "This website should be spectacle." "Fast and physical." "Hard parts slam in." "Smooth" wins every conflict.

Where: the home page `/`, below and as part of the approved first screen A (`app/home.tsx`). Base size 1440x900, right from 1280 to 1920.

## The one rule of movement

**A step of scroll is a hit.** The visitor's own scroll starts a passage; the last part of every passage belongs to gravity.
- A scene is `sticky`. Between two scenes lies a passage of 0.75 screen of scroll. From 0 to 0.7 the passage follows the finger exactly. Past 0.7 the piece lets go and falls the rest by itself in 160 to 220 ms, lands dead (no bounce), the floor kicks 6 to 9 px once and dust flies.
- Nobody ever rests in a half-finished passage: 140 ms after the last scroll event a passage that is under way finishes by itself, to the nearer side, under its own weight (260 to 380 ms).
- Scrolling back plays the passage backwards, properly.
- Fast scroll (more than 3 screens in a second): no falls, no kicks, scenes cut hard. Never a queue of late animations.
- Space, PageDown, arrow down: next scene. PageUp, arrow up: the one before. Home, End. The rack block of a kind: straight to its world. A key top right, always there: **Skip to the doors**.
- Nothing fades, floats or bobs. Reduced motion: no passages at all, the scenes stand under each other as normal sections.

## The scenes

| # | Scene | Ground | What is on it |
|---|---|---|---|
| 0 | First screen A | concrete | As approved: MATTER as a wall, the carved sentence, red Start, the live part, the rack of twelve. Pressing a rack block here re-dresses this screen (docs/HOME-SCORE.md, "The swap"). |
| 1 | What it is | concrete | Carved, as large as fits: **MATTER is a library of ready-made website parts.** Three slabs that land one after another: black **Try them.** Every part is a working piece of a website. Touch it. · red **Mix them.** Put twelve together and watch the website change. · blue **Take the code.** Copy any part. It is yours. Below: *Twelve kinds of part. Look is how it feels. Build is how it is put together. Life is how it moves and answers.* |
| 2-13 | Twelve worlds | each its own finish | below |
| 14 | One website | concrete | the twelve blocks lay themselves into a finished website; tap to change it; four doors |

Every world has four pieces of text and no more: the kind (`Type`), its question (`How does it speak?`), one sentence that says what this kind is for, for somebody who never built a website, and one line `Try it:` with what to do. Plus one small key: **All type parts** (goes to `/parts#type`). The name of the part itself is small. Text is at least 17 px, on a plain plate wherever the ground is busy (terrazzo, water, pictures).

## Twelve worlds, twelve compositions

No two worlds may share a recipe. Each has its own arrangement, its own act when it arrives (the part shows itself once, without being touched, within 2.5 s), and answers the visitor for real after that (pointer, click, drag reach the part; the wheel scrolls the page).

| World | Composition | The act on arrival | Passage out |
|---|---|---|---|
| **Type** | The headline is the screen: letters edge to edge, 1100 px wide; the kind's name on a narrow upright strip at the right | The letters arrive crushed against the left wall and push themselves out to full width; then an unseen finger walks along the top line and each letter swells in turn | A slab of red enamel falls from above like a guillotine |
| **Colour** | The whole world is painted. Chips on the steel board at the right two thirds, name at the left | A chip is picked, its best mixes swing out, the shopfront repaints **and the whole world repaints with it**, as a wave from the chip. Two more picks, 700 ms apart | A heavy plate shoves the red world out to the left |
| **Materials** | One sheet of copper from edge to edge, 70% of the height, the words in a band below | The lamp crosses the sheet once, every dent flashes in turn, one new dent is struck. The lamp follows the pointer anywhere on the screen | The sheet tips up on its hinge like a hatch and you fall through |
| **Backgrounds** | Nothing but water, corner to corner. One plate with the words | The ring from the fall runs out over the whole floor. Then quiet: this is the calm one | The water rises as a wave front and drains away |
| **Layout** | Five tall doors, and the kind's name is the sixth: a steel spine with **Layout** running up it | The doors open one after another, first, third, fifth, back to the first | The two halves of the screen slam shut like lift doors, the next name on them, and open |
| **Sections** | A finished piece of a page, full width, no frame. The words on a rust plate riveted over its lower corner | The launch plays: light sweeps, the bolt turns once | A riveted plate comes down from above |
| **Navigation** | The rail across the full width; below it the name, enormous | The steel lid above lifts and there stands the lever frame with MATTER's own menu: Look, Build, Life, Connect. Two levers are pulled, one after the other, and their doors take the colour | The wall is slats; they turn over, row by row |
| **Controls** | The dial in the middle, 1.6 times its size, words left and right | It turns by itself, click by click, Raw to Mirror, and **with every click the whole world's surface becomes what the dial says** (raw concrete, sanded steel, honed granite, satin steel, gloss glass, mirror) | The dial's knurled edge grows until you are inside it |
| **Imagery** | LOOK cut through the wall as large as the screen allows, the words in a band below | The picture behind the letters pulls back once, deep | You fall through the O |
| **Effects** | The picture fills the screen, the name stands on it, 200 px high | The pane of ribbed glass crosses the whole screen once, over the picture and over the name | A dark ribbed pane sweeps across and the next world is behind it |
| **Motion** | An empty floor with taped marks | Concrete, steel and the plate with the words themselves fall onto their marks, one after another | The whole floor breaks loose, tilts and falls away |
| **Interaction** | The whole world is one thick plate, the kind's name pressed into it | It leans left and right once, as if somebody walked over it. On the sheet lies a word made of iron filings; a magnet runs along it and back and rests beside it, then the magnet is the visitor's pointer | The plate shrinks into its block and drops into the rack |

Better parts are being made while this is built. The part of each world is chosen in one place (`app/intro/worlds.ts`), so it can be exchanged later in one line. Every world must also stand with another part of its kind.

## The ending

1. The rack along the bottom holds all twelve blocks again, each in its place. Carved above: **Twelve choices. One website.**
2. With the scroll, the blocks rise out of the rack one after another, turn in the air and land as the pieces of one page: navigation along the top, type as the headline, imagery beside it, and so on, exactly as in version 3. Each landing is a hit.
3. When the twelfth lands, all blocks turn over in one wave (3600 px a second) and are a finished, live website (`public/wear.html`, the engine in `lib/wear.js`, format in docs/MASHUP.md). Label: *Sample website. Twelve parts, one page.*
4. **It is yours to change.** Three keys: **A launch · A shop · A portfolio** (another finished website lands), and keys that each change one part of it at once (another ground, another headline, another menu, another colour). One tap and the whole page answers, the words stay. This is the moment people show to a friend: give it all the weight there is.
5. The sockets left empty by the blocks fill with four doors: red **Mix a website** (carries exactly this website to `/mix`) · **All parts** · **Finished websites** · **Connect your AI tool**. One line each saying what is behind it.

## Speed

- 60 pictures a second at 1440x900 on this M2 while scrolling through all of it: 95% of frames under 11 ms of work, none over 33 ms. Measure with a real wheel scroll, not by jumping.
- At most three parts awake: this world, the next one (woken when this one has arrived, never during a passage) and the one before. Far worlds are asleep, never a still picture in their place when they are on screen.
- The first screen loads as fast as today: script for the worlds comes after it. Home stays under 150 KB of script zipped, LCP under 2.5 s, CLS under 0.1.
- Only transform, opacity and clip-path move.

## Proof

A film of a real scroll from top to bottom (`scripts/film.mjs`, steps `glide`), one picture of every world after its act, one of every passage in the middle, the frame times, the keyboard walk, reduced motion, 1280 and 1920 wide, one phone picture (on phones: worlds as normal sections, one after another).
