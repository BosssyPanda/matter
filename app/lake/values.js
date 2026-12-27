// Settings and the address. Whatever comes from the address is checked against the part's own settings before it is used:
// numbers are put back between the ends and onto the steps, colours must be six hex digits, a choice must be one of the options,
// a picture must be one the site has, text is cut to a sane length and loses its control characters.
import { roomOf } from '../../lib/text-room.mjs';

export const defaultsOf = (controls) => Object.fromEntries(controls.map((c) => [c.key, c.default]));
/** The file of a picture setting: some parts keep it as a text, some as { src }. */
export const srcOf = (v) => (v && typeof v === 'object' ? v.src : v);
/** Digits after the point that a step needs, so 0.1 steps do not print as 0.30000000000000004. */
const places = (n) => (String(n).split('.')[1] || '').length;

const clean = (c, raw, pictures) => {
  const s = String(raw ?? '');
  if (c.type === 'range') {
    const n = Number(s), { min = 0, max = 100 } = c, step = c.step || 1;
    if (!s || !Number.isFinite(n)) return undefined;
    const snapped = min + Math.round((Math.min(max, Math.max(min, n)) - min) / step) * step;
    return Number(Math.min(max, snapped).toFixed(Math.max(places(step), places(min))));
  }
  if (c.type === 'color') return /^#?[0-9a-f]{6}$/i.test(s.trim()) ? `#${s.trim().replace('#', '').toLowerCase()}` : undefined;
  if (c.type === 'toggle') return /^(1|true)$/i.test(s) ? true : /^(0|false)$/i.test(s) ? false : undefined;
  if (c.type === 'select') return (c.options || []).map(String).includes(s) ? s : undefined;
  if (c.type === 'image') return pictures.find((p) => p.slug === s || p.file === s)?.file;
  if (c.type === 'text') return s.replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, roomOf(c));
  return undefined;
};
const same = (c, a, b) => (c.type === 'image' ? srcOf(a) === srcOf(b) : String(a).toLowerCase() === String(b).toLowerCase() && (c.type === 'color' || String(a) === String(b)));

/** The changed values only, as a hash: #size=64&tiles=8be3d6. Nothing when everything is as it came. */
export const toHash = (controls, values, pictures) => {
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
};
/** Values from a hash, checked. Unknown names and wrong kinds of value are dropped. */
export const fromHash = (controls, hash, pictures) => {
  const asked = new URLSearchParams(hash.replace(/^#/, '')), out = {};
  for (const c of controls) if (asked.has(c.key)) {
    const v = clean(c, asked.get(c.key), pictures);
    if (v !== undefined) out[c.key] = v;
  }
  return out;
};
