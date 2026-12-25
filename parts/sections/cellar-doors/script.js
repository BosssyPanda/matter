const RAD = Math.PI / 180;
const STOP = 104;          // the door rests against its stop at this angle
const GRAV = 520;          // degrees per second squared at the horizontal
const DRAG = 1.6;
const PULL = 2500;
const PULL_BACK = 1650;
const STEP = 0.004;        // physics runs in steps of 4 ms
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const enc = (c) => { c = clamp(c, 0, 1); return c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055; };
const knee = (x, at) => (x < at ? x : at + (1 - at) * (1 - Math.exp(-(x - at) / (1 - at))));
const WARM = [1, 0.94, 0.82];
const COOL = [0.92, 0.97, 1.05];
const NT = 48;

// ---- colour ----
const probeCanvas = document.createElement('canvas'); probeCanvas.width = 1; probeCanvas.height = 1;
const probe = probeCanvas.getContext('2d', { willReadFrequently: true });
function rgbOf(text, fallback) {
  try {
    probe.clearRect(0, 0, 1, 1); probe.fillStyle = '#000'; probe.fillStyle = String(text).trim() || '#000'; probe.fillRect(0, 0, 1, 1);
    const d = probe.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2]];
  } catch { return fallback; }
}

// The renders are shading maps in grey. A gradient map turns the grey into the page's colour: light is multiplied
// by the material's own colour, a soft shoulder keeps highlights from clipping, and only the brightest glints go warm.
function tableOf(kind, rgb) {
  const g = rgb.map(lin); const out = [[], [], []];
  for (let i = 0; i < NT; i++) {
    const v = i / (NT - 1);
    for (let c = 0; c < 3; c++) {
      let x;
      if (kind === 'g') { const r = (v / 0.55) ** 1.9; x = knee(g[c] * r + 0.07 * Math.max(0, r - 1.6) * WARM[c], 0.6); }
      else if (kind === 's') { const r = (v / 0.55) ** 3.0; x = knee(g[c] * r + 0.12 * Math.max(0, r - 1.4) * COOL[c], 0.62); }
      else if (kind === 'l') { const gain = 0.10 + 1.5 * v ** 1.5; x = knee(g[c] * gain + 0.30 * Math.max(0, gain - 1.3), 0.82); }
      else { const gain = 0.02 + 0.62 * v ** 1.8; x = knee(g[c] * gain + 0.10 * Math.max(0, gain - 0.45), 0.8); }
      out[c].push(enc(x).toFixed(4));
    }
  }
  return out.map((a) => a.join(' '));
}

// ---- text fitting: measured with the real fonts, never smaller than 14 px ----
const measure = document.createElement('canvas').getContext('2d');
const widths = new Map();
function wordWidth(font, word) {
  const key = `${font}|${word}`; let w = widths.get(key);
  if (w === undefined) { measure.font = font; w = measure.measureText(word).width; widths.set(key, w); }
  return w;
}
function fits(words, font, size, boxW, boxH, lineHeight, track) {
  const k = size / 100; const space = wordWidth(font, ' ') * k; let lines = 1; let cur = 0;
  for (const word of words) {
    const w = (wordWidth(font, word) + track * word.length) * k;
    if (w > boxW) return false;
    if (cur === 0) cur = w; else if (cur + space + w <= boxW) cur += space + w; else { lines++; cur = w; }
  }
  return lines * lineHeight * size <= boxH;
}
function fitText(text, font, boxW, boxH, lineHeight, track, minSize, maxSize) {
  const words = String(text).trim().split(/\s+/).filter(Boolean);
  if (!words.length || boxW < 8 || boxH < 8) return { size: minSize, ok: false };
  if (!fits(words, font, minSize, boxW, boxH, lineHeight, track)) return { size: minSize, ok: false };
  let lo = minSize; let hi = maxSize;
  if (fits(words, font, hi, boxW, boxH, lineHeight, track)) return { size: hi, ok: true };
  for (let i = 0; i < 11; i++) { const mid = (lo + hi) / 2; if (fits(words, font, mid, boxW, boxH, lineHeight, track)) lo = mid; else hi = mid; }
  return { size: Math.floor(lo * 2) / 2, ok: true };
}

