import { calm, drag, parts, say, unit } from 'keys';

const MAX = 56, SPEEDS = ['1x', '1.5x', '2x'], PLAY = '{{icon:play}}', PAUSE = '{{icon:pause}}';
const clock = (s) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, '0')}`;
const fold = (a, n) => Array.from({ length: n }, (_, i) => { const x = Math.floor(i * a.length / n), y = Math.max(x + 1, Math.floor((i + 1) * a.length / n)); return a.length ? Math.max(...a.slice(x, y)) : 0; });
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
/** The level of a voice that is not there: syllables inside phrases, with a little chance. Only for the stand-in recording. */
const voice = (t) => Math.min(1, (.07 + Math.abs(Math.sin(t * 5.3)) ** .7 * Math.max(0, Math.sin(t * .9 + 1) + .35) * .9) * (.55 + .45 * rnd()));
/** A soft humming in place of a voice, shaped by the same levels as the wave, so that a stand-in recording can be heard. Returns a function that stops it. */
function hum(ctx, levels, secs, at, rate) {
  const t0 = ctx.currentTime + .03, out = ctx.createGain(), osc = ctx.createOscillator(), a = ctx.createBiquadFilter(), b = ctx.createBiquadFilter(), step = secs / levels.length; out.gain.value = 0; osc.type = 'sawtooth'; a.type = b.type = 'bandpass'; a.Q.value = 5; b.Q.value = 7; osc.connect(a); osc.connect(b); a.connect(out); b.connect(out); out.connect(ctx.destination);
  for (let i = Math.floor(at / step); i < levels.length; i += 1) { const t = Math.max(t0, t0 + (i * step - at) / rate); out.gain.linearRampToValueAtTime(levels[i] ** 1.3 * .5, t); osc.frequency.linearRampToValueAtTime(108 + 34 * Math.sin(i * .9) + 30 * levels[i], t); a.frequency.linearRampToValueAtTime(480 + 90 * ((i * 7) % 5), t); b.frequency.linearRampToValueAtTime(1250 + 150 * ((i * 3) % 7), t); }
  osc.start(t0); osc.stop(t0 + (secs - at) / rate + .3);
  return () => { try { out.gain.cancelScheduledValues(0); out.gain.setTargetAtTime(0, ctx.currentTime, .015); osc.stop(ctx.currentTime + .1); } catch { /* already over */ } };
}
/** mt-change says 'record', 'recorded' (with e.detail.seconds, and e.detail.blob when a real microphone was used), 'play', 'pause', 'end', 'speed', 'delete' or 'send'. The microphone is asked for only when the key is pressed and `mic` is true; when it is not allowed, or `mic` is false, a stand-in recording is made that says so. Without a `sound` address a recording plays as a soft humming shaped by its wave. `limit` is the longest recording in seconds. */
export function mount(root, options = {}) {
  let o = { title: '', take: true, wave: '', seconds: 24, place: 0, speed: '1x', send: true, mic: false, limit: 60, sound: '', ...options }, tk = null, rec = null, pos = 0, at0 = 0, t0 = 0, rate = 1, playing = false, raf = 0, tmr = 0, stop = null, ctx = null, n = MAX, cells = []; const c = 'mt-voice-message__', $ = (s) => root.querySelector(`.${c}${s}`), bars = $('run'), wave = $('wave'), audio = $('sound'), off = new AbortController(), on = { signal: off.signal }, speed = () => parseFloat(o.speed) || 1;
  const make = (k) => { n = k; cells = Array.from({ length: k }, () => parts('i')); bars.replaceChildren(...cells); }; make(MAX);
  const hear = (value, more = {}, set) => { root.dispatchEvent(new CustomEvent('mt-change', { bubbles: true, detail: { value, ...more } })); if (set) root.dispatchEvent(new CustomEvent('matter:value', { bubbles: true, detail: { values: set, own: true } })); };
  const view = () => (rec ? [...Array(Math.max(0, n - rec.live.length)).fill(0), ...rec.live.slice(-n)] : tk ? fold(tk.levels, n) : []), paint = (levels = view()) => cells.forEach((el, i) => el.style.setProperty('--h', (levels[i] ?? 0).toFixed(3))), dur = () => (rec ? Math.min(o.limit, (performance.now() - rec.t0) / 1000) : tk?.secs ?? 0), note = (t, is) => { $('note').textContent = t; $('note').dataset.is = is || ''; };
  function show() {
    const d = tk?.secs ?? 0, f = d ? Math.min(1, pos / d) : 0, k = Math.round(f * n); $('now').textContent = clock(rec ? dur() : pos); $('of').textContent = ` / ${clock(rec || !tk ? o.limit : d)}`; root.style.setProperty('--at', f.toFixed(4)); cells.forEach((el, i) => el.toggleAttribute('data-on', !rec && i < k));
    wave.setAttribute('aria-valuemax', String(Math.round(d))); wave.setAttribute('aria-valuenow', String(Math.round(pos))); wave.setAttribute('aria-valuetext', `${clock(pos)} of ${clock(d)}`); $('play').innerHTML = playing ? PAUSE : PLAY; $('play').setAttribute('aria-label', playing ? 'Pause' : 'Play'); $('speed').textContent = o.speed; $('speed').setAttribute('aria-label', `Speed ${o.speed}, change`);
  }
  const later = (f) => { clearTimeout(tmr); cancelAnimationFrame(raf); if (calm()) tmr = setTimeout(f, 250); else raf = requestAnimationFrame(f); }, unlater = () => { clearTimeout(tmr); cancelAnimationFrame(raf); };
  const now = () => (tk.url ? audio.currentTime : at0 + (performance.now() - t0) / 1000 * rate);
  function tick() { if (!playing) return; pos = Math.min(tk.secs, now()); show(); if (pos >= tk.secs - .02 || (tk.url && audio.ended)) { finish(); return; } later(tick); }
  function go(quiet) {
    if (!tk) return; if (pos >= tk.secs - .05) pos = 0; rate = speed(); playing = true; at0 = pos; t0 = performance.now();
    if (tk.url) { audio.src = tk.url; audio.currentTime = pos; audio.playbackRate = rate; audio.play().catch(() => halt(true)); } else { try { ctx ??= new AudioContext(); ctx.resume?.(); stop = hum(ctx, tk.levels, tk.secs, pos, rate); } catch { stop = null; } }
    tick(); show(); if (!quiet) { say(root, 'Playing'); hear('play', { seconds: tk.secs }); }
  }
  function halt(quiet) { if (!playing) return; playing = false; stop?.(); stop = null; tk?.url && audio.pause(); pos = tk ? Math.min(tk.secs, now()) : 0; unlater(); show(); if (!quiet) hear('pause', { seconds: pos }); }
  function finish() { playing = false; stop = null; pos = tk.secs; show(); say(root, 'End of the message'); hear('end'); }
  const toggle = () => (playing ? halt() : go()), seek = (s) => { const was = playing; if (was) halt(true); pos = Math.max(0, Math.min(tk?.secs ?? 0, s)); show(); if (was) go(true); };
  /* a message to look at and play */
  function keep(t) { if (tk?.url && tk.url !== t?.url) URL.revokeObjectURL(tk.url); halt(true); tk = t; pos = 0; paint(); state(); show(); }
  function state() { const s = rec ? 'recording' : tk ? 'ready' : 'empty'; root.dataset.state = s; root.dataset.send = String(!!o.send); $('rec').setAttribute('aria-pressed', String(!!rec)); $('rec').setAttribute('aria-label', rec ? 'Stop recording' : 'Record a voice message'); $('hint').lastElementChild.textContent = `Up to ${clock(o.limit)}. Press once to start, again to stop.`; $('del').setAttribute('aria-label', rec ? 'Cancel this recording' : 'Delete this recording'); }
  const sample = () => { const a = String(o.wave ?? '').replace(/\D/g, '').split('').map((d) => d / 9); return { levels: a.length ? a : Array.from({ length: 60 }, (_, i) => voice(i * .4)), secs: Math.max(1, Number(o.seconds) || 24) }; };
  const place = () => { if (tk && !playing) pos = Math.max(0, Math.min(tk.secs, (Number(o.place) || 0) / 100 * tk.secs)); };
  function draw() { if (o.take && !tk && !rec) { keep(sample()); place(); } else if (!o.take && tk && !tk.own) keep(null); state(); show(); }
  /* recording */
  async function start() {
    if (rec || tk) return; rec = { t0: performance.now(), live: [], last: 0, mic: null }; state(); show(); paint(); note(''); say(root, 'Recording'); hear('record');
    if (o.mic && navigator.mediaDevices?.getUserMedia) { const mine = rec; let m = false; try { const stream = await navigator.mediaDevices.getUserMedia({ audio: true }), ac = new AudioContext(), an = ac.createAnalyser(), mr = new MediaRecorder(stream), chunks = []; an.fftSize = 512; ac.createMediaStreamSource(stream).connect(an); mr.ondataavailable = (e) => chunks.push(e.data); mr.start(); m = { an, mr, chunks, stream, ac, buf: new Uint8Array(512) }; } catch { m = false; } if (rec === mine && m) rec.mic = m; else if (m) { m.stream.getTracks().forEach((x) => x.stop()); m.ac.close(); } if (!m && rec === mine) note('No microphone is allowed. This is a stand-in recording.'); } else if (o.mic) note('There is no microphone here. This is a stand-in recording.');
    loop();
  }
  function loop() { cancelAnimationFrame(rec?.raf); if (!rec) return; const r = rec, t = dur(); if (t - r.last >= .07) { r.last = t; let v; if (r.mic) { r.mic.an.getByteTimeDomainData(r.mic.buf); v = Math.min(1, Math.sqrt(r.mic.buf.reduce((s, x) => s + ((x - 128) / 128) ** 2, 0) / 512) * 3.4); } else v = voice(t); r.live.push(v); paint(); } show(); if (t >= o.limit) { end(false); return; } r.raf = requestAnimationFrame(loop); }
  async function end(cancel) {
    const r = rec; if (!r) return; rec = null; cancelAnimationFrame(r.raf); const secs = Math.min(o.limit, (performance.now() - r.t0) / 1000); let blob = null;
    if (r.mic) { const m = r.mic; if (!cancel) blob = await new Promise((done) => { m.mr.onstop = () => done(new Blob(m.chunks, { type: m.mr.mimeType })); m.mr.state === 'inactive' ? done(null) : m.mr.stop(); }); else m.mr.state !== 'inactive' && m.mr.stop(); m.stream.getTracks().forEach((x) => x.stop()); m.ac.close(); }
    if (cancel || secs < .7) { state(); paint(); show(); note(cancel ? '' : 'That was too short. Hold the key a little longer.', cancel ? '' : 'wrong'); say(root, cancel ? 'Recording cancelled' : 'Too short'); $('rec').focus({ preventScroll: true }); return; }
    const levels = r.live.length ? r.live : [.2]; keep({ levels, secs, own: true, url: blob ? URL.createObjectURL(blob) : '' }); if (r.mic) note(''); say(root, `Recorded, ${clock(secs)}`); hear('recorded', { seconds: secs, ...(blob ? { blob } : {}) }); $('play').focus({ preventScroll: true });
  }
  const rk = $('rec'); let down = 0;
  rk.addEventListener('pointerdown', (e) => { if (e.button !== 0) return; e.preventDefault(); rk.focus({ preventScroll: true }); if (rec) { end(false); down = 0; return; } down = performance.now(); start(); try { rk.setPointerCapture(e.pointerId); } catch { /* gone */ } }, on);
  for (const t of ['pointerup', 'pointercancel']) rk.addEventListener(t, () => { if (rec && down) { if (performance.now() - down > 450) end(false); else note('Press the key again to stop.'); } down = 0; }, on);
  rk.addEventListener('keydown', (e) => { if (e.key !== ' ' && e.key !== 'Enter') return; e.preventDefault(); if (e.repeat) return; if (rec) end(false); else { down = performance.now(); start(); } }, on);
  rk.addEventListener('keyup', (e) => { if ((e.key === ' ' || e.key === 'Enter') && rec && down && performance.now() - down > 450) end(false); down = 0; }, on); rk.addEventListener('click', (e) => e.preventDefault(), on);
  /* playing, jumping */
  $('play').addEventListener('click', toggle, on);
  $('speed').addEventListener('click', () => { o.speed = SPEEDS[(SPEEDS.indexOf(o.speed) + 1) % SPEEDS.length]; const was = playing; if (was) halt(true); show(); if (was) go(true); say(root, `Speed ${o.speed}`); hear('speed', { speed: o.speed }, { speed: o.speed }); }, on);
  $('del').addEventListener('click', () => { if (rec) { end(true); return; } keep(null); o.take = false; note(''); say(root, 'Recording deleted'); hear('delete'); $('rec').focus({ preventScroll: true }); root.dispatchEvent(new CustomEvent('matter:value', { bubbles: true, detail: { values: { take: false }, own: true } })); }, on);
  $('send').addEventListener('click', () => { if (!tk) return; halt(true); say(root, 'Message sent'); hear('send', { seconds: tk.secs, ...(tk.blob ? { blob: tk.blob } : {}) }); }, on);
  const at = (e) => { const r = bars.getBoundingClientRect(); return Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * (tk?.secs ?? 0); }; let was = false;
  drag(wave, { start(e) { if (!tk) return false; was = playing; if (was) halt(true); pos = at(e); show(); wave.focus({ preventScroll: true }); }, move(dx, dy, e) { pos = at(e); show(); }, end() { if (was) go(true); was = false; }, signal: off.signal });
  wave.addEventListener('keydown', (e) => { if (!tk) return; const big = Math.max(1, tk.secs / 10), by = { ArrowRight: 2, ArrowUp: 2, ArrowLeft: -2, ArrowDown: -2, PageUp: big, PageDown: -big }[e.key]; if (by) { e.preventDefault(); seek(pos + by); } else if (e.key === 'Home') { e.preventDefault(); seek(0); } else if (e.key === 'End') { e.preventDefault(); seek(tk.secs); } else if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); toggle(); } }, on);
  root.addEventListener('keydown', (e) => { if (e.key === 'Escape' && rec) { e.stopPropagation(); end(true); } }, on);
  const eye = new ResizeObserver(() => { const k = Math.max(14, Math.min(MAX, Math.floor(bars.clientWidth / (5.4 * unit(root))))); if (k !== n && bars.clientWidth) { make(k); paint(); show(); } }); eye.observe(bars);
  draw();
  return { update(next) { const was = o; o = { ...o, ...next }; if (tk && !tk.own && ('wave' in next || 'seconds' in next)) { const s = sample(); halt(true); tk.levels = s.levels; tk.secs = s.secs; paint(); } if ('speed' in next && playing) { halt(true); go(true); } if ('place' in next && !rec) place(); if (was.take && !o.take && tk?.own) keep(null); draw(); }, destroy() { off.abort(); eye.disconnect(); halt(true); end(true); unlater(); if (tk?.url) URL.revokeObjectURL(tk.url); tk = null; bars.replaceChildren(); ctx?.close?.(); $('play').innerHTML = PLAY; } };
}
