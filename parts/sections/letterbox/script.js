// Through the letterbox: a contact form that is a sheet of paper. Post it and the sheet folds in three, flies to the brass flap and goes through.
// All door geometry below is in "design units": the door picture is 1440 x 960 of them (see studio/parts/letterbox.py).
const ANG = [0, 4, 9, 15, 22, 30, 38, 46, 54, 62, 70, 78];
const LIPY = [627, 627, 626.5, 625, 622.2, 617.5, 611.4, 603.9, 595.2, 585.5, 575, 563.9];   // where the lower edge of the flap is, per angle
const FLAP = { x: 636, y: 522, w: 456, h: 144 };
const SLOT_X = 864, ENTRY_Y = 655, PACKET_W = 340;
const TILT = -1.3, OPEN = 54;
const SAMPLE = { name: 'Sample Name', email: 'sample@example.test', message: 'A sample letter. Nothing is sent from this page.' };

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const seg = (t, a, b) => clamp01((t - a) / (b - a));
const lerp = (a, b, t) => a + (b - a) * t;
const io3 = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const io2 = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
const ios = (t) => -(Math.cos(Math.PI * t) - 1) / 2;
const out3 = (t) => 1 - Math.pow(1 - t, 3);
const in2 = (t) => t * t;

function lipAt(angle) {
  const a = Math.max(0, Math.min(ANG[ANG.length - 1], angle));
  for (let i = 1; i < ANG.length; i++) if (a <= ANG[i]) return lerp(LIPY[i - 1], LIPY[i], (a - ANG[i - 1]) / (ANG[i] - ANG[i - 1]));
  return LIPY[LIPY.length - 1];
}
function frameAt(angle) {
  let best = 0;
  for (let i = 1; i < ANG.length; i++) if (Math.abs(ANG[i] - angle) < Math.abs(ANG[best] - angle)) best = i;
  return best;
}
/** The flap falls shut and bounces twice. ms since it was let go. */
const FALL = [150, 150, 100];
function fall(ms, from) {
  if (ms < FALL[0]) return from * (1 - in2(ms / FALL[0]));
  const b1 = ms - FALL[0];
  if (b1 < FALL[1]) { const u = b1 / FALL[1]; return Math.min(11, from * 0.2) * 4 * u * (1 - u); }
  const b2 = b1 - FALL[1];
  if (b2 < FALL[2]) { const u = b2 / FALL[2]; return Math.min(4, from * 0.08) * 4 * u * (1 - u); }
  return 0;
}

