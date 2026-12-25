// Turns the name MATTER into solid letter blocks: drawn letters for MATTER itself, and the real outlines of each typeface.
// node scripts/letters.mjs [name …]   Writes public/assets/letters/<name>.json (positions, normals, edges, triangles).
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { ShapeUtils, Vector2 } from 'three';
import { ROOT } from './browser.mjs';

const fontkit = createRequire(import.meta.url)('next/dist/compiled/@next/font/dist/fontkit');
const read = fontkit.default || fontkit;
/** Opens a typeface at a given width and weight. The reader cannot vary compressed fonts, so the outline points are moved here. */
function openFont(file, axes) {
  const font = read(readFileSync(join(ROOT, 'public/fonts', file)));
  if (!axes || !font.variationAxes || !Object.keys(font.variationAxes).length) return font;
  const ids = [...new Set(WORD)].map((c) => font.glyphForCodePoint(c.codePointAt(0)).id);
  void font.getGlyph(ids[0]).path; // makes the reader unpack every outline once, at the default weight
  const other = Object.create(font); other.variationCoords = font.fvar.axis.map((a) => axes[a.axisTag.trim()] ?? a.defaultValue);
  let proto = font, get; while ((proto = Object.getPrototypeOf(proto)) && !get) get = Object.getOwnPropertyDescriptor(proto, '_variationProcessor')?.get;
  const processor = get.call(other); const done = new Set();
  const vary = (id) => {
    if (done.has(id)) return; done.add(id); const t = font._transformedGlyphs[id]; if (!t) return;
    if (t.numberOfContours < 0) { for (const c of t.components) vary(c.glyphID); return; }
    const P = (x) => { const q = t.points[0].copy(); q.x = x; q.y = 0; q.endContour = true; return q; };
    processor.transformPoints(id, [...t.points, P(0), P(font.getGlyph(id).advanceWidth), P(0), P(0)]);
  };
  ids.forEach(vary); font._glyphs = {};
  return font;
}
const WORD = 'MATTER';

/** The house letters: a solid block each, with slits cut into it. 100 high. */
const DRAWN = {
  M: { w: 114, out: [[0, 0], [38, 0], [57, 40], [76, 0], [114, 0], [114, 100], [83, 100], [83, 46], [77, 46], [77, 100], [37, 100], [37, 46], [31, 46], [31, 100], [0, 100]] },
  A: { w: 100, out: [[24, 0], [76, 0], [100, 58], [100, 100], [53, 100], [53, 74], [47, 74], [47, 100], [0, 100], [0, 58]], holes: [[[43, 50], [57, 50], [50, 28]]] },
  T: { w: 86, out: [[0, 0], [86, 0], [86, 37], [66, 37], [66, 100], [20, 100], [20, 37], [0, 37]] },
  E: { w: 80, out: [[0, 0], [80, 0], [80, 30], [35, 30], [35, 36.5], [80, 36.5], [80, 63.5], [35, 63.5], [35, 70], [80, 70], [80, 100], [0, 100]] },
  R: { w: 94, out: [[0, 0], [76, 0], [94, 18], [94, 46], [82, 57], [94, 68], [94, 100], [52, 100], [52, 74], [45.5, 74], [45.5, 100], [0, 100]], holes: [[[37, 27], [37, 34], [58, 34], [58, 27]]] },
};

const area = (p) => { let a = 0; for (let i = 0; i < p.length; i++) { const [x, y] = p[i], [u, v] = p[(i + 1) % p.length]; a += x * v - u * y; } return a / 2; };
const clean = (p) => { const o = []; for (const q of p) if (!o.length || Math.hypot(q[0] - o.at(-1)[0], q[1] - o.at(-1)[1]) > .02) o.push(q); if (o.length > 1 && Math.hypot(o[0][0] - o.at(-1)[0], o[0][1] - o.at(-1)[1]) < .02) o.pop(); return o; };

