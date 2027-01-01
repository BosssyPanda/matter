import { calm, drag, parts, say, tell } from 'keys';

const SHAPES = { Original: 0, Square: 1, '4:3': 4 / 3, '16:9': 16 / 9, Round: 1 }, NAMES = Object.keys(SHAPES), KNOWN = ['enamel-pots', 'ammonite', 'bottles', 'citrus', 'dahlia', 'pebbles', 'arcade', 'brass-gears', 'crystals', 'desk-lamp', 'dunes', 'folded-cloth', 'heavy-on-soft', 'leaf-shadow', 'peaks', 'pocket-radio', 'raw-stack', 'staircase', 'tube-chair'];
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v)), num = (v, d) => (Number.isFinite(+v) && v !== '' && v !== null ? +v : d), sign = (v, d = 0) => `${v > 0 ? '+' : v < 0 ? '\u2212' : ''}${Math.abs(v).toFixed(d)}`;
const EDGE = 15, KNOB = 8;
/** mt-change says { turn (0, 90, 180, 270), angle, light, contrast, shape } after every step, and { value: 'save', ... } from Save. `src` (an address) replaces `picture`. The edits are only CSS transforms and filters, they never touch the file; do the real cut on your server from the numbers. The dial: drag round it, or arrows (0.5 degree, Shift 5), 0 or the key Level make it straight, a double press does too. Ctrl or Cmd with Z undoes, with Shift it redoes. */
export function mount(root, options = {}) {
  let o = { picture: 'staircase', src: '', shape: 'Original', turn: '0', angle: 0, light: 0, contrast: 0, compare: false, ...options }, st = { spin: 0, angle: 0, light: 0, contrast: 0, shape: 'Original' }, base = { ...st }, hist = [], at = 0, tag = '', tagAt = 0, ar = 1.5, fw = 1, fh = 1, held = false, tmr = 0, raf = 0; const c = 'mt-picture-editor__', $ = (s) => root.querySelector(`.${c}${s}`), frame = $('frame'), img = $('img'), tagEl = $('tag'), dial = $('dial'), off = new AbortController(), on = { signal: off.signal }, undo = $('undo'), redo = $('redo'), save = $('save'), shapes = $('shapes'), sl = { light: root.querySelector(`.${c}track[data-for="light"]`), contrast: root.querySelector(`.${c}track[data-for="contrast"]`) };
  const grip = (k) => sl[k].querySelector(`.${c}grip`);
  const snap = () => ({ ...st }), turn4 = () => (((st.spin % 4) + 4) % 4), edited = () => JSON.stringify(st) !== JSON.stringify(base);
  const frameAr = () => (st.shape === 'Original' ? (turn4() % 2 ? 1 / ar : ar) : SHAPES[st.shape]);
  function draw() {
    const a = held ? 1 : frameAr(), flat = held, k = Math.cos(st.angle * Math.PI / 180) + Math.max(fh / fw, fw / fh) * Math.abs(Math.sin(st.angle * Math.PI / 180)), odd = turn4() % 2 && !flat;
    root.style.setProperty('--ar', held ? frameAr().toFixed(4) : a.toFixed(4)); root.dataset.round = st.shape === 'Round' ? 'yes' : ''; root.dataset.before = held ? 'yes' : '';
    img.style.width = `${(odd ? fh : fw).toFixed(1)}px`; img.style.height = `${(odd ? fw : fh).toFixed(1)}px`;
    img.style.transform = flat ? 'translate(-50%, -50%)' : `translate(-50%, -50%) rotate(${(st.spin * 90 + st.angle).toFixed(2)}deg) scale(${k.toFixed(4)})`; img.style.filter = flat ? 'none' : `brightness(${(1 + st.light / 100).toFixed(3)}) contrast(${(1 + st.contrast / 100).toFixed(3)})`;
    tagEl.hidden = !held; $('before').setAttribute('aria-pressed', String(held)); undo.disabled = at <= 0; redo.disabled = at >= hist.length - 1; save.disabled = !edited(); $('level').disabled = st.angle === 0;
    dial.style.setProperty('--turn', `${(st.angle * KNOB).toFixed(2)}deg`); dial.setAttribute('aria-valuemin', -EDGE); dial.setAttribute('aria-valuemax', EDGE); dial.setAttribute('aria-valuenow', st.angle); dial.setAttribute('aria-valuetext', `${sign(st.angle, 1)} degrees`); $('deg').textContent = `${sign(st.angle, 1)}\u00B0`;
    for (const key of ['light', 'contrast']) { const v = st[key], g = grip(key), t = sl[key]; t.style.setProperty('--at', (v + 50) / 100); g.setAttribute('aria-valuemin', -50); g.setAttribute('aria-valuemax', 50); g.setAttribute('aria-valuenow', v); g.setAttribute('aria-valuetext', sign(v)); root.querySelector(`.${c}val[data-for="${key}"]`).textContent = sign(v); }
    for (const b of shapes.children) { const on2 = b.dataset.name === st.shape; b.setAttribute('aria-checked', String(on2)); b.tabIndex = on2 ? 0 : -1; }
  }
  function sizes() { const b = frame.getBoundingClientRect(); fw = frame.clientWidth || b.width || 1; fh = frame.clientHeight || b.height || 1; }
  function say2(t) { say(root, t); }
  function note(t) { clearTimeout(tmr); $('note').textContent = t; if (t) tmr = setTimeout(() => { $('note').textContent = ''; }, 2400); }
  function send(why) { const d = { turn: turn4() * 90, angle: st.angle, light: st.light, contrast: st.contrast, shape: st.shape }; if (why === 'save') root.dispatchEvent(new CustomEvent('mt-change', { bubbles: true, detail: { value: 'save', ...d } })); else tell(root, d, { turn: String(d.turn), angle: d.angle, light: d.light, contrast: d.contrast, shape: d.shape }); }
  function commit(name) { const now = performance.now(); if (name && name === tag && now - tagAt < 700 && at === hist.length - 1 && at > 0) hist[at] = snap(); else { hist = hist.slice(0, at + 1); hist.push(snap()); at = hist.length - 1; } tag = name; tagAt = now; draw(); send(); }
  function go(to, word) { if (to < 0 || to >= hist.length) return; at = to; st = { ...hist[at] }; tag = ''; sizes(); draw(); send(); say2(`${word}. ${edited() ? 'Picture edited' : 'Back to the original'}`); }
  const setAngle = (v, live) => { st.angle = Math.round(clamp(v, -EDGE, EDGE) * 2) / 2; if (!live) commit('angle'); else draw(); };
  const setSlide = (k, v, live) => { st[k] = Math.round(clamp(v, -50, 50)); if (!live) commit(k); else draw(); };
  // dial: drag round it
  let a0 = 0, v0 = 0, moved = false; const at2 = (e) => { const r = dial.getBoundingClientRect(); return Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2)) * 180 / Math.PI; };
  drag(dial, { start(e) { a0 = at2(e); v0 = st.angle; moved = false; root.dataset.live = 'yes'; dial.focus({ preventScroll: true }); }, move(dx, dy, e) { let d = at2(e) - a0; d = ((d + 540) % 360) - 180; const v = v0 + d / KNOB; if (Math.abs(d) > .5) moved = true; st.angle = clamp(Math.round(v * 2) / 2, -EDGE, EDGE); draw(); }, end() { delete root.dataset.live; if (st.angle !== v0) commit('angle'); }, signal: off.signal });
  dial.addEventListener('dblclick', () => { if (st.angle !== 0) setAngle(0); }, on);
  dial.addEventListener('keydown', (e) => { const big = e.shiftKey ? 5 : .5, by = { ArrowRight: big, ArrowUp: big, ArrowLeft: -big, ArrowDown: -big, PageUp: 5, PageDown: -5 }[e.key]; let v = st.angle; if (by) v += by; else if (e.key === 'Home') v = -EDGE; else if (e.key === 'End') v = EDGE; else if (e.key === '0') v = 0; else return; e.preventDefault(); setAngle(v); }, on);
  $('level').addEventListener('click', () => { setAngle(0); dial.focus(); }, on);
  // light and contrast
  for (const k of ['light', 'contrast']) {
    const t = sl[k], g = grip(k), val = (e) => { const b = t.getBoundingClientRect(), half = g.offsetWidth * (b.width / t.offsetWidth) / 2; return -50 + clamp((e.clientX - b.left - half) / (b.width - 2 * half), 0, 1) * 100; }; let v1 = 0;
    drag(t, { start(e) { v1 = st[k]; g.dataset.held = 'yes'; g.focus({ preventScroll: true }); setSlide(k, val(e), true); }, move(dx, dy, e) { setSlide(k, val(e), true); }, end() { delete g.dataset.held; if (st[k] !== v1) commit(k); }, signal: off.signal });
    g.addEventListener('keydown', (e) => { const big = e.shiftKey ? 10 : 2, by = { ArrowRight: big, ArrowUp: big, ArrowLeft: -big, ArrowDown: -big, PageUp: 10, PageDown: -10 }[e.key]; let v = st[k]; if (by) v += by; else if (e.key === 'Home') v = -50; else if (e.key === 'End') v = 50; else if (e.key === '0') v = 0; else return; e.preventDefault(); setSlide(k, v); }, on);
    g.addEventListener('dblclick', () => setSlide(k, 0), on);
  }
  // turn, shape
  for (const b of root.querySelectorAll(`.${c}turn`)) b.addEventListener('click', () => { st.spin += +b.dataset.dir; sizes(); commit('turn'); say2(`Turned ${b.dataset.dir > 0 ? 'right' : 'left'}, ${turn4() * 90} degrees`); }, on);
  function shapeKeys() { shapes.replaceChildren(...NAMES.map((n) => parts('button', { class: `${c}shape`, type: 'button', role: 'radio', 'data-name': n, 'aria-checked': 'false' }, n))); }
  shapes.addEventListener('click', (e) => { const b = e.target.closest(`.${c}shape`); if (!b || b.dataset.name === st.shape) return; pick(b.dataset.name); b.focus(); }, on);
  shapes.addEventListener('keydown', (e) => { const i = NAMES.indexOf(st.shape), to = { ArrowRight: i + 1, ArrowDown: i + 1, ArrowLeft: i - 1, ArrowUp: i - 1, Home: 0, End: NAMES.length - 1 }[e.key]; if (to === undefined) return; e.preventDefault(); const j = (to + NAMES.length) % NAMES.length; pick(NAMES[j]); shapes.children[j].focus(); }, on);
  function pick(n) { st.shape = n; draw(); sizes(); draw(); commit('shape'); say2(`Crop shape ${n}`); }
  // before: held, or held by Space and Enter
  const hold = (v) => { if (held === v) return; held = v; root.dataset.live = v ? 'yes' : ''; sizes(); draw(); cancelAnimationFrame(raf); if (!v) raf = requestAnimationFrame(() => { delete root.dataset.live; }); };
  const b = $('before'); b.addEventListener('pointerdown', (e) => { if (e.button) return; b.setPointerCapture?.(e.pointerId); hold(true); }, on); for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(ev, () => hold(false), on);
  b.addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (!e.repeat) hold(true); } }, on); b.addEventListener('keyup', (e) => { if (e.key === ' ' || e.key === 'Enter') hold(false); }, on); b.addEventListener('blur', () => hold(false), on);
  undo.addEventListener('click', () => go(at - 1, 'Undone'), on); redo.addEventListener('click', () => go(at + 1, 'Redone'), on);
  root.addEventListener('keydown', (e) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); go(e.shiftKey ? at + 1 : at - 1, e.shiftKey ? 'Redone' : 'Undone'); } }, on);
  save.addEventListener('click', () => { send('save'); note('Saved.'); say2('Saved'); }, on);
  img.addEventListener('load', () => { if (img.naturalWidth) { ar = img.naturalWidth / img.naturalHeight; sizes(); draw(); sizes(); draw(); } }, on);
  const eye = new ResizeObserver(() => { sizes(); draw(); }); eye.observe(frame);
  function load() { const name = KNOWN.includes(o.picture) ? o.picture : 'enamel-pots', src = o.src || `/assets/pictures/${name}-800.webp`; if (img.getAttribute('src') !== src) img.src = src; }
  function start() {
    st = { spin: Math.round(num(o.turn, 0) / 90), angle: Math.round(clamp(num(o.angle, 0), -EDGE, EDGE) * 2) / 2, light: Math.round(clamp(num(o.light, 0), -50, 50)), contrast: Math.round(clamp(num(o.contrast, 0), -50, 50)), shape: NAMES.includes(o.shape) ? o.shape : 'Original' };
    base = { spin: 0, angle: 0, light: 0, contrast: 0, shape: 'Original' }; hist = [snap()]; at = 0; tag = ''; held = !!o.compare; load(); sizes(); draw(); sizes(); draw();
  }
  const ticks = $('ticks'); ticks.replaceChildren(...Array.from({ length: 13 }, (_, i) => parts('i', { style: `--a: ${(i - 6) * 20}deg`, 'data-big': i % 3 === 0 ? 'yes' : '' })));
  shapeKeys(); start();
  return { update(next) { o = { ...o, ...next }; start(); }, destroy() { off.abort(); eye.disconnect(); clearTimeout(tmr); cancelAnimationFrame(raf); shapes.replaceChildren(); ticks.replaceChildren(); } };
}
