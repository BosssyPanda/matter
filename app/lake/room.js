// The fitting room: your website stands in the lake and wears what you tap. Tap a part, it dives, and the website has it on. Tap it again and it comes off.
import * as O from '../../lib/outfit.mjs';
import { TALL, W0, H0 } from './view.js';
import { full, F, LOW, CX, spot, page, pages, tw, at, now, ring, out, glide, turnTab, state } from './lake.js';
import { WORN as KINDS, slotOf, of, kindAt, find, want, has, small, pic, smallTex } from './site.js';
import { $, title, esc, said, retitle, press, hang } from './words.js';
import { go, settle } from './address.js';
import { Run, foot, tame } from './live.js';
import { Mirror } from './mirror.js';
import { screen, kindTabs, kindOfTab, inRow, tabAt, was, runs, BIG, HILL, PAGE, name, lost } from './scenes.js';
import * as row from './row.js';
import * as field from './field.js';

const wear = (o, slug) => O.wear(o, find(slug).library, { part: slug }, find);
/** A beginning with what it wears (STARTERS in lib/outfit.mjs), or with only the first of it. */
const dressed = (kind, all = true) => O.STARTERS[kind].wears.slice(0, all ? undefined : 1).reduce((o, c) => O.wear(o, find(c.part).library, c, find), O.starter(kind));
/** The parts of one kind that a website wears. */
export const wornOf = (o, kind) => [o?.choices?.[kind]].flat().filter(Boolean).map((c) => c.part);
const allWorn = (o) => KINDS.flatMap((k) => wornOf(o, k.id));
/** Three finished, calm websites to begin with. */
const STARTS = [
  { id: 'launch', name: 'A launch' },
  { id: 'shop', name: 'A shop' },
  { id: 'portfolio', name: 'A portfolio' },
];
/** What a part is put on when somebody taps "Wear it" before there is a website. */
const base = () => dressed('portfolio', false);

// ---- your website: this computer remembers it, and its address carries it ----
const STORE = 'matter.mix.v1';
let mine = null;
const unpacked = (t) => {
  try { return O.unpack(t) || null; } catch { return null; }
};
const keep = (o) => {
  mine = o;
  try { localStorage.setItem(STORE, O.pack(o)); } catch { /* a private window: the address still carries it */ }
};
const write = () => /^\/mix\/(?!start)/.test(location.pathname) && settle(`${location.pathname}#o=${O.pack(mine)}`);
/** What the address asks for: a whole website counts when somebody arrives with it, a part always. */
const asked = () => {
  const h = location.hash.slice(1);
  if (h.startsWith('o=') && (!mine || !was.name)) keep(unpacked(h.slice(2)) ?? mine ?? base());
  try { mine ??= unpacked(localStorage.getItem(STORE) || ''); } catch { /* a private window */ }
  const p = h.startsWith('wear=') ? of.get(decodeURIComponent(h.slice(5))) : null;
  return p && KINDS[slotOf(p)] ? p : null; // a website wears no app parts
};

