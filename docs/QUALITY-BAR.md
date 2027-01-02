# The quality bar

**First read `docs/NOT-AI.md`. Nothing may look made by AI: count, swap and blind check every part before you hand it in.**

Every part is judged beside real award-winning websites, at the same size. `content/bar/bar.json` names five for each library and says what each does better than a template. One picture of all five: `.cache/bar/<library>.jpg`. `node scripts/look.mjs <library>/<slug> --close` puts your part among them.

## The question

Put the part between those five pictures. If a stranger had to point at the cheap one, would they point at ours? "Yes" or "maybe" means it is not finished.

## What the founder asked for

"I want like visual spectacle. I want the maximum, like the best output, best quality possible for every single component. Like other component libraries, I want beauty."

So a part that is only clean and correct is not finished. Every part, also a form, a list or a price, needs all of this:

- **A still that stops you.** With nothing moving, somebody who judges by eye leans in. It could hang on a wall.
- **One moment you want to do again.** The action at the heart of the part gives something back that you did not expect: light that rakes across, weight that lands, a picture that comes apart and closes, colour that turns.
- **Light and matter you could touch.** Depth, shadow, reflection, grain, thickness. Or, if the idea is flat, shapes and type so exact that flatness is the beauty.
- **A colour mix with a feeling,** not a palette.
- **Something small for whoever looks closely.** A scratch, a screw that is not quite straight, a line of type that sits just so.

Spectacle never costs use: words can be read, controls work, it stays smooth. It is one big idea lit well, not many effects at once.

## Four ways to fail. One is enough.

**0. Not beautiful.** Correct, tidy and forgettable. Test: would a person who knows nothing about code say "that is beautiful" out loud? Would they show it to a friend? The best pieces of other component libraries are in `.cache/bar/components/<library>.jpg` (if the picture is there): ours has to be the one people pick.

**1. Generic look.** It could belong to any template. Signs: you can swap the subject and nothing else has to change; everything is the same size; everything is centred; the colours are one bright colour on black or on off-white; a texture is a flat fill with noise on top; a gradient stands in for a material; small spaced capitals above a headline; rounded boxes with grey shadows; an icon where a thing should be; movement that fades up or bobs. Test: say in one sentence what is on screen that you have never seen on a template. If you cannot, it fails.

**2. Broken controls.** Any control that does nothing, breaks the picture at its lowest or highest value, does not come back, or is hard to understand from its name. Long words that overflow, short words that look lost. A drag that jumps when it starts, loses the pointer at the edge, or ends without settling. A key that works differently from the mouse. Fast repeated use that leaves it stuck.

**3. Rough detail.** Seen at real pixels: jagged or blurred edges, light from two directions, shadows that do not meet the thing that casts them, repeating texture you can spot, letters clipped or touching by accident, uneven gaps, text that sits a little too high or low in its box, lines that do not meet, flat faces on things that claim to be metal or stone, a curve made of corners, a jump at the start or end of a movement, a hand or animal drawn badly.

A part also fails if it is not what `meantToBe` says it is.

## What the best ones do

- **One idea, taken to the end.** Oryzo is one cork coaster. SAKAZUKI is one V shape that is a letter, a window and the page itself. Leave the second idea out.
- **Brutal difference in size.** One thing fills or leaves the screen, the rest is small. Things are cropped by the edge on purpose.
- **One light.** Every object has a lit side, a dark side, a contact shadow that is dark and tight where it touches and softer further out. In MATTER the sun is at the top left unless the scene has its own lamp.
- **Real surface.** Grain at two or three scales, edges that catch light, wear where hands or weather would reach, colour that varies by a few per cent. Never one noise layer over everything.
- **Movement has mass.** Starts a little late, arrives hard, settles once. Big things are slower. Nothing moves for decoration.
- **Two typefaces at most,** far apart in character, or one typeface in two sizes. Spacing set by hand: tight for display, true sizes for reading, figures aligned.
- **Empty space on purpose.** At least a third of the picture is calm.
- **Words that say something.** Short, plain, specific: what would really be printed there. No slogans, no jokes (`docs/NOT-AI.md`).

## The colour test

When the founder says colour she means how colours act on each other. For every part, be able to say:

- how the colours relate (opposites, neighbours, same strength, one hot among cold, one light among dark);
- in what amounts, for example 70, 20, 8, 2. Equal amounts of everything is how amateurs do it;
- what the mix feels like, and why that suits this thing.

Three or four colours do the work. Greys lean towards the mix and are never pure grey. The strongest colour is chosen against its neighbours, not alone. Do not reach for the same mix as the part next to yours.

## What the lead had to redo again and again (24 December). Do these yourself, first

- **Light is multiplied, never mixed.** Work in linear light: the material's own colour x (dim sky light everywhere + one strong warm lamp where nothing stands in its way), then a gentle shoulder (`1 - exp(-1.3 * c)`), then to screen colours. Mixing a lit colour with a purple or grey "shadow colour" always looks like a drawing.
- **Most of the picture in shade, a little of it bright.** A surface lit evenly from edge to edge is flat. Let the light fall on a third of it.
- **Use the whole range.** Somewhere it is nearly black, somewhere nearly white, and the middle is where the detail lives. Look at your picture as a grey thumbnail 300 px wide: can you still say what it is?
- **Calm the texture.** One large slow variation, one fine grain, and two or three single events (a vein, a scratch, a chip). A net of the same event all over reads as dried mud.
- **Small words are never part of the effect.** Under about 40 px a letter needs a plain, filled, high contrast colour on both sides of it: light letters on dark matter, dark letters on light matter.
- **Dark pages too.** Look at the part once on a nearly black page colour and once on a pale one. Marks that are charming on red stone eat the letters on black stone.
- **Nothing is cut by the edge of a cell.** A thing placed in a grid cell may not reach further than the neighbours you look at.
- **The first picture is the good one.** No empty or black block while something loads: a rough first coat within 250 ms, then the real one.
- **The picture in front of the visitor comes from the light, not from many things.** One idea, big, cropped, lit well.
- **Rendered pieces that repeat sideways** need flat light, or every seam shows: divide by the light (`neutral()` in `studio/parts/lever-frame.py`). Pieces laid with `multiply` or `hard-light` must meet on whole device pixels. A grey light picture with a middle-grey flat field, laid on with `hard-light`, colours any page paint.
- **A photograph behind objects is printed in one ink.** Then it stops fighting with what stands in front of it.
- **Contour lines of smooth noise look like a jigsaw.** Use ridged noise, or draw the lines on purpose.
- **Small blocks are a design of their own.** Look at 440 x 270, 300 x 190 and 240 x 330 too: drop things whole (a second reel, a meter, a name that does not fit) instead of shrinking or cutting them.

## If an idea cannot reach the bar

Keep the name and the core of the idea and make it simpler, then finish it completely. One object done perfectly beats a scene done halfway. Drop the extra object, the second mode, the third typeface. Swap a weak drawing for a strong shape. Swap heavy physics for one well-timed movement. Then write in `meta.json`: `"simplified": "what was left out, and why"`. Never drop the part.

## How it is judged

Somebody who did not build it opens the big picture, the real-pixel pieces, the picture of every control at its limits and the film of the action, and uses it: hover, drag, keys, long words, fast repeats, a small box. They write down the three weakest things before they decide. Pass means: none of the ways to fail, and it holds its place among the five.

A part that passes gets one more round for beauty: somebody else makes the one change that would make people show it to a friend. Old and new are put side by side and the stronger one stays.
