import { chart, figure, readRows } from 'keys';

/** From your own page: { values: { names: ['Strength', …], lines: [{ name: 'Stoneware', values: [9, …] }] } }. */
export function mount(root, options = {}) {
  let o = { values: '', most: 10, net: 'Straight', filled: true, ...options }, d = { names: [], lines: [] }, N = 0, mid = [0, 0], R = 1; const C = (i) => `var(--c${Math.min(i, 6) + 1})`, on = () => d.lines.map((_, i) => i).filter((i) => !c.gone(i)), turn = (k) => -Math.PI / 2 + (k / Math.max(1, N)) * Math.PI * 2, P = (k, part) => [mid[0] + Math.cos(turn(k)) * R * part, mid[1] + Math.sin(turn(k)) * R * part], poly = (part) => `M${Array.from({ length: N }, (_, k) => P(k, part(k)).map((n) => n.toFixed(1)).join(' ')).join('L')}Z`;
  const c = chart(root, 'mt-radar__', {
    lines: () => d.lines.map((l, i) => ({ name: l.name, colour: C(i) })), count: () => N, near: (x, y) => { const dx = x - mid[0], dy = y - mid[1]; if (!N || Math.hypot(dx, dy) > R * 1.4) return -1; return Math.round(((Math.atan2(dy, dx) + Math.PI / 2 + Math.PI * 2) / (Math.PI * 2)) * N) % N; }, spot: (k) => { const [x, y] = P(k, 0.8); return [x, y]; },
    words: (k) => ({ title: d.names[k] ?? '', rows: on().map((i) => [C(i), figure(d.lines[i].values[k]), d.lines[i].name]) }), table: () => ({ head: ['', ...d.lines.map((l) => l.name)], rows: d.names.map((n, k) => [n, ...d.lines.map((l) => figure(l.values[k]))]) }),
    numbers: () => d.lines.flatMap((l, i) => Array.from({ length: N }, (_, k) => (c.gone(i) ? 0 : Math.max(0, Math.min(1, (l.values[k] || 0) / o.most))))), rest: (aim) => aim.map(() => 0),
    draw({ w, h, u, v, pen, wide }) {
      const words = d.names.map((n) => wide(n, 600)), side = Math.max(0, ...words); mid = [w / 2, h / 2 + 3 * u]; R = Math.max(40 * u, Math.min(h / 2 - 44 * u, w / 2 - Math.min(side, w * 0.24) - 20 * u)); if (N < 3) return;
      for (let q = 1; q <= 5; q++) if (o.net === 'Round') pen('circle', { 'data-k': 'net', cx: mid[0], cy: mid[1], r: (R * q) / 5, ...(q === 5 ? { 'data-last': '' } : {}) }); else pen('path', { 'data-k': 'net', d: poly(() => q / 5), ...(q === 5 ? { 'data-last': '' } : {}) });
      for (let k = 0; k < N; k++) { const [x, y] = P(k, 1), [tx, ty] = P(k, 1 + (17 * u) / R), cos = Math.cos(turn(k)); pen('line', { 'data-k': 'grid', x1: mid[0], y1: mid[1], x2: x, y2: y }); pen('line', { 'data-k': 'hair', 'data-i': k, x1: mid[0], y1: mid[1], x2: x, y2: y }); let name = d.names[k] ?? ''; const room = Math.abs(cos) < 0.2 ? w * 0.6 : cos > 0 ? w - tx - 8 * u : tx - 8 * u; while (name.length > 2 && wide(name, 600) > room) name = `${name.replace(/…$/, '').slice(0, -1)}…`; pen('text', { 'data-k': 'scale', x: tx, y: ty + (Math.abs(cos) < 0.2 ? (Math.sin(turn(k)) < 0 ? -1 : 12) * u : 5 * u), 'text-anchor': Math.abs(cos) < 0.2 ? 'middle' : cos > 0 ? 'start' : 'end' }, name); }
      const list = on(); for (const i of list) pen('path', { 'data-k': 'form', style: `--c:${C(i)}`, d: poly((k) => v[i * N + k]), ...(o.filled ? {} : { 'data-empty': '' }) }); for (const i of list) for (let k = 0; k < N; k++) { const [x, y] = P(k, v[i * N + k]); pen('circle', { 'data-k': 'corner', style: `--c:${C(i)}`, cx: x, cy: y, r: 5.5 * u }); pen('circle', { 'data-k': 'dot', 'data-i': k, style: `--c:${C(i)}`, cx: x, cy: y, r: 9 * u }); }
    },
  });
  function draw() { d = readRows(o.values); N = d.lines.length ? d.names.length : 0; c.show(); }
  draw(); return { update(next) { o = { ...o, ...next }; draw(); }, destroy() { c.stop(); } };
}