/** Solid with rounded edges from outlines given in units of 100 per letter height. High is the block height, bevel the size of the worn edge. */
export function solid(outlines, { high = 44, bevel = 1.5 } = {}) {
  const pos = [], nor = [], info = [], idx = [];
  const add = (x, y, z, nx, ny, nz, e, t) => { pos.push(x, y, z); nor.push(nx, ny, nz); info.push(e, t); return pos.length / 3 - 1; };
  const rings = [[0, 0, 0, 0], [0, high - bevel, 0, .15], [bevel * .134, high - bevel * .5, .5, 1], [bevel * .5, high - bevel * .134, .866, 1], [bevel, high, 1, .1]];
  for (const { out, holes = [] } of outlines) {
    // y points down on the page, so an outer outline that runs clockwise on screen has positive area here.
    const loops = [clean(out), ...holes.map(clean)].map((p, i) => ((area(p) > 0) === (i === 0) ? p : [...p].reverse()));
    const tops = [];
    for (const p of loops) {
      const n = p.length; const dir = p.map((q, i) => { const r = p[(i + 1) % n]; const l = Math.hypot(r[0] - q[0], r[1] - q[1]) || 1; return [(r[1] - q[1]) / l, -(r[0] - q[0]) / l]; }); // outward normal of the edge from i to i+1
      const mitre = p.map((_, i) => { const a = dir[(i + n - 1) % n], b = dir[i]; const m = [a[0] + b[0], a[1] + b[1]]; const d = 1 + a[0] * b[0] + a[1] * b[1]; const k = Math.max(d, .28); return [m[0] / k, m[1] / k]; });
      const smooth = p.map((_, i) => { const a = dir[(i + n - 1) % n], b = dir[i]; return a[0] * b[0] + a[1] * b[1] > .86; });
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n; const N = [smooth[i] ? unit(add2(dir[(i + n - 1) % n], dir[i])) : dir[i], smooth[j] ? unit(add2(dir[i], dir[j])) : dir[i]];
        let last = null;
        for (const [inset, z, nz, e] of rings) {
          const f = Math.sqrt(1 - nz * nz); const row = [i, j].map((k, s) => add(p[k][0] - mitre[k][0] * inset, p[k][1] - mitre[k][1] * inset, z, N[s][0] * f, N[s][1] * f, nz, e, 0));
          if (last) idx.push(last[0], last[1], row[0], last[1], row[1], row[0]); last = row;
        }
      }
      tops.push(p.map((q, i) => new Vector2(q[0] - mitre[i][0] * bevel, q[1] - mitre[i][1] * bevel)));
    }
    const flat = tops.flat(); const tri = ShapeUtils.triangulateShape(tops[0], tops.slice(1));
    const start = flat.map((v) => add(v.x, v.y, high, 0, 0, 1, 0, 1)); for (const t of tri) idx.push(start[t[0]], start[t[1]], start[t[2]]);
    const under = loops.flat().map((v) => add(v[0], v[1], 0, 0, 0, -1, 0, 0)); const low = ShapeUtils.triangulateShape(loops[0].map((v) => new Vector2(...v)), loops.slice(1).map((l) => l.map((v) => new Vector2(...v)))); for (const t of low) idx.push(under[t[0]], under[t[2]], under[t[1]]);
  }
  return { pos, nor, info, idx };
}
const add2 = (a, b) => [a[0] + b[0], a[1] + b[1]];
const unit = (v) => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l]; };

