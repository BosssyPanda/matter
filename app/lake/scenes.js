// The screens. Each one is a list of pages and where they stand, a few words, and the bookmarks that can be pulled. Going from one to the next is always one move.
import { CALM, TALL, W0, H0, sized } from './view.js';
import { F, CX, LOW, spot, cam, pages, page, put, drop, setTabs, turnTab, tw, at, io, state } from './lake.js';
import { KINDS, WEB, WORN, APP, of, sideOf, partsOf, want, sheet, small, large, partTex, smallTex } from './site.js';
import { $, $$, title, words, said, retitle, press, unpress, marksFor } from './words.js';
import { go } from './address.js';
import * as row from './row.js';
import * as field from './field.js';
import { Run } from './live.js';

/** The frame in which the part in front runs, and all frames there are. */
export const run = new Run('The part, running');
export const runs = new Set([run]);

/** The size of the large page on a phone, and where it stands. On a computer it stands a little back, so that the row has room in front of it. */
export let PAGE = [880, 550], BIG = {};
sized(() => {
  PAGE = TALL ? [W0 - 40, (W0 - 40) * 0.625] : [880, 550];
  BIG = TALL ? { x: CX, z: 0, w: PAGE[0], h: PAGE[1] } : spot(CX, 672, 800);
  document.body.classList.toggle('tall', TALL);
  document.documentElement.style.cssText = TALL ? `--F:${F}px;--Y:${Math.round(F + 3 - PAGE[1])}px;--H:${H0}px;--W:${W0}px` : '';
});
/** The heights you look from: at the water, on the bank, further back, high above it. */
export const HILL = -200, BACK = -600, HIGH = -744;

/** The screen before this one. name: which it was; the rest is what it said about itself. */
export let was = { name: '' };
let turn = 0, paper = null;
/** The page of a part. */
export const pg = (p) => page(`p:${p.slug}`, { tex: partTex(p.slug) });
/** A sheet of code that nobody reads any more is put away after it has gone under. */
const fold = (next) => {
  if (next === paper) return;
  const old = paper;
  paper = next;
  if (old) setTimeout(old.off, CALM ? 0 : 480);
};

/**
 * Sets a screen: what is not on the list goes under, what is on it glides or rises.
 * me: { name, at (the word in the line at the top), rail, field, hold, sheet, front (the page the next screen starts from), … }
 * list: [page, place, how]; tabs, tabWord, pull: the bookmarks; eye: the height you look from; html, late, kind: the words, when they come, how they stand;
 * ready: when the pages may be pressed; then: when everything stands, after `rest`; keep: the running part stays.
 */
export const screen = (me, { list, tabs = [], tabWord = 'Kinds of parts', pull, eye = LOW, html, late = 560, kind = '', rest = 1150, ready, then, keep }) => {
  const mine = ++turn, from = was, stay = new Set(list.map(([p]) => p)), alive = () => mine === turn;
  let n = 0;
  was = me;
  state.covered = false;
  unpress();
  fold(me.sheet ?? null);
  for (const r of runs) {
    if (!r.p) r.job++; // it is still loading for the screen before this one: it must not turn up here
    else if (!stay.has(r.p)) r.hide(460);
    else if (r === run && !keep) r.hide();
  }
  document.body.classList.toggle('bare', !!me.bare);
  me.app ??= !!KINDS[me.part?.kind]?.app;
  $('#count').textContent = count(me.app ? APP : WEB);
  cam.hold = !!me.hold;
  for (const p of pages.values()) if (!stay.has(p) && (p.want || p.up > 0.01)) drop(p, { delay: Math.min(260, n++ * (p.id === from.front ? 0 : 26)) });
  row.rail.on = !!me.rail;
  field.close();
  field.field.on = !!me.field;
  for (const [p, place, how] of list) if (!how?.skip) put(p, place, how);
  if (Math.abs(cam.y - eye) > 1) tw(cam, 'y', eye, 1250, io);
  setTabs(tabs, 200);
  marksFor(tabs, tabWord, pull);
  const e = words(html, late, kind), here = $('#here'), a = me.at && $(`[data-at="${me.at}"]`);
  here.toggleAttribute('data-on', !!a);
  if (a) here.style.setProperty('--x', `${a.offsetLeft + a.offsetWidth / 2 - 7}px`);
  for (const l of $$('#top nav a')) if (l === a) l.setAttribute('aria-current', 'page'); else l.removeAttribute('aria-current');
  at(140, () => alive() && ready?.());
  at(rest, () => alive() && then?.(e));
  return { e, alive };
};
/** How many parts one side of the library has, in words. */
const count = (side) => `${partsOf(side).length} ${side === APP ? 'app' : 'website'} parts`;
/** The name in the window's title, and what is said aloud. */
export const name = (t, more = t) => {
  document.title = `${t}, MATTER`;
  said(more);
};

