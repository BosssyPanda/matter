import { drag, tell } from 'keys';

/** A sample hand, drawn for MATTER: lines in a field of 400 by 140. */
const HAND = ['M26 112C44 84 62 44 82 18C84 50 88 88 96 113', 'M44 82C64 74 92 70 116 72', 'M168 74C146 60 122 82 128 104C134 122 160 110 168 84C176 58 184 30 186 8C178 46 166 92 174 110C182 122 200 106 210 92C224 68 252 66 256 78C236 62 212 88 220 106C228 120 250 104 258 80C254 98 254 114 266 110C286 104 300 88 326 94C346 98 356 88 378 80'];

export function mount(root, options = {}) {
  let o = { nib: 6, ink: 'ivory', sample: false, ...options }, lines = [], W = 0, H = 0, u = 1; const sheet = root.querySelector('.mt-signature__sheet'), can = root.querySelector('canvas'), c = can.getContext('2d'), [clear, done] = root.querySelectorAll('.mt-signature__key'), off = new AbortController(), on = { signal: off.signal };
  /** Points are kept in parts of the height, from the left edge, so the hand keeps its form when the sheet grows. */
  function stroke(l) {
    if (l.length < 2) { const p = l[0]; c.beginPath(); c.arc(p[0] * H, p[1] * H, o.nib * u * .45, 0, 7); c.fill(); return; }
    const dense = []; for (let i = 0; i < l.length - 1; i++) { const a = l[Math.max(0, i - 1)], b = l[i], d = l[i + 1], e = l[Math.min(l.length - 1, i + 2)], n = Math.max(2, Math.ceil(Math.hypot(d[0] - b[0], d[1] - b[1]) * H / (1.6 * u))); for (let k = 0; k < n; k++) { const t = k / n, s = (p, q, r, w) => .5 * (2 * q + (r - p) * t + (2 * p - 5 * q + 4 * r - w) * t * t + (3 * q - p - 3 * r + w) * t ** 3); dense.push([s(a[0], b[0], d[0], e[0]) * H, s(a[1], b[1], d[1], e[1]) * H]); } } dense.push([l.at(-1)[0] * H, l.at(-1)[1] * H]);
    let wide = 0; const left = [], right = []; dense.forEach((p, i) => { const q = dense[Math.min(i + 1, dense.length - 1)], r = dense[Math.max(0, i - 1)], a = Math.atan2(q[1] - r[1], q[0] - r[0]), full = o.nib * u * (.2 + .8 * Math.abs(Math.sin(a + .7))), end = Math.min(1, .35 + Math.min(i, dense.length - 1 - i) / 7); wide = i ? wide + (full * end - wide) * .3 : full * .3; const x = -Math.sin(a) * wide / 2, y = Math.cos(a) * wide / 2; left.push([p[0] + x, p[1] + y]); right.push([p[0] - x, p[1] - y]); });
    c.beginPath(); left.forEach((p, i) => (i ? c.lineTo(...p) : c.moveTo(...p))); right.reverse().forEach((p) => c.lineTo(...p)); c.closePath(); c.fill(); c.lineWidth = u * .8; c.lineJoin = 'round'; c.stroke();
  }
  function draw() { c.setTransform(can.width / (W || 1), 0, 0, can.height / (H || 1), 0, 0); c.clearRect(0, 0, W, H); const s = getComputedStyle(root); c.fillStyle = c.strokeStyle = s.getPropertyValue(o.ink === 'yellow' ? '--mark' : '--ink').trim() || '#ebe8df'; lines.forEach(stroke); done.disabled = !lines.length; clear.disabled = !lines.length; }
  function hand() { const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'), k = .0052, x0 = (W / H - 400 * k) / 2 + .06; return HAND.map((d) => { p.setAttribute('d', d); const n = Math.round(p.getTotalLength() / 7); return Array.from({ length: n + 1 }, (_, i) => { const q = p.getPointAtLength(p.getTotalLength() * i / n); return [x0 + q.x * k, .16 + q.y * k]; }); }); }
  const at = (e) => { const b = sheet.getBoundingClientRect(), k = sheet.offsetHeight / b.height; return [(e.clientX - b.left) * k / H, (e.clientY - b.top) * k / H]; };
  drag(sheet, { signal: off.signal, start(e) { lines.push([at(e)]); draw(); }, move(_x, _y, e) { const l = lines.at(-1); for (const m of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) { const p = at(m), q = l.at(-1); if (Math.hypot(p[0] - q[0], p[1] - q[1]) * H > 2.4 * u) l.push(p); } draw(); }, end: () => tell(root, { signed: true }) });
  clear.addEventListener('click', () => { lines = []; draw(); tell(root, { signed: false }); }, on);
  done.addEventListener('click', () => root.dispatchEvent(new CustomEvent('mt-press', { bubbles: true, detail: { value: { picture: can.toDataURL('image/png'), lines } } })), on);
  const eye = new ResizeObserver(() => { const w = sheet.offsetWidth, h = sheet.offsetHeight; if (!w || !h) return; const first = !H; W = w; H = h; u = parseFloat(getComputedStyle(root).fontSize) / 17; const d = Math.min(2, devicePixelRatio || 1); can.width = Math.round(w * d); can.height = Math.round(h * d); if (first && o.sample) lines = hand(); draw(); }); eye.observe(sheet);
  return { update(next) { o = { ...o, ...next }; if ('sample' in next && H) lines = o.sample ? hand() : []; if (H) draw(); }, destroy() { off.abort(); eye.disconnect(); c.clearRect(0, 0, W, H); done.disabled = clear.disabled = false; } };
}
