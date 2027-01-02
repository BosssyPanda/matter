import { chart, figure, scale } from 'keys';

/** From your own page: { steps: [{ name: 'Savings', value: 1200 }, { name: 'Rent', add: -980 }, { name: 'Left', sum: true }] }. */
export function mount(root, options = {}) {
  let o = { steps: '', unit: '', numbers: true, zero: true, ...options }, l = [], s = scale(0, 1), N = 0, band = () => [0, 0], spots = []; const val = (v, k) => [v[2 + k * 2], v[3 + k * 2]];
  const read = () => (Array.isArray(o.steps) ? o.steps.map((p) => ({ name: String(p.name ?? ''), kind: p.sum ? 'sum' : Number.isFinite(p.add) ? 'step' : 'start', n: Number(p.add ?? p.value) || 0 })) : String(o.steps).split(',').map((t) => /^\s*(.+?)\s*(=|(?:[+\u2212-]\s*)?\d[\d.]*)\s*$/.exec(t)).filter(Boolean).map(([, name, t]) => (t === '=' ? { name, kind: 'sum', n: 0 } : { name, kind: /^[+\u2212-]/.test(t) ? 'step' : 'start', n: parseFloat(t.replace(/\s/g, '').replace('\u2212', '-')) })));
  const sign = (p) => (p.kind === 'step' && p.n > 0 ? '+' : '') + figure(p.kind === 'sum' ? p.to : p.n, o.unit);
  const c = chart(root, 'mt-sum-steps__', {
    lines: () => [], count: () => N, near: (x) => { for (let k = 0; k < N; k++) { const [a, b] = band(k); if (x >= a && x < b) return k; } return -1; }, spot: (k) => spots[k] ?? [0, 0],
    words: (k) => ({ title: l[k].name, rows: l[k].kind === 'step' ? [['var(--c1)', sign(l[k]), l[k].n < 0 ? 'taken away' : 'added'], ['var(--ink)', figure(l[k].to, o.unit), 'then']] : [['var(--ink)', figure(l[k].to, o.unit), '']] }), table: () => ({ head: ['', 'Step', 'Then'], rows: l.map((p) => [p.name, p.kind === 'step' ? sign(p) : '', figure(p.to, o.unit)]) }),
    numbers() { const all = l.flatMap((p) => [p.from, p.to]), low = o.zero ? Math.min(0, ...all) : Math.min(...l.filter((p) => p.kind === 'step').flatMap((p) => [p.from, p.to]), ...all.filter((n) => n !== 0)), high = Math.max(...all, 1); s = scale(Number.isFinite(low) ? (o.zero ? low : Math.max(0, low - (high - low) * 0.06)) : 0, high); return [s.low, s.high, ...l.flatMap((p) => [Math.max(p.from, s.low), p.to])]; }, rest: (aim) => aim.map((n, i) => (i < 2 ? n : i % 2 ? aim[i - 1] : n)),
    draw({ w, h, u, v, pen, wide }) {
      const left = Math.max(...s.ticks.map((t) => wide(figure(t, o.unit, true)))) + 26 * u, right = w - 18 * u, top = 36 * u, foot = h - 46 * u, P = (n) => foot + ((n - v[0]) / (v[1] - v[0])) * (top - foot), room = (right - left) / Math.max(1, N), thick = Math.min(74 * u, room * 0.7); band = (k) => [left + k * room, left + (k + 1) * room]; spots = [];
      s.ticks.forEach((t) => { const p = P(t); pen('line', { 'data-k': t === 0 ? 'base' : 'grid', x1: left, x2: right, y1: p, y2: p }); pen('text', { x: left - 12 * u, y: p + 5 * u, 'text-anchor': 'end' }, figure(t, o.unit, true)); });
      const names = Math.max(0, ...l.map((p) => wide(p.name, 600))), many = Math.max(1, Math.ceil((names + 10 * u) / room));
      l.forEach((p, k) => {
        const [a, b] = band(k), [from, to] = val(v, k), mid = (a + b) / 2, x = mid - thick / 2, y1 = P(Math.max(from, to)), y2 = P(Math.min(from, to)), down = p.kind === 'step' && p.n < 0, e = down ? Math.min(2 * u, (y2 - y1) / 8) : 0; spots[k] = [mid + thick / 2, Math.max(y1, top)]; if (k < N - 1) pen('line', { 'data-k': 'link', x1: mid + thick / 2, x2: band(k + 1)[0] + room / 2 - thick / 2, y1: P(to), y2: P(to) });
        pen('rect', { 'data-k': down ? 'down' : p.kind === 'step' ? 'up' : 'sum', 'data-i': k, style: down && y2 - y1 < 14 * u ? `stroke-width:${Math.max(1.5, (y2 - y1) / 4)}` : undefined, x: x + e, y: y1 + e, width: Math.max(0, thick - 2 * e), height: Math.max(down ? 0.5 : 1.5 * u, y2 - y1 - 2 * e) }); const t = sign(p); if (o.numbers && wide(t, 700) < room + 2 * u) pen('text', { 'data-k': 'name', x: mid, y: down && y2 + 22 * u < foot ? y2 + 20 * u : y1 - 10 * u, 'text-anchor': 'middle' }, t);
        if (k % many === 0) { let name = p.name; const most = room * many - 4 * u; while (name.length > 2 && wide(name, 600) > most) name = `${name.replace(/…$/, '').slice(0, -1)}…`; pen('text', { x: mid, y: h - 17 * u, 'text-anchor': 'middle' }, name); }
      });
    },
  });
  function draw() { let at = 0; l = read().slice(0, 24).map((p) => { const from = p.kind === 'step' ? at : 0; at = p.kind === 'step' ? at + p.n : p.kind === 'start' ? p.n : at; return { ...p, from, to: at }; }); N = l.length; c.show(); }
  draw(); return { update(next) { o = { ...o, ...next }; draw(); }, destroy() { c.stop(); } };
}