function makeGrain() {
  // real letter paper: fine even tooth, faint laid lines (close, horizontal) and two chain lines (far apart, vertical)
  const c = document.createElement('canvas'); c.width = c.height = 220;
  const x = c.getContext('2d'); if (!x) return '';
  let s = 11; const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const img = x.createImageData(220, 220);
  for (let j = 0; j < 220; j++) for (let i = 0; i < 220; i++) {
    const laid = j % 4 === 0 ? 5 : j % 4 === 2 ? 2 : 0, chain = (i % 110 < 2) ? 4 : 0;
    const v = 247 - laid - chain + Math.round((rnd() + rnd() - 1) * 3);
    const k = (j * 220 + i) * 4; img.data[k] = v; img.data[k + 1] = v; img.data[k + 2] = v; img.data[k + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  return c.toDataURL('image/png');
}

export function mount(root, options = {}) {
  let o = { address: 'Sample Street 14 | Sample Town', hours: 'Open Monday to Friday | 9 to 17 | Sample hours', ...options };
  const $ = (s) => root.querySelector(s);
  const P = 'mt-letterbox__';
  const desk = $('.' + P + 'desk'), sheetForm = $('.' + P + 'sheet--form'), sheetDone = $('.' + P + 'sheet--done');
  const form = $('form'), win = $('.' + P + 'win'), mail = $('.' + P + 'mail'), blob = $('.' + P + 'blob'), flap = $('.' + P + 'flap'), flapImg = $('.' + P + 'flapimg');
  const title = $('.' + P + 'title'), stampText = $('.' + P + 'stamptext'), again = $('.' + P + 'stamp--again'), doneTitle = $('.' + P + 'title--done');
  const plates = [$('.' + P + 'plate--a'), $('.' + P + 'plate--b')];
  const fields = { name: $('.' + P + 'name'), email: $('.' + P + 'email'), message: $('.' + P + 'message') };
  const errs = {}; for (const k of Object.keys(fields)) errs[k] = fields[k].closest('.' + P + 'row').querySelector('.' + P + 'err');
  const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
  const reduced = () => mq.matches;

  let onScreen = true, held = 0, mode = '', prevPlates = '', u = 1, ox = 0, oy = 0, busy = false, raf = 0, rafLift = 0, rig = null, run = null, angle = 0, gone = false, lifting = false;
  const ownTimers = new Set();

  // ------------------------------------------------------------------ layout
  const geo = () => { const wl = win.offsetLeft, wt = win.offsetTop; return { X: (x) => wl + ox + x * u, Y: (y) => wt + oy + y * u }; };
  function setFlap(a) {
    angle = a; const i = frameAt(a);
    flapImg.style.backgroundPositionY = `${(i / (ANG.length - 1)) * 100}%`;
  }
  function placeFlap() {
    const g = geo();
    flap.style.left = `${g.X(FLAP.x)}px`; flap.style.top = `${g.Y(FLAP.y)}px`; flap.style.width = `${FLAP.w * u}px`; flap.style.height = `${FLAP.h * u}px`;
  }
  function fitText() {
    const n = (title.textContent || '').trim().length;
    root.style.setProperty('--tf', n <= 22 ? 1 : n <= 34 ? 0.86 : n <= 50 ? 0.72 : 0.6);
    const m = (stampText.textContent || '').trim().length;
    root.style.setProperty('--af', m <= 8 ? 1 : m <= 11 ? 0.84 : m <= 15 ? 0.68 : 0.56);
  }
  function setPlate(el, text, max) {
    const line = el.querySelector('.' + P + 'plateline'); line.textContent = '';
    for (const t of String(text).split('|').map((s) => s.trim()).filter(Boolean).slice(0, max)) { const s = document.createElement('span'); s.textContent = t; line.appendChild(s); }
    for (const s of line.children) { let size = parseFloat(getComputedStyle(s).fontSize) || 20; while (s.scrollWidth > 184.5 && size > 10) { size -= 1; s.style.fontSize = `${size}px`; } }
  }
  function setPlates() { setPlate(plates[0], o.address, 2); setPlate(plates[1], o.hours, 3); }
  /** The height of the box the part stands in, 0 when that box has no height of its own. */
  function boxHeight() {
    const p = root.parentElement; if (!p) return 0;
    const keep = root.style.height; root.style.height = '0px';
    const cs = getComputedStyle(p); const h = p.clientHeight - (parseFloat(cs.paddingTop) || 0) - (parseFloat(cs.paddingBottom) || 0);
    root.style.height = keep; return h > 60 ? h : 0;
  }
  const setFont = (fs) => { root.style.setProperty('--fs', `${fs}px`); };
  function layout() {
    const W = root.offsetWidth; if (!W) return;
    let Hb = boxHeight(); const known = Hb > 0;
    const next = known ? (W >= 640 && W / Hb >= 1.5 ? 'wide' : 'stack') : (W >= 880 ? 'wide' : 'stack');
    if (!known && next === 'wide') { Hb = Math.max(520, Math.round(W / 1.8)); root.style.height = `${Hb}px`; } else root.style.height = known ? '' : 'auto';
    if (next !== mode) { mode = next; root.dataset.mode = next; }
    let fs, compact;
    if (mode === 'wide') {
      const H = Hb; u = W / 1440; ox = 0; oy = H / 2 - 480 * u;
      const availW = 624 * u - 48, room = H - 48;
      const fsT = Math.min(17 * Math.max(u, 0.9), availW / 28.2, room / 34.5), fsC = Math.min(18 * Math.max(u, 0.9), availW / 36, room / 22.5);
      compact = H < 600 || fsT < 13; fs = Math.max(9, compact ? fsC : fsT);
      root.dataset.sheet = compact ? 'compact' : 'tall'; setFont(fs);
      let h = sheetForm.offsetHeight; if (h > room) { fs = Math.max(8, fs * room / h); setFont(fs); h = sheetForm.offsetHeight; }
      const w = sheetForm.offsetWidth;
      desk.style.left = `${Math.max(30, Math.min(84 * u, 624 * u - 30 - w))}px`; desk.style.top = `${Math.max(24, (H - h) / 2)}px`;
      root.style.removeProperty('--winh'); root.dataset.plates = 'on';
    } else {
      const uW = Math.min(1.1, Math.max(0.5, W / 640)); compact = W >= 640;
      const hw = Math.min(360 * uW, known ? 0.42 * Hb : 360 * uW); u = hw / 360;
      const half = W / (2 * u), cx = half >= 541 ? 864 : Math.min(864, 1160 - half);
      ox = W / 2 - cx * u; oy = hw / 2 - 512 * u;
      fs = compact ? Math.min(18, (W - 52) / 36) : Math.min(17.5, Math.max(13.5, W / 24));
      root.dataset.sheet = compact ? 'compact' : 'tall'; root.style.setProperty('--winh', `${hw}px`); setFont(fs);
      desk.style.left = ''; desk.style.top = '';
      if (known) for (let k = 0; k < 2; k++) { const room = Hb - hw - 48, h = sheetForm.offsetHeight; if (h > room && room > 120) { fs = Math.max(9, fs * room / h); setFont(fs); } }
      root.dataset.plates = half >= 541 ? 'on' : 'off';
    }
    const platesNow = root.dataset.plates;
    if (platesNow !== prevPlates) { prevPlates = platesNow; if (platesNow === 'on') setPlates(); }
    root.style.setProperty('--u', u); root.style.setProperty('--ox', `${ox}px`); root.style.setProperty('--oy', `${oy}px`);
    placeFlap();
  }

  // ------------------------------------------------------------------ the form
  function values() { return { name: fields.name.value.trim(), email: fields.email.value.trim(), message: fields.message.value.trim() }; }
  function validate() {
    const v = values(), bad = {};
    if (!v.name) bad.name = 'Write your name.';
    if (!v.email) bad.email = 'Write your e-mail.';
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email)) bad.email = 'That e-mail needs an @ and a dot after it.';
    if (!v.message) bad.message = 'Write a message first.';
    return { v, bad };
  }
  function showErrors(bad) {
    for (const k of Object.keys(fields)) {
      const msg = bad[k] || '';
      if (errs[k].textContent !== msg) errs[k].textContent = msg;
      if (msg) fields[k].setAttribute('aria-invalid', 'true'); else fields[k].removeAttribute('aria-invalid');
    }
  }
  function onSubmit(e) {
    e.preventDefault(); e.stopPropagation();
    if (busy) return;
    const { v, bad } = validate(); showErrors(bad);
    const first = Object.keys(bad)[0];
    if (first) { fields[first].focus(); return; }
    root.dispatchEvent(new CustomEvent('submit', { bubbles: true, cancelable: true, detail: { ...v, values: { ...v } } }));
    send();
  }
  function onInput(e) {
    const k = Object.keys(fields).find((x) => fields[x] === e.target); if (!k) return;
    if (errs[k].textContent) { errs[k].textContent = ''; fields[k].removeAttribute('aria-invalid'); }
  }
  function onKey(e) { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && e.target === fields.message) { e.preventDefault(); form.requestSubmit(); } }

  // ------------------------------------------------------------------ the sheet that is folded
  const el = (name, ...mods) => { const d = document.createElement('div'); d.className = [P + name, ...mods.map((m) => P + name + '--' + m)].join(' '); return d; };
  function cloneStatic(paper) {
    const c = paper.cloneNode(true);
    c.querySelectorAll('[id]').forEach((n) => n.removeAttribute('id'));
    c.querySelectorAll('[for],[aria-describedby],[role]').forEach((n) => { n.removeAttribute('for'); n.removeAttribute('aria-describedby'); n.removeAttribute('role'); });
    const src = paper.querySelectorAll('input,textarea'), dst = c.querySelectorAll('input,textarea');
    dst.forEach((n, i) => { const d = document.createElement('div'); d.className = `${n.className} is-fake`; d.textContent = src[i].value; if (src[i].getAttribute('aria-invalid')) d.setAttribute('aria-invalid', 'true'); n.replaceWith(d); });
    c.querySelectorAll('button').forEach((b) => { b.tabIndex = -1; });
    c.setAttribute('aria-hidden', 'true'); c.setAttribute('inert', '');
    return c;
  }
  function buildRig() {
    const g = geo(), paper = sheetForm.querySelector('form');
    const sw = sheetForm.offsetWidth, sh = sheetForm.offsetHeight, h3 = sh / 3;
    const sx = desk.offsetLeft + sheetForm.offsetLeft, sy = desk.offsetTop + sheetForm.offsetTop;
    const r = el('rig'); r.style.cssText = `left:${sx}px;top:${sy}px;width:${sw}px;height:${sh}px;font-size:${getComputedStyle(desk).fontSize};transform:rotate(${TILT}deg)`;
    const panel = (top) => { const p = el('panel'); p.style.top = top; return p; };
    const face = (kind, k) => {
      const f = el('face', kind);
      if (kind === 'front') { const s = el('slice'); s.style.cssText = `top:${-k * h3}px;height:${sh}px;width:${sw}px`; s.appendChild(cloneStatic(paper)); f.appendChild(s); }
      const ov = el('shadeov'); f.appendChild(ov); return f;
    };
    const p2 = panel(`${h3}px`); p2.style.height = `${h3}px`;
    const p3 = panel('100%'), p1 = panel('-100%');
    p3.style.transformOrigin = '50% 0'; p1.style.transformOrigin = '50% 100%';
    const fs = (p, k) => { const a = face('front', k), b = face('back', k); p.appendChild(a); p.appendChild(b); return [a.lastChild, b.lastChild]; };
    const ov2 = fs(p2, 1), ov3 = fs(p3, 2), ov1 = fs(p1, 0);
    p2.appendChild(p3); p2.appendChild(p1); r.appendChild(p2); mail.appendChild(r);
    const sPkt = (PACKET_W * u) / sw, ph = h3 * sPkt;
    const entryTop = g.Y(ENTRY_Y), lipOpen = g.Y(lipAt(OPEN));
    return {
      r, p3, p1, ov3, ov1, sw, sh, h3, sx, sy, g, sPkt, ph,
      cx0: sx + sw / 2, cy0: sy + sh / 2, tx: g.X(SLOT_X), ty: entryTop + ph / 2, entryTop,
      travel: ph + (entryTop - lipOpen) + 16,
    };
  }
  function drop() { if (rig) { rig.r.remove(); rig = null; } blob.style.opacity = '0'; mail.style.clipPath = mail.style.zIndex = ''; }

  // ------------------------------------------------------------------ the one big move, as a function of time
  const END = 2400;
  function frame(t) {
    const R = rig, { sw, sh, h3 } = R;
    // 1. fold: the bottom third comes up, then the top third comes down over it
    const f3 = io3(seg(t, 120, 620)), f1 = io3(seg(t, 470, 960));
    R.p3.style.transform = `translateZ(${0.8 + 30 * Math.sin(Math.PI * f3)}px) rotateX(${180 * f3}deg)`;
    R.p1.style.transform = `translateZ(${1.8 + 30 * Math.sin(Math.PI * f1)}px) rotateX(${-180 * f1}deg)`;
    const s3 = 0.55 * Math.sin(Math.PI * f3), s1 = 0.55 * Math.sin(Math.PI * f1);
    for (const n of R.ov3) n.style.opacity = s3.toFixed(3);
    for (const n of R.ov1) n.style.opacity = s1.toFixed(3);
    // 2. it turns level and flies to the flap
    const pf = seg(t, 900, 1420), ex = io3(pf), arc = Math.sin(Math.PI * pf);
    let cx = lerp(R.cx0, R.tx, ex), cy = lerp(R.cy0, R.ty, io2(pf)) - 46 * arc * (1 - pf * 0.4);
    const sc = lerp(1, R.sPkt, ex), rot = lerp(TILT, 0, ex), z = 120 * arc, tiltX = -13 * arc;
    // 3. it goes up under the lip of the flap, the last bit is pulled in
    let v = 0;
    if (t >= 1420) v = t < 1800 ? 0.8 * ios(seg(t, 1420, 1800)) : t < 1920 ? 0.8 + 0.2 * in2(seg(t, 1800, 1920)) : 1;
    if (v > 0) cy = R.ty - R.travel * v;
    R.r.style.transform = `translate3d(${cx - R.cx0}px,${cy - R.cy0}px,${z}px) rotateX(${tiltX}deg) rotate(${rot}deg) scale(${sc})`;
    mail.style.zIndex = t < 1400 ? '2' : '';                     // on its way it passes in front of the brass; only when it goes up into the slot is it behind the flap
    R.r.style.visibility = t >= 1925 ? 'hidden' : 'visible';
    // the shadow of the paper on the door: as wide as the paper is
    const fold = (f3 + f1) / 2, bw = sw * sc, bh = (sh - (sh - h3) * fold) * sc, lift = z / 120;
    blob.style.width = `${bw}px`; blob.style.height = `${bh}px`; blob.style.left = `${cx - bw / 2 + 1.6 + lift * 10}px`; blob.style.top = `${cy - bh / 2 + 2.2 + lift * 26}px`;
    blob.style.transform = `rotate(${rot}deg)`;
    blob.style.opacity = t < 1800 ? String(1 - 0.35 * lift) : String(Math.max(0, 1 - seg(t, 1800, 1930)));
    // flap
    let a;
    if (t < 1000) a = 0; else if (t < 1320) a = OPEN * out3(seg(t, 1000, 1320)); else if (t < 1940) a = OPEN + (t > 1500 && t < 1900 ? 1.4 * Math.sin(t / 21) : 0); else a = fall(t - 1940, OPEN);
    setFlap(a);
    mail.style.clipPath = t >= 1380 && t < 1930 ? `inset(${R.g.Y(lipAt(a))}px 0 0 0)` : '';
    // the door shivers by one pixel when the flap lands
    let sx = 0, sy = 0;
    for (const [at, amp] of [[1940 + FALL[0], 1], [1940 + FALL[0] + FALL[1], 0.5]]) { const dt = t - at; if (dt >= 0 && dt < 170) { const k = Math.exp(-dt / 55); sx += amp * Math.sin(dt * 0.13) * k; sy += amp * 0.7 * Math.cos(dt * 0.11) * k; } }
    root.style.setProperty('--shx', `${sx.toFixed(2)}px`); root.style.setProperty('--shy', `${sy.toFixed(2)}px`);
  }
  function tick(now) {
    if (gone) return;
    if (!onScreen) { held = held || now; raf = requestAnimationFrame(tick); return; }
    if (held) { run += now - held; held = 0; }
    const t = now - run;
    if (t >= END) { finish(); return; }
    frame(t); raf = requestAnimationFrame(tick);
  }
  function send() {
    busy = true; root.dataset.state = 'sending'; form.setAttribute('aria-busy', 'true');
    if (reduced()) { sendReduced(); return; }
    rig = buildRig(); mail.style.display = '';
    sheetForm.style.visibility = 'hidden'; form.inert = true;
    held = 0; run = performance.now(); frame(0); raf = requestAnimationFrame((n) => { run = n; tick(n); });
  }
  function sendReduced() {
    const a = sheetForm.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 150, easing: 'linear', fill: 'forwards' });
    a.onfinish = () => { a.cancel(); sheetForm.style.visibility = 'hidden'; form.inert = true; showDone(); };
  }
  function finish() {
    cancelAnimationFrame(raf); drop(); setFlap(0); root.style.removeProperty('--shx'); root.style.removeProperty('--shy');
    showDone();
  }
  function showDone() {
    sheetDone.style.visibility = 'visible'; sheetDone.removeAttribute('aria-hidden'); again.tabIndex = 0; doneTitle.tabIndex = -1;
    const t = reduced() ? 150 : 620;
    const a = sheetDone.animate(reduced() ? [{ opacity: 0 }, { opacity: 1 }] : [{ transform: 'translateY(62%) rotate(1deg)', opacity: 0 }, { transform: 'translateY(0) rotate(1deg)', opacity: 1 }], { duration: t, easing: 'cubic-bezier(.2,.8,.2,1)' });
    a.onfinish = () => { busy = false; root.dataset.state = 'sent'; form.removeAttribute('aria-busy'); if (!gone) doneTitle.focus({ preventScroll: true }); };
  }
  function backToForm() {
    if (busy) return;
    busy = true; form.reset(); showErrors({}); fitText();
    sheetDone.style.visibility = 'hidden'; sheetDone.setAttribute('aria-hidden', 'true'); again.tabIndex = -1;
    sheetForm.style.visibility = 'visible'; form.inert = false;
    const a = sheetForm.animate(reduced() ? [{ opacity: 0 }, { opacity: 1 }] : [{ transform: 'translateY(62%) rotate(-1.3deg)', opacity: 0 }, { transform: 'translateY(0) rotate(-1.3deg)', opacity: 1 }], { duration: reduced() ? 150 : 560, easing: 'cubic-bezier(.2,.8,.2,1)' });
    a.onfinish = () => { busy = false; root.dataset.state = 'idle'; if (!gone) fields.name.focus({ preventScroll: true }); };
  }

  // ------------------------------------------------------------------ the flap, pressed
  function lift() {
    if (busy || lifting) return;
    lifting = true; const A = reduced() ? 9 : 34, start = performance.now();
    const step = (now) => {
      if (gone) return;
      const t = now - start;
      let a;
      if (reduced()) a = t < 150 ? A : 0;
      else a = t < 230 ? A * out3(seg(t, 0, 230)) : t < 290 ? A : fall(t - 290, A);
      setFlap(a);
      const hit = 290 + FALL[0];
      let sx = 0, sy = 0; const dt = t - hit;
      if (!reduced() && dt >= 0 && dt < 170) { const k = Math.exp(-dt / 55); sx = 0.8 * Math.sin(dt * 0.13) * k; sy = 0.55 * Math.cos(dt * 0.11) * k; }
      root.style.setProperty('--shx', `${sx.toFixed(2)}px`); root.style.setProperty('--shy', `${sy.toFixed(2)}px`);
      if (t < (reduced() ? 160 : 290 + FALL[0] + FALL[1] + FALL[2] + 30)) rafLift = requestAnimationFrame(step);
      else { lifting = false; setFlap(0); root.style.removeProperty('--shx'); root.style.removeProperty('--shy'); }
    };
    rafLift = requestAnimationFrame(step);
  }
  const onEnter = (e) => { if (e.pointerType === 'mouse' && !busy && !lifting) setFlap(4); };
  const onLeave = () => { if (!busy && !lifting) setFlap(0); };

  // ------------------------------------------------------------------ wiring
  form.addEventListener('submit', onSubmit);
  form.addEventListener('input', onInput);
  form.addEventListener('keydown', onKey);
  again.addEventListener('click', backToForm);
  flap.addEventListener('click', lift);
  flap.addEventListener('pointerenter', onEnter);
  flap.addEventListener('pointerleave', onLeave);
  const ro = new ResizeObserver(() => layout());
  ro.observe(root);
  const io = new IntersectionObserver((list) => { onScreen = list[list.length - 1].isIntersecting; });
  io.observe(root);
  const grain = makeGrain(); if (grain) root.style.setProperty('--grain', `url(${grain})`);
  again.tabIndex = -1;
  fitText(); setPlates(); setFlap(0); layout();
  if (document.fonts && document.fonts.load) {
    Promise.all([document.fonts.load('600 20px "Familjen Grotesk"', 'Sample Street 14'), document.fonts.load('400 30px "Young Serif"', 'Put it through the door.')]).then(() => { if (!gone) { setPlates(); fitText(); layout(); } }).catch(() => {});
  }

  return {
    update(next) {
      o = { ...o, ...next };
      fitText(); setPlates(); layout();
    },
    replay() {
      if (busy) return;
      if (sheetDone.style.visibility === 'visible') { sheetDone.style.visibility = 'hidden'; sheetDone.setAttribute('aria-hidden', 'true'); sheetForm.style.visibility = 'visible'; form.inert = false; form.reset(); }
      for (const k of Object.keys(fields)) if (!fields[k].value.trim()) fields[k].value = SAMPLE[k];
      showErrors({}); send();
    },
    destroy() {
      gone = true; cancelAnimationFrame(raf); cancelAnimationFrame(rafLift); ro.disconnect(); io.disconnect(); drop();
      form.removeEventListener('submit', onSubmit); form.removeEventListener('input', onInput); form.removeEventListener('keydown', onKey);
      again.removeEventListener('click', backToForm); flap.removeEventListener('click', lift); flap.removeEventListener('pointerenter', onEnter); flap.removeEventListener('pointerleave', onLeave);
      form.reset(); showErrors({}); form.inert = false; form.removeAttribute('aria-busy');
      sheetForm.style.visibility = ''; sheetDone.style.visibility = ''; sheetDone.setAttribute('aria-hidden', 'true'); again.removeAttribute('tabindex'); doneTitle.removeAttribute('tabindex');
      for (const n of [desk, flap, flapImg]) n.removeAttribute('style');
      blob.removeAttribute('style');
      for (const p of ['--u', '--ox', '--oy', '--fs', '--tf', '--af', '--winh', '--shx', '--shy', '--grain']) root.style.removeProperty(p);
      root.style.removeProperty('height'); delete root.dataset.sheet;
      for (const n of plates) n.querySelector('.' + P + 'plateline').textContent = '';
      delete root.dataset.mode; delete root.dataset.state; delete root.dataset.plates;
    },
  };
}
