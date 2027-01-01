import { chart, figure, readRows } from 'keys';

/** From your own page: { values: { names: ['8am', …], lines: [{ name: 'Mon', values: [1, 3, …] }] } }. The strongest tile is the largest number; a dash is a gap. `from` 'Zero' or 'Lowest value' says where the weakest colour starts. */
export function mount(root, options = {}) {
  let o = { values: '', unit: '', tone: 'Yellow', from: 'Zero', numbers: true, ...options }, d = { names: [], lines: [] }, R = 0, C = 0, base = 0, most = 1, rows = [], cols = [], geo = { x: 0, y: 0, cw: 1, ch: 1 };
  const ruler = document.createElement('canvas').getContext('2d'), num = (v) => (Number.isFinite(v) ? v : NaN);
  /** A colour word from the page → [r, g, b], through the canvas so that any notation works. */
  const rgb = (css, fall) => { ruler.fillStyle = fall; ruler.fillStyle = css.trim() || fall; const h = ruler.fillStyle; return [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)); };
  const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4), gam = (c) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);
  const lab = ([r, g, b]) => { [r, g, b] = [r, g, b].map((x) => lin(x / 255)); const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b); return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s]; };
  const back = ([L, a, b]) => { const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3; return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s].map((c) => Math.round(255 * Math.min(1, Math.max(0, gam(c))))); };
  const light = ([r, g, b]) => 0.2126 * lin(r / 255) + 0.7152 * lin(g / 255) + 0.0722 * lin(b / 255), hex = (c) => `#${c.map((x) => x.toString(16).padStart(2, '0')).join('')}`;
  const step = (v) => { const span = most - base || 1; return Number.isFinite(v) && v > base ? Math.min(1, (v - base) / span) : 0; };
  const tint = (v) => (step(v) ? `color-mix(in oklab, var(--lit) ${Math.round(14 + 86 * step(v))}%, var(--well))` : 'rgb(255 255 255 / .14)');
  const c = chart(root, 'mt-heat-table__', {
    count: () => R * C, near: (x, y) => { const k = Math.floor((x - geo.x) / geo.cw), r = Math.floor((y - geo.y) / geo.ch); return k >= 0 && k < C && r >= 0 && r < R ? r * C + k : -1; }, spot: (i) => [geo.x + ((i % C) + 1) * geo.cw, geo.y + (Math.floor(i / C) + 0.5) * geo.ch],
    step: (key, i) => ({ ArrowRight: i % C < C - 1 ? i + 1 : i, ArrowLeft: i % C > 0 ? i - 1 : i, ArrowDown: i + C < R * C ? i + C : i, ArrowUp: i - C >= 0 ? i - C : i })[key],
    words: (i) => { const r = Math.floor(i / C), k = i % C, v = num(d.lines[r]?.values[k]), n = d.lines[r]?.name ?? '', t = d.names[k] ?? String(k + 1), u = o.unit; return { title: `${n}, ${t}`, rows: [[tint(v), Number.isFinite(v) ? figure(v) : 'No count', Number.isFinite(v) ? u : ''], [null, figure(rows[r]), [u, `on ${n}`].filter(Boolean).join(' ')], [null, figure(cols[k]), [u, `at ${t}`].filter(Boolean).join(' ')]] }; },
    table: () => ({ head: ['', ...Array.from({ length: C }, (_, k) => d.names[k] ?? String(k + 1))], rows: d.lines.map((l) => [l.name, ...Array.from({ length: C }, (_, k) => (Number.isFinite(l.values[k]) ? figure(l.values[k]) : '–'))]) }),
    numbers: () => [1], rest: () => [0],
    /** The labels and lanes of the row and column that are meant stand up as keys. */
    lit: (i) => { const r = i < 0 ? -1 : Math.floor(i / C), k = i < 0 ? -1 : i % C; c.view.querySelectorAll('[data-row], [data-col]').forEach((el) => el.toggleAttribute('data-hot', (el.dataset.row !== undefined && Number(el.dataset.row) === r) || (el.dataset.col !== undefined && Number(el.dataset.col) === k))); },
    draw({ w, h, u, v, pen, wide }) {
      const all = d.lines.some((l) => l.values.some(Number.isFinite)), st = getComputedStyle(root), dark = rgb(st.getPropertyValue('--well'), '#262626'), lit = rgb(st.getPropertyValue('--lit'), '#f2b424'), A = lab(dark), B = lab(lit), mixed = (t) => back(A.map((x, j) => x + (B[j] - x) * t));
      const names = Array.from({ length: C }, (_, k) => d.names[k] ?? String(k + 1)), left = Math.max(0, ...d.lines.map((l) => wide(l.name, 600))) + 34 * u, top = 46 * u, foot = 52 * u, right = 20 * u, gw = Math.max(10, w - left - right), gh = Math.max(10, h - top - foot), cw = gw / C, ch = Math.min(gh / R, 58 * u), x0 = left, y0 = top, gap = Math.max(2 * u, Math.min(cw, ch) * 0.09);
      geo = { x: x0, y: y0, cw, ch }; const many = Math.max(1, Math.ceil((Math.max(0, ...names.map((t) => wide(t, 600))) + 8 * u) / cw));
      for (let r = 0; r < R; r++) pen('rect', { 'data-k': 'lane', 'data-row': r, x: 8 * u, y: y0 + r * ch, width: w - 8 * u - right + 6 * u, height: ch, rx: 8 * u });
      for (let k = 0; k < C; k++) pen('rect', { 'data-k': 'lane', 'data-col': k, x: x0 + k * cw, y: 8 * u, width: cw, height: y0 + R * ch - 2 * u, rx: 8 * u });
      d.lines.forEach((l, r) => { const tw = wide(l.name, 600), cy = y0 + (r + 0.5) * ch; pen('rect', { 'data-k': 'plate', 'data-row': r, x: left - 14 * u - tw - 11 * u, y: cy - 15 * u, width: tw + 22 * u, height: 30 * u, rx: 9 * u }); pen('text', { 'data-k': 'label', 'data-row': r, x: left - 14 * u, y: cy + 5.4 * u, 'text-anchor': 'end' }, l.name); });
      names.forEach((t, k) => { const tw = wide(t, 600), cx = x0 + (k + 0.5) * cw; pen('rect', { 'data-k': 'plate', 'data-col': k, x: cx - tw / 2 - 10 * u, y: top - 36 * u, width: tw + 20 * u, height: 28 * u, rx: 9 * u }); pen('text', { 'data-k': 'label', 'data-col': k, x: cx, y: top - 16.6 * u, 'text-anchor': 'middle', ...(k % many ? { 'data-skip': '' } : {}) }, t); });
      const showNum = o.numbers && cw - gap >= wide('88', 700) + 10 * u && ch - gap >= 22 * u;
      d.lines.forEach((l, r) => { for (let k = 0; k < C; k++) {
        const val = num(l.values[k]), s = step(val), glow = Math.max(0, Math.min(1, v[0] * 2.2 - (k / C) * 1.2)), t = s ? (0.14 + 0.86 * s) * glow : 0, i = r * C + k, x = x0 + k * cw + gap / 2, y = y0 + r * ch + gap / 2, tw = cw - gap, th = ch - gap, rad = Math.min(7 * u, th * 0.24, tw * 0.24), fill = t > 0.005 ? mixed(t) : null;
        pen('rect', { 'data-k': fill ? 'tile' : 'hole', 'data-i': i, x, y, width: tw, height: th, rx: rad, ...(fill ? { fill: hex(fill) } : {}) });
        if (fill && t > 0.42 * glow && th > 16 * u) { pen('rect', { 'data-k': 'under', x: x + rad * 0.5, y: y + th - 3.4 * u, width: tw - rad, height: 3.4 * u, rx: 1.7 * u }); pen('rect', { 'data-k': 'shine', x: x + rad, y: y + 2.4 * u, width: tw - rad * 2, height: 1.8 * u, rx: 0.9 * u }); }
        if (showNum && Number.isFinite(val) && (glow > 0.9 || !fill)) pen('text', { 'data-k': 'count', x: x + tw / 2, y: y + th / 2 + 5.4 * u, style: `fill:${fill ? (light(fill) > 0.179 ? '#000' : '#fff') : 'var(--soft)'}` }, figure(val));
      } });
      if (!all) return; const box = Math.min(16 * u, ch * 0.5), y = h - 17 * u, hi = figure(most), lo = figure(base), top2 = [hi, o.unit].filter(Boolean).join(' '), end = wide(top2) > w * 0.3 ? hi : top2; let x = w - right; pen('text', { x, y, 'text-anchor': 'end' }, end); x -= wide(end) + 12 * u;
      for (let j = 7; j >= 0; j--) { x -= box; const t = 0.14 + 0.86 * (j / 7); pen('rect', { 'data-k': j ? 'tile' : 'hole', x, y: y - box + 3 * u, width: box, height: box, rx: 4 * u, ...(j ? { fill: hex(mixed(t)) } : {}) }); x -= 4 * u; }
      pen('text', { x: x - 6 * u, y, 'text-anchor': 'end' }, lo); const at = (() => { let best = -1, bi = 0; d.lines.forEach((l, r) => l.values.forEach((q, k) => { if (Number.isFinite(q) && q > best) { best = q; bi = r * C + k; } })); return bi; })(), sum = `Busiest: ${d.lines[Math.floor(at / C)]?.name}, ${names[at % C]}`;
      if (18 * u + wide(sum, 700) < x - wide(lo) - 40 * u) pen('text', { 'data-k': 'name', x: 18 * u, y }, sum);
    },
  });
  function draw() {
    root.dataset.tone = o.tone; d = readRows(o.values); d.lines = d.lines.slice(0, 40); R = d.lines.length; C = R ? Math.max(d.names.length, ...d.lines.map((l) => l.values.length)) : 0;
    const all = d.lines.flatMap((l) => l.values.filter(Number.isFinite)); most = Math.max(1, ...all); base = o.from === 'Lowest value' && all.length && Math.min(...all) < most ? Math.min(...all) : 0;
    rows = d.lines.map((l) => l.values.reduce((t, q) => t + (Number.isFinite(q) ? q : 0), 0)); cols = Array.from({ length: C }, (_, k) => d.lines.reduce((t, l) => t + (Number.isFinite(l.values[k]) ? l.values[k] : 0), 0)); c.show();
  }
  draw(); return { update(next) { o = { ...o, ...next }; draw(); }, destroy() { c.stop(); } };
}
