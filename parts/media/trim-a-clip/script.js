import { calm, drag, parts, say, tell, unit } from 'keys';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v)), PLAY = '{{icon:play}}', PAUSE = '{{icon:pause}}';
const fmt = (s) => { const t = Math.round(Math.max(0, s) * 10) / 10, m = Math.floor(t / 60); return `${m}:${(t - m * 60).toFixed(1).padStart(4, '0')}`; };
const KNOWN = 'ammonite arcade bottles brass-gears citrus crystals dahlia desk-lamp dunes enamel-pots folded-cloth heavy-on-soft leaf-shadow peaks pebbles pocket-radio raw-stack staircase tube-chair'.split(' ');
const list = (t) => String(t ?? '').split(',').map((s) => s.trim()).filter((n) => /[/.]/.test(n) || KNOWN.includes(n)).slice(0, 60).map((n) => (/[/.]/.test(n) ? n : `/assets/pictures/${n}-800.webp`));
const level = (i) => .14 + .86 * Math.abs(Math.sin(i * .37) * Math.cos(i * .11 + .8)) ** .8 * (.6 + .4 * Math.abs(Math.sin(i * 2.3)));
/** mt-change says { start, end, length } in seconds whenever the cut changes; 'play' and 'pause'; 'trim' (with e.detail.start, e.detail.end) when the key Trim is pressed. Do the real cutting on your server: this part only says where. `loop` plays the cut again and again, `min` is the shortest cut in seconds, `at` (0 to 1) is where in the cut the play line rests at first. The pictures stand for the film: each one is the same share of the length. */
export function mount(root, options = {}) {
  let o = { frames: '', strip: 'Pictures', length: 32, start: 14, end: 68, monitor: true, loop: true, min: .5, at: .4, ...options }, dur = 32, a = 0, b = 0, t = 0, playing = false, raf = 0, tmr = 0, last = 0, shots = [], idx = -1, width = 0, pending = 0; const c = 'mt-trim-a-clip__', $ = (s) => root.querySelector(`.${c}${s}`), track = $('track'), strip = $('strip'), shot = $('shot'), ga = root.querySelector('[data-start]'), gb = root.querySelector('[data-end]'), line = $('line'), off = new AbortController(), on = { signal: off.signal }, seen = new Map();
  const min = () => Math.min(Math.max(.1, +o.min || .5), dur / 2), pct = (s) => Math.round(s / dur * 100), at = (p) => clamp((p.clientX - track.getBoundingClientRect().left) / (track.clientWidth || 1), 0, 1) * dur;
  const fix = () => { a = clamp(a, 0, dur - min()); b = clamp(b, a + min(), dur); t = clamp(t, a, b); };
  function setup() { dur = clamp(Number(o.length) || 32, 1, 3600); a = dur * clamp(Number(o.start) || 0, 0, 100) / 100; b = dur * clamp(Number(o.end) ?? 100, 0, 100) / 100; fix(); t = a + (b - a) * clamp(o.at, 0, 1); }
  const shotOf = (s) => shots[Math.min(shots.length - 1, Math.floor(s / dur * shots.length))];
  function preload() { shots = list(o.frames); for (const u of shots) if (!seen.has(u)) { const i = new Image(); i.src = u; seen.set(u, i); } idx = -1; }
  function layout() {
    const w = track.clientWidth, wave = o.strip === 'Wave', n = wave ? Math.max(12, Math.floor(w / (6 * unit(root)))) : Math.max(3, Math.ceil(w / (96 * unit(root)))); root.dataset.strip = wave ? 'Wave' : 'Pictures'; root.dataset.monitor = o.monitor && !wave && shots.length ? 'on' : 'off'; width = w;
    $('frames').replaceChildren(...Array.from({ length: n }, (_, i) => (wave ? parts('i', { style: `--h: ${level(i / n * 60).toFixed(3)}` }) : parts('span', {}, shots.length ? parts('img', { src: shotOf((i + .5) / n * dur), alt: '', draggable: 'false' }) : null))));
  }
  function show() {
    const f = (x) => (x / dur).toFixed(5), step = (el, min2, max, now, label) => { el.setAttribute('aria-valuemin', min2.toFixed(1)); el.setAttribute('aria-valuemax', max.toFixed(1)); el.setAttribute('aria-valuenow', now.toFixed(1)); el.setAttribute('aria-valuetext', `${label}${fmt(now)} of ${fmt(dur)}`); };
    root.style.setProperty('--a', f(a)); root.style.setProperty('--b', f(b)); root.style.setProperty('--t', f(t)); $('from').textContent = fmt(a); $('long').textContent = fmt(b - a); $('to').textContent = fmt(b); $('whole').textContent = `Whole clip ${fmt(dur)}`; $('code').textContent = fmt(t);
    step(ga, 0, b - min(), a, ''); step(gb, a + min(), dur, b, ''); step(line, a, b, t, ''); $('play').innerHTML = playing ? PAUSE : PLAY; $('play').setAttribute('aria-label', playing ? 'Pause' : 'Play the cut'); $('reset').disabled = a < .05 && b > dur - .05;
    const u = shots.length ? shotOf(t) : ''; if (u && u !== shot.getAttribute('src')) shot.src = u;
  }
  function changed() { cancelAnimationFrame(pending); pending = requestAnimationFrame(() => tell(root, { start: Math.round(a * 10) / 10, end: Math.round(b * 10) / 10, length: Math.round((b - a) * 10) / 10 }, { start: pct(a), end: pct(b) })); }
  const later = (f) => { clearTimeout(tmr); cancelAnimationFrame(raf); if (calm()) tmr = setTimeout(f, 250); else raf = requestAnimationFrame(f); }, unlater = () => { clearTimeout(tmr); cancelAnimationFrame(raf); };
  function tick(now) { if (!playing) return; t += (now - last) / 1000; last = now; if (t >= b) { if (o.loop) t = a + ((t - b) % (b - a)); else { t = b; halt(); return; } } show(); later((n) => tick(calm() ? performance.now() : n)); }
  function go() { if (t >= b - .02 || t < a) t = a; playing = true; last = performance.now(); show(); later((n) => tick(calm() ? performance.now() : n)); say(root, 'Playing the cut'); root.dispatchEvent(new CustomEvent('mt-change', { bubbles: true, detail: { value: 'play' } })); }
  function halt(quiet) { if (!playing) return; playing = false; unlater(); show(); if (!quiet) root.dispatchEvent(new CustomEvent('mt-change', { bubbles: true, detail: { value: 'pause' } })); }
  const grab = (el, end) => { let base = 0; drag(el, { start() { halt(true); base = end ? b : a; el.focus({ preventScroll: true }); root.dataset.pull = end ? 'end' : 'start'; }, move(dx) { const v = base + dx / (track.clientWidth || 1) * dur; if (end) b = clamp(v, a + min(), dur); else a = clamp(v, 0, b - min()); t = end ? b : a; show(); changed(); }, end() { delete root.dataset.pull; }, signal: off.signal }); };
  grab(ga, false); grab(gb, true);
  drag(strip, { start(e) { if (e.target.closest(`.${c}grip`)) return false; halt(true); t = clamp(at(e), a, b); line.focus({ preventScroll: true }); show(); }, move(dx, dy, e) { t = clamp(at(e), a, b); show(); }, signal: off.signal });
  const keys = (el, kind) => el.addEventListener('keydown', (e) => {
    const big = e.shiftKey ? 1 : .1, by = { ArrowRight: big, ArrowUp: big, ArrowLeft: -big, ArrowDown: -big, PageUp: 1, PageDown: -1 }[e.key]; let v = kind === 'a' ? a : kind === 'b' ? b : t; if (e.key === ' ' && kind === 't') { e.preventDefault(); playing ? halt() : go(); return; }
    if (by) v += by; else if (e.key === 'Home') v = kind === 'b' ? a + min() : kind === 'a' ? 0 : a; else if (e.key === 'End') v = kind === 'a' ? b - min() : kind === 'b' ? dur : b; else return; e.preventDefault(); halt(true);
    if (kind === 'a') { a = clamp(v, 0, b - min()); t = a; } else if (kind === 'b') { b = clamp(v, a + min(), dur); t = b; } else t = clamp(v, a, b); show(); if (kind !== 't') changed();
  }, on); keys(ga, 'a'); keys(gb, 'b'); keys(line, 't');
  $('play').addEventListener('click', () => (playing ? halt() : go()), on);
  $('reset').addEventListener('click', () => { halt(true); a = 0; b = dur; t = Math.min(Math.max(t, a), b); show(); changed(); say(root, `Whole clip, ${fmt(dur)}`); }, on);
  $('trim').addEventListener('click', () => { halt(true); say(root, `Trimmed to ${fmt(b - a)}, from ${fmt(a)} to ${fmt(b)}`); root.dispatchEvent(new CustomEvent('mt-change', { bubbles: true, detail: { value: 'trim', start: Math.round(a * 10) / 10, end: Math.round(b * 10) / 10, length: Math.round((b - a) * 10) / 10 } })); }, on);
  const eye = new ResizeObserver(() => { if (Math.abs(track.clientWidth - width) > 2) layout(); }); eye.observe(track);
  setup(); preload(); layout(); show();
  return {
    update(next) {
      const was = o; o = { ...o, ...next }; let wide = false;
      if ('length' in next && next.length !== was.length) { halt(true); setup(); wide = true; } else if (('start' in next || 'end' in next) && (pct(a) !== Math.round(o.start) || pct(b) !== Math.round(o.end))) { halt(true); a = dur * o.start / 100; b = dur * o.end / 100; fix(); t = a + (b - a) * clamp(o.at, 0, 1); }
      if ('frames' in next) { preload(); wide = true; } if ('strip' in next || 'monitor' in next) wide = true; if (wide) layout(); show();
    },
    destroy() { off.abort(); eye.disconnect(); unlater(); cancelAnimationFrame(pending); playing = false; $('frames').replaceChildren(); $('play').innerHTML = PLAY; },
  };
}
