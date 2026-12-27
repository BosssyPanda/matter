const CP = 0.978148;                 // cos 12 degrees: an upright face is this much shorter in the picture
const STEP = 3;                      // design pixels per centimetre
const WORLD_H = 392;                 // height of the machine in design pixels, from the feet to above the tallest crate
const FRAME_TILE = 540, BELT_TILE = 270, ROLLER_PITCH = 90, ROLLER_FIRST = 45, ROLLER_R = 21;
const ROLLER_Y = 168.6;              // height of a roller's axis above the bottom of the world
const FLOOR_UNDER = 6;               // the world's bottom edge is 6 design pixels below the front feet
const KINDS = ['wood', 'plastic', 'card', 'metal', 'fibre'];
// Where every picture stands, in design pixels, from the render (studio/parts/conveyor.py): picture size, offset from the crate's left and bottom edge,
// the crate's own size, the word's face (x0, z0, x1, z1 on the front plane) and the height of the contact line above the feet.
const SPR = /*SPR*/{"wood":{"dw":359.5,"dh":184.0,"left":-10.5,"bottom":-21.0,"W":186.0,"H":132.0,"face":[24,30.9,162,99.0],"vc":67.799},"plastic":{"dw":308.5,"dh":153.5,"left":-10.5,"bottom":-21.0,"W":168.0,"H":102.0,"face":[52.5,18.6,115.5,58.8],"vc":68.007},"card":{"dw":312.5,"dh":197.5,"left":-10.5,"bottom":-21.0,"W":132.0,"H":138.0,"face":[22.5,18.0,109.5,75.0],"vc":66.552},"metal":{"dw":337.5,"dh":140.5,"left":-10.5,"bottom":-21.0,"W":210.0,"H":90.0,"face":[78,9.0,132.0,48.0],"vc":68.215},"fibre":{"dw":377.0,"dh":183.0,"left":-10.5,"bottom":-21.0,"W":192.0,"H":120.0,"face":[54,12.0,138.0,55.8],"vc":69.67}}/*END*/;
const ORDERS = {
  'Wood first': [0, 1, 2, 3, 4], 'Plastic first': [1, 2, 3, 4, 0], 'Cardboard first': [2, 3, 4, 0, 1], 'Metal first': [3, 4, 0, 1, 2], 'Fibre first': [4, 0, 1, 2, 3], 'Reversed': [4, 3, 2, 1, 0],
};
const SAMPLE = 'Fragile, This way up, Keep dry, Heavy, Handle with care, Glass, Do not stack';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const wrap = (v, n) => ((v % n) + n) % n;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

let measureCtx = null;
function textWidth(text, size = 100) {
  measureCtx ||= document.createElement('canvas').getContext('2d');
  measureCtx.font = `800 ${size}px "Big Shoulders Stencil", "Big Shoulders", sans-serif`;
  return measureCtx.measureText(text).width * 1.0 + text.length * size * 0.02;
}
let wearUrl = null;
function wearMask() {                // a little worn-away speckle for stencil paint, made once, shared by every copy
  if (wearUrl) return wearUrl;
  const c = document.createElement('canvas'); c.width = c.height = 160;
  const x = c.getContext('2d'); const d = x.createImageData(160, 160);
  let a = 12345; const r = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const g = new Float32Array(40 * 40); for (let i = 0; i < g.length; i++) g[i] = r();
  const at = (i, j) => g[(j % 40) * 40 + (i % 40)];
  for (let j = 0; j < 160; j++) for (let i = 0; i < 160; i++) {
    const u = i / 4, v = j / 4, iu = Math.floor(u), iv = Math.floor(v), fu = u - iu, fv = v - iv, su = fu * fu * (3 - 2 * fu), sv = fv * fv * (3 - 2 * fv);
    const n = (at(iu, iv) * (1 - su) + at(iu + 1, iv) * su) * (1 - sv) + (at(iu, iv + 1) * (1 - su) + at(iu + 1, iv + 1) * su) * sv;
    const f = r();
    const hole = n > 0.86 ? (n - 0.86) * 5 : 0;
    const alpha = clamp(1 - hole * 1.6 - (f > 0.985 ? 0.7 : 0), 0.1, 1);
    const k = (j * 160 + i) * 4; d.data[k] = d.data[k + 1] = d.data[k + 2] = 0; d.data[k + 3] = Math.round(alpha * 255);
  }
  x.putImageData(d, 0, 0); wearUrl = `url(${c.toDataURL('image/png')})`; return wearUrl;
}

