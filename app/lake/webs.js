// Finished websites, two of them made into one, and the award winners that are not ours. Whatever there is stands in the row; the bookmarks are the kinds of websites.
import SITES_FILE from '../../content/websites.json';
import WINNERS from '../../content/awards.json';
import * as O from '../../lib/outfit.mjs';
import { TALL } from './view.js';
import { full as fill, spot, page, tw, at, glide, turnTab, tabs as ribbons, ring, state, tex } from './lake.js';
import { WORN as KINDS, of, find, kindAt, want, has, large, pic } from './site.js';
import { $, title, esc, said, hang } from './words.js';
import { go, settle } from './address.js';
import { Run, foot, tame } from './live.js';
import { Mirror } from './mirror.js';
import { screen, stepBack, kindTabs, tabAt, was, pg, run, runs, BIG, name, lost } from './scenes.js';
import * as row from './row.js';
import { adopt, wornOf } from './room.js';

/** The kinds of websites, in the words of the first question in the fitting room. */
const GENRES = [{ id: 'launch', name: 'Launches' }, { id: 'shop', name: 'Shops' }, { id: 'portfolio', name: 'Portfolios' }];
const rank = (w) => (GENRES.findIndex((g) => g.id === w.kind) + 9) % 9;
export const SITES = [...SITES_FILE].sort((a, b) => rank(a) - rank(b));
const siteAt = (slug) => SITES.find((s) => s.slug === slug);
const link = (o) => `/wear.html#${O.pack(o)}`;
const photo = (s) => pic(`site-${s.slug}-big`), little = (s) => pic(`site-${s.slug}`);
const web = (s) => page(`s:${s.slug}`, { tex: () => has(photo(s)) || has(little(s)) });
const inRow = () => SITES.map((s) => ({ id: `s:${s.slug}`, name: s.name, tex: () => has(little(s)), load: () => want(little(s)), site: s }));
/** The bookmarks. open: 'launch', 'shop', 'portfolio' or 'winners'. */
const genres = (open) => [...GENRES, { id: 'winners', name: 'Award winners', away: true }].map((g, i) => ({ id: `g:${g.id}`, name: g.name, ...tabAt(i, 4, 2), look: g.away ? 'away' : g.id === open ? 'on' : 'shut', tall: g.id === open }));
const pull = (open) => (t) => {
  const id = t.slice(2);
  if (id === open) go(id === 'winners' ? '/websites/winners/all' : '/websites/all');
  else go(id === 'winners' ? '/websites/winners' : `/websites/${SITES.find((s) => s.kind === id).slug}`);
};
const WORD = 'Kinds of websites';

