const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const easeOut = (t) => 1 - Math.pow(1 - t, 3);
const easeIO = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const unit = (v) => { const n = Math.hypot(...v); return v.map((x) => x / n); };

// One lamp, top left, towards the viewer. x right, y down, z out of the page.
const LAMP = unit([-0.52, -0.6, 0.62]);
const HALF = unit([LAMP[0], LAMP[1], LAMP[2] + 1]);
const lin = (c) => { const x = c / 255; return x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); };
const enc = (v) => { const x = clamp(v); return Math.round(255 * (x <= 0.0031308 ? x * 12.92 : 1.055 * Math.pow(x, 1 / 2.4) - 0.055)); };
const shoulder = (x) => (x / (1 + 0.2 * x)) * 1.2;

// What each plate teaches. The numbers run through the groups and match the numbered leader lines in the drawing.
const DATA = [
  { title: 'The Poppy', sub: 'Papaver rhoeas, flower cut lengthwise', groups: [['Outside', ['Stalk', 'Sepal', 'Petal']], ['Stamen', ['Filament', 'Anther', 'Pollen']], ['Pistil', ['Stigma', 'Ovary wall', 'Ovule']]] },
  { title: 'The Nautilus', sub: 'Nautilus pompilius, shell cut through the middle', groups: [['Shell', ['Wall', 'Pearl layer', 'Aperture']], ['Chambers', ['Body chamber', 'Gas chamber', 'Septum']], ['Tube', ['Siphuncle', 'Septal neck', 'First chamber']]] },
  { title: 'The Lever', sub: 'In balance: effort times its arm equals load times its arm', groups: [['Forces', ['Effort', 'Load', 'Reaction']], ['Distances', ['Effort arm', 'Load arm', 'Fulcrum']], ['Law', ['Beam', 'Turning effect', 'Balance']]] },
  { title: 'The Eye', sub: 'Human right eye cut from above, with the path of light', groups: [['Front', ['Cornea', 'Pupil', 'Lens']], ['Wall', ['Sclera', 'Retina', 'Optic nerve']], ['Light', ['Rays', 'Fovea', 'Inverted image']]] },
  { title: 'The Lamp', sub: 'Lighthouse lamp with its Fresnel lens, cut through the middle', groups: [['Light', ['Flame', 'Beam', 'Lamp']], ['Lens', ['Central lens', 'Prism ring', 'Brass frame']], ['Room', ['Glass pane', 'Dome', 'Gallery']]] },
];
const DEFAULT_WORDS = 'Botany, Shells, Forces, Sight, Light';
const WAVE_H = 260;
const PADX = 120;
const PADB = 130;

// ---- drawing: everything solid is shaded live from the one lamp ---------------------------------------------------------------------------
const probe = document.createElement('canvas');
probe.width = probe.height = 1;
const probeCtx = probe.getContext('2d', { willReadFrequently: true });
function parseColour(str, fallback) {
  const read = (base) => { probeCtx.clearRect(0, 0, 1, 1); probeCtx.fillStyle = base; probeCtx.fillStyle = str; probeCtx.fillRect(0, 0, 1, 1); return probeCtx.getImageData(0, 0, 1, 1).data; };
  const a = read('#ffffff'); const b = read('#000000');
  if (a[0] !== b[0] || a[1] !== b[1] || a[2] !== b[2]) return fallback;
  return [a[0], a[1], a[2]];
}

function sizeCanvas(cv, w, h, s) { cv.width = Math.max(1, Math.round(w * s)); cv.height = Math.max(1, Math.round(h * s)); cv.style.width = `${w}px`; cv.style.height = `${h}px`; return cv.getContext('2d'); }

