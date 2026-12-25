
// ---- The part ----
const FORWARD = { pick: [34, 78], mix: [24, 54], kin: [10, 20] };
const ix = Object.fromEntries(CHIPS.map(([n], i) => [n, i]));
const ringDist = (a, b) => Math.hypot((a % 5) - (b % 5), ((a / 5) | 0) - ((b / 5) | 0));
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

export function mount(root, options = {}) {
  let o = { chip: 'Teal', mix: 1, swing: 70, ...options };
  const q = (n) => root.querySelector(`.mt-enamel-chart__${n}`);
  const E = { steel: q('steel'), chips: q('chips'), board: q('board'), mixes: q('mixes'), strip: q('strip'), amounts: q('amounts'), why: q('why'), feel: q('feel'), status: q('status'), layers: q('layers'), shop: q('shop'), source: root.querySelector('[data-text="title"]') };
  const off = new AbortController();
  const on = (t, type, fn, more) => t.addEventListener(type, fn, { signal: off.signal, ...more });
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true }); probe.canvas.width = 1; probe.canvas.height = 1;
  const rgbOf = (text, fallback) => { try { probe.clearRect(0, 0, 1, 1); probe.fillStyle = '#000'; probe.fillStyle = String(text).trim() || '#000'; probe.fillRect(0, 0, 1, 1); const d = probe.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2]]; } catch { return fallback; } };

  const table = () => TABLE[CHIPS[pick][0]];
  let pick = Math.max(0, ix[o.chip] ?? ix.Teal); let mixNo = clamp(Math.round(o.mix) - 1, 0, 2);
  let chips = []; let shape = null; let sc = 1; let steelKey = ''; let seen = true; let frame = 0; let last = 0; let layerList = [];
  let sign = { text: '', size: 40, stretch: 100, w: 200 }; let steelRgb = [20, 24, 28]; let queue = []; let paintFrame = 0; let rawText = '';
  let shown = [0, 0, 0, 0]; let aim = [0, 0, 0, 0]; let numEls = [];
  const uid = (root.querySelector('svg title')?.id || '').replace(/-shoplabel$/, '') || 'enamel-chart';

  // ---- chips ------------------------------------------------------------------------------------------------
  function makeChips() {
    const bite = (i) => {
      const side = (i * 7 + 3) % 4; const t = 0.2 + 0.6 * hash(i * 5 + 1); const w = 96; const h = 120; const inset = 2.6 + hash(i + 70) * 1.2; const r = 3.4 + hash(i + 80) * 2.2;
      const x = side === 0 ? t * w : side === 1 ? w - inset : side === 2 ? t * w : inset; const y = side === 0 ? inset : side === 1 ? 0.3 * h + t * 0.6 * h : side === 2 ? h - inset : 0.3 * h + t * 0.6 * h;
      return { fx: x / w, fy: y / h, r, rel: [[0, 0, 1], [(hash(i + 90) - 0.5) * 6, (hash(i + 91) - 0.5) * 6, 0.62], [(hash(i + 92) - 0.5) * 8, (hash(i + 93) - 0.5) * 8, 0.5]] };
    };
    chips = CHIPS.map(([name, hex], i) => {
      const rgb = hexRgb(hex); const ink = inkFor(rgb);
      const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'mt-enamel-chart__chip'; btn.setAttribute('role', 'radio'); btn.setAttribute('aria-checked', 'false'); btn.setAttribute('aria-label', name); btn.dataset.i = i; btn.dataset.name = name; btn.tabIndex = -1;
      btn.style.setProperty('--ink-chip', rgbHex(ink));
      const mk = (tag, cls, parent) => { const e = document.createElement(tag); e.className = `mt-enamel-chart__${cls}`; parent.append(e); return e; };
      const far = mk('i', 'shadow mt-enamel-chart__shadow--far', btn); const near = mk('i', 'shadow mt-enamel-chart__shadow--near', btn);
      const hang = mk('span', 'hang', btn); const face = mk('canvas', 'enamel', hang); face.setAttribute('aria-hidden', 'true');
      const gloss = mk('span', 'gloss', hang); const glossFace = mk('canvas', 'glossface', gloss); glossFace.setAttribute('aria-hidden', 'true');
      const print = mk('span', 'print', hang); print.setAttribute('aria-hidden', 'true'); const amt = mk('b', 'amt', print); const role = mk('i', 'role', print); const label = mk('span', 'tag', print); label.textContent = name;
      const lit = mk('i', 'lit', hang); const dim = mk('i', 'dim', hang); mk('i', 'hole', hang);
      const c = { i, name, rgb, ink, btn, hang, print, face, gloss, glossFace, lit, dim, near, far, amt, role, bite: bite(i), seed: i * 131 + 17,
        p: 0, pv: 0, r: 0, rv: 0, z: 0, zv: 0, dimV: 0, T: { p: 0, z: 0, dim: 0 }, wait: 0, next: null, rest: (hash(i * 3 + 2) - 0.5) * 1.1, hover: 0, ready: false, shadowKey: '' };
      on(btn, 'click', () => choose(i, true));
      on(btn, 'pointerenter', () => { c.hover = 1; run(); }); on(btn, 'pointerleave', () => { c.hover = 0; run(); });
      return c;
    });
    E.chips.replaceChildren(...chips.map((c) => c.btn));
    chips[pick].btn.tabIndex = 0;
  }

  // ---- layout: sizes the canvases, paints the board and every chip ------------------------------------------------
  function colours() {
    root.style.removeProperty('--ink');
    const s = getComputedStyle(root);
    steelRgb = rgbOf(s.getPropertyValue('--ground'), steelRgb);
    const inkCss = rgbOf(s.getPropertyValue('--ink'), [232, 228, 218]);
    const safe = contrast(inkCss, steelRgb) >= 4.5 ? null : inkFor(steelRgb);
    if (safe) root.style.setProperty('--ink', rgbHex(safe));
  }
  function layout() {
    const cw = root.clientWidth; const chh = root.clientHeight; if (cw < 40 || chh < 40) return;
    sc = Math.min(devicePixelRatio || 1, 2);
    const key = `${cw}x${chh}@${sc}:${steelRgb.join()}`;
    if (key !== steelKey) { steelKey = key; paintSteel(E.steel, cw, chh, sc, steelRgb); }
    const b = chips[0].btn; const w = b.offsetWidth; const h = b.offsetHeight; if (w < 20 || h < 20) return;
    if (!shape || shape.w !== w || shape.h !== h || shape.sc !== sc) {
      shape = buildShape(w, h, sc);
      chips.forEach((c) => { c.ready = false; c.btn.dataset.ready = c.btn.dataset.ready === 'yes' ? 'yes' : 'no'; });
      queue = chips.slice(); schedulePaint();
    }
  }
  function schedulePaint() { if (!paintFrame && queue.length) paintFrame = requestAnimationFrame(paintSome); }
  function paintSome() {
    paintFrame = 0; if (!shape) return;
    if (!shape.glossDone) { const g = document.createElement('canvas'); paintGloss(g, shape); shape.glossMaster = g; shape.glossDone = true; }
    const t0 = performance.now(); const rootBox = root.getBoundingClientRect();
    while (queue.length && performance.now() - t0 < 14) {
      const c = queue.shift(); const bb = c.btn.getBoundingClientRect();
      const lamp = 0.78 + 0.42 * pool(bb.x - rootBox.x + bb.width / 2, bb.y - rootBox.y + bb.height / 2, rootBox.width, rootBox.height);
      const bx = c.bite.fx * shape.w; const by = c.bite.fy * shape.h;
      const parts = c.bite.rel.map(([dx, dy, k]) => [bx + dx, by + dy, c.bite.r * k]);
      paintChip(c.face, shape, c.rgb, { x: bx, y: by, reach: c.bite.r + 14, parts }, c.seed, lamp);
      c.glossFace.width = shape.pw; c.glossFace.height = shape.rows; c.glossFace.getContext('2d').drawImage(shape.glossMaster, 0, 0);
      const padCss = shape.pad / shape.sc; c.gloss.style.setProperty('--pad', `${padCss}px`);
      c.ready = true; c.btn.dataset.ready = 'yes';
    }
    schedulePaint();
  }

  // ---- movement: every chip hangs on its hook as a damped pendulum -----------------------------------------------
  const rolePose = (role) => {
    const sw = o.swing / 100;
    if (role === 'far') return { p: 0, z: -18, dim: 0.52 };
    const [p, z] = FORWARD[role]; return { p: p * sw, z: z * sw, dim: role === 'kin' ? 0.1 : 0 };
  };
  function setRoles(start = true) {
    const mix = MIXES[table()[mixNo]]; const names = mix.slice(0, 4); const members = new Set(names.map((n) => ix[n]));
    const all = new Set(table().flatMap((id) => MIXES[id].slice(0, 4).map((n) => ix[n])));
    chips.forEach((c) => {
      const role = c.i === pick ? 'pick' : members.has(c.i) ? 'mix' : all.has(c.i) ? 'kin' : 'far';
      const slot = names.indexOf(c.name);
      c.slot = slot; c.roleKey = role; c.btn.dataset.role = role;
      c.amt.textContent = slot >= 0 ? String(mix[4][slot]) : ''; c.role.textContent = slot >= 0 ? ROLES[slot] : '';
      c.btn.style.zIndex = role === 'pick' ? 4 : role === 'mix' ? 3 : role === 'kin' ? 2 : 1;
      const next = rolePose(role);
      if (!start) { c.next = null; Object.assign(c.T, next); return; }
      c.wait = calm.matches ? 0 : ringDist(pick, c.i) * 0.05; c.next = next;
      if (role === 'pick' || role === 'mix') c.kick = (hash(c.i * 11 + pick * 7) < 0.5 ? -1 : 1) * (28 + 20 * hash(c.i + pick));
    });
  }
  function step(c, dt) {
    if (c.next) { c.wait -= dt; if (c.wait <= 0) { const prev = c.T.p; Object.assign(c.T, c.next); c.next = null; if (c.kick && c.T.p > prev + 3) c.rv += c.kick; c.kick = 0; } }
    const tp = c.T.p + (c.hover ? 5 * (o.swing / 100 + 0.35) : 0);
    const w = 11.5 + 1.6 * hash(c.i + 4); const zt = 2 * 0.42 * w; const sub = 3; const h = dt / sub;
    for (let n = 0; n < sub; n++) {
      c.pv += (-(w * w) * (c.p - tp) - zt * c.pv) * h; c.p += c.pv * h;
      c.zv += (-(150) * (c.z - c.T.z) - 2 * 0.8 * 12 * c.zv) * h; c.z += c.zv * h;
      c.rv += (-(8.5 * 8.5) * c.r - 2 * 0.13 * 8.5 * c.rv) * h; c.r += c.rv * h;
    }
    c.dimV += (c.T.dim - c.dimV) * (1 - Math.exp(-dt * 9));
  }
  const settled = (c) => !c.next && Math.abs(c.p - (c.T.p + (c.hover ? 5 * (o.swing / 100 + 0.35) : 0))) < 0.03 && Math.abs(c.pv) < 0.05 && Math.abs(c.r) < 0.03 && Math.abs(c.rv) < 0.05 && Math.abs(c.z - c.T.z) < 0.05 && Math.abs(c.zv) < 0.1 && Math.abs(c.dimV - c.T.dim) < 0.002;
  function draw(c) {
    const p = c.p; const lift = clamp((c.z + p * 1.1) / 60, -0.4, 1.3); const sa = Math.sin(clamp(p, -5, 60) * (Math.PI / 180));
    c.hang.style.transform = `translateZ(${c.z.toFixed(2)}px) rotateX(${p.toFixed(3)}deg) rotateZ(${(c.r + c.rest).toFixed(3)}deg)`;
    const slide = shape ? clamp(sa * shape.slideK, 0, shape.pad / shape.sc) : 0;
    c.gloss.style.setProperty('--slide', `${slide.toFixed(2)}px`);
    c.lit.style.opacity = (clamp(sa / 0.45, 0, 1) * 0.55).toFixed(3);
    c.dim.style.opacity = c.dimV.toFixed(3); c.print.style.setProperty('--t', clamp(c.dimV / 0.3).toFixed(3));
    const k = Math.max(lift, 0);
    c.near.style.transform = `translate(${(1.2 + k * 5).toFixed(2)}px, ${(2 + k * 8).toFixed(2)}px)`; c.near.style.opacity = clamp(0.85 - k * 0.5 + (lift < 0 ? -lift * 0.3 : 0), 0.2, 1).toFixed(3);
    c.far.style.transform = `translate(${(3 + k * 11).toFixed(2)}px, ${(5 + k * 20).toFixed(2)}px) scale(${(1 + k * 0.04).toFixed(3)})`; c.far.style.opacity = clamp(0.3 + k * 0.22 - (lift < 0 ? -lift * 0.5 : 0), 0.05, 0.55).toFixed(3);
  }

  // ---- the shop: a new coat is rolled on from the upper left ------------------------------------------------------
  function fitSign(text) {
    const m = E.measure; m.textContent = text || ' ';
    for (const st of [125, 112, 100, 90, 80, 70, 60, 50]) {
      m.style.fontStretch = `${st}%`; let w = 0; try { w = m.getComputedTextLength() || 0; } catch { w = 0; }
      if (!w) w = (text.length || 1) * 62;
      const size = Math.min(SIGN.cap, (SIGN.max / w) * 100);
      if (size >= SIGN.minSize || st === 50) { const s = Math.max(9, size); return { text, stretch: st, size: s, w: (w * s) / 100 / s * (s / 1) / 1 * 1 }; }
    }
    return { text, stretch: 50, size: 12, w: 100 };
  }
  const mixNow = () => MIXES[table()[mixNo]];
  function paintShop(immediate) {
    const g = buildShop(mixNow(), sign);
    const now = performance.now();
    if (immediate || calm.matches || !layerList.length || !seen) { layerList.forEach((l) => { l.g.remove(); l.clip?.remove(); l.edge?.remove(); }); layerList = [{ g, done: true }]; E.layers.append(g); return; }
    const id = `${uid}-wipe${++clipCount}`; const defs = E.shop.querySelector('defs'); const cp = el('clipPath', { id }, defs); const path = el('path', { d: '' }, cp);
    g.setAttribute('clip-path', `url(#${id})`); E.layers.append(g);
    const edge = el('path', { d: '', fill: 'none', stroke: '#fff', 'stroke-width': 2.2, 'stroke-linecap': 'round', opacity: 0 }, E.layers);
    layerList.push({ g, clip: cp, path, edge, t0: now + 130, dur: 760, done: false });
    run();
  }
  const sweepD = (c) => { const k = 0.3; return `M-20 -20H320V${(c - k * 320).toFixed(1)}L-20 ${(c + k * 20).toFixed(1)}Z`; };
  function stepShop(now) {
    let busy = false;
    for (let n = layerList.length - 1; n >= 0; n--) {
      const l = layerList[n]; if (l.done) continue; busy = true;
      const t = clamp((now - l.t0) / l.dur); const e = ease(t); const c = -30 + e * 560;
      l.path.setAttribute('d', sweepD(c)); const ex = sweepD(c).match(/V([\d.-]+)L-20 ([\d.-]+)/); l.edge.setAttribute('d', `M-5 ${(c + 1.5).toFixed(1)}L305 ${(c - 93).toFixed(1)}`);
      l.edge.setAttribute('opacity', (0.5 * Math.sin(Math.PI * t) ** 0.7).toFixed(3));
      if (t >= 1) { layerList.slice(0, n).forEach((x) => { x.g.remove(); x.clip?.remove(); x.edge?.remove(); }); layerList = layerList.slice(n); l.g.removeAttribute('clip-path'); l.clip.remove(); l.edge.remove(); l.done = true; }
    }
    return busy;
  }

  // ---- numbers, tabs and words --------------------------------------------------------------------------------
  const sizeOf = (a) => 10 + 46 * (a / 100) ** 0.6;
  function showReadout(first) {
    const mix = mixNow(); const am = mix[4]; const names = mix.slice(0, 4);
    E.why.textContent = mix[5]; E.feel.textContent = `Feels ${mix[6]}. Suits ${mix[7]}.`;
    E.strip.replaceChildren(...am.map((a, n) => { const s = document.createElement('i'); s.style.flexGrow = a; s.style.setProperty('--c', rgbHex(hexRgb(CHIPS[ix[names[n]]][1]))); s.dataset.picked = names[n] === CHIPS[pick][0] ? 'yes' : 'no'; return s; }));
    E.amounts.replaceChildren(...am.map((a, n) => {
      const li = document.createElement('li'); li.dataset.picked = names[n] === CHIPS[pick][0] ? 'yes' : 'no';
      const num = document.createElement('b'); num.textContent = String(first || calm.matches ? a : Math.round(shown[n])); num.style.fontSize = `${sizeOf(first ? a : shown[n]).toFixed(1)}px`;
      const role = document.createElement('span'); role.textContent = ROLES[n]; const chip = document.createElement('i'); chip.textContent = names[n]; chip.style.setProperty('--c', CHIPS[ix[names[n]]][1]);
      li.append(num, role, chip); return li;
    }));
    numEls = [...E.amounts.querySelectorAll('b')]; aim = am.slice(); if (first || calm.matches) shown = am.slice();
    [...E.mixes.children].forEach((b, n) => { b.setAttribute('aria-pressed', String(n === mixNo)); b.dataset.on = n === mixNo ? 'yes' : 'no'; });
    const checked = names.map((n, k) => `${ROLES[k].toLowerCase()} ${n} ${am[k]}`).join(', ');
    E.status.textContent = `${CHIPS[pick][0]}, mix ${mixNo + 1} of 3. ${checked}. ${mix[5]} Feels ${mix[6]}. Suits ${mix[7]}.`;
    root.setAttribute('aria-label', 'What goes with what');
  }
  function buildTabs() {
    E.mixes.replaceChildren(...[0, 1, 2].map((n) => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'mt-enamel-chart__mix'; b.setAttribute('aria-label', `Mix ${n + 1}`); b.setAttribute('aria-pressed', 'false');
      const num = document.createElement('b'); num.textContent = String(n + 1); const mini = document.createElement('span'); mini.className = 'mt-enamel-chart__mini';
      b.append(num, mini); on(b, 'click', () => { mixNo = n; apply(true); }); return b;
    }));
  }
  function tabsFor() {
    [...E.mixes.children].forEach((b, n) => {
      const mix = MIXES[table()[n]]; const mini = b.querySelector('.mt-enamel-chart__mini');
      mini.replaceChildren(...mix[4].map((a, k) => { const s = document.createElement('i'); s.style.flexGrow = a; s.style.setProperty('--c', CHIPS[ix[mix[k]]][1]); return s; }));
    });
  }

  // ---- state --------------------------------------------------------------------------------------------------
  function apply(user = false) {
    tabsFor(); setRoles(true); showReadout(false);
    chips.forEach((c) => { const on1 = c.i === pick; c.btn.setAttribute('aria-checked', String(on1)); c.btn.tabIndex = on1 ? 0 : -1; });
    paintShop(false); run();
  }
  function choose(i, user = false) { pick = clamp(i, 0, CHIPS.length - 1); apply(user); }
  function key(e) {
    const to = { ArrowRight: pick + 1, ArrowDown: pick + 5, ArrowLeft: pick - 1, ArrowUp: pick - 5, Home: 0, End: 19 }[e.key];
    if (to === undefined || to < 0 || to > 19) { if (to !== undefined) e.preventDefault(); return; }
    e.preventDefault(); choose(to, true); chips[pick].btn.focus();
  }
  function keyMix(e) {
    const to = { ArrowRight: mixNo + 1, ArrowDown: mixNo + 1, ArrowLeft: mixNo - 1, ArrowUp: mixNo - 1, Home: 0, End: 2 }[e.key];
    if (to === undefined) return; e.preventDefault(); mixNo = clamp(to, 0, 2); apply(true); E.mixes.children[mixNo].focus();
  }

  // ---- the loop: runs only while something moves ------------------------------------------------------------------
  function tick(now) {
    const dt = Math.min(0.034, (now - last) / 1000 || 0.016); last = now; let busy = false;
    for (const c of chips) { if (!c.ready && !c.next && settled(c)) continue; if (settled(c) && !c.next) { if (c.p !== c.T.p + (c.hover ? 5 * (o.swing / 100 + 0.35) : 0)) { c.p = c.T.p; c.pv = 0; c.r = 0; c.rv = 0; c.z = c.T.z; c.zv = 0; c.dimV = c.T.dim; draw(c); } continue; } step(c, dt); draw(c); busy = true; }
    if (stepShop(now)) busy = true;
    let moving = false; shown = shown.map((v, n) => { const nv = v + (aim[n] - v) * (1 - Math.exp(-dt * 12)); if (Math.abs(aim[n] - nv) > 0.4) moving = true; return Math.abs(aim[n] - nv) <= 0.4 ? aim[n] : nv; });
    numEls.forEach((b, n) => { b.textContent = String(Math.round(shown[n])); b.style.fontSize = `${sizeOf(shown[n]).toFixed(1)}px`; });
    frame = busy || moving ? requestAnimationFrame(tick) : 0;
  }
  function run() {
    if (calm.matches || !seen) { chips.forEach((c) => { if (c.next) { Object.assign(c.T, c.next); c.next = null; } c.p = c.T.p + (c.hover ? 5 * (o.swing / 100 + 0.35) : 0); c.pv = 0; c.r = 0; c.rv = 0; c.z = c.T.z; c.zv = 0; c.dimV = c.T.dim; draw(c); }); layerList.forEach((l) => { if (!l.done) { l.t0 = -1e9; } }); stepShop(performance.now()); shown = aim.slice(); numEls.forEach((b, n) => { b.textContent = String(aim[n]); b.style.fontSize = `${sizeOf(aim[n]).toFixed(1)}px`; }); return; }
    if (!frame) { last = performance.now(); frame = requestAnimationFrame(tick); }
  }

  // ---- start ---------------------------------------------------------------------------------------------------
  E.measure = el('text', { 'font-family': 'Saira, sans-serif', 'font-weight': 800, 'font-size': 100, visibility: 'hidden', x: 0, y: -400 }, E.shop);
  makeChips(); buildTabs(); colours();
  on(E.chips, 'keydown', key); on(E.mixes, 'keydown', keyMix);
  const readSign = () => { const t = (E.source?.textContent || '').trim().slice(0, 60); if (t !== rawText || !sign.text) { rawText = t; sign = fitSign(t || ' '); return true; } return false; };
  readSign(); layout(); tabsFor(); setRoles(false); showReadout(true);
  chips.forEach((c) => { c.btn.setAttribute('aria-checked', String(c.i === pick)); c.btn.tabIndex = c.i === pick ? 0 : -1; draw(c); });
  paintShop(true);
  const size = new ResizeObserver(() => { layout(); }); size.observe(root);
  const sight = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) { layout(); run(); } }); sight.observe(root);
  if (document.fonts) { document.fonts.ready.then(() => { if (!off.signal.aborted && readSign()) { paintShop(true); } }); on(document.fonts, 'loadingdone', () => { if (readSign()) paintShop(true); }); }
  // the first coat: the board settles once it is on screen
  const opening = () => { setRoles(true); chips.forEach((c) => { c.wait += 0.25; }); run(); };
  requestAnimationFrame(() => { if (!off.signal.aborted) opening(); });

  return {
    update(next = {}) {
      const before = `${o.chip}|${o.mix}|${o.swing}`; o = { ...o, ...next };
      colours(); layout();
      const textChanged = readSign();
      if (`${o.chip}|${o.mix}|${o.swing}` !== before) { pick = Math.max(0, ix[o.chip] ?? pick); mixNo = clamp(Math.round(o.mix) - 1, 0, 2); apply(); }
      else if (textChanged) paintShop(true);
    },
    replay() { opening(); paintShop(false); },
    destroy() {
      off.abort(); size.disconnect(); sight.disconnect(); cancelAnimationFrame(frame); cancelAnimationFrame(paintFrame);
      E.chips.replaceChildren(); E.mixes.replaceChildren(); E.strip.replaceChildren(); E.amounts.replaceChildren(); E.layers.replaceChildren();
      E.shop.querySelectorAll('clipPath, text[visibility]').forEach((n) => n.remove());
      E.why.textContent = ''; E.feel.textContent = ''; E.status.textContent = ''; E.steel.width = 0; E.steel.height = 0; root.style.removeProperty('--ink'); root.removeAttribute('aria-label');
      shape = null; chips = []; layerList = [];
    },
  };
}