/** One finished website in front, all of them in the row. */
export const website = (slug) => {
  if (slug && !siteAt(slug)) return lost();
  const s = siteAt(slug) ?? SITES[0], same = was.name === 'website', over = was.name === 'websites', first = !was.name, next = SITES[(SITES.indexOf(s) + 1) % SITES.length];
  for (const q of SITES) want(little(q));
  want(photo(s), true);
  const S = screen({ name: 'website', at: 'websites', site: s, front: `s:${s.slug}`, rail: true }, {
    list: [[web(s), BIG, { delay: first || over || was.site === s ? 0 : 330, ms: over ? 1150 : undefined, power: 1.25 }], ...row.bring('websites', inRow(), `s:${s.slug}`, first ? 420 : over ? 760 : 620)],
    tabs: genres(s.kind), tabWord: WORD, pull: pull(s.kind), late: same ? 420 : over ? 760 : 580, rest: same ? 960 : over ? 1300 : 1180,
    html: `<div class="tt">${title(s.name)}</div><p class="note f" style="--d:80ms">${esc(s.line)}</p><div class="keys f kk"><a class="plain" href="/websites/${s.slug}/look">Look</a><a class="plain" href="/websites/pair/${s.slug}+${next.slug}">Pair it</a><button class="key" type="button">Wear it</button></div>`,
    ready: () => row.buttons({
      mark: (e) => (e.site === s ? 'red' : ''),
      go: (e) => {
        if (e.site === s) return;
        row.dip(e.id);
        go(`/websites/${e.site.slug}`);
      },
    }),
    then: () => run.seat(web(s), link(s), { first: 500 }),
  });
  row.light([`s:${s.slug}`]);
  $('.key', S.e).onclick = () => {
    run.hide();
    adopt(s, web(s), photo(s));
    go('/mix/type');
  };
  name(s.name, `${s.name}. ${s.line}`);
};
/** All finished websites at once. */
export const websites = () => {
  const word = `${SITES.length} finished websites.`;
  stepBack({ name: 'websites', at: 'websites', site: was.site }, {
    key: 'websites', items: inRow().map((e) => ({ ...e, id: `s:${e.site.slug}`, tex: web(e.site).tex })), word, to: was.site && `s:${was.site.slug}`,
    open: (e) => go(`/websites/${e.site.slug}`), tabs: genres(''), tabWord: WORD, pull: pull(''),
  });
  for (const s of SITES) want(little(s));
  name('Websites', word);
};
/** A finished website, as large as the window. */
export const look = (slug) => {
  const s = siteAt(slug);
  if (!s) return lost();
  want(photo(s), true);
  const S = screen({ name: 'look', hold: true, bare: true, site: s, front: `s:${s.slug}` }, {
    list: [[web(s), fill(), { ms: 1100 }]], keep: true, late: 900, rest: 1150, html: `<h1 class="vh">${esc(s.name)}</h1><a class="hang f" href="/websites/${s.slug}">Back</a>`,
    then: async () => {
      if (!(await run.seat(web(s), link(s), { first: 500, full: true })) || !S.alive()) return;
      hang(S, run.el);
      at(400, () => { if (S.alive()) state.covered = true; });
    },
  });
  name(s.name, `${s.name}, as large as the window.`);
};