// ---- the kinds ----
/** Where the bookmark number `n` of `all` stands: one line on a computer, lines of four (or `across`) on a phone. */
export const tabAt = (n, all = 12, across = 4) => {
  if (!TALL) {
    const pitch = Math.min(170, 1368 / all);
    return { x: CX + (n - (all - 1) / 2) * pitch, w: pitch - (all > 9 ? 8 : 14) };
  }
  const lines = Math.ceil(all / across), step = (W0 - 40) / across;
  return { x: 20 + step * (n % across + 0.5), y: H0 - 14 - (lines - 1 - Math.floor(n / across)) * 62, w: step - 7 };
};
/**
 * The bookmarks of one side of the library. open: the number of the kind that is open, -1 for none.
 * The two pale ones at the end lead to the other side and to the parts anybody can add (/everyone, a page of its own). Screens that give every bookmark a `look` of their own stay with the kinds of a website and do without it, and so do phones, where "All parts" has a word for it.
 */
export const kindTabs = (open, look, side = look ? WORN : sideOf(open)) => {
  const pale = APP.length && !look && !TALL, all = side.length + (pale ? 2 : 0);
  const l = side.map((k) => ({ id: `k:${k.id}`, name: k.name, ...tabAt(k.n, all), look: look?.(k) ?? (k.k === open ? 'on' : 'shut'), tall: k.k === open }));
  if (pale) l.push({ id: side === APP ? 'to:web' : 'to:app', name: side === APP ? 'Website' : 'App', say: side === APP ? 'Website parts' : 'App parts', ...tabAt(side.length, all), look: 'away' }, { id: 'to:everyone', name: 'Everyone', say: 'Parts from everyone', ...tabAt(side.length + 1, all), look: 'away' });
  return l;
};
export const kindOfTab = (id) => KINDS.find((k) => `k:${k.id}` === id);
/** The part you saw last on each side: the pale bookmark leads back to it. */
const seen = new Map();
const other = (id) => (id === 'to:app' ? APP : id === 'to:web' ? WEB : null);
/** What happens when a bookmark is pulled: `to` gives the address for a kind, `over` the one for the other side. */
const pulled = (to, over = (side) => (side === APP ? '/parts/app' : '/parts')) => (id) => (id === 'to:everyone' ? location.assign('/everyone') : go(other(id) ? over(other(id)) : to(kindOfTab(id))));
/** The parts of a kind for the row. */
export const inRow = (k) => {
  for (const i of new Set([k.k, ...k.parts.map((p) => p.kind)])) sheet(KINDS[i].id); // on a website a kind also holds the parts of its shelves
  return k.parts.map((p) => ({ id: p.slug, name: p.name, tex: smallTex(p.slug), load: () => want(small(p.slug)), part: p }));
};
/** While nothing moves, the pages that can come next are fetched, so that no move waits for one. */
export const warm = async (S, urls) => {
  for (const u of urls) {
    await new Promise((r) => { setTimeout(r, 140); });
    if (!S.alive() || state.moving > 2) return;
    await want(u, true);
  }
};

