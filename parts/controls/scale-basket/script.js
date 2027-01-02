// Scale basket: a shop scale you load. Everything physical here is timing: things fall onto the pan, the pan sinks and bounces, the needle swings past the total and settles on it.
const STEP = 0.004;                                        // physics step, seconds
const FLOOR_V = 38.8;                                      // the pan floor, in screen units above the foot of the scale
const SWEEP = 300;                                         // degrees from empty to full, centred on the top
const CAPS = { 20: [0.5, 5], 40: [1, 5], 60: [1, 10] };    // small tick, label step
const DEFAULT_GOODS = 'Lemon 0.70, Loaf 4.20, Jam 5.50, Pear 1.10, Candle 8.00';
const START = [2, 1, 1, 1, 2];
const SLOT = [[[7.3, -2.2, 0], [3.9, -2.9, 0]], [[-3.2, -2, 0], [-3, -2, 6.6]], [[1.6, 1.9, 0], [4.9, 3, 0]], [[8.2, 1.2, 0], [5.8, -0.2, 0]], [[-7, 1.7, 0], [-3.9, 3, 0]]];
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const NS = 'http://www.w3.org/2000/svg';

export function mount(root, options = {}) {
  let o = { cap: 40, currency: '$', goods: DEFAULT_GOODS, weight: 60, ...options };
  const C = 'mt-scale-basket__';
  const q = (n) => root.querySelector('.' + C + n);
  const qa = (n) => [...root.querySelectorAll('.' + C + n)];
  const stage = q('stage'); const scaleEl = q('scale'); const rig = q('rig'); const panEl = q('pan'); const panImg = panEl.querySelector('.' + C + 'spr');
  const pshadow = q('pshadow'); const needle = q('needle'); const nshrot = q('nshrot'); const printG = q('printg'); const sum = q('sum'); const symEl = q('sym'); const numEl = q('num'); const counts = qa('count'); const note = q('note'); const capt = q('capt'); const live = q('live');
  const poseEls = qa('pose'); const lis = qa('good'); const items = qa('item'); const title = q('title');
  const picks = qa('pick'); const inputs = qa('qty'); const minus = qa('minus'); const plus = qa('plus'); const nameEls = qa('name'); const priceEls = qa('price'); const plots = qa('plot');
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const off = new AbortController();
  const on = (el, type, fn, more) => el.addEventListener(type, fn, { signal: off.signal, ...more });
  const printOriginal = printG.cloneNode(true);

  let names = []; let cents = []; let capC = 4000;
  const qty = [...START]; const want = [...START];
  let bu = 12; let gu = 8; let numSig = '';
  let shown = 0;
  const pan = { x: 0, v: 0, t: 0 };
  const nd = { x: 0, v: 0, t: 0 };
  const it = items.map((el) => ({ el, i: +el.dataset.i, c: +el.dataset.c, ux: +el.dataset.x, vy: +el.dataset.y, e: +el.dataset.e, more: el.querySelector('.' + C + 'more'), on: !el.hidden, y: 0, v: 0, dx: 0, dxv: 0, sq: 0, sqv: 0, hop: 0, hv: 0, falling: false, leave: -1, dirty: true }));
  let pend = []; let simT = 0; let raf = 0; let last = 0; let acc = 0; let drag = null; let ignoreClick = false; let noteTimer = 0; let liveTimer = 0; let rnd = 7;
  const rand = () => { rnd = (rnd * 16807) % 2147483647; return rnd / 2147483647; };

  // ---- the list: names and prices come from one line of text ----------------------------------------------------------
  function parseGoods() {
    const want = String(o.goods || '').split(',').map((s) => s.trim()).filter(Boolean); const def = DEFAULT_GOODS.split(',').map((s) => s.trim());
    names = []; cents = [];
    for (let i = 0; i < 5; i++) {
      const rx = /^(.*?)[\s:=]*([0-9]+(?:[.,][0-9]+)?)\s*$/; const d = rx.exec(def[i]); const m = want[i] ? rx.exec(want[i]) : d;
      const nm = m ? m[1].trim() : want[i]; const pr = m ? m[2] : d[2];
      names.push((nm || d[1]).slice(0, 16)); cents.push(Math.max(1, Math.round(parseFloat(pr.replace(',', '.')) * 100)));
    }
    const c = Number(o.cap); capC = (CAPS[c] ? c : 40) * 100;
  }
  const cur = () => String(o.currency == null ? '$' : o.currency).slice(0, 3);
  const money = (c) => cur() + (c / 100).toFixed(2);
  const total = (a = qty) => a.reduce((s, n, i) => s + n * cents[i], 0);
  const maxFor = (i) => clamp(Math.floor((capC - (total() - qty[i] * cents[i])) / cents[i] + 1e-9), 0, 99);
  const angleFor = (c) => -SWEEP / 2 + SWEEP * clamp(c / capC, 0, 1);
  const sinkFor = (c) => 0.5 + 3.0 * clamp(c / capC, 0, 1);

  // ---- the print on the dial ----------------------------------------------------------------------------------------
  function el(name, attrs, text) { const n = document.createElementNS(NS, name); for (const k in attrs) n.setAttribute(k, attrs[k]); if (text != null) n.textContent = text; return n; }
  function drawPrint() {
    const cap = capC / 100; const [minor, lab0] = CAPS[cap] || CAPS[40];
    const numFs = Math.max(1.75, 14.5 / bu); const showNums = numFs < 2.5; const labelStep = bu < 7 ? lab0 * 2 : lab0;
    const sig = [cap, bu < 7, showNums, numFs.toFixed(2), cur()].join('|'); if (sig === numSig) return; numSig = sig;
    printG.replaceChildren();
    const pol = (r, v) => { const a = (-SWEEP / 2 + SWEEP * v / cap) * Math.PI / 180; return [r * Math.sin(a), -r * Math.cos(a)]; };
    const zone = pol(10.1, cap * 0.9); const zEnd = pol(10.1, cap);
    printG.appendChild(el('path', { d: `M${zone[0].toFixed(3)} ${zone[1].toFixed(3)} A10.1 10.1 0 0 1 ${zEnd[0].toFixed(3)} ${zEnd[1].toFixed(3)}`, fill: 'none', stroke: '#d6331a', 'stroke-width': '.34', 'stroke-linecap': 'butt' }));
    for (let v = 0; v <= cap + 1e-6; v += minor) {
      const big = Math.abs(v / lab0 - Math.round(v / lab0)) < 1e-6; const lab = Math.abs(v / labelStep - Math.round(v / labelStep)) < 1e-6;
      const [x1, y1] = pol(9.85, v); const [x2, y2] = pol(lab ? 8.3 : big ? 8.7 : 9.25, v);
      printG.appendChild(el('line', { x1: x1.toFixed(3), y1: y1.toFixed(3), x2: x2.toFixed(3), y2: y2.toFixed(3), stroke: 'var(--print)', 'stroke-width': lab ? '.26' : big ? '.17' : '.1', 'stroke-linecap': 'butt' }));
      if (lab && showNums) { const [tx, ty] = pol(6.55, v); printG.appendChild(el('text', { x: tx.toFixed(3), y: ty.toFixed(3), dy: '.35em', 'text-anchor': 'middle', 'font-size': numFs.toFixed(2) }, String(Math.round(v * 10) / 10))); }
    }
    const fs2 = Math.max(1.3, 14.5 / bu);
    const cl = cur().length; printG.appendChild(el('text', { x: 0, y: 6.7, dy: '.35em', 'text-anchor': 'middle', 'font-size': (2.4 / Math.max(1, cl * 0.62)).toFixed(2), 'font-weight': '800' }, cur()));
    if (fs2 < 1.55 && cl < 2) printG.appendChild(el('text', { x: 0, y: 8.45, dy: '.35em', 'text-anchor': 'middle', 'font-size': fs2.toFixed(2), 'font-weight': '700', 'letter-spacing': '.06em' }, 'SAMPLE'));
  }

  // ---- sizes: from the layout, never from where the box is on screen ---------------------------------------------------
  function measure() {
    bu = (parseFloat(getComputedStyle(scaleEl).width) || 444) / 37;
    const p = plots[0]; gu = (p ? parseFloat(getComputedStyle(p).height) : 120) / 15.2 || 8;
    drawPrint(); fitLabels(); paint(true);
  }
  function fitText(e, min) {
    if (!e || !e.offsetWidth) return; let s = 92; e.style.fontStretch = s + '%';
    while (e.scrollWidth > e.clientWidth && s > min) { s -= 6; e.style.fontStretch = s + '%'; }
  }
  function fitLabels() { nameEls.forEach((e) => fitText(e, 50)); if (title && !title.hidden && title.textContent.trim()) { title.style.maxWidth = '100%'; title.style.overflow = 'hidden'; title.style.textOverflow = 'ellipsis'; title.style.whiteSpace = 'nowrap'; title.style.display = 'block'; fitText(title, 40); } }

  // ---- text state ---------------------------------------------------------------------------------------------------
  function labels() {
    nameEls.forEach((e, i) => { e.textContent = names[i]; }); priceEls.forEach((e, i) => { e.textContent = money(cents[i]); });
    picks.forEach((b, i) => b.setAttribute('aria-label', `Add one ${names[i].toLowerCase()}`)); minus.forEach((b, i) => b.setAttribute('aria-label', `Remove one ${names[i].toLowerCase()}`)); plus.forEach((b, i) => b.setAttribute('aria-label', `Add one ${names[i].toLowerCase()}`)); inputs.forEach((b, i) => b.setAttribute('aria-label', `${names[i]} quantity`));
    capt.textContent = cur() + (capC / 100);
  }
  function syncUi() {
    for (let i = 0; i < 5; i++) {
      if (document.activeElement !== inputs[i]) inputs[i].value = String(qty[i]); counts[i].textContent = String(qty[i]);
      const full = qty[i] >= maxFor(i); plus[i].setAttribute('aria-disabled', full ? 'true' : 'false'); minus[i].setAttribute('aria-disabled', qty[i] ? 'false' : 'true'); 
      const first = it.find((r) => r.i === i && r.c === 0); if (first.more) { first.more.hidden = qty[i] < 3; first.more.textContent = 'x' + qty[i]; }
    }
  }
  function announce() {
    clearTimeout(liveTimer);
    liveTimer = setTimeout(() => { const parts = qty.map((n, i) => (n ? `${n} ${names[i].toLowerCase()}` : '')).filter(Boolean); live.textContent = `Total ${money(total())}${parts.length ? ': ' + parts.join(', ') : ', the pan is empty'}.`; }, 650);
  }
  // how wide the total is, in its own size, so it can be set as large as the wall allows
  const lengthOf = () => sum.style.setProperty('--len', (symEl.textContent.length * 0.33 + numEl.textContent.length * 0.47 + 0.08).toFixed(2));
  function setSum() {
    symEl.textContent = cur(); numEl.textContent = (shown / 100).toFixed(2); lengthOf(); sum.classList.remove('is-hit'); void sum.offsetWidth; if (!calm.matches) sum.classList.add('is-hit');
  }
  function flash(msg, hard) {
    clearTimeout(noteTimer); note.firstChild.textContent = msg; note.classList.toggle('is-full', !!hard);
    noteTimer = setTimeout(() => { note.firstChild.textContent = 'Sample prices. The scale is full at '; note.classList.remove('is-full'); }, 2200);
  }

  // ---- change the basket ----------------------------------------------------------------------------------------------
  function impact(i, price) {
    shown = total(); nd.t = angleFor(shown); pan.t = sinkFor(shown); setSum();
    const d = nd.t - nd.x; nd.v += clamp(d, -90, 90) * 2.3;
    pan.v += 7 + 2.4 * Math.sqrt(Math.max(price, 20) / 100);
    for (const r of it) if (r.on && !r.falling && r.leave < 0) { r.hv = bu * (7 + rand() * 6); }
    kick();
  }
  function spawn(i, c, delay, dx, y) { pend.push({ at: simT + delay, i, c, dx: dx || 0, y: y == null ? 60 : y }); kick(); }
  function setQty(i, n, from) {
    n = clamp(Math.round(n) || 0, 0, maxFor(i)); const old = qty[i]; if (n === old) { syncUi(); return; }
    qty[i] = want[i] = n;
    if (calm.matches) { for (const r of it) if (r.i === i) { r.on = qty[i] > r.c; r.el.hidden = !r.on; r.dirty = true; } shown = total(); nd.x = nd.t = angleFor(shown); pan.x = pan.t = sinkFor(shown); setSum(); paint(true); syncUi(); announce(); return; }
    if (n > old) {
      let k = 0; let first = true;
      for (let c = old; c < n && c < 2; c++) { const r = it.find((x) => x.i === i && x.c === c); r.on = false; r.leave = -1; spawn(i, c, k * 0.085, from ? from.dx : 0, from ? from.y : 60); k++; first = false; }
      if (first) { const r = it.find((x) => x.i === i && x.c === 1); r.sq = -0.1; r.sqv = 1.2; impact(i, cents[i]); }
    } else {
      for (const r of it) if (r.i === i && r.on && r.c >= n && r.leave < 0) { r.leave = 0; }
      shown = total(); nd.t = angleFor(shown); pan.t = sinkFor(shown); setSum(); kick();
    }
    syncUi(); announce();
  }
  function deny(i) {
    pan.v += 6; for (const r of it) if (r.on) r.hv = bu * 5; flash(`The scale is full at ${cur()}${capC / 100}.`, true); live.textContent = `The scale is full at ${cur()}${capC / 100}.`; kick();
  }

  // ---- drawing -------------------------------------------------------------------------------------------------------
  function paintNeedle() {
    const a = nd.x; needle.style.transform = nshrot.style.transform = `rotate(${a.toFixed(3)}deg)`;
    const t = clamp(a / 150, -1, 1); const w = t < 0 ? [-t, 1 + t, 0] : [0, 1 - t, t]; const best = w[1] >= Math.max(w[0], w[2]) ? 1 : (w[0] > w[2] ? 0 : 2);
    poseEls.forEach((p, k) => { const op = k === best ? 1 : w[k] / (w[k] + w[best]); p.style.opacity = op.toFixed(3); p.style.zIndex = k === best ? 1 : 2; });
  }
  function paint(force) {
    panEl.style.transform = `translateY(${(pan.x * bu).toFixed(2)}px)`; pshadow.style.transform = `translate(${(-2.09 * pan.x * bu).toFixed(2)}px, ${(0.198 * pan.x * bu).toFixed(2)}px)`;
    paintNeedle();
    for (const r of it) {
      if (!r.on && !force && !r.dirty) continue; r.dirty = false;
      if (!r.on) { r.el.hidden = true; continue; }
      const k = r.leave >= 0 ? r.leave : 0; const lift = r.leave >= 0 ? k * 2.2 * bu : 0;
      const x = r.ux * bu + r.dx; const y = -(r.vy + r.e) * bu - r.y - r.hop - lift; const sy = 1 + r.sq; const sx = 1 - r.sq * 0.7;
      r.el.style.transform = `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) scale(${sx.toFixed(3)}, ${sy.toFixed(3)})`; r.el.style.opacity = r.leave >= 0 ? String(1 - k) : ''; r.el.hidden = false;
    }
  }

  // ---- the physics ---------------------------------------------------------------------------------------------------
  function spring(s, target, w, z, dt) { const a = -w * w * (s.x - target) - 2 * z * w * s.v; s.v += a * dt; s.x += s.v * dt; }
  function step(dt) {
    simT += dt;
    for (let n = pend.length - 1; n >= 0; n--) {
      const p = pend[n]; if (p.at > simT) continue; pend.splice(n, 1);
      const r = it.find((x) => x.i === p.i && x.c === p.c); r.on = true; r.falling = true; r.leave = -1; r.y = p.y; r.v = 0; r.dx = p.dx; r.dxv = 0; r.sq = 0; r.sqv = 0; r.hop = 0; r.hv = 0; r.el.hidden = false;
    }
    spring(pan, pan.t, 21, 0.27, dt);
    spring(nd, nd.t, 15.4 - 0.07 * clamp(o.weight, 0, 100), 0.42, dt);
    for (const r of it) {
      if (!r.on) continue;
      if (r.leave >= 0) { r.leave += dt / 0.16; if (r.leave >= 1) { r.on = false; r.leave = -1; r.dirty = true; } continue; }
      if (r.falling) {
        r.v += 3000 * dt; r.y -= r.v * dt; const w = 14; r.dxv += (-w * w * r.dx - 2 * w * r.dxv) * dt; r.dx += r.dxv * dt;
        if (r.y <= 0) { r.y = 0; r.falling = false; r.dx = 0; r.sq = -0.17; r.sqv = 0.9; impact(r.i, cents[r.i]); }
      }
      if (r.sq || r.sqv) { r.sqv += (-1500 * r.sq - 2 * 0.3 * 38.7 * r.sqv) * dt; r.sq += r.sqv * dt; if (Math.abs(r.sq) < 0.0006 && Math.abs(r.sqv) < 0.01) { r.sq = 0; r.sqv = 0; } }
      if (r.hop || r.hv) { r.hv -= bu * 60 * dt; r.hop += r.hv * dt; if (r.hop <= 0 && r.hv < 0) { r.hop = 0; r.hv = 0; } }
    }
  }
  function resting() {
    if (pend.length || drag && drag.moved) return false;
    if (Math.abs(pan.x - pan.t) > 0.004 || Math.abs(pan.v) > 0.05) return false;
    if (Math.abs(nd.x - nd.t) > 0.03 || Math.abs(nd.v) > 0.6) return false;
    return !it.some((r) => r.on && (r.falling || r.leave >= 0 || r.sq || r.hop || r.hv));
  }
  function frame(t) {
    raf = 0; const dt = Math.min(0.05, Math.max(0, t - last) / 1000 || 0.016); last = t; acc += dt;
    let n = 0; while (acc >= STEP && n < 14) { step(STEP); acc -= STEP; n++; } if (n === 14) acc = 0;
    if (resting()) { nd.x = nd.t; nd.v = 0; pan.x = pan.t; pan.v = 0; paint(true); running = false; return; }
    paint(false); raf = requestAnimationFrame(frame);
  }
  let running = false; let seen = true;
  function kick() { if (running || !seen) { if (!seen) { settleNow(); } return; } running = true; last = performance.now(); acc = 0; raf = requestAnimationFrame(frame); }
  function settleNow() { for (const p of pend.splice(0)) { const r = it.find((x) => x.i === p.i && x.c === p.c); r.on = true; r.falling = false; r.y = 0; r.dx = 0; r.leave = -1; r.el.hidden = false; } for (const r of it) { if (r.leave >= 0) { r.on = false; r.leave = -1; } r.falling = false; r.y = 0; r.dx = 0; r.sq = r.sqv = r.hop = r.hv = 0; r.dirty = true; } shown = total(); nd.x = nd.t = angleFor(shown); nd.v = 0; pan.x = pan.t = sinkFor(shown); pan.v = 0; paint(true); }

  // ---- hands: click, type, drag --------------------------------------------------------------------------------------------
  const sc = () => (root.getBoundingClientRect().width / (root.offsetWidth || 1)) || 1;
  const local = (cx, cy) => { const r = stage.getBoundingClientRect(), k = sc(); return [(cx - r.left) / k, (cy - r.top) / k]; };
  const overPan = (cx, cy) => { const r = panImg.getBoundingClientRect(); const m = r.width * 0.1; return cx > r.left - m && cx < r.right + m && cy > r.top - r.height * 0.9 && cy < r.bottom + r.height * 0.6; };
  function slotFoot(i, c) { const rr = rig.getBoundingClientRect(); const [rx, ry] = local(rr.left, rr.top); const s = SLOT[i][c]; return [rx + s[0] * bu, ry - (FLOOR_V + s[1] + s[2]) * bu + pan.x * bu]; }
  function endDrag(e, cancel) {
    const d = drag; if (!d) return; drag = null;
    try { d.src.releasePointerCapture(d.id); } catch (_) { /* gone already */ }
    if (!d.moved) { if (d.fromPan && !cancel && qty[d.i] > 0) setQty(d.i, qty[d.i] - 1); return; }
    ignoreClick = true; setTimeout(() => { ignoreClick = false; }, 0);
    const over = !cancel && overPan(e.clientX, e.clientY); const g = d.ghost;
    if (over && qty[d.i] < maxFor(d.i)) {
      const c = Math.min(qty[d.i], 1); const [fx, fy] = slotFoot(d.i, c); const [gx, gy] = [d.gx, d.gy];
      g.remove(); setQty(d.i, qty[d.i] + 1, { dx: gx - fx, y: clamp(fy - gy, 24, 260) });
    } else {
      if (over) deny(d.i);
      g.style.opacity = '0'; const inner = g.firstChild; inner.style.transform = 'scale(.6)'; setTimeout(() => g.remove(), 170);
    }
    syncUi(); kick();
  }
  function startGhost(i, e) {
    const g = document.createElement('span'); g.className = C + 'ghost'; g.style.setProperty('--k', gu + 'px'); const inner = document.createElement('span'); inner.className = C + 'ghostin'; g.appendChild(inner);
    const foot = lis[i].querySelector('.' + C + 'foot'); for (const n of foot.children) inner.appendChild(n.cloneNode(true)); stage.appendChild(g); return g;
  }
  function moveGhost(d, e) {
    const [lx, ly] = local(e.clientX, e.clientY); d.gx = lx; d.gy = ly + 5.2 * gu; d.ghost.style.transform = `translate(${d.gx.toFixed(1)}px, ${d.gy.toFixed(1)}px)`;
    const over = overPan(e.clientX, e.clientY); d.ghost.firstChild.style.transform = `scale(${over ? (bu / gu).toFixed(3) : 1})`;
  }
  function down(i, fromPan, e) {
    if (e.button && e.button !== 0) return; drag = { i, fromPan, id: e.pointerId, src: e.currentTarget, x: e.clientX, y: e.clientY, moved: false, ghost: null, gx: 0, gy: 0 };
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch (_) { /* not capturable */ }
  }
  function move(e) {
    const d = drag; if (!d || e.pointerId !== d.id) return;
    if (!d.moved) { if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 7) return; d.moved = true; d.ghost = startGhost(d.i, e); if (d.fromPan) setQty(d.i, qty[d.i] - 1); }
    moveGhost(d, e);
  }
  picks.forEach((b, i) => { on(b, 'pointerdown', (e) => down(i, false, e)); on(b, 'pointermove', move); on(b, 'pointerup', (e) => endDrag(e, false)); on(b, 'pointercancel', (e) => endDrag(e, true)); on(b, 'click', () => { if (ignoreClick) return; if (qty[i] >= maxFor(i)) deny(i); else setQty(i, qty[i] + 1); }); });
  it.forEach((r) => { on(r.el, 'pointerdown', (e) => { if (r.on) down(r.i, true, e); }); on(r.el, 'pointermove', move); on(r.el, 'pointerup', (e) => endDrag(e, false)); on(r.el, 'pointercancel', (e) => endDrag(e, true)); });
  minus.forEach((b, i) => on(b, 'click', () => setQty(i, qty[i] - 1)));
  plus.forEach((b, i) => on(b, 'click', () => { if (qty[i] >= maxFor(i)) deny(i); else setQty(i, qty[i] + 1); }));
  inputs.forEach((inp, i) => {
    on(inp, 'input', () => { inp.value = inp.value.replace(/[^0-9]/g, '').slice(0, 2); });
    on(inp, 'change', () => { const n = parseInt(inp.value, 10) || 0; if (n > maxFor(i) && n > qty[i]) { setQty(i, maxFor(i)); deny(i); } else setQty(i, n); inp.value = String(qty[i]); });
    on(inp, 'keydown', (e) => { if (e.key === 'ArrowUp') { e.preventDefault(); if (qty[i] >= maxFor(i)) deny(i); else setQty(i, qty[i] + 1); } else if (e.key === 'ArrowDown') { e.preventDefault(); setQty(i, qty[i] - 1); } else if (e.key === 'Enter') inp.blur(); });
    on(inp, 'blur', () => { inp.value = String(qty[i]); });
  });

  // ---- start ---------------------------------------------------------------------------------------------------------
  function fitToCap() { for (let i = 0; i < 5; i++) qty[i] = want[i]; for (let i = 4; i >= 0 && total() > capC; i--) { while (qty[i] > 0 && total() > capC) qty[i]--; } }
  function build(first) {
    parseGoods(); labels(); fitToCap();
    for (const r of it) { const was = r.on; r.on = qty[r.i] > r.c; if (was !== r.on) r.dirty = true; }
    shown = total(); nd.t = angleFor(shown); pan.t = sinkFor(shown);
    if (first) { nd.x = nd.t; pan.x = pan.t; }
    symEl.textContent = cur(); numEl.textContent = (shown / 100).toFixed(2); lengthOf(); numSig = ''; measure(); syncUi();
    if (!first) { for (const r of it) { r.dirty = true; } kick(); }
    note.firstChild.textContent = 'Sample prices. The scale is full at ';
  }
  const ro = new ResizeObserver(() => measure()); ro.observe(root); ro.observe(scaleEl); ro.observe(stage);
  const io = new IntersectionObserver((es) => { for (const e of es) { seen = e.isIntersecting; if (seen && !running && !resting()) kick(); } }); io.observe(root);
  build(true); announce();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (!off.signal.aborted) { fitLabels(); } });

  return {
    update(next) { const c = o.cap; o = { ...o, ...next }; const gChanged = 'goods' in next || 'cap' in next || 'currency' in next; if (gChanged || c !== o.cap) build(false); else { fitLabels(); } if ('title' in next || true) fitLabels(); },
    replay() {
      pend = []; for (const r of it) { r.on = false; r.leave = -1; r.falling = false; r.dirty = true; } for (let i = 0; i < 5; i++) qty[i] = 0; shown = 0; nd.t = angleFor(0); pan.t = sinkFor(0); setSum(); paint(true);
      let n = 0; const order = [[0, 0], [1, 0], [3, 0], [2, 0], [4, 0], [0, 1], [4, 1]];
      for (const [i, c] of order) { if (START[i] > c) { qty[i] = c + 1; spawn(i, c, 0.12 + n * 0.17, 0, 60); n++; } }
      syncUi(); announce();
    },
    destroy() {
      off.abort(); ro.disconnect(); io.disconnect(); cancelAnimationFrame(raf); clearTimeout(noteTimer); clearTimeout(liveTimer); pend = [];
      root.querySelectorAll('.' + C + 'ghost').forEach((g) => g.remove()); printG.replaceChildren(...[...printOriginal.childNodes].map((n) => n.cloneNode(true)));
      needle.style.transform = nshrot.style.transform = panEl.style.transform = pshadow.style.transform = ''; poseEls.forEach((p) => { p.style.opacity = ''; p.style.zIndex = ''; });
      for (const r of it) { r.el.style.transform = ''; r.el.style.opacity = ''; r.el.hidden = !(START[r.i] > r.c); }
      nameEls.forEach((e) => { e.style.fontStretch = ''; }); if (title) { title.style.cssText = ''; }
      inputs.forEach((inp, i) => { inp.value = String(START[i]); }); sum.classList.remove('is-hit'); symEl.textContent = '$'; numEl.textContent = (START.reduce((s, n, i) => s + n * [70, 420, 550, 110, 800][i], 0) / 100).toFixed(2); counts.forEach((c, i) => { c.textContent = String(START[i]); });
      live.textContent = ''; note.classList.remove('is-full');
    },
  };
}
