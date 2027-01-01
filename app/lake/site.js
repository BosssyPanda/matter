// What the site holds: the kinds, their parts, and the pictures of them. generated/lake.json is written by scripts/build-registry.mjs. Every visitor loads it, so it holds names only.
import data from '../../generated/lake.json';
import { tex, untex } from './lake.js';

/** Every part in the order of the kinds: { slug, name, kind (number), role, own, i (its number), site (the page that runs it) } */
export const PARTS = data.parts.map((p, i) => ({ ...p, i, site: `/parts/${p.slug}-site.html` }));
/** The kind a part has on a website. */
export const slotOf = (p) => p.slot ?? p.kind;
/** The kinds: k is their number, n their place on their own side of the library. */
export const KINDS = data.kinds.map((k, i) => ({ ...k, k: i, parts: PARTS.filter((p) => p.kind === i) }));
/** The two sides of the library: the twelve kinds of a website, which the fitting room wears, and the kinds of an app. */
export const WEB = KINDS.filter((k) => !k.app), APP = KINDS.filter((k) => k.app);
/** The twelve kinds a website wears. Sections from the shelves Openings and Stories count as sections there. */
export const WORN = WEB.filter((k) => !k.shelf).map((k) => ({ ...k, parts: PARTS.filter((p) => slotOf(p) === k.k) }));
for (const side of [WEB, APP, WORN]) side.forEach((k, n) => { k.n = n; });
export const sideOf = (k) => (KINDS[k]?.app ? APP : WEB);
export const partsOf = (side) => side.flatMap((k) => k.parts);
export const of = new Map(PARTS.map((p) => [p.slug, p]));
/** The number of a kind by its name in the address, -1 when there is none. */
export const kindAt = (id) => KINDS.findIndex((k) => k.id === id);
/** What the engine of the websites must know of a part: its kind and, for sections, its role. */
export const find = (slug) => {
  const p = of.get(slug);
  return p ? { library: KINDS[slotOf(p)].id, role: p.role, own: !!p.own } : null;
};

// ---- pictures ----
const store = new Map(), KEEP = { true: 18, false: 64 };
let turn = 0;
/** Only the pictures that were used last stay in the memory: so many large ones, so many small ones. */
const forget = (big) => {
  const l = [...store.entries()].filter(([, s]) => s.t && s.big === big).sort((a, b) => a[1].used - b[1].used);
  for (const [url, s] of l.slice(0, Math.max(0, l.length - KEEP[big]))) {
    untex(s.t);
    store.delete(url);
  }
};
const bitmap = (url) => fetch(url).then((r) => {
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  return r.blob();
}).then((b) => createImageBitmap(b));
/** Fetches a picture once; `has` gives it when it is there. A picture that does not come is asked for again the next time. */
export const want = (url, big = false) => {
  let s = store.get(url);
  if (!s) {
    s = { t: null, big, used: ++turn };
    store.set(url, s);
    s.wait = bitmap(url).then((im) => {
      s.t = tex(im);
      im.close();
      forget(big);
    }).catch(() => store.delete(url));
  }
  return s.wait;
};
export const has = (url) => {
  const s = store.get(url);
  if (!s?.t) return null;
  s.used = ++turn;
  return s.t;
};
/** An address in the picture folder. */
export const pic = (name) => `/lake/${name}.webp`;
export const small = (slug) => pic(slug), large = (slug) => pic(`${slug}-big`);

// ---- sheets: every part of a kind in one picture, so that a whole row stands after one request ----
const TILE = [256, 160], ACROSS = 8, tiles = new Map(), sheets = new Map();
/** Fetches the sheet of a kind (or 'first', the pages of the entrance) and cuts it up. */
export const sheet = (name) => {
  if (!data.tiles[name]) return Promise.resolve();
  if (!sheets.has(name)) sheets.set(name, bitmap(pic(`tiles-${name}`)).then(async (all) => {
    const [w, h] = TILE;
    await Promise.all(data.tiles[name].map(async (i, n) => {
      const p = PARTS[i];
      if (!p || tiles.has(p.slug)) return;
      const im = await createImageBitmap(all, (n % ACROSS) * w, Math.floor(n / ACROSS) * h, w, h);
      tiles.set(p.slug, tex(im));
      im.close();
    }));
    all.close();
  }).catch(() => sheets.delete(name)));
  return sheets.get(name);
};
/** The parts that rise in the entrance, nearest first. */
export const FIRST = (data.tiles.first ?? []).map((i) => PARTS[i]).filter(Boolean);
/** The best picture of a part that is there now: for a small page, and for a large one. */
export const smallTex = (slug) => () => has(small(slug)) || tiles.get(slug) || null;
export const partTex = (slug) => () => has(large(slug)) || has(small(slug)) || tiles.get(slug) || null;
