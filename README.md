# MATTER

A library of ready-made website parts that feel like real things: heavy, lit, alive. Parts for websites (twelve kinds and seven shelves) and parts for apps (seventeen kinds), each a small working piece you can use as it is. All names, words, dates and prices in them are examples to replace. Come back to it whenever you make a website.

## Open it

```bash
npm run build && npm start
```

Then go to http://localhost:4401. While you change things, use `npm run dev` (http://localhost:4400) instead.

| Page | What you do there |
| --- | --- |
| `/` | The entrance (a tap skips it), then the first part, running. The row in front holds its kind, the red bookmarks are the twelve kinds. |
| `/parts` | All parts at once. `/parts/<kind>` is one kind, `/parts/<part>` one part, `/parts/<part>/open` its settings, `/parts/<part>/code` its code. |
| `/mix` | The fitting room. A website in the middle; tap a part and the website wears it. "Take the code" gives you the finished page. |
| `/websites` | Finished websites made of these parts. "Pair it" makes one out of two. Also 21 award winners we studied (links only). |
| `/everyone` | Parts anybody has added, without an account. `/everyone/add` adds one. Nobody looks through them first: `docs/EVERYONE.md`. |
| `/connect` | The address an AI tool plugs into, and what to say to it. |

How the site is built and what every screen has to keep: `docs/SITE.md`.

## Use it for a new website

1. **By hand:** make it in `/mix` or pair two websites, press "Take the code", save the file. It is one page with everything in it, as plain HTML or as React.
2. **With an AI tool:** connect it once (`mcp/README.md`), then say what you want: "Use MATTER: find me a menu that feels heavy and put it on my page."
3. **From the files:** every part is a folder in `parts/<kind>/<name>/` with `index.html`, `style.css` and, when it moves, `script.js`.

## Add a part

The quick way needs nothing but a browser: `/everyone/add`. The way into the library itself, where every part is checked, goes through this repository (`CONTRIBUTING.md`). Read `docs/PART-CONTRACT.md` and `docs/QUALITY-BAR.md`. Then:

```bash
node scripts/check.mjs <kind>/<name>
```

It opens the part at every size and with every setting at its end, and writes pictures to `.cache/look/`. A part counts as passed when somebody has looked at those pictures next to the award winners of its kind and written `generated/checked/<name>.json`. Also add one line to `content/hints.json` (what a visitor does with it) and, for a layout, its page plan to `content/plans.json`. Then make its pictures while the site is running: `node scripts/pictures.mjs <name>`.

## Where things are

| Folder | What |
| --- | --- |
| `parts/` | The parts. |
| `lib/` | How parts become a website: `outfit.mjs` (twelve choices make a page, see `docs/MASHUP.md`), `wear.js` (the live website), `export.mjs` (the code you take away), `connector.mjs` (the AI connector). |
| `content/` | Finished websites, winners, page plans, hints, the twelve kinds. |
| `app/` | The site itself (Next.js); the lake is in `app/lake/`. |
| `public/parts/`, `public/wear.js`, `generated/` | Written by `npm run registry`; never edit by hand. |
| `public/everyone/`, `store/` | The page with the parts from everyone, and the rules of its store. |
| `studio/` | The Blender scenes behind the pictures and materials. |

## Prove that it works

```bash
npm test
```

runs the type check, opens every page at three sizes (errors, keyboard, contrast), walks through the site like a visitor, talks to the connector like an AI tool, dresses websites at random, and checks that no part jumps while its page moves. The site has to be running (`npm start`), and it should be the finished build: that one shrinks and renames things, so it can break where the development version works.

```bash
npm run test:copies
```

opens every part and every finished website as copied code from another address and compares it with the live one (about 7 minutes).

Sample websites, names, prices and boards in the parts are samples and say so. MATTER is online at https://matter-parts.vercel.app.

## Publishing

Vercel builds the site from the `main` branch of the repository on GitHub: every push to `main` goes live. So push only finished, tested work, and only after the founder's yes. The build stops when a part is broken, and the old version stays online.

- `MATTER_URL` in the Vercel project holds the public address. The connector answers only to that address (more in `mcp/README.md`).
- Search engines may find the whole site.

## Licence

MIT, see `LICENSE`: use the parts for anything, also in paid work. The typefaces in `public/fonts/` have their own licence, the SIL Open Font License 1.1. What people add at `/everyone` is given under MIT by whoever added it.