// ---- two made into one ----
/** At first the left one gives how it looks and moves, the right one what it is built of. */
const LOOKS = ['type', 'colour', 'materials', 'backgrounds', 'imagery', 'effects', 'motion', 'interaction'];
const from = {}, duo = new Run('The new website, running'), mirror = new Mirror(0.5, 420), both = page('duo', { tex: () => both.mir });
runs.add(duo);
let key = '', ready = false, waiting = null;
duo.hear((d) => {
  if (d.type !== 'wear:ready') return;
  ready = true;
  waiting?.();
});
const paint = (times) => times.forEach((t) => setTimeout(() => ready && duo.el.contentWindow.requestAnimationFrame(() => {
  mirror.paint(duo.el);
  both.mir = mirror.tex;
}), t));
/** two: '<a>+<b>'. The red one and the pale one stand marked in the row; any other takes the place of the pale one, and the pale one itself changes sides. */
export const pair = (two) => {
  const [sa, sb] = two.split('+'), A = siteAt(sa) ?? SITES[0], other = siteAt(sb), B = other && other !== A ? other : SITES[(SITES.indexOf(A) + 1) % SITES.length], here = was.name === 'pair';
  settle(`/websites/pair/${A.slug}+${B.slug}`);
  if (key !== `${A.slug}+${B.slug}`) {
    key = `${A.slug}+${B.slug}`;
    for (const k of KINDS) {
      const has_ = (o) => wornOf(o, k.id).length > 0, first = LOOKS.includes(k.id) ? A : B, second = first === A ? B : A;
      from[k.id] = (has_(first) || !has_(second) ? first : second) === A ? 'a' : 'b';
    }
  }
  const made = () => O.pair(A, B, { ...from, words: 'a' }, find), both_ = `${A.name} + ${B.name}`;
  for (const s of SITES) want(little(s));
  if (!duo.src) {
    duo.src = 'duo';
    const come = new Promise((r) => { waiting = r; });
    duo.open(link(made()));
    come.then(() => {
      tame(duo.el);
      foot(duo.el);
      paint([500, 1500, 3000]);
    });
  } else {
    duo.say({ type: 'wear:set', outfit: made(), still: !here, ...(here ? { at: { x: 1440, y: 420 } } : {}) });
    paint([300, 1200, 2500]);
  }
  /** A bookmark is pulled: this kind now comes from the other website. */
  const turn = (id) => {
    const k = id.slice(2), t = ribbons.get(id), right = from[k] === 'a';
    from[k] = right ? 'b' : 'a';
    t.look = right ? 'away' : 'on';
    duo.say({ type: 'wear:set', outfit: made(), at: { x: right ? 1440 : 0, y: 420 } });
    tw(both, 'lift', -0.022, 90);
    at(100, () => tw(both, 'lift', 0, 420));
    ring(both.x, both.z, both.w / 2, 0.13);
    tw(t, 'up', 0.5, 110, glide);
    at(120, () => tw(t, 'up', 1, 380));
    paint([700, 1700]);
    said(`${KINDS[kindAt(k)].name} from ${right ? B.name : A.name}.`);
  };
  const mark = (e) => (e.site === A ? 'red' : e.site === B ? 'pale' : '');
  const S = screen({ name: 'pair', at: 'websites', site: A, rail: true }, {
    list: [[both, BIG, { delay: here ? 0 : was.name ? 330 : 0, power: 1.4, when: () => both.mir }], ...row.bring('websites', inRow(), `s:${A.slug}`, 620)],
    tabs: kindTabs(-1, (k) => (from[k.id] === 'a' ? 'on' : 'away')), tabWord: 'Where each kind comes from', pull: turn, late: here ? 420 : 700, rest: here ? 960 : 1500,
    html: `<div class="tt">${title(both_)}</div><p class="note f" style="--d:80ms">Red comes from ${esc(A.name)}, pale from ${esc(B.name)}. Pull a bookmark to change it.</p><div class="keys f kk"><button class="plain" type="button" data-code>Take the code</button><button class="key" type="button" data-wear>Wear it</button></div>`,
    ready: () => row.buttons({
      mark, name: (e) => (e.site === A ? e.name : e.site === B ? 'Change sides' : `+ ${e.name}`),
      say: (e) => (e.site === A ? `${e.name}, the red one` : e.site === B ? `${e.name}, the pale one. Change sides` : `${e.name}, in place of ${B.name}`),
      go: (e) => {
        if (e.site === A) return;
        row.dip(e.id);
        go(`/websites/pair/${e.site === B ? `${B.slug}+${A.slug}` : `${A.slug}+${e.site.slug}`}`);
      },
    }),
    then: () => {
      duo.lay(both);
      duo.show();
    },
  });
  row.light([`s:${A.slug}`, `s:${B.slug}`]);
  const take = (to) => () => {
    const o = { ...made(), name: both_ };
    duo.hide();
    adopt(o, both);
    page('duo', { tex: () => both.mir });
    go(to);
  };
  $('[data-wear]', S.e).onclick = take('/mix/type');
  $('[data-code]', S.e).onclick = take('/mix/code');
  name(both_, `${A.name} and ${B.name} in one. Red comes from the first, pale from the second.`);
};