/** One part in front of you, its kind in the row. */
export const part = (p, home = false) => {
  const k = KINDS[p.kind], side = sideOf(p.kind), app = side === APP, same = was.name === 'part' && was.k === k.k, near = ['open', 'code'].includes(was.name) && was.part === p, over = ['all', 'field'].includes(was.name), first = !was.name || was.name === 'entrance';
  want(large(p.slug), true);
  seen.set(side, p.slug);
  const pull = pulled((next) => (next === k ? `/parts/${k.id}` : `/parts/${next.parts[0].slug}`), (to) => `/parts/${of.has(seen.get(to)) ? seen.get(to) : to[0].parts[0].slug}`);
  const S = screen({ name: 'part', part: p, k: k.k, front: `p:${p.slug}`, rail: true, home }, {
    list: [[pg(p), BIG, { delay: first || near || over ? 0 : 330, ms: over ? 1150 : undefined, power: 1.25 }], ...row.bring(k.id, inRow(k), p.slug, first ? 420 : over ? 760 : near ? 320 : 620)],
    tabs: kindTabs(k.k), pull, late: same ? 560 : first ? 500 : over ? 760 : near ? 380 : 580, rest: same ? 1080 : over ? 1300 : 1180, keep: near,
    html: `<div class="tt">${title(p.name)}</div><div class="keys f kk">${k.parts.length > 9 ? `<a class="plain" href="/parts/${k.id}">All ${k.parts.length}</a>` : ''}<a class="plain" href="/parts/${p.slug}/open">Open it</a>${app ? `<a class="key" href="/parts/${p.slug}/code">Take the code</a>` : `<a class="key" href="/mix#wear=${p.slug}">Wear it</a>`}</div>`,
    ready: () => row.buttons({
      mark: (e) => (e.part === p ? 'red' : ''),
      go: (e) => {
        if (e.part === p) return;
        row.dip(e.id);
        go(`/parts/${e.id}`);
      },
    }),
    then: () => run.seat(pg(p), p.site, { slug: p.slug }).then(() => S.alive() && warm(S, side.map((x) => large(x.parts[0].slug)))),
  });
  row.light([p.slug]);
  name(p.name, `${p.name}. ${k.name}, ${k.parts.indexOf(p) + 1} of ${k.parts.length}.`);
};

// ---- further back: many pages at once ----
/** How many columns: the fullest last row wins. */
const columns = (n) => {
  if (TALL) return n <= 6 ? 2 : 3;
  const [a, b] = n <= 5 ? [n, n] : n <= 8 ? [3, 4] : n <= 12 ? [4, 6] : n <= 24 ? [6, 8] : [9, 9];
  let best = b;
  for (let c = b; c >= a; c--) if ((c - (n % c || c)) < (best - (n % best || best))) best = c;
  return best;
};
/**
 * Everything of one kind at once. items: { id (page in the lake), name, tex, load }; word: the title; to: the page that has to be in view; open(e): a tap.
 * The more there are, the smaller they stand; what does not fit comes when the water is pulled.
 */