// ---- the staircase: seen from straight above, every step a little deeper, so it draws together towards the light at the bottom ----
let grit = null;
function gritTile() {
  if (grit) return grit; const n = 160; const c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d'); const d = x.createImageData(n, n); let s = 5; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  for (let i = 0; i < d.data.length; i += 4) { const v = r() < 0.5 ? 0 : 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 26 * r(); } x.putImageData(d, 0, 0); return (grit = c);
}
function paintStairs(canvas, w, h, seed) {
  const dpr = Math.min(2, window.devicePixelRatio || 1); const pw = Math.max(2, Math.round(w * dpr)); const ph = Math.max(2, Math.round(h * dpr)); if (canvas.width === pw && canvas.height === ph && canvas.dataset.h === String(seed)) return; canvas.width = pw; canvas.height = ph; canvas.dataset.h = String(seed);
  const x = canvas.getContext('2d'); x.scale(pw / w, ph / h); let s = seed * 977 + 3; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; const grey = (v) => { const g = Math.round(clamp(v, 0, 1) * 255); return `rgb(${g},${g},${g})`; };
  const N = clamp(Math.round(h / 30), 6, 9); const deep = Math.max(w, h) * 0.9; const D = Math.max(w, h) * 0.96; const cx = w * 0.5; const cy = h * 0.60; const P = (a, b, d) => { const k = D / (D + d); return [cx + (a - cx) * k, cy + (b - cy) * k]; };
  const face = (pts, fill) => { x.fillStyle = fill; x.beginPath(); pts.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.closePath(); x.fill(); };
  // brick walls of the shaft, lit from below
  const rows = 8; const last = deep * 1.06; for (let i = rows - 1; i >= 0; i--) { const a = last * i / rows; const b = last * (i + 1) / rows; const up = ((i + 0.5) / rows) ** 1.1; for (const side of [0, 1, 2]) { const v = side === 2 ? 0.60 + 0.38 * up : 0.34 + 0.56 * up; const q = side === 0 ? [[0, 0], [0, h]] : side === 1 ? [[w, 0], [w, h]] : [[0, 0], [w, 0]]; const n = side === 2 ? Math.max(4, Math.round(w / 44)) : Math.max(4, Math.round(h / 40)); for (let j = -1; j < n; j++) { const u0 = clamp((j + (i % 2) * 0.5) / n, 0, 1); const u1 = clamp((j + 1 + (i % 2) * 0.5) / n, 0, 1); if (u1 <= u0) continue; const g = 0.05; const at = (u, d) => P(q[0][0] + (q[1][0] - q[0][0]) * u, q[0][1] + (q[1][1] - q[0][1]) * u, d); const e = g / n * 1.2; face([at(u0, a), at(u1, a), at(u1, b), at(u0, b)], grey(v * 0.68)); face([at(u0 + e, a + (b - a) * g * 1.6), at(u1 - e, a + (b - a) * g * 1.6), at(u1 - e, b - (b - a) * g), at(u0 + e, b - (b - a) * g)], grey(v * (0.86 + r() * 0.26) * (side === 0 ? 1.06 : side === 1 ? 0.86 : 1.1))); } } }
  // the landing at the bottom is where the light is
  const g0 = P(0, 0, last); const g1 = P(w, h, last); const glow = x.createRadialGradient(cx, g0[1] + (g1[1] - g0[1]) * 0.18, 2, cx, g0[1] + (g1[1] - g0[1]) * 0.18, w * 0.5); glow.addColorStop(0, grey(1)); glow.addColorStop(1, grey(0.86)); face([g0, [g1[0], g0[1]], g1, [g0[0], g1[1]]], glow);
  const y0 = h * 1.02; const run = (h * 0.90) / N; const rise = deep / N; const lie = rise * 0.42;
  for (let i = N - 1; i >= 0; i--) {
    const d = lie + i * rise; const near = y0 - i * run; const far = near - run; const t = i / (N - 1); const v = 0.64 + 0.32 * t ** 0.9; const [xl, yn] = P(0, near, d); const [xr] = P(w, near, d); const [, yf] = P(0, far, d); const [xl2, yd] = P(0, far, d + rise); const [xr2] = P(w, far, d + rise);
    if (yd < yf) { const q = x.createLinearGradient(0, yd, 0, yf); q.addColorStop(0, grey(v * 0.80)); q.addColorStop(0.5, grey(Math.min(1, v + 0.20))); q.addColorStop(1, grey(Math.min(1, v + 0.26))); face([[xl, yf], [xr, yf], [xr2, yd], [xl2, yd]], q); }   // the riser looks towards the light
    const q = x.createLinearGradient(0, yn, 0, yf); q.addColorStop(0, grey(v * 0.72)); q.addColorStop(0.22, grey(v * 0.94)); q.addColorStop(1, grey(Math.min(1, v * 1.08))); face([[xl, yn], [xr, yn], [xr, yf], [xl, yf]], q);
    for (let j = 0; j < 7; j++) { const a = xl + r() * (xr - xl); const b = yf + r() * (yn - yf); x.fillStyle = `rgba(${r() < 0.6 ? '0,0,0' : '255,255,255'},${0.03 + r() * 0.05})`; x.beginPath(); x.ellipse(a, b, 6 + r() * w * 0.09, 2 + r() * run * 0.22, 0, 0, 7); x.fill(); }
    // worn edge, brightest where feet land
    const n = x.createLinearGradient(xl, 0, xr, 0); n.addColorStop(0, 'rgba(255,255,255,.35)'); n.addColorStop(0.5, 'rgba(255,255,255,1)'); n.addColorStop(1, 'rgba(255,255,255,.3)'); x.strokeStyle = n; x.lineWidth = Math.max(1.2, run * 0.055); x.beginPath(); x.moveTo(xl, yf + 0.6); x.quadraticCurveTo((xl + xr) / 2, yf + 0.6 + run * 0.05, xr, yf + 0.6); x.stroke();
  }
  x.fillStyle = x.createPattern(gritTile(), 'repeat'); x.fillRect(0, 0, w, h);
  // daylight does not reach down: the near end and the corners fall off
  const f = x.createLinearGradient(0, h * 0.55, 0, h); f.addColorStop(0, 'rgba(0,0,0,0)'); f.addColorStop(1, 'rgba(0,0,0,.20)'); x.fillStyle = f; x.fillRect(0, 0, w, h);
}