function parseWords(raw) {
  return String(raw || '').split(',').map((p) => p.trim()).filter(Boolean).map((p) => {
    const bar = p.indexOf('|'); const label = (bar < 0 ? p : p.slice(0, bar)).trim(); let href = bar < 0 ? '' : p.slice(bar + 1).trim();
    if (href && !/^(https?:|mailto:|tel:|\/|#|\.\.?\/)/i.test(href)) href = /^[\w-]+(\.[\w-]+)+/.test(href) ? `https://${href}` : `#${href}`;
    return { label: label.slice(0, 80), href };
  }).filter((w) => w.label);
}

export function mount(root, options = {}) {
  let o = { links: SAMPLE, speed: 30, order: 'Wood first', ...options };
  const el = {
    world: root.querySelector('.mt-conveyor__world'), crates: root.querySelector('.mt-conveyor__crates'), ribs: root.querySelector('.mt-conveyor__ribs'),
    rollers: root.querySelector('.mt-conveyor__rollers'), pause: root.querySelector('.mt-conveyor__pause'), source: root.querySelector('[data-text="title"]'),
  };
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const ac = new AbortController(); const sig = { signal: ac.signal };
  let W = 0, H = 0, S = 1, visW = 0;
  let items = [], loop = 0, marks = [], tagName = 'Dispatch';
  // belt state, all in design pixels
  let pos = -40, vel = 0, push = 0, accel = 0, run = 0, born = performance.now(), paused = false, hold = null, dragging = false, moved = 0;
  let last = 0, raf = 0, visible = false, nudge = null, inView = false;

  // ---------------------------------------------------------------- the words
  function words() {
    let list = parseWords(o.links);
    if (list.length < 3 && el.source) {
      const t = (el.source.textContent || '').trim();
      const own = t.includes(',') ? t.split(',') : t.split(/\s+/);
      const more = parseWords(own.join(',')); if (more.length >= 3 || list.length === 0) list = list.length ? list : more;
    }
    if (!list.length) list = parseWords(SAMPLE);
    return list.slice(0, 12);
  }

  // ---------------------------------------------------------------- the word on a face: biggest size that fits, one line or two
  function fitWord(crate, kind, label) {
    const face = SPR[KINDS[kind]].face; const fw = face[2] - face[0], fh = face[3] - face[1];
    const span = crate.querySelector('.mt-conveyor__word > span'); const text = label.toUpperCase();
    const pad = KINDS[kind] === 'card' ? 0.8 : 0.1;
    const whole = textWidth(text) / 100;
    let size = Math.min(fh * 0.98, (fw / (whole + pad)) * 0.97), lines = [text];
    const parts = text.split(' ');
    if (parts.length > 1) {
      let best = null;
      for (let i = 1; i < parts.length; i++) { const a = parts.slice(0, i).join(' '), b = parts.slice(i).join(' '); const w = Math.max(textWidth(a), textWidth(b)) / 100; if (!best || w < best.w) best = { a, b, w }; }
      const two = Math.min(fh / 2.04, (fw / (best.w + pad)) * 0.97);
      if (two > size * 1.15) { size = two; lines = [best.a, best.b]; }
    }
    size = Math.min(size, fh * 0.98);
    if (size < 13) {                  // far too long: keep the start and end with an ellipsis, the tag still has every letter
      let t = text; while (t.length > 3 && Math.min(fh * 0.98, (fw / (textWidth(`${t}…`) / 100 + pad)) * 0.97) < 13) t = t.slice(0, -1);
      lines = [`${t.trimEnd()}…`]; size = Math.max(11, Math.min(fh * 0.98, (fw / (textWidth(lines[0]) / 100 + pad)) * 0.97));
    }
    span.textContent = ''; lines.forEach((l, i) => { if (i) span.append(document.createElement('br')); span.append(l); });
    span.parentElement.style.fontSize = `${size.toFixed(2)}px`;
  }

  // ---------------------------------------------------------------- build the ring of crates
  // all five kinds of crates take turns, also when there are only three words; where the ring closes, two of a kind never meet
  const kindAt = (j, m) => (ORDERS[o.order] || ORDERS['Wood first'])[j === m - 1 && j % 5 === 0 && j ? 2 : j % 5];
  function crateFor(j, w, count, m) {
    const kind = kindAt(j, m); const k = KINDS[kind]; const sp = SPR[k];
    const real = j < count;
    const li = document.createElement('li'); li.style.cssText = 'position:absolute;left:0;top:0;width:0;height:100%;margin:0;padding:0;pointer-events:none';
    if (!real) li.setAttribute('aria-hidden', 'true');
    const crate = document.createElement(w.href ? 'a' : 'div'); crate.className = 'mt-conveyor__crate'; crate.dataset.kind = k;
    if (w.href) { crate.href = w.href; if (!real) crate.tabIndex = -1; if (/^https?:/.test(w.href) && location.origin && !w.href.startsWith(location.origin)) crate.rel = 'noopener'; }
    const sr = document.createElement('span'); sr.className = 'mt-conveyor__sr'; sr.textContent = w.label; crate.append(sr);
    const bottom = Math.round(sp.vc * STEP + FLOOR_UNDER);
    crate.style.cssText = `width:${sp.W}px;height:${sp.H}px;bottom:${bottom}px;`;
    const img = new Image(); img.className = 'mt-conveyor__pic'; img.alt = ''; img.decoding = 'async'; img.draggable = false;
    img.src = `/assets/parts/conveyor/crate-${k}.webp`; img.width = sp.dw; img.height = sp.dh; img.style.cssText = `left:${sp.left}px;bottom:${sp.bottom}px;`;
    const face = sp.face; const word = document.createElement('span'); word.className = 'mt-conveyor__word'; word.setAttribute('aria-hidden', 'true');
    word.style.cssText = `left:${face[0]}px;bottom:${(face[1] * CP).toFixed(2)}px;width:${face[2] - face[0]}px;height:${((face[3] - face[1]) * CP).toFixed(2)}px;`;
    word.append(document.createElement('span'));
    const tag = document.createElement('span'); tag.className = 'mt-conveyor__tag'; tag.setAttribute('aria-hidden', 'true');
    tag.style.cssText = `left:${Math.round(sp.W - 34)}px;top:auto;bottom:${Math.round(sp.H * CP - 3)}px;`;
    const mk = (tg, cls, parent) => { const n = document.createElement(tg); n.className = cls; parent.append(n); return n; };
    mk('i', 'mt-conveyor__string', tag); const paper = mk('span', 'mt-conveyor__paper', tag); mk('i', 'mt-conveyor__eye', paper);
    const kick = mk('span', 'mt-conveyor__tag-kicker', paper); kick.dataset.k = tagName;
    mk('span', 'mt-conveyor__tag-name', paper).textContent = w.label;
    mk('span', 'mt-conveyor__tag-go', paper).textContent = w.href ? 'Open  →' : `No. ${String((j % count) + 1).padStart(2, '0')}`;
    crate.append(img, word, tag); li.append(crate); el.crates.append(li);
    return { li, crate, tag, word, vis: 1, kind: kind, k, sp, w, idx: j, count, x: 0, base: 0, slip: 0, slipV: 0, mass: 0.82 + ((j * 37) % 11) / 11 * 0.4, y: 0, yv: 0, rock: 0, rockV: 0, tagA: 0, tagV: 0, tagOn: false, edge: 0, last: 0, tilt: 0 };
  }

  function build() {
    el.crates.textContent = ''; items = [];
    const list = words(); const n = list.length;
    const wmax = Math.max(...Object.values(SPR).map((s) => s.W));
    const need = visW + 2 * (wmax + 120);
    let m = n, total = 0; const gap = (j) => 74 + ((j * 53) % 7) * 13;
    const sizeOf = (j) => SPR[KINDS[kindAt(j, m)]].W;
    for (;;) { total = 0; for (let j = 0; j < m; j++) total += sizeOf(j) + gap(j); if (total >= need || m >= 60) break; m += n; }
    let x = 0;
    for (let j = 0; j < m; j++) { const it = crateFor(j, list[j % n], n, m); it.base = x; x += it.sp.W + gap(j); items.push(it); }
    loop = x; items.forEach((it) => { fitWord(it.crate, it.kind, it.w.label); });
    document.fonts?.load?.('800 40px "Big Shoulders Stencil"', 'ABC').then(() => { if (!ac.signal.aborted) items.forEach((it) => fitWord(it.crate, it.kind, it.w.label)); }, () => {});
    root.style.setProperty('--wear', wearMask());
    buildRollers(); place(true);
  }

  function buildRollers() {
    el.rollers.textContent = ''; marks = [];
    const count = Math.ceil((visW + 2 * FRAME_TILE) / ROLLER_PITCH) + 1;
    for (let i = 0; i < count; i++) {
      const r = document.createElement('i'); r.className = 'mt-conveyor__roller'; r.style.left = `${ROLLER_FIRST + i * ROLLER_PITCH}px`; r.style.bottom = `${ROLLER_Y}px`;
      const mk = document.createElement('i'); mk.className = 'mt-conveyor__mark'; r.append(mk); el.rollers.append(r);
      marks.push({ el: r, phase: ((i * 97) % 360), ang: -1 });
    }
  }

  // ---------------------------------------------------------------- one frame of the picture from the state
  function place(force) {
    const lo = -(SPR.wood.W + 150);
    const ribX = wrap(pos, BELT_TILE); el.ribs.style.transform = `translate3d(${ribX.toFixed(2)}px,0,0)`;
    const deg = (pos / ROLLER_R) * 57.29578;
    for (const m of marks) { const a = (deg + m.phase) % 360; if (force || Math.abs(a - m.ang) > 0.04) { m.ang = a; m.el.style.transform = `rotate(${a.toFixed(2)}deg)`; } }
    for (const it of items) {
      const x = wrap(it.base + pos - lo, loop) + lo; it.x = x;
      const slip = 14 * Math.tanh(it.slip / 14);
      const tilt = (slip / 14) * 1.7 + it.rock;
      it.crate.style.transform = `translate3d(${(x + slip).toFixed(2)}px,${(-it.y).toFixed(2)}px,0) rotate(${tilt.toFixed(3)}deg)`;
      if (it.tagOn) it.tag.style.transform = `rotate(${it.tagA.toFixed(2)}deg)`;
      // the letters dissolve in the last 40 px before the crate leaves the box, so no word is ever cut by the edge
      const f = it.sp.face, out = Math.max(-(x + slip + f[0]), x + slip + f[2] - visW);
      const v = out > -2 ? 0 : out < -42 ? 1 : (-2 - out) / 40;
      const q = Math.round(v * 20) / 20; if (q !== it.vis) { it.vis = q; it.word.style.opacity = q === 1 ? '' : String(q); }
    }
  }

  // ---------------------------------------------------------------- the belt has weight
  function step(dt) {
    const rest = reduce.matches || paused ? 0 : Math.max(0, +o.speed || 0) * 1.4;
    run = Math.min(1, run + dt / 1.8); const ramp = smooth(0, 1, run);
    const prev = vel;
    if (dragging) { /* the hand holds it: vel was set by the pointer */ }
    else if (hold) vel += (0 - vel) * (1 - Math.exp(-dt / 0.07));
    else vel += (rest * ramp + push - vel) * (1 - Math.exp(-dt / 0.42));
    if (!hold) push *= Math.exp(-dt / 1.55); else push = 0;
    if (Math.abs(push) < 0.5) push = 0;
    if (reduce.matches) { vel = 0; push = 0; }
    pos += vel * dt;
    if (nudge !== null) { const d = nudge - pos; pos += d * (1 - Math.exp(-dt / 0.16)); if (Math.abs(d) < 0.4) nudge = null; }
    accel = accel * 0.6 + ((vel - prev) / Math.max(dt, 0.001)) * 0.4;
    const quiet = reduce.matches;
    let busy = Math.abs(vel) > 0.4 || push !== 0 || dragging || nudge !== null || (run < 1 && rest > 0);
    for (const it of items) {
      if (quiet) { it.slip = it.slipV = it.y = it.yv = it.rock = it.rockV = 0; continue; }
      // the crate sits on the belt by friction: it lags a push and slides on at a stop
      it.slipV += (-accel * 0.62 * it.mass - 70 * it.slip - 9.2 * it.slipV) * dt; it.slip += it.slipV * dt;
      // a jolt at every roller: the front and the back edge of the crate cross a roller line
      const x0 = it.x, x1 = it.x + it.sp.W; const e = Math.floor((x0 - ROLLER_FIRST) / ROLLER_PITCH) + Math.floor((x1 - ROLLER_FIRST) / ROLLER_PITCH) * 1000;
      if (it.last !== 0 && e !== it.last && Math.abs(vel) > 4) it.yv += -clamp(Math.abs(vel) / 520, 0.25, 1) * 70;
      it.last = e || 1e-9;
      it.yv += (-1900 * it.y - 36 * it.yv) * dt; it.y += it.yv * dt;
      it.rockV += (-256 * it.rock - 9.6 * it.rockV) * dt; it.rock += it.rockV * dt;
      if (it.tagOn) { it.tagV += (-58 * (it.tagA - 5) - 3.4 * it.tagV) * dt; it.tagA += it.tagV * dt; if (hold !== it && Math.abs(it.tagA - 5) < 0.2 && Math.abs(it.tagV) < 1) it.tagOn = false; }
      if (Math.abs(it.slip) > 0.03 || Math.abs(it.slipV) > 0.2 || Math.abs(it.y) > 0.02 || Math.abs(it.yv) > 0.5 || Math.abs(it.rock) > 0.01 || Math.abs(it.rockV) > 0.2 || it.tagOn) busy = true;
    }
    return busy;
  }

  function frame(now) {
    raf = 0; if (!visible) return;
    const dt = clamp((now - (last || now)) / 1000, 0.001, 0.05); last = now;
    const busy = step(dt); place(false);
    if (busy || (!paused && !reduce.matches && +o.speed > 0)) raf = requestAnimationFrame(frame); else last = 0;
  }
  const wake = () => { if (visible && !raf) { last = 0; raf = requestAnimationFrame(frame); } };

  // ---------------------------------------------------------------- hands: scroll, wheel, drag, keys, pointing
  const scrollable = () => { const d = document.scrollingElement; return !!d && d.scrollHeight > d.clientHeight + 4; };
  let lastY = scrollY;
  addEventListener('scroll', () => {
    const dy = scrollY - lastY; lastY = scrollY; if (!inView || !dy) return;
    if (reduce.matches) { pos -= dy * 0.8; place(false); return; }
    push = clamp(push - dy * 2.4, -1900, 1900); wake();
  }, { passive: true, ...sig });
  root.addEventListener('wheel', (e) => {
    const k = e.deltaMode === 1 ? 16 : 1; let d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : (scrollable() ? 0 : e.deltaY); d *= k; if (!d) return;
    if (reduce.matches) { pos -= d * 0.8; place(false); return; }
    push = clamp(push - d * 3.0, -1900, 1900); wake();
  }, { passive: true, ...sig });
  let dragId = null, sx = 0, spos = 0, lx = 0, lt = 0, dv = 0;
  root.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || e.target.closest('.mt-conveyor__pause')) return;
    dragId = e.pointerId; sx = lx = e.clientX; spos = pos; lt = performance.now(); dv = 0; moved = 0;
  }, sig);
  root.addEventListener('pointermove', (e) => {
    if (e.pointerId !== dragId) return;
    const dx = e.clientX - sx; moved = Math.max(moved, Math.abs(dx));
    if (!dragging) { if (moved < 5) return; dragging = true; root.setAttribute('data-drag', ''); try { root.setPointerCapture(e.pointerId); } catch { /* the pointer is gone */ } hold = null; push = 0; }
    const now = performance.now(); const target = spos + dx / S; const dt = Math.max(0.004, (now - lt) / 1000);
    const v = (target - pos) / dt; dv = dv * 0.6 + v * 0.4; pos = target; vel = clamp(dv, -2600, 2600); lt = now; lx = e.clientX;
    if (reduce.matches) vel = 0; place(false); wake();
  }, sig);
  const release = (e) => {
    if (e.pointerId !== dragId) return; dragId = null;
    if (dragging) { dragging = false; root.removeAttribute('data-drag'); push = reduce.matches ? 0 : clamp(vel, -1900, 1900); vel = push * 0.5; wake(); }
  };
  root.addEventListener('pointerup', release, sig); root.addEventListener('pointercancel', release, sig);
  root.addEventListener('click', (e) => { if (moved > 5) { e.preventDefault(); e.stopPropagation(); moved = 0; } }, { capture: true, ...sig });
  root.addEventListener('dragstart', (e) => e.preventDefault(), sig);
  root.addEventListener('keydown', (e) => {
    if (e.target !== root || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return;
    e.preventDefault(); const s = e.key === 'ArrowRight' ? 1 : -1;
    if (reduce.matches) { pos += s * 60; place(false); return; }
    push = clamp(push + s * 520, -1900, 1900); wake();
  }, sig);

  function holdOn(it, byMouse) {
    if (hold === it || dragging) return;
    hold = it; root.dataset.state = 'held'; it.crate.dataset.hold = '';
    if (!reduce.matches) {
      it.rockV = (vel >= 0 ? 1 : -1) * (46 + Math.min(40, Math.abs(vel) * 0.03)); it.tagOn = true; it.tagA = -44; it.tagV = 0;
      it.tag.style.transform = `rotate(${it.tagA}deg)`;
    } else { it.tagOn = true; it.tagA = 5; it.tag.style.transform = 'rotate(5deg)'; }
    wake();
  }
  function holdOff(it) {
    if (hold !== it) return; hold = null; root.dataset.state = 'idle'; delete it.crate.dataset.hold;
    if (reduce.matches) it.tagOn = false; wake();
  }
  root.addEventListener('pointerover', (e) => { if (e.pointerType === 'touch') return; const c = e.target.closest('.mt-conveyor__crate'); if (!c) return; const it = items.find((i) => i.crate === c); if (it) holdOn(it, true); }, sig);
  root.addEventListener('pointerout', (e) => { const c = e.target.closest('.mt-conveyor__crate'); if (!c) return; const to = e.relatedTarget; if (to && c.contains(to)) return; const it = items.find((i) => i.crate === c); if (it) holdOff(it); }, sig);
  root.addEventListener('focusin', (e) => {
    const c = e.target.closest?.('.mt-conveyor__crate'); if (!c) return; const it = items.find((i) => i.crate === c); if (!it) return;
    const sx = it.x; if (sx < 20 || sx + it.sp.W > visW - 20) nudge = pos + (visW / 2 - it.sp.W / 2 - sx);
    holdOn(it, false);
  }, sig);
  root.addEventListener('focusout', (e) => { const c = e.target.closest?.('.mt-conveyor__crate'); if (!c) return; const it = items.find((i) => i.crate === c); if (it) holdOff(it); }, sig);

  el.pause.addEventListener('click', () => {
    paused = !paused; el.pause.setAttribute('aria-pressed', String(paused)); el.pause.setAttribute('aria-label', paused ? 'Run the belt' : 'Pause the belt'); wake();
  }, sig);
  el.pause.addEventListener('pointerdown', (e) => e.stopPropagation(), sig);

  // ---------------------------------------------------------------- size, visibility
  function size() {
    W = root.offsetWidth; H = root.offsetHeight; if (!W || !H) return false;
    const fit = H * 0.95 / WORLD_H, wide = Math.max(0.5, W / 700);
    S = Math.min(fit, Math.max(wide, 0.55)); S = Math.max(S, Math.min(fit, 0.34));
    const room = H - WORLD_H * S; const pad = Math.max(8 * S, room * 0.3);
    root.style.setProperty('--s', S.toFixed(4)); root.style.setProperty('--pad', `${(pad - FLOOR_UNDER * S).toFixed(2)}px`);
    const floor = pad + 66 * S; root.style.setProperty('--floor', `${floor.toFixed(1)}px`);
    if (pad > 30) root.setAttribute('data-floor', ''); else root.removeAttribute('data-floor');
    visW = W / S; return true;
  }
  const ro = new ResizeObserver(() => {
    const was = visW; if (!size()) return;
    if (!items.length || Math.abs(visW - was) > 60 || visW > loop - 2 * (SPR.wood.W + 120)) build(); else place(true);
  });
  ro.observe(root);
  const io = new IntersectionObserver((es) => {
    for (const e of es) { visible = e.isIntersecting; inView = visible; if (visible) { wake(); } else if (raf) { cancelAnimationFrame(raf); raf = 0; last = 0; } }
  }, { rootMargin: '80px' });
  io.observe(root);

  size(); tagName = (el.source?.textContent || 'Dispatch').trim() || 'Dispatch'; build();
  if (reduce.matches) { run = 1; }
  if (!reduce.matches) { vel = 0; }

  return {
    update(next) {
      const was = `${o.links}|${o.order}`; o = { ...o, ...next };
      tagName = (el.source?.textContent || 'Dispatch').trim() || 'Dispatch';
      const wordsNow = words().map((w) => `${w.label}>${w.href}`).join('|');
      if (`${o.links}|${o.order}` !== was || wordsNow !== build.key) { build.key = wordsNow; size(); build(); } else { items.forEach((it) => { it.tag.querySelector('.mt-conveyor__tag-kicker').dataset.k = tagName; fitWord(it.crate, it.kind, it.w.label); }); }
      wake();
    },
    replay() { pos -= 360; vel = 0; push = 0; run = 0; born = performance.now(); place(true); wake(); },
    destroy() {
      ac.abort(); ro.disconnect(); io.disconnect(); if (raf) cancelAnimationFrame(raf); raf = 0;
      el.crates.textContent = ''; el.rollers.textContent = ''; el.ribs.style.transform = '';
      root.removeAttribute('data-drag'); root.removeAttribute('data-floor'); root.dataset.state = 'idle';
      ['--s', '--pad', '--floor', '--wear'].forEach((p) => root.style.removeProperty(p));
      el.pause.setAttribute('aria-pressed', 'false'); el.pause.setAttribute('aria-label', 'Pause the belt');
    },
  };
}
