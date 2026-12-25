// Knife switch: a copper blade on a hinge, thrown by hand into spring jaws. Everything here is timing; the metal is a set of photographs.
const FX0 = -670; const FY1 = 465; const FW = 1340; const FH = 810;     // the picture frame, in design units (du)
const PIN = { x: -470, y: -135 };                                          // hinge pin
const REACH = 635;                                                         // pin to the middle of the handle
const OFF = 52;                                                            // blade angle at rest in the open position, degrees
const LAMPS = [255, 380, 505];
const LAMP_Y = 205;
const SPARK = { x: -44, y: -100 };                                         // where blade meets the first jaw
const ENGAGE = [9.4, 7.6];                                                 // blade angle at which it touches each jaw
const STEP = 0.004;                                                        // physics step, seconds
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const hash = (n) => { const s = Math.sin(n * 12.9898) * 43758.5453; return s - Math.floor(s); };
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

export function mount(root, options = {}) {
  let o = { thrown: false, weight: 60, ...options };
  const q = (n) => root.querySelector(`.mt-knife-switch__${n}`);
  const stage = q('stage'); const rig = q('rig'); const handle = q('handle'); const canvas = q('spark'); const flash = q('flash');
  const title = q('title'); const readout = q('readout');
  const ctx = canvas.getContext('2d');
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const off = new AbortController();
  const on = (el, type, fn, more) => el.addEventListener(type, fn, { signal: off.signal, ...more });

  let theta = o.thrown ? 0 : OFF; let omega = 0; let mode = 'rest';
  let contact = !!o.thrown; let want = contact; let sparked = false; let ownMove = false;
  let lampAt = null; let lit = [contact ? 1 : 0, contact ? 1 : 0, contact ? 1 : 0];
  let flex = [0, 0]; let flexV = [0, 0];
  let shake = null; let sparkStage = -1; let sparkSeed = 1; let ignoreClick = false;
  let raf = 0; let running = false; let last = 0; let acc = 0; let nowT = 0; let drag = null; let px = 1; let cw = 0; let ch = 0; 

  const G = () => 1750 - 6 * clamp(o.weight, 0, 100);
  const JAW = 640;

  // ---- sizes -------------------------------------------------------------------------------------------------------
  function measure() {
    px = (stage.offsetWidth || 1) / FW;
    const dpr = Math.min(2, window.devicePixelRatio || 1); const w = Math.max(1, Math.round(stage.offsetWidth * dpr)); const h = Math.max(1, Math.round(stage.offsetHeight * dpr));
    if (w !== cw || h !== ch) { cw = w; ch = h; canvas.width = w; canvas.height = h; }
  }
  function fit(el, maxFs, minPx, hideIfNot) {
    el.style.setProperty('--fs', String(maxFs));
    const min = minPx / px; let fs = maxFs;
    const over = () => el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1;
    while (over() && fs > min) { fs = Math.max(min, fs * 0.94); el.style.setProperty('--fs', fs.toFixed(2)); }
    return !over();
  }
  function fitTexts() {
    const t = title.textContent.trim();
    if (!t) { title.hidden = true; handle.removeAttribute('aria-labelledby'); handle.setAttribute('aria-label', 'Switch'); } else { title.hidden = false; handle.setAttribute('aria-labelledby', title.id); handle.removeAttribute('aria-label'); if (!fit(title, 62, 14)) title.hidden = true; }
    const words = [...readout.querySelectorAll('.mt-knife-switch__word')].filter((w) => w.offsetWidth);
    let fs = 31; const min = 14 / px;
    readout.style.setProperty('--fs', String(fs));
    const over = () => words.some((w) => w.scrollWidth > w.clientWidth + 1);
    while (over() && fs > min) { fs = Math.max(min, fs * 0.94); readout.style.setProperty('--fs', fs.toFixed(2)); }
  }

  // ---- drawing the state ---------------------------------------------------------------------------------------------
  const set = (k, v) => root.style.setProperty(k, v);
  function paint() {
    set('--a', theta.toFixed(3));
    set('--fa', flex[0].toFixed(3)); set('--fb', flex[1].toFixed(3));
    for (let i = 0; i < 3; i++) set(`--l${i}`, lit[i].toFixed(3));
    set('--lit', ((lit[0] + lit[1] + lit[2]) / 3).toFixed(3));
    // where the lamps are, seen from the blade: the blade turns, the light does not
    const vx = LAMPS[1] - PIN.x; const vy = LAMP_Y - PIN.y; const r = theta * Math.PI / 180; const c = Math.cos(r); const s = Math.sin(r);
    const lx = vx * c + vy * s; const ly = -vx * s + vy * c;
    set('--wx', (lx + 45.333).toFixed(1)); set('--wy', (45.333 - ly).toFixed(1));
  }
  function setState(next, own) {
    if (contact === next) return;
    contact = next; root.dataset.state = next ? 'on' : 'off'; handle.setAttribute('aria-checked', String(next)); fitTexts();
    root.dispatchEvent(new CustomEvent('matter:value', { bubbles: true, detail: { values: { thrown: next }, own } }));
  }

  // ---- events of the throw ------------------------------------------------------------------------------------------------
  function impact(v) {
    const w = clamp(o.weight, 0, 100) / 100; const s = clamp(v / 360, 0.12, 1.3) * (0.55 + 0.9 * w);
    if (!calm.matches) { shake = { t0: nowT, amp: 6.5 * s, ph: hash(nowT) * 6 }; flex[0] += 0; flexV[0] += 9 * s; flexV[1] += 7 * s; }
    if (!contact) {
      setState(true, ownMove);
      lampAt = calm.matches ? [nowT, nowT, nowT] : [nowT + 72, nowT + 120 + hash(nowT) * 20, nowT + 170 + hash(nowT + 3) * 30];
    }
  }
  function leave() {
    lampAt = null; lit = [0, 0, 0]; setState(false, ownMove);       // dark in one frame
  }
  function strike() {
    if (calm.matches) return;
    sparkStage = 0; sparkSeed = Math.random() * 100;
    const k = px; flash.style.setProperty('--fx', `${((SPARK.x - FX0) * k + (root.offsetWidth - stage.offsetWidth) / 2).toFixed(1)}px`); flash.style.setProperty('--fy', `${((FY1 - SPARK.y) * k + (root.offsetHeight - stage.offsetHeight) / 2).toFixed(1)}px`);
  }
  function drawSpark(stageIdx) {
    const k = cw / FW; const cx = (SPARK.x - FX0) * k; const cy = (FY1 - SPARK.y) * k; const big = stageIdx === 0; const R = big ? 1 : 0.55;
    ctx.clearRect(0, 0, cw, ch); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, 78 * k * R);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.14, 'rgba(205,228,255,.9)'); g.addColorStop(0.42, 'rgba(105,150,255,.28)'); g.addColorStop(1, 'rgba(70,110,255,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, 78 * k * R, 0, 6.2832); ctx.fill();
    const n = big ? 7 : 3;
    for (let i = 0; i < n; i++) {
      const a = (hash(sparkSeed + i * 3.1) * 2 - 1) * 1.25 + (i % 2 ? 0 : Math.PI * 0.08); const dir = (i % 3 === 2 ? Math.PI : 0) + a;
      const len = (big ? 70 : 46) * (0.55 + hash(sparkSeed + i * 7.7)) * k; const pts = [[cx, cy]]; const seg = 7;
      for (let j = 1; j <= seg; j++) { const f = j / seg; const jit = (hash(sparkSeed * 3 + i * 11 + j) - 0.5) * 30 * k * (1 - f * 0.4); pts.push([cx + Math.cos(dir) * len * f - Math.sin(dir) * jit, cy - Math.sin(dir) * len * f - Math.cos(dir) * jit]); }
      for (const [w, col] of [[7.5, 'rgba(90,140,255,.28)'], [3.4, 'rgba(170,205,255,.85)'], [1.5, 'rgba(255,255,255,1)']]) {
        ctx.strokeStyle = col; ctx.lineWidth = w * k * R; ctx.beginPath(); pts.forEach(([x, y], j) => (j ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke();
      }
    }
    flash.style.opacity = big ? '0.8' : '0.36';
  }
  function clearSpark() { ctx.clearRect(0, 0, cw, ch); flash.style.opacity = '0'; }

  // ---- physics -----------------------------------------------------------------------------------------------------------------------
  function step(dt) {
    const before = theta;
    if (mode === 'fall') {
      omega -= G() * dt; if (theta < ENGAGE[0]) omega += JAW * dt;
      theta += omega * dt;
      if (theta <= 0) {
        const v = -omega; theta = 0; const bounce = 0.2 - 0.0013 * clamp(o.weight, 0, 100);
        impact(Math.max(v, 40)); if (v > 90) omega = v * bounce; else { omega = 0; mode = 'rest'; }
      }
    } else if (mode === 'lift') {
      omega += (-250 * (theta - OFF) - 17 * omega) * dt; theta += omega * dt;
      if (theta > OFF + 1.8) { theta = OFF + 1.8; if (omega > 40 && !calm.matches) shake = { t0: nowT, amp: 1.6, ph: 1 }; omega = -Math.abs(omega) * 0.24; }
      if (theta < 0) { theta = 0; omega = 0; }
      if (Math.abs(theta - OFF) < 0.05 && Math.abs(omega) < 3) { theta = OFF; omega = 0; mode = 'rest'; }
    }
    jaws(before, dt, 11);
  }
  /** The jaw plates are springs: open when the blade is among them, with a kick on entry. Spark once on first touch; the lamps drop out the moment the blade lets go. */
  function jaws(before, dt, kick) {
    for (let i = 0; i < 2; i++) {
      const aim = theta < ENGAGE[i] ? 0.5 : 0;
      if (before >= ENGAGE[i] && theta < ENGAGE[i]) flexV[i] += kick;
      flexV[i] += (-2600 * (flex[i] - aim) - 46 * flexV[i]) * dt; flex[i] += flexV[i] * dt;
    }
    if (theta < ENGAGE[0] && before >= ENGAGE[0] && !sparked) { sparked = true; strike(); }
    if (theta > ENGAGE[0] + 4) sparked = false;
    if (contact && theta > 2.2) leave();
  }

  function lampLevels(t) {
    if (!lampAt) return;
    for (let i = 0; i < 3; i++) {
      const u = t - lampAt[i];
      if (u < 0) { lit[i] = 0; continue; }
      if (u >= 430) { lit[i] = 1; continue; }
      const kk = Math.floor(u / 24); const h = hash(kk * 1.7 + i * 9.1); const ramp = smooth(0, 260, u);
      lit[i] = u < 260 ? (h < 0.36 * (1 - ramp) ? 0.06 + 0.2 * h : (0.4 + 0.6 * h) * (0.35 + 0.65 * ramp)) : 1 - 0.14 * hash(kk + i) * (1 - (u - 260) / 170);
    }
  }
  function shakeNow(t) {
    if (!shake) return false;
    const u = t - shake.t0; if (u > 420) { shake = null; rig.style.transform = ''; return false; }
    const e = Math.exp(-u / 85); const a = shake.amp * px;
    rig.style.transform = `translate(${(a * e * Math.sin(u * 0.16 + shake.ph)).toFixed(2)}px, ${(a * 0.62 * e * Math.sin(u * 0.21 + 1 + shake.ph)).toFixed(2)}px) rotate(${(0.07 * shake.amp * e * Math.sin(u * 0.14 + shake.ph)).toFixed(3)}deg)`;
    return true;
  }

  function frame(t) {
    raf = 0; nowT = t;
    const dt = Math.min(0.05, Math.max(0, (t - last) / 1000)); last = t; acc += dt;
    if (mode === 'drag') { dragTick(dt); acc = 0; } else { while (acc >= STEP) { step(STEP); acc -= STEP; } }
    lampLevels(t); const shaking = shakeNow(t);
    if (sparkStage >= 0) { if (sparkStage < 2) drawSpark(sparkStage); else { clearSpark(); sparkStage = -2; } sparkStage += 1; }
    paint();
    const lamping = lampAt && t - Math.min(...lampAt) < 440;
    if (mode !== 'rest' || shaking || lamping || sparkStage >= 0 || Math.abs(flex[0]) + Math.abs(flex[1]) + Math.abs(flexV[0]) + Math.abs(flexV[1]) > 0.002) go();
    else { flex = [0, 0]; flexV = [0, 0]; running = false; paint(); }
  }
  function go() {
    if (raf) return;
    if (!running) { running = true; last = performance.now(); acc = 0; }
    raf = requestAnimationFrame(frame);
  }

  // ---- ways to throw it -----------------------------------------------------------------------------------------------
  function drop(own) {
    ownMove = own; want = true; sparked = theta < ENGAGE[0]; nowT = performance.now();
    if (calm.matches) { theta = 0; omega = 0; mode = 'rest'; impact(1); lit = [1, 1, 1]; paint(); return; }
    mode = 'fall'; omega = Math.min(omega, 0); go();
  }
  function lift(own) {
    ownMove = own; want = false; nowT = performance.now();
    if (calm.matches) { theta = OFF; omega = 0; mode = 'rest'; if (contact) leave(); paint(); return; }
    mode = 'lift'; omega = Math.max(omega, theta < 0.5 ? 170 : 0); go();
  }
  const toggle = (own) => (want ? lift(own) : drop(own));

  function pointerAngle(e) {
    const r = stage.getBoundingClientRect(); const k = r.width / (stage.offsetWidth || 1);
    const wx = FX0 + ((e.clientX - r.left) / k) / px; const wy = FY1 - ((e.clientY - r.top) / k) / px;
    return Math.atan2(wy - PIN.y, wx - PIN.x) * 180 / Math.PI;
  }
  on(handle, 'pointerdown', (e) => {
    if (e.button !== 0) return;
    handle.setPointerCapture(e.pointerId);
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false, delta: theta - pointerAngle(e), t: performance.now(), v: 0, lastTheta: theta };
  });
  on(handle, 'pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 6) { drag.moved = true; mode = 'drag'; ownMove = true; want = theta < OFF / 2; omega = 0; nowT = performance.now(); last = nowT; go(); }
    if (drag.moved) drag.aim = clamp(pointerAngle(e) + drag.delta, 0, OFF + 1);
  });
  const release = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag; drag = null;
    if (handle.hasPointerCapture(e.pointerId)) handle.releasePointerCapture(e.pointerId);
    if (!d.moved) return;
    ignoreClick = true; setTimeout(() => { ignoreClick = false; }, 0);
    nowT = performance.now(); if (theta > OFF / 2) lift(true); else drop(true);
  };
  on(handle, 'pointerup', release); on(handle, 'pointercancel', release);
  on(handle, 'click', () => { if (ignoreClick) { ignoreClick = false; return; } toggle(true); });
  on(handle, 'keydown', (e) => {
    const k = e.key;
    if (k === 'ArrowUp' || k === 'ArrowLeft' || k === 'Home') { e.preventDefault(); if (want) lift(true); } else if (k === 'ArrowDown' || k === 'ArrowRight' || k === 'End') { e.preventDefault(); if (!want) drop(true); }
  });
  // while dragging, the blade follows the hand a little behind it, so it feels heavy
  function dragTick(dt) {
    if (!drag || !drag.moved || drag.aim === undefined) return;
    const prev = theta; theta += (drag.aim - theta) * (1 - Math.exp(-dt / 0.03)); omega = dt ? (theta - prev) / dt : 0;
    for (let a = dt; a > 0; a -= STEP) jaws(prev, Math.min(STEP, a), 8);
    if (!contact && theta <= 0.3) { theta = 0; impact(Math.abs(omega) * 0.6); }
  }

  // ---- first picture -------------------------------------------------------------------------------------------------------------------------------------------------
  root.dataset.state = contact ? 'on' : 'off'; handle.setAttribute('aria-checked', String(contact));
  measure(); fitTexts(); paint();
  const ro = new ResizeObserver(() => { measure(); fitTexts(); if (sparkStage < 0) paint(); });
  ro.observe(stage);
  if (document.fonts) { document.fonts.ready.then(() => { if (!off.signal.aborted) fitTexts(); }); on(document.fonts, 'loadingdone', fitTexts); }

  return {
    update(next) {
      o = { ...o, ...next };
      if ('thrown' in next && !!next.thrown !== want && !drag) { if (next.thrown) drop(false); else lift(false); }
      measure(); fitTexts();
    },
    replay() { if (want) { lift(false); } else drop(false); },
    destroy() {
      off.abort(); cancelAnimationFrame(raf); raf = 0; ro.disconnect();
      rig.style.transform = ''; clearSpark();
      for (const k of ['--a', '--fa', '--fb', '--l0', '--l1', '--l2', '--lit', '--wx', '--wy']) root.style.removeProperty(k);
      flash.style.removeProperty('--fx'); flash.style.removeProperty('--fy'); title.style.removeProperty('--fs'); readout.style.removeProperty('--fs'); title.hidden = false;
      root.dataset.state = 'off'; handle.setAttribute('aria-checked', 'false'); handle.removeAttribute('aria-label'); handle.setAttribute('aria-labelledby', title.id);
      canvas.width = 0; canvas.height = 0;
    },
  };
}
