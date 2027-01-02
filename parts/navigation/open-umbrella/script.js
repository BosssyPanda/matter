export function mount(root, options = {}) {
  let o = { items: 'Timetable, Fares, Routes, Delays, Tickets, Contact', page: 1, rain: 60, ...options };
  const NS = 'http://www.w3.org/2000/svg', TAU = Math.PI * 2, q = (k) => root.querySelector('.mt-open-umbrella__' + k), canopy = q('canopy'), cast = q('cast'), castPath = cast.firstElementChild, ul = root.querySelector('ul'), cv = root.querySelector('canvas'), c2 = cv.getContext('2d'), hand = q('hand'), handBody = hand.firstElementChild, probe = q('probe'), still = matchMedia('(prefers-reduced-motion: reduce)'), stop = new AbortController(), sig = { signal: stop.signal }, mctx = document.createElement('canvas').getContext('2d');
  const n = (v) => v.toFixed(1), mod = (a, b) => ((a % b) + b) % b, norm = (a) => mod(a + Math.PI, TAU) - Math.PI, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), ease = (t) => t * t * (3 - 2 * t);
  let W = 0, H = 0, DPR = 1, N = 4, beta = .785, step = 1.57, tb = 1, Cx = 0, Cy = 0, R = 1, rAxis = 1, depth = 0, hubClear = 0, L = 100, hp = 0, ybase = 70, list = [], anchors = [], words = [], idx = 0, rot = 0, vel = 0, drag = null, beat = 0, last = 0, near = true, gone = false, drops = [], acc = 0, painted = false, tapAt = 0, dragEnd = 0, wheelAcc = 0, wheelAt = 0, wheelEv = 0, inkC = '#0a2a2e', offC = '#ffe9d2', portrait = false;
  const el = (tag, at, parent, css) => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); if (css) Object.assign(e.style, css); parent.append(e); return e; };
  const cur = () => mod(idx, N), mark = () => anchors.forEach((a, i) => (i === cur() ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  /** Where the rim lies, in the direction of an angle, with the scallop between two rib tips. */
  const edge = (ang) => { const l = mod(ang - rot + beta, step) - beta; return R * Math.cos(beta) / Math.cos(l) - depth * (1 - (l / beta) * (l / beta)); };
  function lay() {
    list = o.items.split(',').map((t) => t.trim()).filter(Boolean).slice(0, 8); N = clamp(list.length, 4, 8); beta = Math.PI / N; step = beta * 2; tb = Math.tan(beta);
    ul.replaceChildren(); anchors = list.map((t, i) => { const li = document.createElement('li'), a = document.createElement('a'); a.href = '#' + t.toLowerCase().split(' ').join('-'); a.textContent = t; a.draggable = false; a.addEventListener('click', (e) => { e.preventDefault(); if (performance.now() - dragEnd < 400) return; if (e.detail === 0 || performance.now() - tapAt > 500) choose(i, true); }, sig); li.append(a); ul.append(li); return a; });
  }
  function geo() {
    portrait = W < H * .9; const depthF = .04 + (8 - N) * .008, k = Math.cos(beta) - depthF;
    if (portrait) { Cx = W * .25; rAxis = W * .955 - Cx; R = rAxis / k; Cy = H - R * .68; } else { R = clamp(H / (2 * Math.sin(beta)) * 1.1, H * .9, H * 1.4); rAxis = clamp(R * k, W * .4, W * .62); R = rAxis / k; Cx = W * .84 - rAxis; Cy = R * Math.sin(beta) > H * .6 ? H * .5 : clamp(H - R * Math.sin(beta) - H * .07, H * .36, H * .5); }
    depth = R * depthF; hubClear = R * .07;
  }
  function measure() {
    mctx.font = '900 100px "Texturina", serif'; const fm = mctx.measureText('Hxg'); ybase = (100 - fm.fontBoundingBoxAscent - fm.fontBoundingBoxDescent) / 2 + fm.fontBoundingBoxAscent;
    const m = R * .022, rbb = rAxis * .92, minWH = Math.min(W, H), lmax = Math.min(Cx, Cy) - minWH * .025;
    words = list.map((t, i) => { const mm = mctx.measureText(t), asc = mm.actualBoundingBoxAscent / 100, desc = Math.max(0, mm.actualBoundingBoxDescent) / 100, em = (anchors[i].offsetWidth || 100) / 100, half = Math.max(.2, (asc + desc) / 2); let s = (rbb - m) / (em + half / tb); if (half * s / tb + m < hubClear) s = (rbb - hubClear) / em; return { em, half, mid: (asc - desc) / 2, big: Math.min(s, H * .6 / (2 * half)), fit: (lmax - m) / (em + half / tb) }; });
    const base = minWH * .05; for (const w of words) { w.small = Math.min(clamp(w.fit, 13, 60), base, w.big); w.m = m; const len = w.em * w.small, r1 = Math.max(w.half * w.small / tb + m, hubClear); w.off = Math.max(0, Math.min(lmax * .5 - len / 2 - r1, (w.big - w.small) * (w.em + w.half / tb) * .8)); }
  }
  /** The fixed parts of the drawing: panels, ribs, stitching, and the shadow the whole thing throws. */
  function build() {
    canopy.replaceChildren(); const cb = Math.cos(beta), T = (j) => [R * Math.cos((j - .5) * step), R * Math.sin((j - .5) * step)], C = (i) => [(R * cb - 2 * depth) * Math.cos(i * step), (R * cb - 2 * depth) * Math.sin(i * step)], p = (v, k = 1) => n(v[0] * k) + ' ' + n(v[1] * k);
    let sil = 'M' + p(T(0)), hem = 'M' + p(T(0), .955), ribs = '';
    for (let i = 0; i < N; i++) { el('path', { class: 'mt-open-umbrella__p' + (i % 2), d: 'M0 0L' + p(T(i)) + 'Q' + p(C(i)) + ' ' + p(T(i + 1)) + 'Z' }, canopy); sil += 'Q' + p(C(i)) + ' ' + p(T(i + 1)); hem += 'Q' + p(C(i), .955) + ' ' + p(T(i + 1), .955); ribs += 'M0 0L' + p(T(i)); }
    castPath.setAttribute('d', sil + 'Z');
    el('path', { class: 'mt-open-umbrella__hem', d: hem, 'stroke-width': n(Math.max(1.5, R * .0035)), 'stroke-dasharray': n(R * .014) + ' ' + n(R * .016) }, canopy);
    { const a = step + beta * .5, r = rAxis * .58, w = R * .1, h = R * .07; const g = el('g', { transform: 'translate(' + p([r * Math.cos(a), r * Math.sin(a)]) + ') rotate(' + n(a * 180 / Math.PI + 90 + 7) + ')' }, canopy); el('rect', { class: 'mt-open-umbrella__patch', x: n(-w / 2), y: n(-h / 2), width: n(w), height: n(h), rx: n(R * .008) }, g); el('rect', { class: 'mt-open-umbrella__darn', x: n(-w / 2 + R * .012), y: n(-h / 2 + R * .012), width: n(w - R * .024), height: n(h - R * .024), 'stroke-width': n(Math.max(1.2, R * .0028)), 'stroke-dasharray': n(R * .011) + ' ' + n(R * .009) }, g); }
    el('path', { class: 'mt-open-umbrella__rib', d: ribs, 'stroke-width': n(Math.max(2.2, R * .0075)) }, canopy);
    for (let j = 0; j < N; j++) { const t = T(j); el('circle', { class: 'mt-open-umbrella__tip', cx: n(t[0] * 1.005), cy: n(t[1] * 1.005), r: n(Math.max(3, R * .013)) }, canopy); }
    el('circle', { class: 'mt-open-umbrella__hub', r: n(R * .034) }, canopy); el('circle', { class: 'mt-open-umbrella__eye', r: n(R * .013) }, canopy);
  }
  /** A hand and a sleeve in one unit: the hand is 1 long from the wrist, the sleeve runs off behind. */
  function buildHand() {
    handBody.replaceChildren(); const shade = el('g', { opacity: '.27' }, handBody), body = el('g', {}, handBody), ink = 'oklch(0.16 0.03 200)';
    for (const [g, mono] of [[shade, true], [body, false]]) {
      const P = (cls, d, css, extra) => el('path', { class: mono ? '' : 'mt-open-umbrella__' + cls, d, ...(extra || {}) }, g, mono ? { fill: css === 'line' || css === 'fg' ? 'none' : ink, stroke: css === 'fg' || css === 'line' ? ink : 'none', strokeLinecap: 'round' } : null);
      P('sl', 'M-.02 -.235Q-.7 -.3 -1.5 -.44L-9 -.7L-9 .7L-1.5 .44Q-.7 .3 -.02 .235Z');
      P('cuff', 'M-.22 -.252L-.02 -.247L-.02 .247L-.22 .252Z');
      P('hd', 'M-.04 -.135C.1 -.17 .3 -.235 .47 -.235L.47 .235C.3 .26 .1 .19 -.04 .135Z');
      [[-.177, .7, -.012], [-.059, .86, .01], [.059, .93, .006], [.177, .84, -.008]].forEach(([y, ex, b]) => P('fg', 'M.44 ' + y + 'Q' + (.44 + (ex - .44) * .5) + ' ' + (y * 1.03 + b) + ' ' + ex + ' ' + (y * 1.07 + b * .4), 'fg', { 'stroke-width': '.112' }));
      P('fg', 'M.05 .12Q.3 .2 .5 .42', 'fg', { 'stroke-width': '.126' });
      if (!mono) { [[.7, -.177, -.012, 0], [.86, -.059, .01, 0], [.93, .059, .006, 0], [.84, .177, -.008, 0]].forEach(([ex, y, b]) => el('ellipse', { class: 'mt-open-umbrella__nail', cx: n2(ex - .016), cy: n2(y * 1.07 + b * .4), rx: '.036', ry: '.04' }, g)); el('ellipse', { class: 'mt-open-umbrella__nail', cx: '.5', cy: '.42', rx: '.038', ry: '.034', transform: 'rotate(55 .5 .42)' }, g); P('line', 'M-.02 -.247L-.02 .247', 'line', { 'stroke-width': '.014' }); P('line', 'M-.5 -.11Q-.95 -.04 -1.4 -.13', 'line', { 'stroke-width': '.014', opacity: '.45' }); P('line', 'M-.6 .13Q-1.1 .2 -1.7 .12', 'line', { 'stroke-width': '.014', opacity: '.45' }); P('line', 'M-.19 -.25L-.19 .255', 'line', { 'stroke-width': '.008', opacity: '.4' }); }
    }
  }
  const n2 = (v) => (+v).toFixed(3);
  function pose() {
    const deg = rot * 180 / Math.PI; canopy.setAttribute('transform', 'translate(' + n(Cx) + ' ' + n(Cy) + ') rotate(' + deg.toFixed(3) + ')'); cast.setAttribute('transform', 'translate(' + n(Cx + R * .014) + ' ' + n(Cy + R * .02) + ') rotate(' + deg.toFixed(3) + ')');
    words.forEach((w, i) => { const a = norm(rot + i * step), e = ease(1 - Math.min(1, Math.abs(a) / (step * .85))), s = w.small + (w.big - w.small) * e, r0 = Math.max(w.half * s / tb + w.m, hubClear) + w.off * (1 - e), k = s / 100, dy = -(ybase - w.mid * 100) * k; anchors[i].style.transform = 'translate(' + n(Cx) + 'px,' + n(Cy) + 'px) rotate(' + (rot + i * step).toFixed(4) + 'rad) translate(' + n(r0) + 'px,' + n(dy) + 'px) scale(' + k.toFixed(4) + ')'; });
    const rr = edge(hp) - L * .2, tx = Cx + rr * Math.cos(hp), ty = Cy + rr * Math.sin(hp), dir = (hp + Math.PI + (portrait ? -.5 : .42)) * 180 / Math.PI, sway = clamp(vel * 2.2, -9, 9);
    handBody.setAttribute('transform', 'translate(' + n(tx) + ' ' + n(ty) + ') rotate(' + n(dir + sway) + ') translate(' + n(-.985 * L) + ' 0) scale(' + n(L) + ')'); handBody.firstElementChild.setAttribute('transform', 'translate(.05 .07)');
  }
  function rain(dt) {
    const speed = Math.abs(vel);
    if (!still.matches && o.rain > 0 && speed > .25 && drops.length < 160) { acc += dt * (o.rain / 100) * 70 * Math.min(1, speed / 1.5); while (acc >= 1) { acc -= 1; for (let t = 0; t < 8; t++) { const a = Math.random() * TAU, r = rAxis * (.3 + .68 * Math.random()), x = Cx + r * Math.cos(a), y = Cy + r * Math.sin(a); if (x < 0 || x > W || y < 0 || y > H || r > edge(a) - 4) continue; const k = .5, ux = Math.cos(a), uy = Math.sin(a); drops.push({ x, y, vx: -vel * (y - Cy) * k + ux * speed * r * .12, vy: vel * (x - Cx) * k + uy * speed * r * .12, r: Math.min(W, H) * (.0065 + .0085 * Math.random()), age: 0, life: .5 + .4 * Math.random() }); break; } } } else acc = 0;
    for (const d of drops) { d.age += dt; d.x += d.vx * dt; d.y += d.vy * dt; } drops = drops.filter((d) => d.age < d.life && d.x > -40 && d.x < W + 40 && d.y > -40 && d.y < H + 40);
  }
  function paint() {
    if (!drops.length) { if (painted) { c2.setTransform(1, 0, 0, 1, 0, 0); c2.clearRect(0, 0, cv.width, cv.height); painted = false; } return; } painted = true; c2.setTransform(DPR, 0, 0, DPR, 0, 0); c2.clearRect(0, 0, W, H);
    for (const d of drops) { const a = Math.atan2(d.y - Cy, d.x - Cx), inside = Math.hypot(d.x - Cx, d.y - Cy) < edge(a), grow = Math.min(1, d.age / .07), fade = Math.min(1, (d.life - d.age) / .2), r = d.r * ease(grow) * ease(fade), sp = Math.hypot(d.vx, d.vy); if (r < .3) continue; c2.fillStyle = inside ? inkC : offC; c2.beginPath(); if (sp < 40) c2.arc(d.x, d.y, r, 0, TAU); else { const ad = Math.atan2(d.vy, d.vx), len = Math.min(r * 3.4, Math.max(r * 1.6, r + sp * .006)), th = Math.acos(clamp(r / len, 0, 1)), x1 = d.x - Math.cos(ad) * len, y1 = d.y - Math.sin(ad) * len; c2.moveTo(x1, y1); c2.lineTo(d.x + r * Math.cos(ad + Math.PI - th), d.y + r * Math.sin(ad + Math.PI - th)); c2.arc(d.x, d.y, r, ad + Math.PI - th, ad + Math.PI + th, true); c2.closePath(); } c2.fill(); }
  }
  const colours = () => { probe.style.color = 'var(--ink)'; inkC = getComputedStyle(probe).color; probe.style.color = 'var(--off)'; offC = getComputedStyle(probe).color; };
  const tick = (ms) => {
    beat = 0; const dt = Math.min(.033, Math.max(0, ms - last) / 1000 || .016); last = ms;
    if (drag && drag.moved) { if (performance.now() - drag.t > 60) vel *= .8; } else if (!drag) { const x = -idx * step - rot; vel += (x * 160 - vel * 20.5) * dt; rot += vel * dt; }
    rain(dt); pose(); paint();
    const x = -idx * step - rot;
    if (!drag && Math.abs(x) < .0005 && Math.abs(vel) < .005 && !drops.length) rest(); else if (near && !gone) beat = requestAnimationFrame(tick);
  }, rest = () => { if (!drag) { rot = -idx * step; vel = 0; } drops = []; pose(); paint(); },
  wake = () => { if (!W) return; if (still.matches) { if (!drag) rot = -idx * step; vel = 0; drops = []; pose(); paint(); return; } if (!beat && near && !gone) { last = performance.now(); beat = requestAnimationFrame(tick); } };
  const emit = (was) => { mark(); if (cur() !== was) { const i = cur(); root.dispatchEvent(new CustomEvent('mt-choose', { bubbles: true, detail: { index: i, name: list[i] } })); root.dispatchEvent(new CustomEvent('matter:value', { bubbles: true, detail: { values: { page: i + 1 }, own: true } })); } };
  function choose(i, user) { if (!(i >= 0 && i < list.length)) return; const was = cur(); idx += mod(i - was + N / 2, N) - N / 2; if (user) emit(was); else mark(); wake(); }
  const settle = (x) => { const k0 = Math.round(x); for (let d = 0; d < N; d++) for (const k of [k0 + d, k0 - d]) if (mod(k, N) < list.length) return k; return k0; };
  const at = (e) => { const r = root.getBoundingClientRect(), s = r.width / (root.offsetWidth || 1) || 1; return [(e.clientX - r.left) / s, (e.clientY - r.top) / s]; };
  const hit = (x, y) => { const r = Math.hypot(x - Cx, y - Cy), a = Math.atan2(y - Cy, x - Cx); if (r < R * .045 || r > edge(a)) return -1; const j = mod(Math.round((a - rot) / step), N); return j < list.length ? j : -1; };
  root.addEventListener('pointerdown', (e) => { if (!W || (e.pointerType === 'mouse' && e.button !== 0)) return; const [x, y] = at(e); drag = { id: e.pointerId, x0: x, y0: y, a: Math.atan2(y - Cy, x - Cx), t: performance.now(), moved: false }; }, sig);
  root.addEventListener('pointermove', (e) => { if (!drag || e.pointerId !== drag.id) return; const [x, y] = at(e); if (!drag.moved) { if (Math.hypot(x - drag.x0, y - drag.y0) < 7) return; drag.moved = true; try { root.setPointerCapture(e.pointerId); } catch (err) { /* capture is only a help */ } root.style.cursor = 'grabbing'; vel = 0; wake(); } if (Math.hypot(x - Cx, y - Cy) < 18) return; const a = Math.atan2(y - Cy, x - Cx), da = norm(a - drag.a), now = performance.now(), dt = Math.max(.008, (now - drag.t) / 1000); rot += da; drag.a = a; vel = vel * .5 + (da / dt) * .5; drag.t = now; }, sig);
  const end = (e) => { if (!drag || e.pointerId !== drag.id) return; const d = drag; drag = null; root.style.cursor = ''; if (d.moved) { dragEnd = performance.now(); const was = cur(); idx = settle(-(rot + vel * .12) / step); emit(was); wake(); } else if (e.type === 'pointerup') { const [x, y] = at(e), j = hit(x, y); if (j >= 0) { tapAt = performance.now(); choose(j, true); } } };
  root.addEventListener('pointerup', end, sig); root.addEventListener('pointercancel', end, sig);
  root.addEventListener('keydown', (e) => { let to = -1; const c = cur(), m = list.length; if (e.key === 'ArrowRight' || e.key === 'ArrowDown') to = mod(c + 1, m); else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') to = mod(c - 1, m); else if (e.key === 'Home') to = 0; else if (e.key === 'End') to = m - 1; if (!(to >= 0) || !m) return; e.preventDefault(); choose(to, true); if (anchors.includes(document.activeElement)) anchors[to].focus({ preventScroll: true }); }, sig);
  root.addEventListener('wheel', (e) => { const se = document.scrollingElement, scrolls = se && se.scrollHeight > se.clientHeight + 1, dx = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : scrolls ? 0 : e.deltaY, now = performance.now(); if (!dx || drag || !list.length) return; if (now - wheelEv > 300) wheelAcc = 0; wheelEv = now; wheelAcc += dx; if (Math.abs(wheelAcc) >= 50 && now - wheelAt > 220) { const d = wheelAcc > 0 ? 1 : -1; wheelAcc = 0; wheelAt = now; choose(mod(cur() + d, list.length), true); } }, { passive: true, signal: stop.signal });
  const all = () => { measure(); build(); buildHand(); hp = portrait ? -.95 : Math.asin(clamp((H * .72 - Cy) / rAxis, -.9, .9)); L = clamp(rAxis * .27, 70, W * .42); };
  const size = new ResizeObserver(() => { const w = root.clientWidth, h = root.clientHeight; if (!w || !h || (w === W && h === H)) return; W = w; H = h; DPR = Math.min(2, devicePixelRatio || 1); cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR); colours(); geo(); all(); rest(); });
  const eye = new IntersectionObserver(([e]) => { near = e.isIntersecting; if (near) wake(); else { cancelAnimationFrame(beat); beat = 0; } });
  lay(); idx = clamp(Math.round(+o.page || 1) - 1, 0, Math.max(0, list.length - 1)); mark();
  document.fonts.load('900 100px "Texturina"', 'Timetable').then(() => { if (gone) return; size.observe(root); eye.observe(root); });
  return {
    update(v) {
      const was = o; o = { ...o, ...v };
      if (o.items !== was.items) { const c = Math.min(cur(), 7); lay(); idx = clamp(c, 0, Math.max(0, list.length - 1)); mark(); if (W) { geo(); all(); rest(); } }
      else if (o.page !== was.page) { const to = clamp(Math.round(+o.page || 1) - 1, 0, Math.max(0, list.length - 1)); if (to !== cur()) choose(to, false); }
      if (W) { colours(); if (o.items === was.items) pose(); }
    },
    destroy() { gone = true; stop.abort(); cancelAnimationFrame(beat); size.disconnect(); eye.disconnect(); ul.replaceChildren(); canopy.replaceChildren(); handBody.replaceChildren(); castPath.removeAttribute('d'); for (const k of ['transform']) { cast.removeAttribute(k); canopy.removeAttribute(k); } cv.width = 0; root.style.cursor = ''; probe.style.color = ''; drops = []; },
  };
}