export function mount(root, options = {}) {
  let o = { solo: false, ...options };
  const P = 'mt-cellar-doors';
  const q = (s, r = root) => r.querySelector(s);
  const qa = (s, r = root) => [...r.querySelectorAll(s)];
  const world = q(`.${P}__world`); const stage = q(`.${P}__stage`); const fx = q(`.${P}__fx`);
  const spills = qa(`.${P}__spills i`);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const filterIds = {}; qa('filter', root).forEach((f) => { filterIds[f.id.slice(-1)] = f; });
  const tinted = qa('[data-tint]');
  const saved = [];                 // what to put back
  const remember = (el, attr) => saved.push([el, attr, el.getAttribute(attr)]);

  const hatches = qa(`.${P}__hatch`).map((el, i) => {
    const h = {
      i, el, door: q(`.${P}__door`, el), well: q(`.${P}__well`, el), qEl: q(`.${P}__q`, el), asked: q(`.${P}__asked`, el), ans: q(`.${P}__answer`, el), say: q(`.${P}__say`, el),
      glow: spills[i], a: 0, w: 0, cmd: 'none', t0: 0, want: false, r: 0, rv: 0, crack: 0, cv: 0, lit: 0, flare: 0, fv: 0, pj: 0, pv: 0,
      press: false, hover: false, dw: 0, dh: 0, ox: 0, oy: 0, lastMove: 0,
    };
    h.want = el.classList.contains('is-open');
    h.a = h.want ? STOP : 0;
    remember(el, 'class'); remember(h.door, 'aria-expanded'); remember(h.well, 'hidden'); remember(el, 'style'); remember(h.door, 'style');
    return h;
  });

  // the words on the other doors: "Question? Answer. | Question? Answer." A door without words is not there.
  const own = hatches.map((h) => [h.qEl.textContent, h.ans.textContent]);
  function words() {
    const list = o.more === undefined ? null : String(o.more).split('|').map((t) => t.trim()).filter(Boolean).slice(0, hatches.length - 1);
    hatches.forEach((h, i) => { if (!i || !list) return; const t = list[i - 1]; h.el.hidden = !t; if (!t) return; const cut = t.indexOf('?') + 1 || t.indexOf('.') + 1 || t.length; h.qEl.textContent = t.slice(0, cut).trim(); h.ans.textContent = t.slice(cut).trim(); });
  }
  let k = 0.6; let raf = 0; let running = false; let last = 0; let dead = false;
  const jump = { x: 0, v: 0 };
  const puffs = new Set();
  const listeners = [];
  const on = (t, e, f, opt) => { t.addEventListener(e, f, opt); listeners.push([t, e, f, opt]); };

  // ---- colours -> tables
  function paint() {
    const cs = getComputedStyle(root);
    const read = (name, fallback) => {
      const el = document.createElement('i'); el.style.cssText = `position:absolute;visibility:hidden;color:var(${name})`; root.appendChild(el);
      const c = getComputedStyle(el).color; el.remove(); return rgbOf(c, fallback);
    };
    const colours = { g: read('--ground', [42, 45, 50]), s: read('--steel', [93, 104, 114]), l: read('--signal', [255, 197, 90]) };
    colours.u = colours.s.map((c, i) => Math.round(c * 0.5 + colours.l[i] * 0.5));
    for (const key of Object.keys(filterIds)) {
      const t = tableOf(key, colours[key]); const f = filterIds[key];
      ['R', 'G', 'B'].forEach((ch, i) => f.querySelector(`feFunc${ch}`).setAttribute('tableValues', t[i]));
    }
    for (const el of tinted) el.style.filter = `url(#${filterIds[el.dataset.tint].id})${el.dataset.dim ? ` brightness(${el.dataset.dim})` : ''}`;
    void cs;
  }

  // ---- layout: every size comes from offsetWidth / offsetHeight, never from getBoundingClientRect
  const fontQ = () => `800 100px ${getComputedStyle(root).getPropertyValue('--mt-display').trim() || '"Big Shoulders"'}, sans-serif`;
  const fontA = () => `700 100px ${getComputedStyle(root).getPropertyValue('--mt-text').trim() || '"Atkinson Hyperlegible Next"'}, sans-serif`;
  let fq = ''; let fa = '';
  function layout() {
    if (dead) return;
    const W = root.offsetWidth; const H = root.offsetHeight; if (!W || !H) return; // no size yet: the resize observer calls again
    const nk = clamp(Math.min(W, H) / 560 * 0.6, 0.37, 0.76);
    if (Math.abs(nk - k) > 0.002) { k = nk; root.style.setProperty('--k', k.toFixed(3)); }
    fq = fontQ(); fa = fontA();
    const fr = 30 * k;
    for (const h of hatches) {
      if (h.el.hidden) { if (h.glow) h.glow.style.width = h.glow.style.height = '0px'; continue; }
      const dw = Math.max(0, h.el.offsetWidth - 2 * fr + 2); const dh = Math.max(0, h.el.offsetHeight - 2 * fr + 2);
      const ox = h.el.offsetLeft + fr - 1; const oy = h.el.offsetTop + fr - 1;
      h.dw = dw; h.dh = dh; h.ox = ox; h.oy = oy;
      if (h.glow) { h.glow.style.width = `${dw}px`; h.glow.style.height = `${dh}px`; h.glow.style.transform = `translate(${ox}px, ${oy}px)`; }
      const pad = Math.max(8, Math.round(dw * 0.09));
      const narrow = dw < 215;
      const ring = clamp(Math.min(176 * k * 0.86, dw * 0.5, dh * 0.22), 26, 120);
      const label = dh >= 210 && dw >= 104 && ring >= 40;
      const reserve = ring + (label ? 21 : 0) + pad * 1.3 + 22 * k;
      const boxW = dw - 2 * pad; const boxH = Math.max(20, dh - reserve - pad * 0.8);
      const text = h.qEl.textContent; const upper = text.toUpperCase();
      const cap = Math.min(150, dw * 0.46, dh * 0.34);
      const f = fitText(upper, fq, boxW * 0.92, boxH * 0.97, 0.98, 2, 14, Math.max(14, cap));
      const lines = Math.max(1, Math.floor(boxH / (0.94 * f.size)));
      const set = (name, v) => { const s = String(v); if (h.el.style.getPropertyValue(name) !== s) h.el.style.setProperty(name, s); };
      set('--pad', pad); set('--qtop', Math.round(pad * 0.8 + 22 * k)); set('--qs', f.size); set('--qh', Math.round(boxH)); set('--ql', lines); set('--ring', Math.round(ring));
      if (label) h.el.setAttribute('data-label', ''); else h.el.removeAttribute('data-label');
      if (narrow) h.el.setAttribute('data-narrow', ''); else h.el.removeAttribute('data-narrow');
      // the answer: at least 18 px where there is room, and never under 14
      const apad = Math.max(10, Math.round(Math.min(dw, dh) * 0.07));
      const aw = dw - 2 * apad; let hs = clamp(Math.round(Math.min(dw * 0.075, dh * 0.07)), 14, 22); let hl = 1;
      while (hs > 14 && !fits(upper.split(/\s+/), fq, hs, aw, hs * 1.2, 1.05, 3)) hs -= 1; if (!fits(upper.split(/\s+/), fq, hs, aw, hs * 1.2, 1.05, 3)) hl = 2;   // the question in one line, or in two
      const ah = dh - 2 * apad - hs * (hl * 1.06 + 0.44);
      if (h.asked.textContent !== text) h.asked.textContent = text;
      const atext = h.ans.textContent;
      const big = Math.min(40, Math.max(18, dh * 0.1, dw * 0.055));
      let fa1 = fitText(atext, fa, aw, ah * 0.62, 1.2, 0, 18, big);
      if (!fa1.ok) fa1 = fitText(atext, fa, aw, ah * 0.9, 1.2, 0, 14, 18);
      set('--apad', apad); set('--as', fa1.size); set('--hs', hs); set('--hl', hl); set('--qa', h.qEl.offsetHeight);
      if (h.want || h.a > 0) stairs(h);
    }
    syncVars();
  }

  let later = 0; const due = new Set();
  /** Painted once the opening has its size; while it grows the last picture stretches with it. */
  function stairs(h) { const c = q(`.${P}__steps`, h.el); if (!c.dataset.h) { paintStairs(c, h.dw, h.dh, h.i + 1); return; } due.add(h); clearTimeout(later); later = setTimeout(() => { for (const x of due) paintStairs(q(`.${P}__steps`, x.el), x.dw, x.dh, x.i + 1); due.clear(); }, 90); }
  function syncVars() {
    for (const h of hatches) {
      const shown = h.a + (h.a < 9 ? h.crack * 3.4 : 0);
      h.door.style.setProperty('--a', shown.toFixed(3));
      h.door.style.setProperty('--p', clamp(shown / STOP, 0, 1).toFixed(4));
      h.el.style.setProperty('--r', h.r.toFixed(4));
      h.el.style.setProperty('--jolt', h.pj.toFixed(3));
      if (h.glow) h.glow.style.setProperty('--lit', clamp(h.lit + h.flare * 0.45, 0, 1.4).toFixed(4));
      h.el.querySelector(`.${P}__cast`).style.setProperty('--a', shown.toFixed(3));
    }
    world.style.setProperty('--jump', jump.x.toFixed(3));
  }

  // ---- the door
  function hit(h, speed, kind) {
    if (speed < 45) return;
    const s = clamp(speed / 380, 0.18, 1);
    if (reduce.matches) return;
    jump.v += (kind === 'shut' ? 120 : 70) + 220 * s;
    h.fv += 3.2 + 5.5 * s; h.pv -= 50 + 150 * s;
    dust(h, kind, s);
  }
  function dust(h, kind, s) {
    const n = Math.round(5 + 10 * s) - Math.min(puffs.size, 24);
    const fr = 30 * k; const w = h.el.offsetWidth; const hh = h.el.offsetHeight; const x0 = h.el.offsetLeft; const y0 = h.el.offsetTop;
    for (let i = 0; i < n; i++) {
      let px; let py; let dx; let dy;
      if (kind === 'stop') { px = x0 + fr + Math.random() * (w - 2 * fr); py = y0 + fr * 0.5; dx = (Math.random() - 0.5) * 70; dy = -(16 + Math.random() * 46) * (0.6 + s); }
      else {
        const side = Math.floor(Math.random() * 3);
        if (side === 0) { px = x0 + fr + Math.random() * (w - 2 * fr); py = y0 + hh - fr * 0.5; dx = (Math.random() - 0.5) * 40; dy = 14 + Math.random() * 42; }
        else if (side === 1) { px = x0 + w - fr * 0.5; py = y0 + fr + Math.random() * (hh - 2 * fr); dx = 14 + Math.random() * 42; dy = (Math.random() - 0.5) * 40; }
        else { px = x0 + fr * 0.5; py = y0 + fr + Math.random() * (hh - 2 * fr); dx = -(14 + Math.random() * 42); dy = (Math.random() - 0.5) * 40; }
        dx *= 0.6 + s; dy *= 0.6 + s;
      }
      const size = (14 + Math.random() * 26) * k * 1.5;
      const el = document.createElement('i'); el.className = `${P}__puff`;
      el.style.cssText = `left:${px}px;top:${py}px;width:${size}px;height:${size}px;margin:${-size / 2}px 0 0 ${-size / 2}px`;
      fx.appendChild(el);
      const an = el.animate([
        { transform: 'translate(0,0) scale(.35)', opacity: 0 },
        { opacity: 0.5, offset: 0.14 },
        { transform: `translate(${dx}px,${dy}px) scale(${1.9 + Math.random() * 1.2})`, opacity: 0 },
      ], { duration: 520 + Math.random() * 420, easing: 'cubic-bezier(.16,.7,.3,1)', fill: 'forwards' });
      puffs.add(an); an.onfinish = () => { puffs.delete(an); el.remove(); };
    }
  }

  function setOpen(h, want, now) {
    if (h.want === want && h.cmd !== 'none') return;
    h.want = want; h.cmd = want ? 'open' : 'close'; h.t0 = now;
    h.door.setAttribute('aria-expanded', String(want));
    h.el.classList.toggle('is-open', want);
    if (want) { h.well.hidden = false; stairs(h); }
    if (want && o.solo) for (const other of hatches) if (other !== h && other.want) setOpen(other, false, now);
    wake();
  }
  function toggle(h) {
    const now = performance.now() / 1000;
    if (reduce.matches) { h.want = !h.want; h.cmd = h.want ? 'open' : 'close'; h.t0 = now; h.door.setAttribute('aria-expanded', String(h.want)); h.el.classList.toggle('is-open', h.want); if (h.want) h.well.hidden = false; if (h.want && o.solo) for (const x of hatches) if (x !== h && x.want) { x.want = false; x.cmd = 'close'; x.t0 = now; x.door.setAttribute('aria-expanded', 'false'); x.el.classList.remove('is-open'); } wake(); return; }
    setOpen(h, !h.want, now);
  }

  function spring(x, v, target, kk, c, dt) { v += (kk * (target - x) - c * v) * dt; return [x + v * dt, v]; }

  function step(dt, now) {
    let busy = false;
    for (const h of hatches) {
      if (reduce.matches) {
        const target = h.want ? STOP : 0;
        h.a += (target - h.a) * (1 - Math.exp(-dt * 26)); h.w = 0;
        if (Math.abs(target - h.a) < 0.05) h.a = target;
        h.r = 0; h.crack = 0;
      } else {
        let acc = -GRAV * Math.cos(h.a * RAD) - DRAG * h.w;
        if (h.want && h.a > 86) acc += 420;
        if (h.cmd === 'open' && h.a < 46) acc += PULL * clamp((now - h.t0 - 0.06) / 0.06, 0, 1);
        else if (h.cmd === 'close' && h.a > 70) acc -= PULL_BACK * clamp((now - h.t0 - 0.02) / 0.06, 0, 1);
        h.w += acc * dt; h.a += h.w * dt;
        if (h.a >= STOP) { h.a = STOP; if (h.w > 0) { hit(h, h.w, 'stop'); h.w = Math.abs(h.w) < 14 ? 0 : -h.w * 0.1; } }
        if (h.a <= 0) { h.a = 0; if (h.w < 0) { hit(h, -h.w, 'shut'); h.w = Math.abs(h.w) < 14 ? 0 : -h.w * 0.12; } }
        const tr = h.press ? 0.62 : (h.cmd === 'open' && h.a < 30 ? 1 : (h.hover && !h.want ? 0.16 : 0));
        [h.r, h.rv] = spring(h.r, h.rv, tr, 520, 32, dt);
        const tc = h.hover && !h.want && h.cmd === 'none' ? 1 : 0;
        [h.crack, h.cv] = spring(h.crack, h.cv, tc, 260, 26, dt);
      }
      const tl = smooth(3, 82, h.a) + (h.hover && !h.want ? 0.12 * h.crack : 0);
      h.lit += (tl - h.lit) * (1 - Math.exp(-dt * 11));
      [h.flare, h.fv] = spring(h.flare, h.fv, 0, 240, 17, dt);
      [h.pj, h.pv] = spring(h.pj, h.pv, 0, 900, 24, dt);
      const settledDoor = h.want ? (h.a >= STOP - 0.01 && Math.abs(h.w) < 1) : (h.a <= 0.001 && Math.abs(h.w) < 1);
      if (h.cmd !== 'none' && settledDoor && now - h.t0 > 0.12) {
        h.cmd = 'none';
        if (!h.want) h.well.hidden = true;
      }
      if (h.cmd !== 'none' || Math.abs(h.r - (h.press ? 0.62 : h.hover && !h.want ? 0.16 : 0)) > 0.002 || Math.abs(h.rv) > 0.01 || Math.abs(h.crack) > 0.002 || Math.abs(h.cv) > 0.01
        || Math.abs(h.flare) > 0.003 || Math.abs(h.fv) > 0.01 || Math.abs(h.pj) > 0.02 || Math.abs(h.pv) > 0.1 || Math.abs(h.lit - tl) > 0.002) busy = true;
    }
    [jump.x, jump.v] = spring(jump.x, jump.v, 0, 1500, 26, dt);
    if (Math.abs(jump.x) > 0.01 || Math.abs(jump.v) > 0.3) busy = true;
    return busy;
  }

  function frame(t) {
    raf = 0; if (dead) return;
    const now = t / 1000; let dt = Math.min(0.05, Math.max(0, now - last)); last = now;
    const n = Math.max(1, Math.ceil(dt / STEP)); const d = dt / n; let busy = false;
    for (let i = 0; i < n; i++) busy = step(d, now - dt + d * (i + 1)) || busy;
    syncVars();
    if (busy) raf = requestAnimationFrame(frame); else running = false;
  }
  let onscreen = true;
  function wake() { if (running || dead || !onscreen) return; running = true; last = performance.now() / 1000; raf = requestAnimationFrame(frame); }

  // ---- input
  for (const h of hatches) {
    on(h.door, 'click', () => toggle(h));
    on(h.door, 'pointerdown', (e) => { if (e.button === 0 || e.pointerType !== 'mouse') { h.press = !h.want; wake(); } });
    on(h.door, 'pointerenter', (e) => { if (e.pointerType === 'mouse') { h.hover = true; wake(); } });
    on(h.door, 'pointerleave', () => { h.hover = false; h.press = false; wake(); });
    on(h.door, 'pointercancel', () => { h.press = false; wake(); });
  }
  on(window, 'pointerup', () => { let any = false; for (const h of hatches) if (h.press) { h.press = false; any = true; } if (any) wake(); });

  // ---- size
  const io = typeof IntersectionObserver === 'function' ? new IntersectionObserver((e) => { onscreen = e[e.length - 1].isIntersecting; if (onscreen) wake(); else if (raf) { cancelAnimationFrame(raf); raf = 0; running = false; } }) : null;
  io?.observe(root);
  const ro = new ResizeObserver(() => layout());
  ro.observe(root); hatches.forEach((h) => ro.observe(h.el));
  const onFonts = () => { widths.clear(); layout(); };
  document.fonts?.addEventListener?.('loadingdone', onFonts);

  words(); paint();
  for (const h of hatches) { h.lit = smooth(3, 82, h.a); if (h.want) h.well.hidden = false; }
  layout();
  const ready = requestAnimationFrame(() => requestAnimationFrame(() => root.classList.add('is-ready')));
  Promise.all([document.fonts?.load?.('800 40px "Big Shoulders"', 'WHY'), document.fonts?.load?.('700 20px "Atkinson Hyperlegible Next"', 'Why')].filter(Boolean)).catch(() => {}).then(() => document.fonts?.ready).then(() => { if (!dead) { widths.clear(); layout(); } });

  return {
    update(next) {
      o = { ...o, ...next };
      words(); paint(); layout();
      if (o.solo) { let seen = false; for (const h of hatches) if (h.want) { if (seen) setOpen(h, false, performance.now() / 1000); seen = true; } }
    },
    replay() {
      const now = performance.now() / 1000;
      for (const h of hatches) if (h.want && h.i !== 0) setOpen(h, false, now);
      if (!hatches[0].want) setOpen(hatches[0], true, now);
    },
    destroy() {
      dead = true; clearTimeout(later); for (const h of hatches) { const c = q(`.${P}__steps`, h.el); c.removeAttribute('data-h'); c.width = 300; c.height = 150; c.removeAttribute('width'); c.removeAttribute('height'); } cancelAnimationFrame(raf); cancelAnimationFrame(ready); ro.disconnect(); io?.disconnect();
      document.fonts?.removeEventListener?.('loadingdone', onFonts);
      for (const [t, e, f, opt] of listeners) t.removeEventListener(e, f, opt);
      for (const an of puffs) an.cancel();
      fx.replaceChildren();
      for (const el of tinted) el.style.removeProperty('filter');
      for (const f of Object.values(filterIds)) for (const ch of ['R', 'G', 'B']) f.querySelector(`feFunc${ch}`).setAttribute('tableValues', '0 1');
      for (const [el, attr, v] of saved) { if (v === null) el.removeAttribute(attr); else el.setAttribute(attr, v); }
      for (const h of hatches) { h.el.removeAttribute('data-label'); h.el.removeAttribute('data-narrow'); if (h.glow) h.glow.removeAttribute('style'); }
      hatches.forEach((h, i) => { h.el.hidden = false; if (i) { [h.qEl.textContent, h.ans.textContent] = own[i]; } h.asked.textContent = ''; });
      root.classList.remove('is-ready'); root.style.removeProperty('--k'); world.style.removeProperty('--jump');
    },
  };
}
