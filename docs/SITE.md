# The site around the parts

MATTER is a public frontend design catalogue where the website itself is the avatar: people try working parts on a live page, keep the ones they like, swap the others, and copy the code. The visitors are designers and developers on laptops. They judge by eye first; the code is one click away.

The look is **Black water** (approved by the founder on 26 December 2026; the row in front was picked the same day). A black lake at night. Pages of light stand upright in it, face you, and are mirrored in the water. Red bookmarks stick out of the water at the bottom: the twelve kinds of parts. The parts inside the pages each keep their own style; the site around them stays dark, still and almost without words.

## What the founder asked for, and what it means on a screen

- **Fewer things at once, more empty space.** About 30 words on a screen, more than half of it black. One page runs at a time.
- **Dark.** Black `#000`, ink `#f7f7ef`, red `#ff4322`. Quiet words `#a9a69b`. Nothing else has a colour: the parts bring it.
- **Still, then one big move.** At rest only the running part and the water move. A press moves everything once, in about a second, and it is still again.
- **Pages always face the front**, never sideways.
- **Tap it, wear it.** "Wear it" stands on every page with a part, and in the fitting room a tap is enough. No settings and no code before that.
- **Parts run live.** What stands large is the real part, not a film.
- **Fixed places.** The twelve bookmarks have one order everywhere (`content/libraries.json`). They never move.
- **It has to work with hundreds of parts.** You switch in the row in front of the large page; the open bookmark steps back and shows a whole kind at once. A kind with many parts only gets a longer row (72 sections today).
- **It starts for me.** Nobody meets an empty fitting room: it asks "What are you making?"

## The lake, in numbers

- The drawing is 1440 x 900. A window of another shape shows more of the lake around it, never less of the drawing (`app/lake/view.js`). An upright window has a drawing of its own, 380 to 560 wide.
- The water begins at y 716 for the page in front. The eye stands at y 552 (at the water), -200 (on the bank, for a whole kind), -600 (further back, for a whole kind of websites) or -744 (high, for all parts). D = 2000 is the distance to the page in front.
- The large page: 800 x 500. A page of the row: 126 x 79, one every 150, foot at y 786. Bookmarks: foot at y 868, 12 in a line; on a phone three lines of four.
- Letters: Imbue for names and headings (60 px, the entrance 150 px), Mona Sans for everything else (15 px). Fonts in `public/fonts`.
- Pages come out of the water in 620 to 800 ms with drops and a ring, dive in 430 ms, glide in 900 to 1100 ms. The entrance takes about 6 seconds, comes every time the front page is opened, and a tap or a key skips it.
- With "reduce motion" switched on nothing travels: screens change in place.

## Every screen has an address

| Address | What stands there |
| --- | --- |
| `/` | The entrance, then the first part |
| `/parts`, `/parts/app` | All website parts, all app parts, kind by kind. Seven shelves (styles, openings, stories, page changes, pointers, loading screens, website buttons) stand as kinds of their own here; on a website they count as the kind they belong to (`"shelf"` in `content/libraries.json`) |
| `/parts/<kind>` | One kind, all its parts |
| `/parts/<part>` | One part, running, its kind in the row |
| `/parts/<part>/open` | Close, with its settings (they stand in the address after `#`) |
| `/parts/<part>/code` | The code: plain, React, and what it is |
| `/mix` | The fitting room. `/mix/start` asks what you are making, `/mix/<kind>` has that kind open, `/mix/alone` shows only your website, `/mix/code` its code |
| `/websites`, `/websites/<website>`, `…/look` | The finished websites, one of them, and one of them in the whole window |
| `/websites/pair/<one>+<other>` | One website made of two: each bookmark says from which side its kind comes |
| `/websites/winners`, `/websites/winners/<name>` | 21 award winners. Only links, never copies |
| `/connect`, `/connect/<question>` | The address for AI tools, and five things to ask |

`/mix#o=<pack(outfit)>` opens exactly this website, `/mix#wear=<part>` puts one part on. Addresses of the look before this one still work (`app/lake/address.js` turns them round). Parts and websites that were taken out lead to their kind (`content/gone.json`, `next.config.ts`).

## The code

- `app/layout.tsx` holds the stage once: the canvas, the line at the top, and the places for words, running pages, buttons and bookmarks. `app/start.tsx` loads `app/lake/main.js`.
- Under the stage every address has a plain page (`app/plain.tsx` and the pages in `app/`): real headings, text and links. Browsers without scripts or WebGL 2 see that one, and search engines and AI tools can read it.
- `app/lake/` is plain JavaScript without packages. `view` the drawing and the window · `water` the water (WebGL 2, written by hand) · `lake` pages, bookmarks and movement · `site` parts and pictures · `words` headings and buttons · `live` the running page · `mirror` what the water shows of it · `row` and `field` the two ways to choose · `scenes` the screens · `part`, `room`, `webs`, `connect` the bigger screens, loaded when they are needed · `sheet` the code · `values` settings in the address · `entrance` · `address` · `main`.
- One screen is one call of `screen()` in `scenes.js`: what stands, which bookmarks, from where you look, which words. What is not on the list dives.
- `node scripts/build-registry.mjs` writes `generated/lake.json` (names and kinds: every visitor loads it, so it stays small), `generated/lines.json` (sentences and pictures for the close-up), `generated/registry.json`, `public/parts/<part>.json`, `<part>.html`, `<part>-site.html` (the part on its sample page, arranged by `lib/frames.mjs`) and `public/wear.js`.
- `node scripts/pictures.mjs` makes the pictures in `public/lake/`. Every part needs `<part>.webp` and `<part>-big.webp`; without them the build stops. The site has to be running for it.
- A new part therefore needs: its folder, its pictures, a new build. It then stands in the row, in the whole kind, in the fitting room and in the connector by itself.

## Rules

- Next.js 16 (App Router), React 19. No new packages.
- In `app/lake.css` never the `font` shorthand next to `font-variation-settings` or `font-stretch`: the build puts the shorthand last and undoes them.
- Laptop first: judged at 1440 x 900 in a full window. Everything also works on a phone.
- Keyboard: the bookmarks are one stop, the row is one stop, a whole kind is one stop; arrows walk inside. Escape leads one step back, out of a running part too. Focus is always visible. Contrast 4.5:1.
- Budgets: 150 KB of script of our own and the framework on the front page before anything is pressed, 300 KB elsewhere; biggest picture under 2.5 s; nothing jumps; 60 pictures a second at 1440 x 900.
- Few words. Plain and short. No slogans, no invented numbers, no emoji, no dashes used as punctuation. Samples say that they are samples.
- No console output, no secrets, no unsanitised HTML.
- Never: frosted glass, pills, thin grey borders with soft shadows, equal cards in a row, badges above headlines, gradient text, glow.