/** The frame it runs in, its page in the lake, and the picture that page shows until the frame is ready. */
export const site = new Run('Your website, running');
runs.add(site);
const mirror = new Mirror(0.5, 420), you = page('you', { tex: () => (face && has(face)) || mirror.tex });
let ready = false, waiting = null, face = '', painting = 0;
site.hear((d) => {
  if (d.type !== 'wear:ready') return;
  ready = true;
  waiting?.();
  waiting = null;
});
/** The picture of your website for the water: painted when nothing moves, so it tries again until then. The picture before stays until the new one is there. */
const paint = (times) => {
  const mineNow = ++painting, now_ = () => {
    if (mineNow !== painting || !ready) return;
    if (state.moving > 3) return setTimeout(now_, 180);
    site.el.contentWindow.requestAnimationFrame(() => {
      if (mineNow !== painting) return;
      mirror.paint(site.el);
      you.mir = mirror.tex;
      face = '';
    });
  };
  for (const t of times) setTimeout(now_, t);
};
/** Dresses the running website. The first time it is loaded, after that only what changes is sent. hit: where on it the new part lands. */
const dress = async (o, hit) => {
  keep(o);
  if (!site.src) {
    site.src = 'you';
    const come = new Promise((r) => { waiting = r; });
    site.open(`/wear.html#${O.pack(o)}`);
    await Promise.race([come, new Promise((r) => { setTimeout(r, 4000); })]);
    tame(site.el);
    await new Promise((r) => { setTimeout(r, 420); });
  } else {
    while (!ready) await new Promise((r) => { setTimeout(r, 30); });
    site.say({ type: 'wear:set', outfit: o, at: hit, still: !hit });
  }
  foot(site.el);
  paint([700, 1700]);
};
/** The place that changes comes into view when it is out of sight. Colour, materials and backgrounds change the whole page. */
const CELL = { type: 'headline', layout: 'headline', navigation: 'menu', controls: 'control', imagery: 'picture', effects: 'picture', interaction: 'picture', motion: 'picture' };
const show = (kind, slug, tries = 40) => {
  const l = wornOf(mine, 'sections'), key = kind === 'sections' ? (l.includes(slug) ? `section-${find(slug).role}` : '') : find(slug).own ? kind : CELL[kind];
  const w = site.el.contentWindow, cell = (k) => site.el.contentDocument?.querySelector(`[data-cell="${k}"]:not([data-leaving])`), e = key && (cell(key) ?? cell(kind === 'layout' ? 'arrangement' : kind)), r = e?.getBoundingClientRect();
  if (r && (r.bottom < 60 || r.top > w.innerHeight - 60)) site.say({ type: 'wear:show', place: key });
  else if (key && !e && tries) setTimeout(show, 40, kind, slug, tries - 1);
};
const called = () => mine?.words?.name || mine?.name || 'Your website';
/** A finished website from somewhere else on the lake becomes yours: it keeps its place and only turns into your own. */
export const adopt = (o, p, picture = '') => {
  keep(O.unpack(O.pack(o)) ?? o);
  face = picture;
  you.turn++;
  Object.assign(you, { x: p.x, z: p.z, w: p.w, h: p.h, up: p.up, light: 1, wet: 0, lift: 0, sinking: false, mir: p.mir ?? null });
  pages.delete(p.id);
  dress(mine);
};

// ---- the first question ----
export const start = () => {
  const w = TALL ? Math.min(200, (H0 - 330) * 0.42) : 424, line = (i) => H0 - 40 - (2 - i) * (w * 0.625 + 28), X = [252, 720, 1188];
  const pg = (s) => page(`start:${s.id}`, { tex: () => has(pic(`start-${s.id}-big`)) || has(pic(`start-${s.id}`)) });
  const light = (id) => {
    for (const s of STARTS) {
      tw(pg(s), 'light', !id || s.id === id ? 1 : 0.42, 260, glide);
      tw(pg(s), 'lift', s.id === id ? 0.04 : 0, 260, glide);
      turnTab(`m:${s.id}`, s.id === id ? 'on' : 'shut', s.id === id);
    }
  };
  const pick = (id) => {
    const s = STARTS.find((q) => `m:${q.id}` === id);
    adopt(dressed(s.id), pg(s), pic(`start-${s.id}-big`));
    go('/mix/sections');
  };
  for (const s of STARTS) {
    want(pic(`start-${s.id}`));
    want(pic(`start-${s.id}-big`), true);
  }
  screen({ name: 'start', at: 'mix' }, {
    list: STARTS.map((s, i) => [pg(s), TALL ? spot(20 + w / 2, line(i), w, HILL) : { x: X[i], z: 0, w, h: w * 0.625 }, { delay: (was.name ? 330 : 0) + i * 120, ms: 760, power: 0.9, when: () => pg(s).tex() }]),
    tabs: STARTS.map((s, i) => ({ id: `m:${s.id}`, name: s.name, look: 'shut', ...(TALL ? { x: w + 50 + (W0 - w - 70) / 2, y: line(i), w: Math.min(130, W0 - w - 70) } : { x: X[i], w: 150 }) })),
    tabWord: 'What are you making?', pull: pick, eye: TALL ? HILL : LOW, late: was.name ? 620 : 420, rest: 1100, html: `<div class="left ask">${title('What are you making?')}</div>`,
    ready: () => STARTS.forEach((s) => press(pg(s), s.name, () => pick(`m:${s.id}`), { near: () => light(s.id), far: () => light(null) })),
  });
  name('Mix', 'What are you making? A launch, a shop or a portfolio.');
};

