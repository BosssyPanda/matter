import { calm, parts, say, tell } from 'keys';

const TONES = ['#6fb488', '#e0694e', '#5ea7ab', '#d29a72', '#b9c27a', '#e3e0d8'], KNOWN = 'ammonite arcade bottles brass-gears citrus crystals dahlia desk-lamp dunes enamel-pots folded-cloth heavy-on-soft leaf-shadow peaks pebbles pocket-radio raw-stack staircase tube-chair'.split(' ');
const hash = (n) => [...n].reduce((h, s) => (h * 15 + s.codePointAt(0)) % 9973, 28), tone = (n) => TONES[hash(n) % TONES.length], clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const src = (n) => (/[/.]/.test(n) ? n : KNOWN.includes(n) ? `/assets/pictures/${n}-800.webp` : '');
const read = (t) => String(t ?? '').split(';').map((s) => s.trim()).filter(Boolean).slice(0, 12).map((s) => { const i = s.indexOf(':'); if (i < 1) return null; const name = s.slice(0, i).trim().slice(0, 30), pics = s.slice(i + 1).split('|').map((x) => { const [a, ...b] = x.split('='); return { src: src(a.trim()), line: b.join('=').trim() }; }).filter((p) => p.src).slice(0, 8); return pics.length ? { name, pics } : null; }).filter(Boolean);
/** mt-change says { story: name, picture: number } when a story opens, and { story: '' } when the viewer closes. `seconds` is the time of one picture (default 5). Without motion (the setting of the person) nothing moves on by itself: the bars only show the place, and Next goes on. `seen` is how many stories from the left count as seen, `paused` (an option, not a dial) opens the viewer held still, `onSeen(name)` is called when a story is opened the first time. */
export function mount(root, options = {}) {
  let o = { title: '', stories: '', seen: 0, size: 88, open: false, paused: false, seconds: 5, onSeen: null, ...options }, list = [], seen = new Set(), si = 0, pi = 0, elapsed = 0, hold = 0, manual = false, ready = false, last = 0, raf = 0, opener = null, down = null, quiet = false; const c = 'mt-stories__', $ = (s) => root.querySelector(`.${c}${s}`), tray = $('tray'), dlg = $('viewer'), frame = $('frame'), shot = $('shot'), bars = $('bars'), off = new AbortController(), on = { signal: off.signal };
  const dur = () => clamp(+o.seconds || 5, 1, 30) * 1000, running = () => dlg.open && ready && !manual && !hold && !calm();
  const warm = (s) => { const i = new Image(); i.src = s; };
  function build() {
    list = read(o.stories); seen = new Set(list.slice(0, clamp(Math.round(+o.seen) || 0, 0, list.length)).map((s) => s.name)); root.style.setProperty('--round', clamp(+o.size || 88, 40, 160));
    tray.replaceChildren(...list.map((s, i) => parts('li', {}, parts('button', { class: `${c}round`, type: 'button', 'aria-label': `${s.name}, ${s.pics.length} ${s.pics.length === 1 ? 'picture' : 'pictures'}${seen.has(s.name) ? ', seen' : ', new'}`, 'data-seen': seen.has(s.name) ? 'yes' : '' }, parts('span', { class: `${c}ring` }, parts('img', { class: `${c}thumb`, src: s.pics[0].src, alt: '', draggable: 'false' })), parts('span', { class: `${c}label` }, s.name)))));
    [...tray.querySelectorAll(`.${c}round`)].forEach((b, i) => b.addEventListener('click', () => openAt(i, b), on)); $('all').hidden = !list.length;
  }
  function marks() { list.forEach((s, i) => { const b = tray.children[i]?.firstElementChild; if (!b) return; const was = seen.has(s.name); b.dataset.seen = was ? 'yes' : ''; b.setAttribute('aria-label', `${s.name}, ${s.pics.length} ${s.pics.length === 1 ? 'picture' : 'pictures'}${was ? ', seen' : ', new'}`); }); }
  function show(say2) {
    const s = list[si], p = s.pics[pi]; ready = false; elapsed = 0; frame.dataset.loading = 'yes'; const done = () => { ready = true; delete frame.dataset.loading; wake(); }; shot.onload = done; shot.src = p.src; if (shot.complete && shot.naturalWidth) done();
    $('vname').textContent = s.name; $('face').textContent = s.name.charAt(0).toUpperCase(); $('face').style.setProperty('--tone', tone(s.name)); $('vsub').textContent = `${pi + 1} of ${s.pics.length}`; $('caption').textContent = p.line; $('caption').hidden = !p.line; shot.alt = p.line;
    bars.replaceChildren(...s.pics.map((_, k) => parts('i', { class: `${c}bar`, style: `--p: ${k < pi ? 1 : 0}` }, parts('b', {})))); const nx = s.pics[pi + 1]?.src ?? list[si + 1]?.pics[0].src; if (nx) warm(nx);
    if (!seen.has(s.name)) { seen.add(s.name); marks(); o.onSeen?.(s.name); tell(root, { story: s.name, picture: pi + 1 }, { seen: seen.size }); } if (say2) say(root, `${s.name}, picture ${pi + 1} of ${s.pics.length}. ${p.line}`);
  }
  function bar() { const el = bars.children[pi]; if (el) el.style.setProperty('--p', clamp(elapsed / dur(), 0, 1).toFixed(4)); }
  function tick(now) { raf = 0; if (!running()) return; elapsed += Math.min(100, now - last); bar(); last = now; if (elapsed >= dur()) next(false); if (running() && !raf) raf = requestAnimationFrame(tick); }
  function wake() { if (raf || !running()) return; last = performance.now(); raf = requestAnimationFrame(tick); }
  function close(why) { quiet = why === 'update' || why === 'control'; if (dlg.open) dlg.close(); }
  function next(user) { const s = list[si]; if (pi < s.pics.length - 1) { pi += 1; show(user); } else if (si < list.length - 1) { si += 1; pi = 0; show(true); } else { if (user) say(root, 'End of stories'); close('end'); } }
  function prev() { if (elapsed > 1500 || (pi === 0 && si === 0)) { elapsed = 0; bar(); return; } if (pi > 0) pi -= 1; else { si -= 1; pi = 0; } show(true); }
  function openAt(i, from) { if (!list[i]) return; si = i; pi = 0; opener = from ?? null; manual = !!o.paused; hold = 0; syncPause(); if (!dlg.open) dlg.showModal(); show(true); frame.focus({ preventScroll: true }); wake(); tell(root, { story: list[i].name, picture: 1 }, { open: true }); }
  function syncPause() { const b = $('pause'); b.setAttribute('aria-pressed', String(manual)); b.setAttribute('aria-label', manual ? 'Play' : 'Hold still'); b.innerHTML = manual ? '{{icon:play}}' : '{{icon:pause}}'; frame.dataset.held = manual || hold ? 'yes' : ''; wake(); }
  for (const b of root.querySelectorAll(`.${c}edge`)) b.addEventListener('click', () => (+b.dataset.dir > 0 ? next(true) : prev()), on);
  $('pause').addEventListener('click', () => { manual = !manual; syncPause(); say(root, manual ? 'Held still' : 'Playing'); }, on); $('close').addEventListener('click', () => close('key'), on);
  $('all').addEventListener('click', () => openAt(0, $('all')), on);
  dlg.addEventListener('close', () => { cancelAnimationFrame(raf); raf = 0; const back = opener === $('all') ? opener : tray.querySelectorAll(`.${c}round`)[si] ?? tray.querySelector('button') ?? $('all'); tell(root, { story: '' }, { open: false }); if (!quiet) back.focus?.({ preventScroll: true }); quiet = false; opener = null; shot.onload = null; }, on);
  dlg.addEventListener('keydown', (e) => { if (e.target.closest('button') && (e.key === ' ' || e.key === 'Enter')) return; if (e.key === 'ArrowRight') { e.preventDefault(); next(true); } else if (e.key === 'ArrowLeft') { e.preventDefault(); prev(); } else if (e.key === ' ') { e.preventDefault(); manual = !manual; syncPause(); say(root, manual ? 'Held still' : 'Playing'); } }, on);
  dlg.addEventListener('click', (e) => { if (e.target === dlg || e.target.classList.contains(`${c}deck`)) close('outside'); }, on);
  // hold to stop, tap to move
  frame.addEventListener('pointerdown', (e) => { if (e.button || e.target.closest('button')) return; down = { t: performance.now(), x: e.clientX, id: e.pointerId }; hold = 1; syncPause(); frame.setPointerCapture?.(e.pointerId); }, on);
  const release = (e, cancel) => { if (!down || e.pointerId !== down.id) return; const d = down, quick = performance.now() - d.t < 280; down = null; hold = 0; syncPause(); if (cancel || !quick) return; const r = frame.getBoundingClientRect(); if (d.x - r.left < r.width * .33) prev(); else next(true); };
  frame.addEventListener('pointerup', (e) => release(e, false), on); frame.addEventListener('pointercancel', (e) => release(e, true), on); frame.addEventListener('contextmenu', (e) => e.preventDefault(), on);
  build(); if (o.open) openAt(0, null);
  return {
    update(next2) { const was = o; o = { ...o, ...next2 }; if ('stories' in next2 || 'seen' in next2 || 'size' in next2) { if (dlg.open) close('update'); build(); } if ('paused' in next2) { manual = !!o.paused; syncPause(); } if ('open' in next2 && !!o.open !== dlg.open) { if (o.open) openAt(0, null); else close('control'); } void was; },
    destroy() { off.abort(); cancelAnimationFrame(raf); quiet = true; if (dlg.open) dlg.close(); tray.replaceChildren(); bars.replaceChildren(); shot.onload = null; },
  };
}