const inside = (p, [x, y]) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [a, b] = p[i], [u, v] = p[j]; if ((b > y) !== (v > y) && x < ((u - a) * (y - b)) / (v - b) + a) c = !c; } return c; };
/** Outlines of a letter from a font file, scaled so that a capital M is 100 high. */
function outlines(font, char) {
  const glyph = font.getGlyph(font.glyphForCodePoint(char.codePointAt(0)).id); const m = font.glyphForCodePoint(77).path.bbox; const k = 100 / (m.maxY - m.minY); const box = glyph.path.bbox;
  const loops = []; let cur = [], x = 0, y = 0; const P = (a, b) => [(a - box.minX) * k, 100 - (b - m.minY) * k];
  for (const { command, args } of glyph.path.commands) {
    if (command === 'moveTo') { if (cur.length) loops.push(cur); cur = [P(...args)]; [x, y] = args; }
    else if (command === 'lineTo') { cur.push(P(...args)); [x, y] = args; }
    else if (command === 'quadraticCurveTo') { const [a, b, c, d] = args; for (let i = 1; i <= 7; i++) { const t = i / 7, s = 1 - t; cur.push(P(s * s * x + 2 * s * t * a + t * t * c, s * s * y + 2 * s * t * b + t * t * d)); } x = c; y = d; }
    else if (command === 'bezierCurveTo') { const [a, b, c, d, e, f] = args; for (let i = 1; i <= 10; i++) { const t = i / 10, s = 1 - t; cur.push(P(s ** 3 * x + 3 * s * s * t * a + 3 * s * t * t * c + t ** 3 * e, s ** 3 * y + 3 * s * s * t * b + 3 * s * t * t * d + t ** 3 * f)); } x = e; y = f; }
  }
  if (cur.length) loops.push(cur);
  const parts = loops.map(clean).filter((p) => p.length > 2 && Math.abs(area(p)) > .5).sort((a, b) => Math.abs(area(b)) - Math.abs(area(a)));
  const depth = parts.map((p) => parts.filter((q) => q !== p && Math.abs(area(q)) > Math.abs(area(p)) && inside(q, p[0])).length);
  const outs = parts.map((p, i) => (depth[i] % 2 ? null : { out: p, holes: [] })).filter(Boolean);
  parts.forEach((p, i) => { if (depth[i] % 2) outs.filter((o) => inside(o.out, p[0])).sort((a, b) => Math.abs(area(a.out)) - Math.abs(area(b.out)))[0]?.holes.push(p); });
  return { w: (box.maxX - box.minX) * k, shapes: outs };
}

const pack = (m) => ({ p: Buffer.from(Int16Array.from(m.pos, (v) => Math.round(v * 100)).buffer).toString('base64'), n: Buffer.from(Int8Array.from(m.nor, (v) => Math.round(v * 127)).buffer).toString('base64'), e: Buffer.from(Uint8Array.from(m.info, (v) => Math.round(v * 255)).buffer).toString('base64'), i: Buffer.from(Uint16Array.from(m.idx).buffer).toString('base64') });
export const SETS = { matter: null, ...(existsSync(join(ROOT, 'content/letters.json')) ? JSON.parse(readFileSync(join(ROOT, 'content/letters.json'), 'utf8')) : {}) };

if (process.argv[1]?.endsWith('letters.mjs')) {
  mkdirSync(join(ROOT, 'public/assets/letters'), { recursive: true });
  const want = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(SETS);
  for (const name of want) {
    const set = SETS[name]; let font = null;
    if (set) font = openFont(set.file, set.axes);
    const letters = [...new Set(WORD)].map((c) => { const g = set ? outlines(font, c) : { w: DRAWN[c].w, shapes: [DRAWN[c]] }; const m = solid(g.shapes, { bevel: set?.bevel ?? 1.5 }); return [c, { w: +g.w.toFixed(2), ...pack(m), count: m.idx.length, points: m.pos.length / 3 }]; });
    const text = JSON.stringify({ name, word: WORD, high: 44, gap: set?.gap ?? 3, letters: Object.fromEntries(letters) });
    writeFileSync(join(ROOT, 'public/assets/letters', `${name}.json`), text);
    process.stdout.write(`${name}: ${letters.map(([c, l]) => `${c} ${l.points}`).join(', ')} points, ${Math.round(text.length / 1024)} KB\n`);
  }
}
