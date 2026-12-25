import { KINDS, pack, takeOff, unpack, wear } from '../../lib/outfit.mjs';

/** The website: twelve choices and its words (docs/MASHUP.md). Only what this page reads is typed. */
export type Choice = { part: string };
export type Outfit = { kind: string; name: string; line?: string; choices: Record<string, Choice | Choice[] | undefined> } & Record<string, unknown>;
/** `own`: a Motion or Interaction part that wraps nothing and stands in a block of its own, named after its kind. */
export type Finder = (slug: string) => { library?: string; role?: string; own?: boolean } | null;

const STORE = 'matter.mix.v1';

export const wornOf = (o: Outfit | null | undefined, kind: string): string[] => {
  const v = o?.choices?.[kind];
  return !v ? [] : Array.isArray(v) ? v.map((c) => c.part) : [v.part];
};
export const normal = (o: unknown): Outfit | null => { try { return (unpack(pack(o)) as Outfit | null) ?? null; } catch { return null; } };

/** One tap: wears the part, or takes it off when it is the one worn. */
export const toggled = (o: Outfit, kind: string, slug: string, find: Finder): { next: Outfit; on: boolean } => {
  const on = wornOf(o, kind).includes(slug);
  return { next: (on ? takeOff(o, kind, slug) : wear(o, kind, { part: slug }, find)) as Outfit, on: !on };
};
export const worn = (o: Outfit, kind: string, slug: string, find: Finder) => (wornOf(o, kind).includes(slug) ? o : (wear(o, kind, { part: slug }, find) as Outfit));
export { KINDS };

export const hashOf = (o: Outfit) => `#o=${pack(o)}`;
export const save = (o: Outfit | null) => {
  try { if (o) localStorage.setItem(STORE, pack(o)); else localStorage.removeItem(STORE); } catch { /* private mode: the address still carries it */ }
  try { history.replaceState(history.state, '', `${location.pathname}${location.search}${o ? hashOf(o) : ''}`); } catch { /* nothing to do */ }
};

/** What the address and this computer remember: `#o=` is a whole website, `#wear=` one part to put on, else the one kept here. */
export function remembered(): { outfit: Outfit | null; wear: string | null } {
  const h = location.hash.replace(/^#/, '');
  if (h.startsWith('wear=')) { const s = decodeURIComponent(h.slice(5)); return { outfit: stored(), wear: /^[a-z][a-z0-9-]{0,60}$/.test(s) ? s : null }; }
  if (h.startsWith('o=')) { const o = normal(unpackSafe(h.slice(2))); if (o) return { outfit: o, wear: null }; }
  return { outfit: stored(), wear: null };
}
const unpackSafe = (t: string) => { try { return unpack(t); } catch { return null; } };
function stored(): Outfit | null { try { const t = localStorage.getItem(STORE); return t ? (unpackSafe(t) as Outfit | null) : null; } catch { return null; } }

/** The cell of the website that each kind changes, for scrolling it into view (the engine's own names). */
// The engine answers the real names in wear:done (cells); this is only the early guess, and every kind it knows is here (colour, materials and backgrounds change the whole page, so they have no cell).
export const CELL: Record<string, string> = { type: 'headline', layout: 'headline', navigation: 'menu', controls: 'control', imagery: 'picture', effects: 'picture', interaction: 'picture', motion: 'picture' };