/** The paper: flat colour, a fine linen weave that only shows close up, and the cloth binding along both long edges. */
function drawPaper(cv, w, h, s, rgb) {
  const ctx = sizeCanvas(cv, w, h, s);
  ctx.fillStyle = `rgb(${rgb[0]} ${rgb[1]} ${rgb[2]})`; ctx.fillRect(0, 0, cv.width, cv.height);
  const weave = (t, px, a1, a2) => { // basket weave tile of 2 x 2 threads, in device pixels
    const T = Math.max(2, 2 * Math.round((t * s) / 2)); const c = document.createElement('canvas'); c.width = c.height = T; const g = c.getContext('2d'); const u = T / 2; const lw = Math.max(1, Math.round(px * s));
    g.fillStyle = `rgba(255,255,255,${a1})`; g.fillRect(0, 0, u, u); g.fillRect(u, u, u, u);
    g.fillStyle = `rgba(0,0,0,${a2})`; g.fillRect(u, 0, u, u); g.fillRect(0, u, u, u);
    g.fillStyle = `rgba(0,0,0,${a2 * 0.8})`; g.fillRect(0, u - lw, T, lw); g.fillRect(u - lw, 0, lw, T);
    return ctx.createPattern(c, 'repeat');
  };
  ctx.fillStyle = weave(5, 0.6, 0.022, 0.02); ctx.fillRect(0, 0, cv.width, cv.height);
  const tape = Math.min(9, w * 0.04); const tw = Math.round(tape * s);
  const lin1 = ctx.createLinearGradient(0, 0, tw, 0); lin1.addColorStop(0, 'rgba(255,255,255,.2)'); lin1.addColorStop(1, 'rgba(255,255,255,0)');
  for (const x0 of [0, cv.width - tw]) {
    ctx.fillStyle = '#cbbf9b'; ctx.fillRect(x0, 0, tw, cv.height);
    ctx.fillStyle = weave(3, 0.5, 0.16, 0.16); ctx.fillRect(x0, 0, tw, cv.height);
  }
  ctx.fillStyle = lin1; ctx.fillRect(0, 0, tw, cv.height);
  ctx.fillStyle = 'rgba(0,0,0,.22)'; ctx.fillRect(tw, 0, Math.max(1, Math.round(s)), cv.height); ctx.fillRect(cv.width - tw - Math.max(1, Math.round(s)), 0, Math.max(1, Math.round(s)), cv.height);
  ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fillRect(tw + Math.round(s), 0, Math.max(1, Math.round(s * 0.6)), cv.height);
}

/** Light on the buckled paper: a few slow waves lit from the top left, a shade under the top roll and above the lower rod. */
function drawLight(cv, w, h, s) {
  const k = 0.5; const pw = Math.max(1, Math.round(w * s * k)); const ph = Math.max(1, Math.round(h * s * k));
  cv.width = pw; cv.height = ph; cv.style.width = `${w}px`; cv.style.height = `${h}px`;
  const ctx = cv.getContext('2d'); const img = ctx.createImageData(pw, ph); const d = img.data;
  const W = [[TAU(420), TAU(980), 1, 0.3], [TAU(240), TAU(420), 0.5, 1.7], [TAU(140), TAU(230), 0.22, 4.1]];
  const f = s * k;
  for (let y = 0; y < ph; y++) {
    const Y = (y + 0.5) / f;
    const top = Y < 22 ? Math.pow(1 - Y / 22, 2) * 0.3 : 0; const bot = h - Y < 14 ? Math.pow(1 - (h - Y) / 14, 2) * 0.2 : 0;
    for (let x = 0; x < pw; x++) {
      const X = (x + 0.5) / f; let zx = 0; let zy = 0;
      for (let i = 0; i < 3; i++) { const c = W[i][2] * Math.cos(W[i][0] * X + W[i][1] * Y + W[i][3]); zx += c * W[i][0]; zy += c * W[i][1]; }
      const v = (zx * 0.52 + zy * 0.6) * 1.9 - top - bot; const o = (y * pw + x) * 4;
      if (v > 0) { d[o] = d[o + 1] = d[o + 2] = 255; d[o + 3] = Math.min(255, v * 255 * 0.9); } else { d[o] = d[o + 1] = d[o + 2] = 0; d[o + 3] = Math.min(255, -v * 255 * 1.1); }
    }
  }
  ctx.putImageData(img, 0, 0);
}
function TAU(wavelength) { return (Math.PI * 2) / wavelength; }

/** The chart's shadow on the wall: it hangs further out at the foot, so the edge gets wider and softer going down. */
function drawShadow(cv, w, h, s) {
  const ctx = sizeCanvas(cv, w + PADX * 2, h + PADB, s); ctx.scale(s, s);
  const layers = [(t) => ({ a: 0.3, b: 2.5 + 5 * t, dx: 3 + 5 * t, dy: 5 }), (t) => ({ a: 0.2, b: 6 + 38 * t, dx: 6 + 30 * t, dy: 16 + 28 * t })];
  for (let y = 0; y < h + PADB; y += 2) {
    const t = clamp(Math.min(y, h) / h);
    for (const L of layers) {
      const { a, b, dx, dy } = L(t);
      const fall = y <= h ? 1 : 1 - smooth(h + dy - b, h + dy + b, y); const al = a * fall; if (al < 0.003) continue;
      const x0 = PADX + dx - b; const len = w + 2 * b; const r = (2 * b) / len;
      const g = ctx.createLinearGradient(x0, 0, x0 + len, 0);
      g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(r * 0.5, `rgba(0,0,0,${al * 0.5})`); g.addColorStop(r, `rgba(0,0,0,${al})`);
      g.addColorStop(1 - r, `rgba(0,0,0,${al})`); g.addColorStop(1 - r * 0.5, `rgba(0,0,0,${al * 0.5})`); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g; ctx.fillRect(x0, y, len, 2.2);
    }
  }
}

