const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
// How hard the centre of a rib bends (c) and how much faster the content runs past at its edges (e). Negative is flipped.
const BEND = { flipped: { c: -2.1, e: 2.6 }, stretched: { c: 0.34, e: 2.6 }, wide: { c: 2.1, e: 2.6 } };
const GLINT = 0.24;
const LABELS = ['Clear the glass', 'Bring the ribs back'];

export function mount(root, options = {}) {
  let o = { amount: 85, rib: 28, width: 46, bend: 'Flipped', pos: 78, ...options };
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const off = new AbortController();
  const el = (cls, tag = 'div') => { const n = document.createElement(tag); n.className = `mt-reeded-glass__${cls}`; return n; };

  // ---- The pane. Everything of ours lives in one element, so taking it away puts the markup back as it was found. ----
  const pane = el('pane'); const shade = el('shade'); const glass = el('glass'); const ribs = el('ribs');
  const wash = el('wash'); const gleam = el('gleam'); const halo = el('halo');
  halo.setAttribute('aria-hidden', 'true');
  glass.setAttribute('role', 'slider'); glass.tabIndex = 0;
  glass.setAttribute('aria-label', 'Glass pane position'); glass.setAttribute('aria-orientation', 'horizontal');
  glass.setAttribute('aria-valuemin', '0'); glass.setAttribute('aria-valuemax', '100');
  ribs.setAttribute('aria-hidden', 'true'); ribs.inert = true;
  glass.append(ribs, wash, gleam, halo); pane.append(shade, glass); root.append(pane);

  let W = 0; let H = 0; let w = 28; let n = 0; let P = 0; let travel = 0; let eps = 0; let ac = 0;
  let cells = []; let stages = []; let proto = [];
  let Lx = -9999; let vel = 0; let goal = 0; let mode = 'idle'; let hold = 0; let spring = { k: 95, z: 0.86 };
  let clear = 0; let clearGoal = 0; let clearVel = 0; let cleared = false;
  let frame = 0; let last = 0; let seen = true; let ready = false; let lastValue = -1; let pending = 0; let fitting = 0;
  let drag = null; let hover = null; let hoverFrame = 0; let rebuildTimer = 0; let echo = null; let lensNow = null;
  const dpr = () => Math.min(2, window.devicePixelRatio || 1);

  // ---- Pictures that are drawn live ----
  // A canvas, a video or a frame cannot be copied. Where the browser can bend what lies behind an element, the ribs then bend the page itself, and it keeps moving behind the glass. Elsewhere the copies get one small drawing of each canvas.
  const bends = /Chrom(e|ium)\//.test(navigator.userAgent) && CSS.supports('backdrop-filter', 'url(#a)');
  const DRAWN = 'canvas, video, iframe'; const SVG = 'http://www.w3.org/2000/svg';
  let thru = false; let bent = null;
  const drawn = () => bends && live().some((x) => x.nodeType === 1 && (x.matches(DRAWN) || x.querySelector(DRAWN)));
  const node = (tag, a, ...kids) => { const x = document.createElementNS(SVG, tag); for (const k in a) x.setAttribute(k, a[k]); x.append(...kids); return x; };
  function bendPage() {
    bent?.box.remove(); bent = null; pane.toggleAttribute('data-thru', thru); if (!thru) return;
    // How far every point across the pane has to look aside, written as shades of red: one row of pixels is enough.
    const L = lens(true); const D = dpr(); const M = Math.ceil(Math.max(0, Math.abs(through(w / 2, L)) - w / 2)) + 2;
    const wide = Math.round((P + 2 * M) * D); const aside = new Float32Array(wide); let far = 1;
    for (let x = 0; x < wide; x++) { const u = (x + 0.5) / D - M; if (u < 0 || u > P) continue; const d = u - (clamp(Math.floor(u / w), 0, n - 1) + 0.5) * w; aside[x] = through(d, L) - d; far = Math.max(far, Math.abs(aside[x])); }
    const c = document.createElement('canvas'); c.width = wide; c.height = 1; const g = c.getContext('2d'); const px = g.createImageData(wide, 1);
    for (let x = 0; x < wide; x++) { px.data[x * 4] = Math.round((aside[x] / (2 * far) + 0.5) * 255); px.data[x * 4 + 1] = px.data[x * 4 + 2] = 128; px.data[x * 4 + 3] = 255; }
    g.putImageData(px, 0, 0);
    const size = { x: 0, y: 0, width: P + 2 * M, height: H }; const id = `mt-ribs-${Math.random().toString(36).slice(2, 9)}`;
    const push = node('feDisplacementMap', { in: 'SourceGraphic', in2: 'aside', scale: 0, xChannelSelector: 'R', yChannelSelector: 'G', result: 'bent' });
    const filter = node('filter', { id, ...size, filterUnits: 'userSpaceOnUse', 'color-interpolation-filters': 'sRGB' },
      node('feImage', { ...size, href: c.toDataURL(), preserveAspectRatio: 'none', result: 'aside' }), push,
      node('feColorMatrix', { in: 'bent', type: 'matrix', values: '.894 0 0 0 0  0 .974 0 0 0  0 0 .95 0 0  0 0 0 1 0' })); // glass takes a little red out of what it passes
    const box = el('bent'); box.append(node('svg', { width: 0, height: 0, 'aria-hidden': 'true' }, filter));
    box.style.cssText = `inset: 0 ${-M}px; clip-path: inset(0 ${M}px);`;
    pane.insertBefore(box, glass); bent = { box, push, filter, id, turn: 0, full: 2 * far, edge: through(w / 2, L) - w / 2, now: -1 };
  }

  const amount = () => clamp(+o.amount / 100, 0, 1) * (1 - clear);
  function lens(full) {
    const a = full ? clamp(+o.amount / 100, 0, 1) : amount(); const B = BEND[String(o.bend).toLowerCase()] || BEND.flipped;
    const fix = (s) => (Math.abs(s) < 0.2 ? (s < 0 ? -0.2 : 0.2) : s);
    const sc = fix(1 + (B.c - 1) * a); const se = fix(sc * (1 + (B.e - 1) * a));
    return { a, sc, se };
  }
  // Where in the content a point at distance d from the rib's centre is looking.
  const through = (d, L) => { const ad = Math.abs(d); return ad <= ac ? L.sc * d : (d < 0 ? -1 : 1) * (L.sc * ac + L.se * (ad - ac)); };

  // ---- The copies ----
  // Each copy lives in its own sealed shadow tree that wears the page's style sheets. The page's own searches (buttons, headings, words) never find the copies, and nothing in them can be focused.
  const sealed = typeof Element.prototype.attachShadow === 'function' && typeof CSSStyleSheet === 'function' && 'replaceSync' in CSSStyleSheet.prototype && 'adoptedStyleSheets' in Document.prototype;
  const sheet = sealed ? new CSSStyleSheet() : null;
  function dress() {
    if (!sheet) return;
    const scope = root.getRootNode(); let css = '';
    for (const s of [...(scope.styleSheets || []), ...(scope.adoptedStyleSheets || [])]) {
      if (s.disabled) continue;
      let rules; try { rules = s.cssRules; } catch { continue; }
      const media = s.media?.mediaText;
      let part = ''; for (const r of rules) if (r.type !== 3 && r.type !== 5) part += `${r.cssText}\n`;
      css += media && media !== 'all' ? `@media ${media} {\n${part}}\n` : part;
    }
    sheet.replaceSync(`${css}.mt-reeded-glass__fill { display: grid; width: 100%; height: 100%; min-width: 0; min-height: 0; }\n.mt-reeded-glass__fill > * { min-width: 0; min-height: 0; }`);
  }
  const live = () => [...root.childNodes].filter((x) => x !== pane);
  function cleanse(node) {
    if (node.nodeType !== 1) return node;
    for (const e of [node, ...node.querySelectorAll('*')]) {
      e.removeAttribute('id'); e.removeAttribute('name'); e.removeAttribute('autofocus');
      if (e.localName === 'img') e.loading = 'eager';
      if (e.localName === 'video' || e.localName === 'audio') e.muted = true;
    }
    return node;
  }
  const snapshot = () => live().map((x) => cleanse(x.cloneNode(true)));
  function path(node) { const out = []; for (let x = node; x && x !== root; x = x.parentNode) { if (!x.parentNode) return null; out.push([...x.parentNode.childNodes].indexOf(x)); } return out.reverse(); }
  function find(stage, p) { let x = stage; for (const i of p) { x = x?.childNodes[i]; } return x || null; }
  const everywhere = (p, fn) => { for (const s of stages) { const x = find(s, p); if (x) fn(x); } };

  function fill(stage) {
    stage.replaceChildren(...proto.map((x) => x.cloneNode(true)));
    const to = stage.querySelectorAll('canvas'); if (!to.length) return;
    const from = [...root.querySelectorAll('canvas')].filter((x) => !pane.contains(x));
    to.forEach((t, i) => { const f = from[i]; if (!f || !f.width || !f.height) return; const k = Math.min(1, 640 / f.width); try { t.width = f.width * k; t.height = f.height * k; t.getContext('2d').drawImage(f, 0, 0, t.width, t.height); } catch { /* a picture from another address */ } });
  }
  function refill() { if (drawn() !== thru) { build(); render(); return; } if (thru) return; dress(); proto = snapshot(); for (const s of stages) fill(s); paintRing(); }
  function later() { if (rebuildTimer) return; rebuildTimer = setTimeout(() => { rebuildTimer = 0; refill(); }, 120); }

  // ---- Geometry ----
  function build() {
    W = root.clientWidth; H = root.clientHeight;
    if (!W || !H) { ready = false; return; }
    w = clamp(Math.round(o.rib), 10, 120);
    const share = clamp(+o.width, 10, 100) / 100;
    n = Math.max(1, Math.min(Math.floor(W / w), Math.round((W * share) / w)));
    if (n > 70) { w = Math.ceil((W * share) / 70); n = Math.max(1, Math.min(Math.floor(W / w), Math.round((W * share) / w))); }
    P = n * w; travel = Math.max(0, W - P);
    eps = Math.max(2, Math.round(w * 0.24)); ac = w / 2 - eps;
    thru = drawn(); bendPage();
    const wins = thru ? [] : [{ x0: 0, ww: eps, d0: -w / 2, k: 'e' }, { x0: eps, ww: w - 2 * eps, d0: -ac, k: 'c' }, { x0: w - eps, ww: eps, d0: ac, k: 'e' }];
    if (thru) proto = []; else { dress(); proto = snapshot(); }
    ribs.replaceChildren(); cells = []; stages = [];
    const frag = document.createDocumentFragment();
    for (let i = 0; i < n; i++) {
      const rib = el('rib'); rib.style.left = `${i * w}px`; rib.style.width = `${w}px`;
      const lit = el('lit'); const cell = { rib, lit, wins: [], k: -1 };
      for (const d of wins) {
        const win = el('win'); win.style.left = `${d.x0}px`; win.style.width = `${d.ww}px`;
        const stage = el('stage'); stage.style.width = `${W}px`; stage.style.height = `${H}px`;
        let into = stage;
        if (sheet) { const seal = stage.attachShadow({ mode: 'closed' }); seal.adoptedStyleSheets = [sheet]; into = el('fill'); seal.append(into); }
        win.append(stage); rib.append(win); stages.push(into); cell.wins.push({ ...d, stage });
      }
      rib.append(lit); frag.append(rib); cells.push(cell);
    }
    ribs.append(frag);
    for (const s of stages) fill(s);
    pane.style.setProperty('--pw', `${P}px`); gleam.style.width = `${W}px`;
    ready = true;
    paintRing();
  }

  // ---- Drawing: the only thing that runs every frame ----
  function render() {
    if (!ready) return;
    const L = lens(); lensNow = L;
    const D = dpr(); const Ls = Math.round(Lx * D) / D;
    const g = clamp(L.a * 3.2, 0, 1);
    pane.toggleAttribute('data-off', L.a < 0.002);
    pane.style.setProperty('--g', g.toFixed(3));
    pane.style.transform = `translate3d(${Ls}px,0,0)`;
    gleam.style.transform = `translate3d(${-Ls}px,0,0)`;
    if (bent) { const k = (through(w / 2, L) - w / 2) / (bent.edge || 1); if (Math.abs(k - bent.now) > 0.002) { bent.now = k; bent.push.setAttribute('scale', (bent.full * k).toFixed(1)); bent.filter.id = `${bent.id}-${++bent.turn % 2}`; bent.box.style.backdropFilter = `url(#${bent.filter.id})`; } } // a new name each time: the browser does not see a change inside a filter that lies on the page behind
    if (L.a >= 0.002) {
      const xg = W * GLINT; const sg = W * 0.2;
      for (let i = 0; i < cells.length; i++) {
        const cell = cells[i]; const c = Ls + (i + 0.5) * w;
        for (const win of cell.wins) {
          const s = win.k === 'c' ? L.sc : L.se;
          const f0 = through(win.d0, L);
          const tx = w / 2 + win.d0 - (c + f0) / s - win.x0;
          win.stage.style.transform = `matrix(${(1 / s).toFixed(5)},0,0,1,${tx.toFixed(2)},0)`;
        }
        const k = 0.3 + 0.7 * Math.exp(-(((c - xg) / sg) ** 2));
        if (Math.abs(k - cell.k) > 0.01) { cell.k = k; cell.lit.style.setProperty('--k', k.toFixed(2)); }
      }
    }
    const v = travel ? Math.round((clamp(Lx, 0, travel) / travel) * 100) : 0;
    if (v !== lastValue) { lastValue = v; glass.setAttribute('aria-valuenow', String(v)); glass.setAttribute('aria-valuetext', `${v} percent across`); }
  }

  // ---- Movement. Heavy glass: it follows the hand exactly, glides when let go, and settles once. ----
  function kick() { if (!frame && seen && ready) { last = performance.now(); frame = requestAnimationFrame(tick); } }
  function tick(t) {
    frame = 0;
    const dt = Math.min(0.032, Math.max(0, t - last) / 1000 || 0.016); last = t;
    let busy = false;
    if (hold > 0) { hold -= dt; busy = true; } else if (mode === 'spring') {
      const c = 2 * Math.sqrt(spring.k) * spring.z;
      vel += ((goal - Lx) * spring.k - vel * c) * dt; Lx += vel * dt;
      if (Math.abs(goal - Lx) < 0.12 && Math.abs(vel) < 2) { Lx = goal; vel = 0; mode = 'idle'; } else busy = true;
    } else if (mode === 'glide') {
      vel *= Math.exp(-dt / 0.3); Lx += vel * dt;
      if (Lx < 0 || Lx > travel) { goal = clamp(Lx, 0, travel); mode = 'spring'; spring = { k: 120, z: 0.7 }; busy = true; } else if (Math.abs(vel) < 5) { mode = 'idle'; vel = 0; } else busy = true;
    }
    if (clear !== clearGoal || clearVel) {
      clearVel += ((clearGoal - clear) * 52 - clearVel * 14.4) * dt; clear += clearVel * dt;
      if (Math.abs(clearGoal - clear) < 0.002 && Math.abs(clearVel) < 0.01) { clear = clearGoal; clearVel = 0; } else busy = true;
    }
    render();
    if (busy) frame = requestAnimationFrame(tick);
  }
  function slideTo(x, soft) {
    goal = clamp(x, 0, travel);
    if (calm.matches) { Lx = goal; vel = 0; mode = 'idle'; render(); return; }
    spring = soft ? { k: 40, z: 0.92 } : { k: 95, z: 0.86 }; mode = 'spring'; kick();
  }
  function setClear(on) {
    cleared = on; clearGoal = on ? 1 : 0;
    const b = root.querySelector('[data-glass]');
    if (b && !pane.contains(b)) { b.setAttribute('aria-pressed', String(on)); if (b.firstChild?.nodeType === 3) b.firstChild.data = LABELS[on ? 1 : 0]; }
    if (calm.matches) { clear = clearGoal; clearVel = 0; render(); } else kick();
  }
  function intro() {
    Lx = -(P + 80); vel = 0; hold = 0.14;
    goal = clamp((o.pos / 100) * travel, 0, travel);
    if (calm.matches) { Lx = goal; mode = 'idle'; render(); return; }
    spring = { k: 46, z: 0.9 }; mode = 'spring'; render(); kick();
  }

  // ---- Reaching through the glass: where the pointer seems to be pointing, the real element is. ----
  function reach(cx, cy) {
    if (!ready || !lensNow) return null;
    const r = root.getBoundingClientRect(); const D = dpr(); const Ls = Math.round(Lx * D) / D;
    const rel = cx - r.left - Ls;
    if (rel < 0 || rel >= P) return null;
    const i = Math.min(n - 1, Math.floor(rel / w));
    const u = Ls + (i + 0.5) * w + through(rel - i * w - w / 2, lensNow);
    if (u < 0 || u > W) return null;
    for (const hit of document.elementsFromPoint(r.left + u, cy)) if (root.contains(hit) && !pane.contains(hit) && hit !== root) return hit;
    return null;
  }
  const doer = (x) => x?.closest('button, a[href], summary, label, input, select, textarea, [role="button"]');
  function press(x) {
    const t = doer(x); if (!t || pane.contains(t)) return;
    if (t.matches('textarea, select, input:not([type="checkbox"], [type="radio"], [type="button"], [type="submit"], [type="reset"], [type="range"])')) t.focus({ preventScroll: true }); else t.click();
  }
  function glance() {
    hoverFrame = 0; if (!hover || drag) return;
    const t = doer(reach(hover.x, hover.y));
    if (t) glass.setAttribute('data-reach', ''); else glass.removeAttribute('data-reach');
  }

  const on = (target, type, fn, opt) => target.addEventListener(type, fn, { signal: off.signal, ...opt });
  const rubber = (x) => (x < 0 ? x * 0.3 : x > travel ? travel + (x - travel) * 0.3 : x);
  on(glass, 'pointerdown', (e) => {
    if (e.button !== 0 || !ready) return;
    glass.setPointerCapture(e.pointerId);
    if (frame) { cancelAnimationFrame(frame); frame = 0; }
    mode = 'idle'; vel = 0; hold = 0;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, L: Lx, moved: false, s: [[performance.now(), e.clientX]] };
  });
  on(glass, 'pointermove', (e) => {
    if (!drag) { hover = { x: e.clientX, y: e.clientY }; if (!hoverFrame) hoverFrame = requestAnimationFrame(glance); return; }
    if (e.pointerId !== drag.id) return;
    if (!drag.moved) {
      if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 4) return;
      drag.moved = true; drag.x = e.clientX; drag.L = Lx; glass.setAttribute('data-drag', ''); glass.removeAttribute('data-reach');
    }
    Lx = rubber(drag.L + e.clientX - drag.x);
    drag.s.push([performance.now(), e.clientX]); if (drag.s.length > 8) drag.s.shift();
    kick();
  });
  function release(e, cancelled) {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag; drag = null; glass.removeAttribute('data-drag');
    if (glass.hasPointerCapture(e.pointerId)) glass.releasePointerCapture(e.pointerId);
    if (!d.moved) { if (!cancelled) press(reach(e.clientX, e.clientY)); return; }
    const now = performance.now(); const recent = d.s.filter((s) => now - s[0] < 90);
    let v = 0;
    if (recent.length > 1) { const a = recent[0]; const b = recent[recent.length - 1]; v = b[0] > a[0] ? ((b[1] - a[1]) / (b[0] - a[0])) * 1000 : 0; }
    vel = clamp(v, -3200, 3200);
    if (calm.matches) { slideTo(clamp(Lx, 0, travel)); return; }
    if (Lx < 0 || Lx > travel) { goal = clamp(Lx, 0, travel); mode = 'spring'; spring = { k: 120, z: 0.7 }; } else if (Math.abs(vel) > 40) mode = 'glide'; else { mode = 'idle'; vel = 0; }
    kick();
  }
  on(glass, 'pointerup', (e) => release(e, false));
  on(glass, 'pointercancel', (e) => release(e, true));
  on(glass, 'pointerleave', () => { hover = null; glass.removeAttribute('data-reach'); });
  on(glass, 'keydown', (e) => {
    const big = e.shiftKey ? 4 : 1; const step = Math.max(w * 2, travel * 0.05) * big;
    const from = mode === 'spring' ? goal : Lx; let to = null;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') to = from - step;
    else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') to = from + step;
    else if (e.key === 'PageUp') to = from - travel * 0.25;
    else if (e.key === 'PageDown') to = from + travel * 0.25;
    else if (e.key === 'Home') to = 0;
    else if (e.key === 'End') to = travel;
    if (to === null) return;
    e.preventDefault(); vel = 0; slideTo(to);
  });

  // ---- Keeping the copies true to the original ----
  on(root, 'click', (e) => { const b = e.target.closest?.('[data-glass]'); if (b && !pane.contains(b)) setClear(!cleared); });
  on(root, 'input', (e) => { if (pane.contains(e.target)) return; const p = path(e.target); if (p) everywhere(p, (x) => { if ('value' in x) x.value = e.target.value; if ('checked' in x) x.checked = e.target.checked; }); });
  on(root, 'change', (e) => { if (pane.contains(e.target)) return; const p = path(e.target); if (p) everywhere(p, (x) => { if ('checked' in x) x.checked = e.target.checked; if ('selectedIndex' in x) x.selectedIndex = e.target.selectedIndex; }); });
  // A focus ring on something under the glass would be hidden by the copies, so the copies wear the same ring.
  function paintRing() {
    if (!echo) return;
    everywhere(echo.path, (x) => { for (const [k, v] of echo.style) x.style.setProperty(k, v); });
  }
  on(root, 'focusin', (e) => {
    const t = e.target; if (pane.contains(t) || t === root || !t.matches?.(':focus-visible')) return;
    const p = path(t); if (!p) return;
    const cs = getComputedStyle(t);
    echo = { path: p, style: ['outline-color', 'outline-style', 'outline-width', 'outline-offset', 'box-shadow'].map((k) => [k, cs.getPropertyValue(k)]) };
    paintRing();
  });
  on(root, 'focusout', () => { if (!echo) return; const r = echo; echo = null; everywhere(r.path, (x) => { for (const [k] of r.style) x.style.removeProperty(k); }); });

  // Headline fits its place, whatever is typed.
  function fit() {
    fitting = 0;
    const head = root.querySelector('[data-text="title"]'); const demo = head?.closest('.mt-reeded-glass__demo');
    if (!head || !demo || pane.contains(head)) return;
    let hs = 1; demo.style.setProperty('--hs', '1');
    const limit = demo.clientHeight * 0.5;
    for (let i = 0; i < 12 && (head.scrollHeight > limit || head.scrollWidth > head.clientWidth + 1) && hs > 0.2; i++) { hs *= 0.88; demo.style.setProperty('--hs', hs.toFixed(3)); }
  }
  const mo = new MutationObserver((records) => {
    let again = false; let titled = false;
    for (const r of records) {
      if (pane.contains(r.target)) continue;
      if (r.target === root) { if (r.type === 'childList') again = true; continue; }
      if (r.target.nodeType === 1 && r.target.closest?.('[data-text="title"]') || r.target.parentNode?.closest?.('[data-text="title"]')) titled = true;
      if (r.type === 'childList') { again = true; continue; }
      const p = path(r.target); if (!p) { again = true; continue; }
      if (r.type === 'characterData') { everywhere(p, (x) => { x.data = r.target.data; }); continue; }
      if (r.attributeName === 'id' || r.attributeName === 'name') continue;
      const v = r.target.getAttribute(r.attributeName);
      everywhere(p, (x) => { if (v === null) x.removeAttribute(r.attributeName); else x.setAttribute(r.attributeName, v); });
    }
    if (again) later();
    if (titled && !fitting) fitting = requestAnimationFrame(fit);
  });
  mo.observe(root, { subtree: true, childList: true, characterData: true, attributes: true });

  // Style sheets that arrive later (another part added to the page) reach the copies too.
  const styles = new MutationObserver(() => dress());
  styles.observe(document.head, { childList: true, subtree: true, characterData: true });
  const ro = new ResizeObserver(() => {
    if (pending) return;
    pending = requestAnimationFrame(() => {
      pending = 0;
      if (ready && root.clientWidth === W && root.clientHeight === H) return;
      const pct = travel ? Lx / travel : 0; const was = ready; build();
      if (!ready) return;
      fit();
      if (!was) intro(); else { Lx = clamp(pct, 0, 1) * travel; goal = clamp(goal, 0, travel); render(); }
    });
  });
  ro.observe(root);
  const sight = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen && (mode !== 'idle' || clear !== clearGoal)) kick(); });
  sight.observe(root);

  // Type that arrives late changes how the headline fits.
  document.fonts?.addEventListener('loadingdone', () => { if (!fitting) fitting = requestAnimationFrame(fit); }, { signal: off.signal });
  build(); fit(); if (ready) intro();

  return {
    update(next) {
      const before = { ...o };
      o = { ...o, ...next };
      if (!ready) { build(); fit(); if (ready) intro(); return; }
      if (o.rib !== before.rib || o.width !== before.width) { const pct = travel ? Lx / travel : 0; build(); Lx = clamp(pct, 0, 1) * travel; goal = clamp(goal, 0, travel); }
      else if (thru && (o.amount !== before.amount || o.bend !== before.bend)) bendPage();
      if (o.pos !== before.pos) slideTo((o.pos / 100) * travel, true);
      render();
    },
    replay() { if (ready) { setClear(false); intro(); } },
    destroy() {
      off.abort(); mo.disconnect(); styles.disconnect(); ro.disconnect(); sight.disconnect();
      cancelAnimationFrame(frame); cancelAnimationFrame(hoverFrame); cancelAnimationFrame(pending); cancelAnimationFrame(fitting); clearTimeout(rebuildTimer);
      const b = root.querySelector('[data-glass]');
      if (b) { b.setAttribute('aria-pressed', 'false'); if (b.firstChild?.nodeType === 3) b.firstChild.data = LABELS[0]; }
      const demo = root.querySelector('.mt-reeded-glass__demo');
      if (demo) { demo.style.removeProperty('--hs'); if (!demo.getAttribute('style')) demo.removeAttribute('style'); }
      pane.remove();
    },
  };
}
