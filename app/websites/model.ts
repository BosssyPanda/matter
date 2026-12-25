import { GROUPS, KINDS, pair, pack } from '../../lib/outfit.mjs';
import { wornOf, type Outfit } from '../mix/engine';

/** A finished website from content/websites.json. `draft` is the lead's word: a draft is never called finished. */
export type SiteIn = { slug: string; name: string; kind: string; line: string; draft: boolean; outfit: Record<string, unknown>; /** its photograph, for when it sleeps */ face?: string };
export type Site = Omit<SiteIn, 'outfit'> & { outfit: Outfit };
export type Side = 'a' | 'b';
export type From = Record<string, Side>;
export type Award = { slug: string; name: string; url: string; maker: string; award: string; when: string; proof: string; best: string; try: string; kinds: string[]; parts: string[] };

export const ALL: string[] = KINDS;
const GROUP_SIDE: Record<string, Side> = { look: 'a', build: 'b', life: 'a' };
const groupOf = (kind: string) => Object.keys(GROUPS).find((g) => (GROUPS as Record<string, string[]>)[g].includes(kind)) ?? 'look';

export const has = (o: Outfit, kind: string) => wornOf(o, kind).length > 0;
/** The first throw of every lever: the look from A, the build from B, the life from A, and where the chosen side has nothing the other side gives. */
export function start(a: Outfit, b: Outfit): From {
  const from: From = {};
  for (const k of ALL) {
    let s = GROUP_SIDE[groupOf(k)];
    const [mine, other] = s === 'a' ? [a, b] : [b, a];
    if (!has(mine, k) && has(other, k)) s = s === 'a' ? 'b' : 'a';
    from[k] = s;
  }
  return from;
}
export const made = (a: Outfit, b: Outfit, from: From, words: Side): Outfit => pair(a, b, { ...from, words }) as Outfit;
export const mixAddress = (o: Outfit) => `/mix#o=${pack(o)}`;

/** What one lever says: the part it gives, or "Its own" when the side it leans to wears nothing of that kind. */
export function say(a: Outfit, b: Outfit, from: From, kind: string, name: (slug: string) => string) {
  const wa = wornOf(a, kind), wb = wornOf(b, kind), mine = from[kind] === 'a' ? wa : wb;
  const same = wa.length > 0 && wa.join() === wb.join();
  const text = mine.length ? mine.map(name).join(' + ') : 'Its own';
  return { text, same, a: wa.map(name).join(' + ') || 'its own', b: wb.map(name).join(' + ') || 'its own' };
}
export const gives = (a: Outfit, b: Outfit, from: From) => ({
  a: ALL.filter((k) => from[k] === 'a' && has(a, k)).length,
  b: ALL.filter((k) => from[k] === 'b' && has(b, k)).length,
});

export const slugOf = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// ---- the address: the one place that says which view is open ----
export type View = { v: 'finished' } | { v: 'pair'; a: string; b: string } | { v: 'winners'; slug: string };
export function parse(hash: string, sites: { slug: string }[], winners: { slug: string }[]): View {
  const h = decodeURIComponent(hash.replace(/^#/, ''));
  if (h.startsWith('pair')) {
    const [a, b] = (h.split('=')[1] ?? '').split('+');
    const ok = (s?: string) => (s && sites.some((x) => x.slug === s) ? s : undefined);
    const A = ok(a) ?? sites[0]?.slug, B = ok(b) ?? sites.find((x) => x.slug !== A)?.slug;
    if (A && B && A !== B) return { v: 'pair', a: A, b: B };
    return { v: 'finished' };
  }
  if (h.startsWith('winners')) { const s = h.split('/')[1]; return { v: 'winners', slug: winners.some((w) => w.slug === s) ? s : winners[0]?.slug ?? '' }; }
  return { v: 'finished' };
}
export const addressOf = (v: View) => (v.v === 'pair' ? `#pair=${v.a}+${v.b}` : v.v === 'winners' ? `#winners/${v.slug}` : '#');

/** The place of every slab on the wall, largest first. Widths and heights differ on purpose; nothing is a row of equals. */
export type Box = { x: number; y: number; w: number; h: number };
export function wallBoxes(n: number, W: number, H: number, gap = 24): Box[] {
  if (n <= 0) return [];
  if (n === 1) { const w = Math.min(W, Math.round(H * 1.25)); return [{ x: Math.round((W - w) / 2), y: 0, w, h: H }]; }
  const A = Math.round(W * (n === 2 ? 0.56 : n === 3 ? 0.47 : 0.4));
  const x0 = A + gap, RW = W - x0, rest = n - 1, out: Box[] = [{ x: 0, y: 0, w: A, h: H }];
  if (rest <= 2) {
    const ws = rest === 1 ? [RW] : [Math.round((RW - gap) * 0.42), RW - gap - Math.round((RW - gap) * 0.42)];
    let x = x0;
    for (let i = 0; i < rest; i++) { const h = Math.round(H * (rest === 1 ? 0.84 : 0.84)); out.push({ x, y: i ? H - h : 0, w: ws[i], h }); x += ws[i] + gap; }
    return out;
  }
  const cols = Math.ceil(rest / 2), cw = (RW - gap * (cols - 1)) / cols;
  for (let i = 0; i < rest; i++) {
    const c = Math.floor(i / 2), r = i % 2, inCol = Math.min(2, rest - c * 2);
    const x = Math.round(x0 + c * (cw + gap)), w = Math.round(cw);
    if (inCol === 1) { out.push({ x, y: 0, w, h: H }); continue; }
    const top = Math.round((H - gap) * (c % 2 ? 0.46 : 0.54)), bot = H - gap - top;
    out.push(r === 0 ? { x, y: 0, w, h: top } : { x, y: top + gap, w, h: bot });
  }
  return out;
}