// ---- your website and the parts of one kind ----
/** The whole kind stands in front, the website a step further back. */
let spread = false;
const marked = (e) => (wornOf(mine, KINDS[slotOf(e.part)].id).includes(e.part.slug) ? 'red' : '');
const looks = (open) => kindTabs(open, (k) => (k.k === open ? 'on' : wornOf(mine, k.id).length ? 'worn' : 'shut'));
/** id: the kind that is open. */
export const room = (id) => {
  if (id && !KINDS[kindAt(id)]) return lost();
  const part = asked(), k = part ? KINDS[slotOf(part)] : KINDS[Math.max(0, kindAt(id))], here = was.name === 'room';
  if (!mine && !part) return start();
  if (part) {
    if (!mine) {
      face = pic(`${part.slug}-worn`);
      want(face, true);
    }
    dress(wear(mine ?? base(), part.slug), here ? { x: 720, y: 450 } : null);
  } else if (!site.src) dress(mine);
  if (!here) spread = false;
  const stood = you.up > 0.5 && !you.sinking, delay = here ? 260 : 620, eye = spread ? (TALL ? HILL : -260) : LOW;
  const place = !spread ? BIG : TALL ? spot(CX, F - 40, PAGE[0] * 0.72, HILL) : spot(CX, 528, 700, -260);
  const n = TALL ? 4 : Math.min(9, Math.max(5, k.parts.length)), gap = (TALL ? W0 - 32 : 1350) / n;
  const side = !spread ? row.bring(k.id, inRow(k), part?.slug ?? wornOf(mine, k.id)[0], delay) : field.set(`room:${k.id}`, {
    items: k.parts.map((p, i) => ({ id: `r:${p.slug}`, name: p.name, tex: smallTex(p.slug), load: () => want(small(p.slug)), part: p, c: i % n, r: Math.floor(i / n) })), cols: Array.from({ length: n }, (_, c) => CX + (c - (n - 1) / 2) * gap),
    w: Math.min(136, gap * 0.9), foot: TALL ? H0 - 236 : 794, next: TALL ? H0 - 296 : 672, eye, fade: TALL ? [1.6, 2.6] : [1.12, 1.75], seen: TALL ? 3 : 2, go: (e) => tap(e.part),
  }, { delay });
  const S = screen({ name: 'room', at: 'mix', k: k.k, front: was.front, rail: !spread, field: spread }, {
    list: [[you, place, { delay: stood ? 0 : was.name ? 470 : 0, ms: stood ? 1000 : 800, power: 1.35, when: () => you.tex() || site.on }], ...side],
    tabs: looks(k.k), eye, late: stood ? 420 : 820, rest: 1250, kind: spread ? 'far' : '',
    pull: (t) => {
      const next = kindOfTab(t);
      if (next.k !== k.k) return go(`/mix/${next.id}`);
      if (TALL && k.parts.length <= 5) return said(`${k.name} is open.`); // on a phone the row shows them all
      spread = !spread;
      room(k.id);
    },
    html: `<div class="tt">${title(called())}</div><div class="keys f kk"><a class="plain" href="/mix/start">Start again</a><a class="plain" href="/mix/alone">See it alone</a><a class="key" href="/mix/code">Take the code</a></div>`,
    ready: () => spread || row.buttons({ mark: marked, go: (e) => tap(e.part) }),
    then: async () => {
      site.lay(you);
      for (const p of k.parts.slice(0, 5)) site.say({ type: 'wear:warm', part: p.slug });
      for (const t = now(); !ready && now() - t < 3000;) await new Promise((r) => { setTimeout(r, 30); });
      if (!site.on) await new Promise((r) => { setTimeout(r, 300); });
      if (S.alive()) site.show();
    },
  });
  if (spread) {
    field.field.mark = (e) => {
      e.b.classList.add('may', 'little');
      e.b.setAttribute('aria-pressed', !!marked(e));
    };
    field.field.near = (e) => retitle(e ? e.name : called());
  }
  if (stood) site.lay(you);
  row.light(allWorn(mine));
  settle(`/mix/${k.id}#o=${O.pack(mine)}`);
  name(`${called()}, your website`, `Your website, ${called()}. ${k.name}: ${k.parts.length} parts to put on.`);
};
/** Tap it, wear it. */
const tap = (p) => {
  const kind = KINDS[slotOf(p)].id, on = wornOf(mine, kind).includes(p.slug), next = on ? O.takeOff(mine, kind, p.slug) : wear(mine, p.slug), g = page(`r:${p.slug}`), turn = ++g.turn;
  row.spare(p.slug, 1500);
  field.spare(g.id, 1500);
  g.sinking = true;
  tw(g, 'up', 0, 190, (u) => u * u);
  at(150, () => {
    ring(g.x, g.z, g.w / 2, 0.16);
    const x = spread ? (g.x < CX ? 0 : 1440) : Math.min(1440, Math.max(0, 720 + ((row.at(p.slug) - CX) / W0) * 2592));
    dress(next, { x, y: spread ? 630 : 900 });
    write();
    if (!on) show(kind, p.slug);
    row.light(allWorn(next));
    row.marked(marked);
    for (const e of field.field.l) e.b?.setAttribute('aria-pressed', !!marked(e));
    for (const k of KINDS) if (k.k !== was.k) turnTab(`k:${k.id}`, wornOf(next, k.id).length ? 'worn' : 'shut');
    you.lift = 0; // the website takes the knock
    tw(you, 'lift', -0.022, 90, out);
    at(100, () => tw(you, 'lift', 0, 420, out));
    ring(you.x, you.z, you.w / 2, 0.13);
  });
  at(760, () => {
    if (g.turn !== turn) return;
    g.sinking = false;
    g.wet = 0.8;
    tw(g, 'wet', 0, 900, (u) => u);
    tw(g, 'up', 1, 560, out);
    ring(g.x, g.z, g.w / 2, 0.1);
  });
  said(on ? `${p.name} is off.` : `Your website wears ${p.name}.`);
};

