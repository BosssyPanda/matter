# The site around the parts

MATTER is a public frontend design catalogue where the website itself is the avatar: people try working parts on a live page, keep the ones they like, swap the others, and copy the code. The visitors are designers and developers on laptops. They judge by eye first; the code is one click away.

The look is **Heavy blocks**: the site is made of blocks of real material lying on sunlit concrete, seen straight from above. The binding description is `/Users/ps/Desktop/Desktop - David T (2)/MATTER/briefs/look-dead-weight.md`. Its twelve checks judge every screen. The parts inside the site each keep their own style; only the frame is heavy.

## The twelve libraries

`content/libraries.json` has the final names, groups, finishes, questions and texts. They answer the twelve questions a website has to answer. Three groups of four: **Look** (Type, Colour, Materials, Backgrounds), **Build** (Layout, Sections, Navigation, Controls), **Life** (Imagery, Effects, Motion, Interaction). The names in older files (Art direction, Usability, UI components) are out of date.

## The world, in numbers

- Straight down onto poured concrete `/assets/finishes/concrete.webp`. Sun at the top left, 34 degrees high: a block of height h throws a hard shadow 1.02h to the right and 1.02h down, colour #7D878E over the floor (multiply), edge softened by at most 1.5 px. Draw it as the swept shape of the block, not as a blurred box: a block does not float, its shadow starts at its own edge.
- Heights: slabs 40, text slabs 28, buttons 22, pressed 4. Lifted on hover by 6 px in 90 ms (the shadow grows with it), dropped in 150 ms.
- A block has a 2 to 3 px worn edge: lit along the top and left, dark along the bottom and right. Corners 3 to 6 px. Its face is the finish picture, never a flat colour with noise.
- Joints between neighbours 8 px. Page margin 24 px.
- Text is engraved: ink fill, a dark inner line on its upper left edge, a light line on its lower right edge. White ink #F4F5F2 on dark finishes, near-black #101112 on light ones. Big words get a real inner shadow.
- Type: Science Gothic (variable width and weight), Martian Mono for code only. Fonts are in `/public/fonts` with `fonts.css`.
- At rest nothing moves. Nothing fades in, floats or bobs.
- Surfaces: `/assets/finishes/<finish>.webp` (lit, 1600 px tiles, index.json beside them). Hardware: `/assets/hardware/` (bolt, bolt-hole, slider-cap, dial, dial-shadow, switch-off, switch-on, straightedge, clamp).

## The frame every page shares (23 December, 23:30)

- **Pages:** `/` (first screen and intro, docs/INTRO-SCORE.md) · `/parts` (the map) · `/parts/[slug]` (one part) · `/mix` (the fitting room) · `/websites` (finished websites, pairing, the wall of award winners) · `/connect` (AI tools). The words on the keys are **Parts, Mix, Websites, Connect**. The words of the site are in docs/MASHUP.md: part, the twelve kinds, website, wear, take off, pair, take the code.
- **The bar:** `app/bar.tsx`, on every page except the first screen of home. 24 px from the sides, 20 px from the top, 44 px high. MATTER in basalt (164 wide, goes home), then the four keys in brushed steel, 12 px apart. The key of the page you are on is pressed into the floor (4 px high) with a 3 px signal-yellow edge. Right end: what this page can do (Mix: Start over, Take the code).
- **Twelve places that never change.** Look is left, Build is the middle, Life is right; inside a group always the order of `content/libraries.json`. On the map: three columns of four. When a kind is open, and in the fitting room: Look stands on the left edge, Build along the bottom, Life on the right edge. The rack on home has the same order from left to right. A kind always has its own finish.
- **Tap it, wear it.** On every page a part can be put on with one press: **Wear it** goes to `/mix#wear=<slug>`, and in the fitting room a tap is enough. No settings and no code before that. Code is one press further, never in the way.
- **It starts for me.** Nobody meets an empty fitting room: it asks *What are you making?* A launch, a shop or a portfolio, and a whole website stands there, dressed.
- **Say what it is.** The first line of every page tells a brand-new person what they see and what to press, in at most ten words.
- A part that is not built yet has no place on the site: no "being built" plates on the finished pages.

## Data and code

- `node scripts/build-registry.mjs` writes `generated/registry.json` (all parts, libraries, pictures, finishes, mashups), `public/parts/<slug>.json` (a part with its code) and `public/parts/<slug>.html` (its live preview for an iframe). Run it before building; it already runs in `npm run dev` and `npm run build` if package.json says so.
- The preview iframe takes messages from the page that holds it: `{type:'matter:values', values}`, `{type:'matter:tokens', tokens}`, `{type:'matter:replay'}`, and posts `{type:'matter:ready', slug}`.
- `lib/export.mjs` is pure and runs in the browser: `defaults`, `exportPieces`, `exportPlain`, `exportReact`, `exportPage`, `carry`. The preview runs exactly the code that Copy gives. Copied code links pictures by full address (`origin`).
- Parts arrive while the site is being built. Every page must look right with one part or twelve in a library, and must never show an empty hole or a fake part.

## Rules

- Next.js 16 (App Router), React 19, TypeScript, Tailwind 4 for small utilities, plain CSS files where the look is made. No new packages.
- Laptop first: 1280 to 1920 wide, judged at 1440x900. Phones get one simple working column.
- Everything works with the keyboard, focus is always visible (a thick signal-yellow #FFC400 outline cut like a plate), headings and landmarks are right, contrast 4.5:1, reduced motion respected.
- Budgets: first page under 150 KB of script, other pages under 300 KB, largest picture on screen under 2.5 s, no layout jumps.
- Few words. Plain and short. No slogans, no invented numbers, no emoji, no dashes used as punctuation.
- No console output, no secrets, no unsanitised HTML.
- Words on terrazzo, water, pictures or any other busy face stand on a plain plate (black rubber with white ink, or pale with black ink).
- Never: frosted glass, pills, thin grey borders with soft shadows, equal cards in a row, badges above headlines, gradient text, glow.