export const stepBack = (me, { key, items, word, to, open, ...more }) => {
  const n = columns(items.length), gap = Math.min(330, (TALL ? W0 - 32 : 1350) / n), w = gap * (TALL ? 0.94 : 0.9), rows = Math.ceil(items.length / n), foot = TALL ? H0 - 236 : rows < 2 ? 700 : 790;
  const list = field.set(key, {
    items: items.map((e, i) => ({ ...e, c: i % n, r: Math.floor(i / n) })), cols: Array.from({ length: n }, (_, c) => CX + (c - (n - 1) / 2) * gap),
    w, foot, next: foot - w * (TALL ? 0.76 : 0.9), eye: BACK, fade: TALL ? [3.4, 5.4] : [5.4, 8], seen: TALL ? 4 : 6, go: open,
  }, { to });
  const S = screen({ ...me, field: true }, { list, eye: BACK, late: 620, rest: 1500, kind: 'far', html: `<div class="tt">${title(word)}</div>`, ...more });
  field.field.near = (e) => retitle(e ? e.name : word);
  return S;
};
/** Every part of one kind. */
export const kind = (k) => {
  sheet(k.id);
  const last = was.part?.kind === k.k ? was.part : null;
  stepBack({ name: 'field', k: k.k, app: !!k.app, part: last }, {
    key: `kind:${k.id}`, items: k.parts.map((p) => ({ id: `p:${p.slug}`, name: p.name, tex: partTex(p.slug), load: () => want(small(p.slug)), part: p })), word: k.name, to: last && `p:${last.slug}`,
    open: (e) => go(`/parts/${e.part.slug}`), tabs: kindTabs(k.k),
    pull: pulled((next) => (next === k ? `/parts/${(last ?? k.parts[0]).slug}` : `/parts/${next.id}`)),
  });
  name(k.name, `${k.name}: ${k.parts.length} parts.`);
};
/** All parts of one side, every kind behind its own bookmark. You stand high above the water, and the columns run on into the dark. */
export const all = (side = WEB) => {
  const word = `${count(side)}.`, app = side === APP, tabs = kindTabs(-1, null, side), pull = pulled((k) => `/parts/${k.id}`);
  if (!side.length) return lost();
  for (const k of side) sheet(k.id);
  if (TALL) return allUpright(word, side);
  const list = field.set(app ? 'all:app' : 'all', {
    items: side.flatMap((k) => k.parts.map((p, r) => ({ id: `p:${p.slug}`, name: `${p.name}, ${k.name}`, tex: partTex(p.slug), load: () => want(small(p.slug)), part: p, c: k.n, r }))),
    cols: tabs.slice(0, side.length).map((t) => t.x), w: 104, foot: 768, next: 670, eye: HIGH, fade: [4.6, 8.6], seen: 5, go: (e) => go(`/parts/${e.part.slug}`),
  });
  const lit = (n) => side.forEach((k) => turnTab(`k:${k.id}`, k.n === n ? 'on' : 'shut', k.n === n));
  screen({ name: 'all', at: 'parts', app, field: true }, { list, tabs, pull, eye: HIGH, late: 700, rest: 1500, kind: 'far', html: `<div class="tt">${title(word)}</div>` });
  field.field.near = (e) => {
    retitle(e ? e.part.name : word);
    lit(e ? e.c : -1);
  };
  name(app ? 'All app parts' : 'All parts', `${word} ${side.length} kinds.`);
};
/** On a phone the names of the kinds stand beside their parts, and the way to the other side is a word beside the title. */
const allUpright = (word, side) => {
  const app = side === APP, step = (H0 - 158) / side.length, w = Math.min(56, (W0 - 150) / 4.8, (step - 8) * 1.6), line = (k) => 138 + (k + 1) * step;
  const list = side.flatMap((k) => k.parts.slice(0, 5).map((p, j) => [pg(p), spot(116 + w / 2 + j * ((W0 - 136 - w) / 4), line(k.n), w, HIGH), { delay: 200 + k.n * 30 + j * 40, ms: 600, power: 0.2 }]));
  screen({ name: 'all', at: 'parts', app }, {
    list, eye: HIGH, late: 700, rest: 1500, kind: 'far',
    html: `<div class="tt">${title(word)}</div>${APP.length ? `<a class="plain f" style="right:20px;top:104px" href="${app ? '/parts' : '/parts/app'}">${app ? 'Website parts' : 'App parts'}</a><a class="plain f" style="left:20px;top:104px" href="/everyone">Everyone</a>` : ''}${side.map((k) => `<a class="plain f" style="left:20px;top:${line(k.n) - 38}px" href="/parts/${k.id}">${k.name}</a>`).join('')}`,
    ready: () => {
      for (const [p] of list) {
        const { name: n, slug, kind: k } = of.get(p.id.slice(2));
        press(p, `${n}, ${KINDS[k].name}`, () => go(`/parts/${slug}`));
      }
    },
  });
  name(app ? 'All app parts' : 'All parts', `${word} ${side.length} kinds.`);
};
/** An address that leads nowhere. */
export const lost = () => {
  screen({ name: 'lost' }, { list: [], tabs: kindTabs(-1), pull: pulled((k) => `/parts/${k.id}`), html: `<div class="left ask">${title('Nothing stands here.')}<div class="keys f"><a class="key" href="/parts">All parts</a></div></div>` });
  name('Not found', 'This page does not exist.');
};