/** The roll of paper at the top: a horizontal cylinder, drawn once at its fattest and squeezed as it unrolls. */
function drawRoll(cv, w, R0, s, rgb) {
  const ctx = sizeCanvas(cv, w, 2 * R0, s); const img = ctx.createImageData(cv.width, cv.height); const d = img.data;
  const lc = rgb.map(lin);
  for (let y = 0; y < cv.height; y++) {
    const yy = (y + 0.5) / s; const p = (yy - R0) / R0; const q = Math.sqrt(Math.max(0, 1 - p * p));
    const diff = Math.max(0, p * LAMP[1] + q * LAMP[2]); const hh = Math.max(0, p * HALF[1] + q * HALF[2]); const f = 0.26 + 1.0 * diff;
    const cov = clamp((R0 - Math.abs(yy - R0)) * s + 0.5); const spec = Math.pow(hh, 24) * 0.05;
    const r = enc(shoulder(lc[0] * f) + spec); const g = enc(shoulder(lc[1] * f) + spec); const b = enc(shoulder(lc[2] * f) + spec);
    for (let x = 0; x < cv.width; x++) {
      const ex = Math.min(x, cv.width - 1 - x) / s; const e = ex < 2.2 ? 0.7 + 0.3 * (ex / 2.2) : 1; const o = (y * cv.width + x) * 4;
      d[o] = r * e; d[o + 1] = g * e; d[o + 2] = b * e; d[o + 3] = 255 * cov;
    }
  }
  ctx.putImageData(img, 0, 0);
}

/** A black lacquered rod turned on a lathe: knob, groove, collar, long shaft. Shaded per pixel, with its shadow. */
function drawRod(cv, W, cap, r0, rc, s) {
  const H = 2 * rc + 18; const yc = rc + 2;
  const ctx = sizeCanvas(cv, W, H, s); const tmp = document.createElement('canvas'); tmp.width = cv.width; tmp.height = cv.height;
  const tc = tmp.getContext('2d'); const img = tc.createImageData(tmp.width, tmp.height); const d = img.data;
  const dK = Math.min(2 * rc * 0.92, cap * 0.62); const rb = dK / 2; const gr = Math.min(5, cap * 0.1);
  const rho = (e) => {
    if (e < dK) { const a = (e - rb) / rb; return rc * Math.sqrt(Math.max(0, 1 - a * a)); }
    const e2 = e - dK; if (e2 < gr) return r0 * 0.7;
    const e3 = e2 - gr; if (e3 < 4) return r0 * 1.1; if (e3 < 6) return mix(r0 * 1.1, r0, smooth(4, 6, e3)); return r0;
  };
  const rhoX = (x) => rho(Math.min(x, W - x));
  for (let y = 0; y < img.height; y++) {
    const dy = (y + 0.5) / s - yc;
    for (let x = 0; x < img.width; x++) {
      const X = (x + 0.5) / s; const rr = rhoX(X); const cov = clamp((rr - Math.abs(dy)) * s + 0.5); if (cov <= 0 || rr < 0.3) continue;
      const p = clamp(dy / rr, -1, 1); const q = Math.sqrt(Math.max(0, 1 - p * p));
      const slope = (rhoX(X + 0.4) - rhoX(X - 0.4)) / 0.8; const n = unit([-slope * q, p, q]);
      const diff = Math.max(0, n[0] * LAMP[0] + n[1] * LAMP[1] + n[2] * LAMP[2]); const hh = Math.max(0, n[0] * HALF[0] + n[1] * HALF[1] + n[2] * HALF[2]);
      const sky = Math.max(0, -n[1]) * 0.05;
      const v = 0.004 + 0.03 * diff + 0.7 * Math.pow(hh, 70) + 0.035 * Math.pow(hh, 9) + sky * 0.2;
      const o = (y * img.width + x) * 4;
      d[o] = enc(v * 0.96); d[o + 1] = enc(v * 0.98); d[o + 2] = enc(v * 1.06 + 0.004); d[o + 3] = 255 * cov;
    }
  }
  tc.putImageData(img, 0, 0);
  ctx.shadowColor = 'rgba(0,0,0,.4)'; ctx.shadowBlur = 7 * s; ctx.shadowOffsetX = 3 * s; ctx.shadowOffsetY = 7 * s; ctx.drawImage(tmp, 0, 0);
  return { top: -yc, h: H };
}

