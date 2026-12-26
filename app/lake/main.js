// Black water, the whole site: the address decides what stands in the lake. On the home page the entrance comes first, every time.
import { CALM, follow } from './view.js';
import { begin, dye, page } from './lake.js';
import { of, kindAt, KINDS, PARTS, APP, sheet, want, large } from './site.js';
import { $, said } from './words.js';
import { read, go, onArrive, catchLinks } from './address.js';
import * as scenes from './scenes.js';
import { entrance, settle } from './entrance.js';

/** The part that stands in front when you arrive. */
const HOME = of.get('pool-floor') ?? PARTS[0];
/** Close-up, fitting room, websites and Connect come when they are needed, or when nothing moves. */
const load = { part: () => import('./part.js'), room: () => import('./room.js'), webs: () => import('./webs.js'), connect: () => import('./connect.js') };
let asked = 0;
const later = async (what, f) => {
  const mine = ++asked;
  try {
    const m = await load[what]();
    if (mine === asked) f(m);
  } catch {
    if (mine === asked) location.reload(); // a new version of the site is online: the old files are gone
  }
};
const route = () => {
  const [place, a, b] = read(), p = of.get(a);
  asked++;
  if (!place) return scenes.part(HOME, true);
  if (place === 'parts') {
    if (!a || (a === 'app' && !b)) return scenes.all(a ? APP : undefined);
    if (kindAt(a) >= 0 && !b) return scenes.kind(KINDS[kindAt(a)]);
    if (p && !b) return scenes.part(p);
    if (p && (b === 'open' || b === 'code')) return later('part', (m) => m[b](p));
  }
  if (place === 'mix') return later('room', (m) => (a === 'start' ? m.start() : a === 'alone' ? m.alone() : a === 'code' ? m.code() : m.room(a)));
  if (place === 'websites') return later('webs', (m) => (a === 'all' ? m.websites() : a === 'pair' ? m.pair(b ?? '') : a === 'winners' ? (b === 'all' ? m.winners() : m.winner(b)) : b === 'look' ? m.look(a) : m.website(a)));
  if (place === 'connect') return later('connect', (m) => m.connect(a));
  return scenes.lost();
};

addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented) return;
  if (e.target.closest?.('input, textarea, select')) { // first out of the field, then back
    if (e.key === 'Escape') e.target.blur();
    return;
  }
  const w = scenes.was, p = w.part;
  if (e.key === 'Escape') {
    const up = { open: () => `/parts/${p.slug}`, code: () => `/parts/${p.slug}`, part: () => `/parts/${KINDS[p.kind].id}`, field: () => (w.app ? '/parts/app' : '/parts'), alone: () => '/mix', suit: () => '/mix', look: () => `/websites/${w.site.slug}`, pair: () => `/websites/${w.site.slug}`, website: () => '/websites/all', winner: () => '/websites/winners/all' }[w.name];
    if (up) go(up());
    return;
  }
  const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
  if (!step || !p || !['part', 'open'].includes(w.name)) return;
  const l = KINDS[p.kind].parts, next = l[(l.indexOf(p) + step + l.length) % l.length];
  e.preventDefault();
  go(`/parts/${next.slug}${w.name === 'open' ? '/open' : ''}`);
});

/** While nothing moves, the rest of the site is fetched, so that no step waits for it. First what lets the water mirror the running part. */
const rest = () => {
  if (!CALM) setTimeout(() => import('./mirror.js').then(({ Mirror }) => scenes.run.mirror(new Mirror(0.4, 430))).catch(() => {}), 900);
  const idle = globalThis.requestIdleCallback ?? ((f) => setTimeout(f, 300));
  const l = Object.values(load);
  const next = () => l.length && idle(() => l.shift()().then(next, () => {}));
  setTimeout(next, 2500);
};

/** Starts the site. Called once, by app/start.tsx. */
export const start = async () => {
  const arriving = !read().length && !CALM, view = $('#view');
  await Promise.all(['650 58px "Mona Sans"', '500 150px Imbue'].map((f) => document.fonts.load(f).catch(() => {})));
  let begun = false;
  follow(view, () => begun && route());
  catchLinks();
  onArrive(route);
  if (arriving) {
    dye([...scenes.kindTabs(-1), ...scenes.kindTabs(HOME.kind)]);
    scenes.run.load(HOME.site, HOME.slug).then(() => scenes.run.on || scenes.run.rest(true));
    want(large(HOME.slug), true);
  }
  begin();
  document.documentElement.classList.add('awake');
  const enter = () => {
    begun = true;
    if (arriving) scenes.was.name = 'entrance';
    route();
    rest();
  };
  if (arriving) {
    said('MATTER. Website parts that stand in black water. Press any key to skip the entrance.');
    entrance(enter);
  } else {
    settle();
    enter();
  }
  // For looking inside while testing, on this computer only.
  if (/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)) globalThis.matter = { scenes, page, sheet, PARTS, KINDS, row: await import('./row.js'), field: (await import('./field.js')).field, ...(await import('./lake.js')) };
};
