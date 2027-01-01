import { chart, figure, run, say, tell } from 'keys';

const low = (s) => String(s).toLowerCase(), TONES = ['var(--c3)', 'var(--c4)', 'var(--c5)', 'var(--c6)', 'var(--c2)'];
/** "Station: 512; Harbour: 318; …" → groups with a value and a whole number of squares that together make 100. More than five groups: the smallest ones become "The rest". */
function read(text) {
  let list = String(text ?? '').split(';').map((s) => /^\s*(.+?)\s*:\s*(-?\d[\d,]*\.?\d*|\.\d+)\s*$/.exec(s)).filter(Boolean).map((m) => ({ name: m[1], value: parseFloat(m[2].replaceAll(',', '')) })).filter((g) => g.value > 0);
  if (list.length > 5) { const keep = list.slice(0, 4), rest = list.slice(4); list = [...keep, { name: 'The rest', value: rest.reduce((t, g) => t + g.value, 0) }]; }
  const sum = list.reduce((t, g) => t + g.value, 0); if (!sum) return { list: [], sum: 0 };
  list.forEach((g) => { const exact = (g.value / sum) * 100; g.squares = Math.floor(exact); g.frac = exact - g.squares; });
  let left = 100 - list.reduce((t, g) => t + g.squares, 0); for (const g of [...list].sort((a, b) => b.frac - a.frac)) { if (left <= 0) break; g.squares++; left--; }
  for (const g of list) if (!g.squares) { const big = [...list].sort((a, b) => b.squares - a.squares)[0]; big.squares--; g.squares = 1; }
  return { list, sum };
}
/** mt-change says { action: 'pick', name, value } when a group stands up and { action: 'let go' } when it sits down again. */
export function mount(root, options = {}) {
  let o = { groups: '', unit: '', picked: '', fill: 'Down the columns', ...options }, d = { list: [], sum: 0 }, at = -1, geo = null, by = 'key', ptr = [0, 0], shown = 0, stop = () => {}, owner = [];
  const clamp = (x) => Math.max(0, Math.min(1, x)), money = () => /^[$€£¥₹]$/.test(o.unit), num = (v, dec = 0) => ({ text: (money() ? o.unit : '') + figure(Number(v.toFixed(Math.min(2, dec))), ''), unit: money() ? '' : o.unit });
  const side = document.createElement('div'); side.className = 'mt-hundred-squares__side';
  const big = document.createElement('p'), numEl = document.createElement('span'), unitEl = document.createElement('span'), of = document.createElement('p'), ul = document.createElement('ul'); big.className = 'mt-hundred-squares__big'; numEl.className = 'mt-hundred-squares__num'; unitEl.className = 'mt-hundred-squares__unit'; of.className = 'mt-hundred-squares__of'; ul.className = 'mt-hundred-squares__groups'; big.append(numEl, unitEl);
  const say1 = document.createElement('div'); say1.className = 'mt-hundred-squares__say'; say1.append(big, of); side.append(say1, ul);
  const place = (p) => (o.fill === 'Along the rows' ? [p % 10, Math.floor(p / 10)] : [Math.floor(p / 10), p % 10]);
  const c = chart(root, 'mt-hundred-squares__', {
    count: () => d.list.length, near: (x, y) => { by = 'pointer'; ptr = [x, y]; if (!geo) return -1; const a = Math.floor((x - geo.x) / geo.cell), b = Math.floor((y - geo.y) / geo.cell); if (a < 0 || b < 0 || a > 9 || b > 9) return -1; const col = o.fill === 'Along the rows' ? b * 10 + a : a * 10 + b; return owner[col] ?? -1; },
    spot: (i) => { if (by === 'pointer') return ptr; const mine = owner.map((g, p) => [g, p]).filter(([g]) => g === i).map(([, p]) => place(p)); const n = mine.length || 1; return [geo.x + (mine.reduce((t, [a]) => t + a, 0) / n + 1) * geo.cell, geo.y + (mine.reduce((t, [, b]) => t + b, 0) / n + 0.5) * geo.cell]; },
    step: (k, i) => { by = 'key'; return { ArrowRight: i + 1, ArrowUp: i + 1, ArrowLeft: i - 1, ArrowDown: i - 1, Home: 0, End: d.list.length - 1 }[k]; },
    press: (i) => pick(at === i ? -1 : i),
    words: (i) => { const g = d.list[i]; return { title: g.name, rows: [[TONES[i], figure(g.value, o.unit), ''], [null, String(g.squares), g.squares === 1 ? 'of 100 squares' : 'of 100 squares']] }; },
    table: () => ({ head: ['Group', o.unit ? `Amount (${o.unit})` : 'Amount', 'Squares of 100'], rows: d.list.map((g) => [g.name, figure(g.value, o.unit), String(g.squares)]) }),
    numbers: () => [1, ...d.list.map((_, i) => (at === i ? 1 : 0)), at >= 0 ? 1 : 0], rest: (aim) => aim.map(() => 0),
    draw({ w, h, u, v, pen }) {
      const G = d.list.length; if (!G) { geo = null; pen('text', { x: w / 2, y: h / 2, 'text-anchor': 'middle' }, 'Nothing to show yet.'); return; }
      const pad = 10 * u, lift = 9 * u, cell = Math.max(4 * u, Math.min((w - pad * 2) / 10, (h - pad * 2 - lift) / 10)), gap = Math.max(2 * u, cell * 0.1), x0 = (w - cell * 10) / 2, y0 = lift + (h - lift - cell * 10) / 2; geo = { x: x0, y: y0, cell };
      const dim = v[1 + G], kth = new Map(); owner.forEach((g, p) => { kth.set(p, (kth.get(`n${g}`) ?? 0)); kth.set(`n${g}`, (kth.get(`n${g}`) ?? 0) + 1); });
      owner.forEach((g, p) => {
        const [a, b] = place(p), up = v[1 + g], n = d.list[g].squares, wave = clamp(up * 1.7 - (kth.get(p) / n) * 0.7), grow = clamp(v[0] * 1.7 - (p / 100) * 0.7), r = Math.min(5 * u, cell * 0.16), s = cell - gap, big2 = 1 + 0.06 * wave, side2 = s * (0.55 + 0.45 * grow) * big2, x = x0 + a * cell + gap / 2 + (s - side2) / 2, y = y0 + b * cell + gap / 2 + (s - side2) / 2, op = grow * (1 - 0.8 * dim * (1 - up)), ly = y - wave * 9 * u;
        if (wave > 0.01) pen('rect', { 'data-k': 'under', x: x + 1.5 * u, y: y + 3 * u, width: side2, height: side2, rx: r, opacity: wave * 0.34 });
        pen('rect', { 'data-k': 'square', 'data-i': g, x, y: ly, width: side2, height: side2, rx: r, style: `--c:${TONES[g]}`, opacity: op });
        if (side2 > 10 * u) pen('rect', { 'data-k': 'shine', x: x + r * 0.8, y: ly + 2 * u, width: side2 - r * 1.6, height: 1.8 * u, rx: 0.9 * u, opacity: op * 0.34 });
      });
    },
  });
  /** Squares go to the groups in order, as many as each has. */
  function lay() { owner = []; d.list.forEach((g, i) => { for (let q = 0; q < g.squares; q++) owner.push(i); }); owner = owner.slice(0, 100); }
  function readout(animate) {
    const g = at >= 0 ? d.list[at] : null, to = g ? g.value : d.sum, dec = (String(to).split('.')[1] ?? '').length; unitEl.textContent = num(to).unit; of.textContent = g ? `${g.name}: ${g.squares} of 100 squares` : d.list.length ? `${d.list.length === 1 ? 'One group' : `${d.list.length} groups`}, 100 squares` : '';
    stop(); const from = shown; if (!animate) { shown = to; numEl.textContent = num(to, dec).text; return; } stop = run(520, (t) => { shown = from + (to - from) * t; numEl.textContent = num(t === 1 ? to : shown, dec).text; });
  }
  function rows() {
    ul.replaceChildren(...d.list.map((g, i) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'mt-hundred-squares__group'; b.setAttribute('aria-pressed', String(at === i)); b.style.setProperty('--c', TONES[i]);
      const sw = document.createElement('span'), nm = document.createElement('span'), va = document.createElement('span'); sw.className = 'mt-hundred-squares__swatch'; nm.className = 'mt-hundred-squares__gname'; va.className = 'mt-hundred-squares__gval'; nm.textContent = g.name; va.textContent = figure(g.value, o.unit); b.append(sw, nm, va); b.addEventListener('click', () => pick(at === i ? -1 : i)); const li = document.createElement('li'); li.append(b); return li; }));
  }
  function pick(i) { at = i; rows(); c.show(); readout(true); const g = d.list[i]; say(root, g ? `${g.name}: ${figure(g.value, o.unit)}, ${g.squares} of 100 squares` : 'Nothing picked'); tell(root, g ? { action: 'pick', name: g.name, value: g.value } : { action: 'let go' }); ul.querySelector(`[aria-pressed="true"]`)?.focus({ preventScroll: true }); }
  function draw() { d = read(o.groups); lay(); const want = String(o.picked ?? '').trim(); at = want ? d.list.findIndex((g) => low(g.name) === low(want)) : -1; rows(); c.show(); readout(false); }
  const eye = new ResizeObserver(() => root.toggleAttribute('data-narrow', root.clientWidth < 600 * parseFloat(getComputedStyle(root).fontSize) / 17)); eye.observe(root);
  root.append(side); draw();
  return { update(next) { o = { ...o, ...next }; if ('fill' in next) root.dataset.fill = o.fill; draw(); }, destroy() { stop(); eye.disconnect(); side.remove(); c.stop(); } };
}