/** Back to the kind that was open. */
const home = () => `/mix/${(KINDS[was.k] ?? KINDS[0]).id}`;
/** Nothing but the website, as large as the window. */
export const alone = () => {
  asked();
  if (!mine) return start();
  if (!site.src) dress(mine);
  const S = screen({ name: 'alone', hold: true, bare: true, k: was.k }, {
    list: [[you, full(), { ms: 1100, when: () => you.tex() }]], late: 900, rest: 1150, html: `<h1 class="vh">${esc(called())}</h1><a class="hang f" href="${home()}">Back</a>`,
    then: () => {
      site.lay(you, true);
      site.show();
      hang(S, site.el);
      at(400, () => { if (S.alive()) state.covered = site.on; });
    },
  });
  write();
  name(called(), 'Your website, as large as the window.');
};
/** The code of the whole website. */
export const code = async () => {
  asked();
  if (!mine) return start();
  if (!site.src) dress(mine);
  const { sheet, siteFiles } = await import('./sheet.js'), { behind, inFront } = await import('./part.js');
  if (location.pathname !== '/mix/code') return;
  const paper = sheet([
    { id: 'plain', name: 'Plain', make: () => siteFiles(mine, 'plain') },
    { id: 'react', name: 'React', make: () => siteFiles(mine, 'react') },
    { id: 'about', name: 'Its parts', make: async () => ({ html: `<h2>What it wears</h2><dl>${KINDS.map((k) => `<dt>${k.name}</dt><dd>${wornOf(mine, k.id).map((s) => esc(of.get(s)?.name ?? s)).join(' + ') || '<span class="none">Its own</span>'}</dd>`).join('')}</dl>` }) },
  ]), to = home();
  const S = screen({ name: 'suit', at: 'mix', k: was.k, sheet: paper, bare: TALL }, {
    list: [...(TALL ? [] : [[you, behind(), { ms: 1000 }]]), [paper.p, inFront(), { delay: 260, ms: 820, power: 1.3, fresh: true }]],
    tabs: TALL ? [] : [{ id: 'm:back', name: 'Back', ...tabAt(3), look: 'on', tall: true }], tabWord: 'Back', pull: () => go(to), late: 480, rest: 1150,
    html: `${TALL ? `<a class="hang f" href="${to}">Back</a>` : ''}<div class="left">${title(called())}<p class="how f" style="--d:80ms"></p></div>`,
    then: () => {
      if (TALL) return;
      site.lay(you);
      site.show();
    },
  });
  paper.how = (r) => { $('.how', S.e).innerHTML = r.html ? '' : r.name ? `Two files for your components folder. Then write <code>&lt;${esc(r.name)} /&gt;</code> on your page.` : 'One file. Save it, double-click it, and your website opens.'; };
  write();
  name(`The code of ${called()}`);
};