// ---- award winners: only linked, never copied. In the row stand their names, not their pictures ----
const slugOf = (w) => w.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const cards = new Map();
/** A pale card with the name of a winner. */
const card = (w) => {
  if (cards.has(w)) return cards.get(w);
  const c = Object.assign(document.createElement('canvas'), { width: 512, height: 320 }), g = c.getContext('2d'), words = w.name.split(' ');
  g.fillStyle = '#d8d5c9';
  g.fillRect(0, 0, 512, 320);
  g.fillStyle = '#0a0a0a';
  g.fontStretch = 'expanded';
  let size = 132, lines = [];
  const wide = (t) => g.measureText(t).width;
  do {
    size -= 4;
    g.font = `800 ${size}px "Mona Sans"`;
    lines = [''];
    for (const t of words) {
      const l = lines.at(-1);
      if (l && wide(`${l} ${t}`) > 452) lines.push(t); else lines[lines.length - 1] = l ? `${l} ${t}` : t;
    }
  } while (size > 40 && (lines.length * size * 0.98 > 236 || lines.some((l) => wide(l) > 452)));
  lines.forEach((l, i) => g.fillText(l, 30, 268 - (lines.length - 1 - i) * size * 0.98));
  cards.set(w, tex(c));
  return cards.get(w);
};
const names = () => WINNERS.map((w) => ({ id: `w:${slugOf(w)}`, name: w.name, tex: () => card(w), winner: w }));
/** One winner: what it is, a link to it, and our part that does the same. */
export const winner = (slug) => {
  const asked = WINNERS.find((x) => slugOf(x) === slug);
  if (slug && !asked) return lost();
  const w = asked ?? WINNERS[0], me = w.parts.map((s) => of.get(s)).find(Boolean) ?? KINDS[kindAt(w.kinds[0])].parts[0], same = was.name === 'winner', first = !was.name;
  want(large(me.slug), true);
  const S = screen({ name: 'winner', at: 'websites', winner: w, rail: true }, {
    list: [...(TALL ? [] : [[pg(me), spot(1010, 672, 780), { delay: same ? 200 : first ? 0 : 330, power: 1.2 }]]), ...row.bring('winners', names(), `w:${slugOf(w)}`, first ? 420 : 620)],
    tabs: genres('winners'), tabWord: WORD, pull: pull('winners'), late: same ? 260 : 560, rest: 1180, kind: 'win',
    html: `<div class="half${w.name.length > 22 ? ' longer' : w.name.length > 14 ? ' long' : ''}">${title(w.name)}<p class="f">${esc(w.award)}, ${esc(w.when)}. By ${esc(w.maker)}</p><p class="f" style="--d:60ms">${esc(w.best)}</p><p class="f dim" style="--d:100ms">Try this there: ${esc(w.try)}</p><div class="keys f" style="--d:140ms"><a class="key" href="${esc(w.url)}" target="_blank" rel="noopener noreferrer">Go to the site</a>${TALL ? `<a class="plain" href="/parts/${me.slug}">Our ${esc(me.name)}</a>` : ''}</div><p class="f dim last" style="--d:180ms">Not made by us. We only link to them. <a href="${esc(w.proof)}" target="_blank" rel="noopener noreferrer">The proof</a></p></div>${TALL ? '' : `<div class="cap f"><a href="/parts/${me.slug}">${esc(me.name)}</a><small>Our part that does the same</small></div>`}`,
    ready: () => row.buttons({
      mark: (e) => (e.winner === w ? 'red' : ''), name: () => '', // the card is the name already
      go: (e) => {
        if (e.winner === w) return;
        row.dip(e.id);
        go(`/websites/winners/${e.id.slice(2)}`);
      },
    }),
    then: () => TALL || run.seat(pg(me), me.site, { slug: me.slug }),
  });
  row.light([`w:${slugOf(w)}`]);
  name(`${w.name}, award winners`, `${w.name}, ${WINNERS.indexOf(w) + 1} of ${WINNERS.length}. Not made by us.`);
};
/** All winners at once. */
export const winners = () => {
  const word = `${WINNERS.length} award winners.`;
  stepBack({ name: 'winners', at: 'websites', winner: was.winner }, {
    key: 'winners', items: names().map((e) => ({ ...e, id: `f:${e.id}` })), word, to: was.winner && `f:w:${slugOf(was.winner)}`,
    open: (e) => go(`/websites/winners/${e.id.slice(4)}`), tabs: genres('winners'), tabWord: WORD, pull: (t) => (t === 'g:winners' ? go(was.winner ? `/websites/winners/${slugOf(was.winner)}` : '/websites/winners') : pull('winners')(t)),
  });
  name('Award winners', `${word} Not made by us, we only link to them.`);
};