/** The little ripple that runs up the paper after the stop: a light lobe followed by a dark one, a little crooked across. */
function drawWave(cv, w, s) {
  const ctx = sizeCanvas(cv, w, WAVE_H, s); ctx.scale(s, s);
  for (let x = 0; x < w; x += 3) {
    const oy = 12 * Math.sin(x / 170 + 1) + 5 * Math.sin(x / 61);
    const g = ctx.createLinearGradient(0, oy, 0, oy + WAVE_H - 30);
    for (let i = 0; i <= 10; i++) { const u = i / 10; const v = Math.sin(u * Math.PI * 2) * Math.pow(Math.sin(u * Math.PI), 1.3); g.addColorStop(u, v > 0 ? `rgba(255,255,255,${v * 0.24})` : `rgba(0,0,0,${-v * 0.18})`); }
    ctx.fillStyle = g; ctx.fillRect(x, 0, 3.2, WAVE_H);
  }
}

export function mount(root, options = {}) {
  const q = (s) => root.querySelector(`.mt-school-chart__${s}`);
  const bar = q('bar'); const wordsUl = q('words'); const hang = q('hang'); const rig = q('rig'); const win = q('window'); const swing = q('swing'); const car = q('carriage');
  const cvShadow = q('shadow'); const sheet = q('sheet'); const cvPaper = q('paper'); const cvLight = q('light'); const cvWave = q('wave'); const rodLow = q('rod--low'); const rodHigh = q('rod--high'); const roll = q('roll');
  const live = q('live'); const titleEl = q('title'); const subEl = q('sub'); const figure = q('figure'); const groupsEl = q('groups'); const noEl = q('no');
  const plates = [...root.querySelectorAll('.mt-school-chart__plate')];
  // The numbered badges are not in the markup: each one is drawn where its leader line starts.
  const mk = (tag, at, into) => { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const k in at) e.setAttribute(k, at[k]); into?.append(e); return e; };
  for (const p of plates) {
    const g = mk('g', { class: 'ink', 'data-ink': 'key', 'data-made': '', transform: 'translate(.15 .2)' }, p);
    for (const l of p.querySelectorAll('.lead')) {
      const [, x, y] = /M(-?\d+) (-?\d+)/.exec(l.getAttribute('d')); const n = l.parentNode.dataset.d;
      const b = mk('g', { class: 'nb', 'data-d': n, transform: `translate(${x / 2} ${y / 2})` }, g); mk('circle', { r: 13.7 }, b); mk('text', { y: 6.1 }, b).textContent = n;
    }
  }
  const original = { words: [...wordsUl.children].map((n) => n.cloneNode(true)), title: titleEl.textContent, sub: subEl.textContent, no: noEl.textContent };

  let o = { links: DEFAULT_WORDS, open: true, how: 'press', ...options };
  let alive = true; let tok = 0; let raf = 0; let layoutRaf = 0; let busy = false; let isOpen = false; let cur = 0; let M = null; let artKey = '';
  let words = []; let btns = []; let hoverTimer = 0; let introTimer = 0;
  const st = { L: 0, h: 0, k: 1, th: 0, wy: -WAVE_H - 20 };
  const off = new AbortController();
  let onScreen = true;
  const io = new IntersectionObserver((es) => { onScreen = es[es.length - 1].isIntersecting; });
  io.observe(root);
  const on = (t, type, fn, opts) => t.addEventListener(type, fn, { signal: off.signal, ...opts });
  const reduced = () => !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const say = (t) => { live.textContent = ''; live.textContent = t; };

  // ---- words in the bar --------------------------------------------------------------------------------------------------------------
  const readWords = () => { const w = String(o.links ?? '').split(',').map((x) => x.trim()).filter(Boolean).slice(0, 6); return w.length ? w : DEFAULT_WORDS.split(', '); };
  function buildWords() {
    const next = readWords(); if (next.join('\n') === words.join('\n') && btns.length) return false;
    words = next; wordsUl.replaceChildren();
    btns = words.map((w, i) => {
      const li = document.createElement('li'); const b = document.createElement('button');
      b.className = 'mt-school-chart__word'; b.type = 'button'; b.textContent = w; b.dataset.i = String(i); b.tabIndex = i === Math.min(cur, words.length - 1) ? 0 : -1;
      b.setAttribute('aria-expanded', 'false'); b.setAttribute('aria-controls', hang.id); li.append(b); wordsUl.append(li); return b;
    });
    if (cur >= words.length) cur = 0;
    sync(); return true;
  }
  function sync() { btns.forEach((b, i) => { b.setAttribute('aria-expanded', String(isOpen && i === cur)); }); }

  // ---- what the chart shows ----------------------------------------------------------------------------------------------------------
  function dim(p, n) {
    n = n ? String(n) : ''; if (n) p.dataset.lit = n; else delete p.dataset.lit;
    for (const e of p.querySelectorAll('.ink > *')) { e.classList.toggle('is-dim', !!n && e.dataset.d !== n); e.classList.toggle('is-on', !!n && e.dataset.d === n); }
  }
  function lit(n) {
    const p = plates.find((x) => x.hasAttribute('data-on')); if (!p) return;
    dim(p, n);
    groupsEl.querySelectorAll('.mt-school-chart__link').forEach((a) => a.classList.toggle('is-lit', !!n && a.dataset.n === String(n)));
  }
  function fill(i) {
    cur = clamp(i, 0, Math.max(0, words.length - 1)); const pi = cur % DATA.length; const d = DATA[pi];
    plates.forEach((p, j) => { if (j === pi) p.setAttribute('data-on', ''); else p.removeAttribute('data-on'); dim(p); });
    titleEl.textContent = d.title; subEl.textContent = d.sub; noEl.textContent = `Plate ${pi + 1} of ${DATA.length}`;
    hang.setAttribute('aria-label', `${words[cur] || d.title}: ${d.title}`);
    let n = 0; const frag = d.groups.map(([name, items]) => {
      const sec = document.createElement('section'); sec.className = 'mt-school-chart__group'; const h = document.createElement('h3'); h.className = 'mt-school-chart__gh'; h.textContent = name;
      const ul = document.createElement('ul'); ul.className = 'mt-school-chart__list';
      for (const t of items) {
        n += 1; const li = document.createElement('li'); const a = document.createElement('a'); a.className = 'mt-school-chart__link'; a.dataset.n = String(n);
        a.href = `#${d.title.toLowerCase().replace(/[^a-z]+/g, '-').replace(/^-|-$/g, '')}-${t.toLowerCase().replace(/[^a-z]+/g, '-')}`;
        const b = document.createElement('i'); b.setAttribute('aria-hidden', 'true'); b.textContent = String(n); const sp = document.createElement('span'); sp.textContent = t; a.append(b, sp); li.append(a); ul.append(li);
      }
      sec.append(h, ul); return sec;
    });
    groupsEl.replaceChildren(...frag); sync();
  }

  // ---- size, art ---------------------------------------------------------------------------------------------------------------------
  function measure() {
    const rootW = root.offsetWidth; if (!rootW) return false;
    const icon = rootW < 240;
    const cap = icon ? 5 : rootW > 900 ? 40 : rootW > 520 ? 28 : 14;
    root.toggleAttribute('data-icon', icon);
    const rootH = root.offsetHeight; const byHeight = rootH > 30 ? (rootH - 8 - 4.6 - 4 - 10) / 0.6757 + 10 : 1e9;
    const cw = icon ? clamp(Math.min(rootW - 2 * cap, byHeight), 30, 1000) : clamp(rootW - 2 * cap - (rootW > 900 ? 8 : 0), 200, 1080);
    root.toggleAttribute('data-icon', icon);
    root.style.setProperty('--cw', `${cw}px`); root.style.setProperty('--cap', `${cap}px`);
    const barH = icon ? 0 : bar.offsetHeight;
    const R0 = icon ? 0 : clamp(barH / 2 - 3, 14, 30); const r0 = icon ? 3.4 : Math.min(10.5, R0 * 0.5); const rc = icon ? 4.6 : r0 * 1.32;
    const Hs = sheet.offsetHeight; const axis = rig.offsetTop;
    const hClosed = icon ? 0 : barH / 2 - axis;
    M = { rootW, icon, cap, cw, barH, R0, r0, rc, Hs, axis, hClosed, hHand: Math.round(hClosed * 0.72) };
    return true;
  }
  function art() {
    const s = Math.min(2, window.devicePixelRatio || 1);
    const sheetCol = getComputedStyle(root).getPropertyValue('--sheet').trim();
    const rgb = parseColour(sheetCol, [201, 221, 203]);
    const dark = 0.2126 * lin(rgb[0]) + 0.7152 * lin(rgb[1]) + 0.0722 * lin(rgb[2]) < 0.16;
    root.toggleAttribute('data-dark', dark);
    const key = [M.cw, M.Hs, s, rgb.join(), M.barH, M.icon].join('|'); if (key === artKey) return; artKey = key;
    const { cw, Hs, cap, r0, rc, R0 } = M;
    drawPaper(cvPaper, cw, Hs, s, rgb); drawLight(cvLight, cw, Hs, s); drawShadow(cvShadow, cw, Hs, s);
    cvShadow.style.left = `${-PADX}px`;
    const rod = drawRod(rodHigh, cw + 2 * cap, cap, r0, rc, s); drawRod(rodLow, cw + 2 * cap, cap, r0, rc, s);
    rodHigh.style.top = `${rod.top}px`; rodLow.style.top = `${Hs + rod.top + 3}px`;
    if (M.icon) { roll.style.display = 'none'; cvWave.style.display = 'none'; } else { roll.style.display = ''; cvWave.style.display = ''; drawRoll(roll, cw, R0, s, rgb); roll.style.top = `${-R0}px`; drawWave(cvWave, cw, s); }
    win.style.height = `${Hs + PADB + 40}px`; win.style.top = '0px';
  }
  function layout() {
    layoutRaf = 0; if (!alive || !measure()) return;
    if (M.icon) { if (!btns.length) buildWords(); fill(0); isOpen = true; hang.inert = true; root.dataset.state = 'open'; measure(); }
    else if (root.dataset.state === 'open' && !isOpen && !busy) root.dataset.state = 'closed';
    art();
    if (!busy) { if (isOpen) rest(); else shut(); }
    else render();
  }
  const later = () => { if (!layoutRaf) layoutRaf = requestAnimationFrame(layout); };

  // ---- the chart's state, drawn ------------------------------------------------------------------------------------------------------
  function render() {
    if (!M) return;
    const { L, h, k, th, wy } = st; const { Hs, R0, r0 } = M;
    rig.style.transform = h ? `translateY(${h}px)` : '';
    car.style.transform = L !== Hs || k !== 1 ? `translateY(${L - Hs}px)${k !== 1 ? ` scaleY(${k})` : ''}` : '';
    swing.style.transform = th ? `rotateX(${th}deg)` : '';
    cvShadow.style.transform = th ? `translateX(${th * 0.5}px)` : '';
    cvShadow.style.opacity = th ? String(1 - th * 0.03) : '';
    if (!M.icon) {
      const f = clamp((Hs - L) / Hs); const R = Math.sqrt(r0 * r0 + (R0 * R0 - r0 * r0) * f); const op = clamp((R - r0) / 2.2);
      roll.style.transform = op > 0 ? `scaleY(${R / R0})` : ''; roll.style.opacity = op < 1 ? String(op) : '';
      roll.style.visibility = op > 0.001 ? '' : 'hidden';
      cvWave.style.transform = wy > -WAVE_H - 15 ? `translateY(${wy}px)` : '';
    }
  }
  function setBusy(v) { busy = v; root.toggleAttribute('data-moving', v); }
  function rest() { Object.assign(st, { L: M.Hs, h: 0, k: 1, th: 0, wy: -WAVE_H - 20 }); setBusy(false); render(); }
  function shut() { Object.assign(st, { L: 0, h: M.hClosed, k: 1, th: 0, wy: -WAVE_H - 20 }); setBusy(false); render(); }

  const tween = (ms, f, t) => new Promise((res) => {
    const t0 = performance.now();
    const step = (now) => {
      if (!alive || t !== tok) { res(false); return; }
      const u = onScreen ? clamp((now - t0) / ms) : 1; f(u); render();
      if (u < 1) raf = requestAnimationFrame(step); else res(true);
    };
    raf = requestAnimationFrame(step);
  });

  /** The stop: the sheet stretches a hair and recoils, the lower rod swings once, a ripple runs up the paper. */
  function land(t) {
    const DUR = 980;
    return tween(DUR, (u) => {
      const ms = u * DUR; const e = Math.exp(-ms / 170);
      st.k = 1 + 0.012 * e * Math.cos(ms / 30); st.th = 2.4 * Math.sin((ms / 700) * Math.PI * 2) * Math.exp(-ms / 330);
      st.wy = mix(M.Hs + 24, -WAVE_H - 10, easeIO(clamp(ms / 600)));
    }, t).then((ok) => { if (ok) rest(); return ok; });
  }
  async function rollDown(t, L0, h0, dur) {
    const ok = await tween(dur, (u) => { st.L = mix(L0, M.Hs, Math.pow(u, 2.1)); st.h = h0 * (1 - easeOut(clamp(u / 0.8))); st.wy = -WAVE_H - 20; }, t);
    if (!ok) return false; st.L = M.Hs; st.h = 0; return land(t);
  }

  async function show(i, focusIn) {
    if (!M && !measure()) return;
    const t = ++tok; clearTimeout(introTimer);
    if (M.icon) return;
    if (!isOpen) {
      fill(i); layout(); if (!M) return; isOpen = true; hang.inert = false; root.dataset.state = 'open'; sync(); say(`${words[cur]} chart open`);
      if (focusIn) groupsEl.querySelector('a')?.focus({ preventScroll: true });
      if (reduced()) { rest(); return; }
      Object.assign(st, { L: 0, h: M.hClosed, k: 1, th: 0, wy: -WAVE_H - 20 }); setBusy(true); render();
      await rollDown(t, 0, M.hClosed, 420);
    } else {
      const hold = Math.min(104, M.Hs * 0.25);
      isOpen = true; cur = i; sync(); say(`${words[i]} chart open`);
      if (reduced()) { fill(i); layout(); rest(); if (focusIn) groupsEl.querySelector('a')?.focus({ preventScroll: true }); return; }
      setBusy(true); const s0 = { ...st };
      const ok = await tween(220, (u) => { const e = easeIO(u); st.L = mix(s0.L, hold, e); st.h = mix(s0.h, M.hHand, e); st.k = mix(s0.k, 1, u); st.th = s0.th * (1 - u); st.wy = -WAVE_H - 20; }, t);
      if (!ok) return;
      fill(i); measure(); art(); const hold2 = Math.min(104, M.Hs * 0.25); st.L = hold2;
      if (focusIn) groupsEl.querySelector('a')?.focus({ preventScroll: true });
      await rollDown(t, hold2, M.hHand, 380);
    }
  }
  async function hide(focusBack) {
    if (!isOpen) return; const t = ++tok; isOpen = false; sync(); say('Chart closed'); root.dataset.state = 'closed'; hang.inert = true; lit(null);
    if (focusBack) btns[cur]?.focus({ preventScroll: true });
    if (reduced()) { shut(); return; }
    setBusy(true); const s0 = { ...st };
    const ok = await tween(300, (u) => { const p = Math.pow(u, 2.6); st.L = s0.L * (1 - p); st.h = mix(s0.h, M.hClosed, smooth(0.5, 1, u)); st.k = mix(s0.k, 1, u); st.th = s0.th * (1 - u); st.wy = -WAVE_H - 20; }, t);
    if (ok) shut();
  }

  // ---- hands -------------------------------------------------------------------------------------------------------------------------
  const wordOf = (e) => e.target.closest?.('.mt-school-chart__word');
  on(wordsUl, 'click', (e) => {
    const b = wordOf(e); if (!b) return; const i = btns.indexOf(b); clearTimeout(hoverTimer);
    if (isOpen && i === cur) hide(false); else show(i, false);
  });
  on(wordsUl, 'pointerover', (e) => {
    if (o.how !== 'point' || e.pointerType !== 'mouse') return; const b = wordOf(e); if (!b) return; const i = btns.indexOf(b);
    clearTimeout(hoverTimer); if (isOpen && i === cur) return; hoverTimer = setTimeout(() => show(i, false), 150);
  });
  on(wordsUl, 'pointerleave', () => clearTimeout(hoverTimer));
  on(wordsUl, 'focusin', (e) => { const b = wordOf(e); if (b) btns.forEach((x) => { x.tabIndex = x === b ? 0 : -1; }); });
  on(wordsUl, 'keydown', (e) => {
    const b = wordOf(e); if (!b) return; const i = btns.indexOf(b); const n = btns.length; let to = -1;
    if (e.key === 'ArrowRight') to = (i + 1) % n; else if (e.key === 'ArrowLeft') to = (i - 1 + n) % n; else if (e.key === 'Home') to = 0; else if (e.key === 'End') to = n - 1;
    if (to >= 0) { e.preventDefault(); btns[to].focus(); if (isOpen && (o.how === 'point' || e.altKey)) show(to, false); return; }
    if (e.key === 'ArrowDown') { e.preventDefault(); if (isOpen && i === cur) groupsEl.querySelector('a')?.focus({ preventScroll: true }); else show(i, true); }
    else if (e.key === 'Escape' && isOpen) { e.preventDefault(); hide(true); }
  });
  on(hang, 'keydown', (e) => {
    if (e.key === 'Escape') { e.preventDefault(); hide(true); return; }
    const links = [...groupsEl.querySelectorAll('a')]; const i = links.indexOf(document.activeElement); if (i < 0) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') { e.preventDefault(); links[(i + 1) % links.length].focus(); }
    else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') { e.preventDefault(); if (i === 0) btns[cur]?.focus(); else links[i - 1].focus(); }
  });
  on(hang, 'click', (e) => { if (e.target.closest('a.mt-school-chart__link')) hide(false); });
  on(document, 'pointerdown', (e) => { if (isOpen && !root.contains(e.target)) hide(false); });
  const lightFrom = (el) => { const l = el?.closest?.('.mt-school-chart__link'); return l ? l.dataset.n : null; };
  on(groupsEl, 'pointerover', (e) => lit(lightFrom(e.target)));
  on(groupsEl, 'pointerleave', () => lit(null));
  on(groupsEl, 'focusin', (e) => lit(lightFrom(e.target)));
  on(groupsEl, 'focusout', () => lit(null));
  on(figure, 'pointerover', (e) => { const d = e.target.closest?.('[data-d]'); lit(d ? d.dataset.d : null); });
  on(figure, 'pointerleave', () => lit(null));
  on(figure, 'click', (e) => { const d = e.target.closest?.('.nb'); if (d) groupsEl.querySelector(`a[data-n="${d.dataset.d}"]`)?.focus({ preventScroll: true }); });

  // ---- start -------------------------------------------------------------------------------------------------------------------------
  buildWords(); fill(0);
  const ro = new ResizeObserver(later); ro.observe(root); ro.observe(sheet);
  const fonts = document.fonts;
  if (fonts) { on(fonts, 'loadingdone', later); fonts.ready.then(() => { if (alive) later(); }); }
  later();
  const intro = () => { if (!alive || !o.open) return; if (!M && !measure()) { introTimer = setTimeout(intro, 120); return; } if (M.icon) return; show(0, false); };
  if (reduced()) { layout(); if (o.open && !M?.icon) { fill(0); isOpen = true; hang.inert = false; root.dataset.state = 'open'; sync(); rest(); } } else introTimer = setTimeout(intro, 320);

  return {
    update(next) {
      const was = o; o = { ...o, ...next };
      if (buildWords() && isOpen) fill(cur);
      if (!M || !M.icon) { if (o.open && !isOpen && was.open !== o.open) show(cur, false); else if (!o.open && isOpen && was.open !== o.open) hide(false); }
      artKey = ''; later();
    },
    replay() { tok += 1; clearTimeout(introTimer); isOpen = false; root.dataset.state = 'closed'; hang.inert = true; sync(); if (M) shut(); introTimer = setTimeout(() => show(0, false), 260); },
    destroy() {
      alive = false; tok += 1; off.abort(); ro.disconnect(); io.disconnect(); cancelAnimationFrame(raf); cancelAnimationFrame(layoutRaf); clearTimeout(hoverTimer); clearTimeout(introTimer);
      wordsUl.replaceChildren(...original.words.map((n) => n.cloneNode(true)));
      groupsEl.replaceChildren(); titleEl.textContent = original.title; subEl.textContent = original.sub; noEl.textContent = original.no; live.textContent = '';
      root.querySelectorAll('[data-made]').forEach((e) => e.remove());
      plates.forEach((p, j) => { dim(p); if (j === 0) p.setAttribute('data-on', ''); else p.removeAttribute('data-on'); });
      for (const el of [cvShadow, cvPaper, cvLight, cvWave, rodLow, rodHigh, roll]) { el.removeAttribute('width'); el.removeAttribute('height'); el.removeAttribute('style'); }
      for (const el of [rig, car, swing, win]) el.removeAttribute('style');
      hang.inert = true; hang.setAttribute('aria-label', 'Chart');
      root.dataset.state = 'closed'; ['data-moving', 'data-icon', 'data-dark'].forEach((a) => root.removeAttribute(a)); ['--cw', '--cap'].forEach((p) => root.style.removeProperty(p));
    },
  };
}
