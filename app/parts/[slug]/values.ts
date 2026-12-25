// Settings and the address. Whatever comes from the address is checked against the part's own settings before the page uses it:
// numbers are put back between the ends and onto the steps, colours must be six hex digits, a choice must be one of the options,
// a picture must be one the site has, text is cut to a sane length and loses its control characters.
import { srcOf, type Control, type Picture, type Value, type Values } from './types';

export const MAX_TEXT = 160;

export const defaultsOf = (controls: Control[]): Values => Object.fromEntries(controls.map((c) => [c.key, c.default as Value]));

/** Digits after the point that a step needs, so 0.1 steps do not print as 0.30000000000000004. */
const places = (n: number) => (String(n).split('.')[1] || '').length;

export function clean(c: Control, raw: unknown, pictures: Picture[]): Value | undefined {
  switch (c.type) {
    case 'range': {
      const n = Number(raw);
      if (raw === '' || raw === null || !Number.isFinite(n)) return undefined;
      const min = c.min ?? 0, max = c.max ?? 100, step = c.step || 1;
      const snapped = min + Math.round((Math.min(max, Math.max(min, n)) - min) / step) * step;
      return Number(Math.min(max, snapped).toFixed(Math.max(places(step), places(min))));
    }
    case 'color': {
      const m = /^#?([0-9a-f]{6})$/i.exec(String(raw).trim());
      return m ? `#${m[1].toLowerCase()}` : undefined;
    }
    case 'toggle': {
      const s = String(raw).toLowerCase();
      return s === '1' || s === 'true' ? true : s === '0' || s === 'false' ? false : undefined;
    }
    case 'select': return (c.options || []).map(String).includes(String(raw)) ? String(raw) : undefined;
    case 'image': { const p = pictures.find((x) => x.slug === String(raw) || x.file === String(raw)); return p ? p.file : undefined; }
    case 'text': return String(raw ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, MAX_TEXT);
    default: return undefined;
  }
}

const same = (c: Control, a: Value | undefined, b: unknown) => {
  if (c.type === 'image') return srcOf(a) === srcOf(b);
  if (c.type === 'color') return String(a).toLowerCase() === String(b).toLowerCase();
  return String(a) === String(b);
};

/** The changed values only, as a hash: #size=64&tiles=8be3d6. Nothing when everything is as it came. */
export function toHash(controls: Control[], values: Values, pictures: Picture[]): string {
  const out = new URLSearchParams();
  for (const c of controls) {
    const v = values[c.key];
    if (v === undefined || same(c, v, c.default)) continue;
    if (c.type === 'color') out.set(c.key, String(v).replace('#', ''));
    else if (c.type === 'toggle') out.set(c.key, v ? '1' : '0');
    else if (c.type === 'image') out.set(c.key, pictures.find((p) => p.file === srcOf(v))?.slug ?? srcOf(v));
    else out.set(c.key, String(v));
  }
  const s = out.toString();
  return s ? `#${s}` : '';
}

/** Values from a hash, checked. Unknown names and wrong kinds of value are dropped. */
export function fromHash(controls: Control[], hash: string, pictures: Picture[]): Values {
  const out: Values = {};
  let params: URLSearchParams;
  try { params = new URLSearchParams(hash.replace(/^#/, '')); } catch { return out; }
  for (const c of controls) {
    if (!params.has(c.key)) continue;
    const v = clean(c, params.get(c.key), pictures);
    if (v !== undefined) out[c.key] = v;
  }
  return out;
}
