const NS = 'http://www.w3.org/2000/svg';
const TAU = Math.PI * 2;
const MAX = 8;                    // eight names at most: more cannot be set legibly around a dial
const EDGE = 138;                 // names stay inside this, the plate edge is at 150
const RIDGES = 72;                // five degrees to a ridge

// One lamp, high on the upper left, towards the viewer. x right, y down, z out of the screen.
const unit = (v) => { const n = Math.hypot(...v); return v.map((x) => x / n); };
const LAMP = unit([-0.52, -0.6, 0.62]);
const HALF = unit([LAMP[0], LAMP[1], LAMP[2] + 1]);
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;

/** Colour of a small face of the knob: its body colour lit by the lamp, a gloss, and a little light thrown back by the plate. */
function lit(nx, ny, nz, body, plate, sheen) {
  const len = Math.hypot(nx, ny, nz); nx /= len; ny /= len; nz /= len;
  const lam = Math.max(0, nx * LAMP[0] + ny * LAMP[1] + nz * LAMP[2]);
  const h = Math.max(0, nx * HALF[0] + ny * HALF[1] + nz * HALF[2]);
  const gloss = sheen * (0.16 * h ** 9 + 0.9 * h ** 80);
  const back = Math.max(0, -(nx * LAMP[0] + ny * LAMP[1]) / 0.8) * 0.16;   // plate light on faces turned away from the lamp
  return body.map((c, k) => Math.min(255, c * (0.16 + 0.95 * lam) + 255 * (0.03 * lam + gloss) + plate[k] * back * (0.35 + 0.4 * (c / 255))));
}

export function mount(root, options = {}) {
  let o = { choices: 'Raw, Sanded, Honed, Satin, Gloss, Mirror', sweep: 270, value: 1, ...options };
  const knob = root.querySelector('.mt-rotary-selector__knob');
  const turn = root.querySelector('.mt-rotary-selector__turn');
  const scale = root.querySelector('.mt-rotary-selector__scale');
  const metal = root.querySelector('.mt-rotary-selector__metal');
  const pen = metal.getContext('2d');
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const off = new AbortController();
  const on = (el, type, fn, more) => el.addEventListener(type, fn, { signal: off.signal, ...more });
  let names = []; let marks = []; let index = 0; let angle = 0; let aim = 0; let speed = 0; let frame = 0; let last = 0; let raw = 0; let drag = null; let seen = true;
  let body = [26, 28, 27]; let plate = [169, 201, 182]; let px = 0; let fixed = null;

  const step = () => o.sweep / Math.max(1, names.length - 1);
  const angleOf = (i) => -o.sweep / 2 + i * step();
  const nearest = (a) => Math.min(names.length - 1, Math.max(0, Math.round((a + o.sweep / 2) / step())));

  // ---- the metal: ridges are redrawn as they turn, because the lamp does not turn with them -------------------
  const probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  probe.canvas.width = 1; probe.canvas.height = 1;
  const rgbOf = (text, fallback) => { try { probe.clearRect(0, 0, 1, 1); probe.fillStyle = '#000'; probe.fillStyle = String(text).trim() || '#000'; probe.fillRect(0, 0, 1, 1); const d = probe.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2]]; } catch { return fallback; } };
  function colours() {
    const s = getComputedStyle(root);
    body = rgbOf(s.getPropertyValue('--body'), body); plate = rgbOf(s.getPropertyValue('--ground'), plate);
  }
  const fill = (c) => `rgb(${c[0] | 0} ${c[1] | 0} ${c[2] | 0})`;
  const sheenOf = () => mix(1, 0.55, Math.min(1, (body.reduce((a, b) => a + b, 0) / 765) * 1.6));

  /** Everything on the knob that does not turn, shaded pixel by pixel: dished face, bevel, shadow ring, rounded outer edge. */
  function still() {
    const n = px; if (n < 8) { fixed = null; return; }
    const img = new ImageData(n, n); const d = img.data; const R = n / 2; const sheen = sheenOf(); const lampAngle = Math.atan2(LAMP[1], LAMP[0]);
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const dx = x + 0.5 - R; const dy = y + 0.5 - R; const dist = Math.hypot(dx, dy); const r = dist / R;
        if (r > 1.01) continue;
        const cx = dist ? dx / dist : 0; const cy = dist ? dy / dist : 0; const phi = Math.atan2(dy, dx);
        let col = [0, 0, 0]; let a = 1;
        if (r < 0.7) {                                  // top face: a very shallow dish, turned on a lathe
          const tilt = 0.2 * (r / 0.7) ** 1.6;
          col = lit(cx * tilt, cy * tilt, 1, body, plate, sheen);
          const bow = Math.cos(2 * (phi - lampAngle)) ** 4;                         // a turned face catches the lamp in two opposite lobes
          const grain = Math.sin(Math.floor(dist * 1.7) * 12.9898) * 43758.5453 % 1;
          const fine = 1 + 0.018 * grain + 0.008 * Math.sin(dist * 1.9);
          const lobe = 0.075 * bow * smooth(0.12, 0.6, r) * sheen;
          col = col.map((c) => Math.min(255, c * fine + 255 * lobe));
        } else if (r < 0.77) {                          // rounded bevel down to the grip
          const tilt = mix(0.2, 1.7, smooth(0, 1, (r - 0.7) / 0.07));
          col = lit(cx * tilt, cy * tilt, 1, body, plate, sheen);
        } else if (r < 0.955) {                         // over the ridges: only the shadow the raised face throws on them
          a = 0.62 * (1 - smooth(0.77, 0.93, r));
        } else {                                        // outer edge rolling away
          const tilt = mix(0.3, 2.4, smooth(0.955, 1, r) ** 1.4);
          col = lit(cx * tilt, cy * tilt, 1, body, plate, sheen);
          a = 1 - smooth(R - 1.2, R + 0.3, dist);
        }
        const k = (y * n + x) * 4;
        d[k] = col[0]; d[k + 1] = col[1]; d[k + 2] = col[2]; d[k + 3] = Math.round(Math.min(1, Math.max(0, a)) * 255);
      }
    }
    fixed = document.createElement('canvas'); fixed.width = n; fixed.height = n; fixed.getContext('2d').putImageData(img, 0, 0);
  }

  // One ridge as five faces across a 5 degree period: flat valley, climbing wall, flat crest, falling wall, flat valley.
  // [from, to] in periods from the crest, kind (0 valley, 1 wall, 2 crest), lean of the face to its side.
  const FACES = [[-0.5, -0.42, 0, 0], [-0.42, -0.06, 1, 1], [-0.06, 0.06, 2, 0], [0.06, 0.42, 1, -1], [0.42, 0.5, 0, 0]];
  function paint(deg) {
    if (!px) return;
    const R = px / 2; const sheen = sheenOf(); const P = TAU / RIDGES; const base = deg * (Math.PI / 180);
    const r0 = R * 0.77; const r1 = R * 0.965;
    pen.clearRect(0, 0, px, px);
    pen.fillStyle = fill(body.map((c) => c * 0.25)); pen.beginPath(); pen.arc(R, R, r1, 0, TAU); pen.fill();
    for (let j = 0; j < RIDGES; j++) {
      const c = base + j * P;
      for (const [from, to, kind, lean] of FACES) {
        const a0 = c + from * P; const a1 = c + to * P; const mid = (a0 + a1) / 2;
        const rx = Math.cos(mid); const ry = Math.sin(mid);
        const out = kind === 0 ? 0.1 : 0.33;                           // the faces also lean outward, like a flange
        const col = lit(rx * out - ry * lean * 0.8, ry * out + rx * lean * 0.8, 1, body, plate, sheen);
        const dark = kind === 0 ? 0.5 : 1;
        pen.fillStyle = fill(col.map((v) => v * dark));
        pen.beginPath(); pen.arc(R, R, r1, a0, a1 + 0.004); pen.arc(R, R, r0, a1 + 0.004, a0, true); pen.closePath(); pen.fill();
      }
    }
    if (fixed) pen.drawImage(fixed, 0, 0);
  }
  function fitMetal() {
    const w = knob.offsetWidth; if (!w) return;
    const n = Math.round(w * Math.min(devicePixelRatio || 1, 2));
    if (n === px) return;
    px = n; metal.width = n; metal.height = n; colours(); still(); paint(angle);
  }

  // ---- names around the dial: measured, then shrunk or wrapped until they sit inside the plate and clear of each other
  const LEVELS = [[13.5, 1], [12, 1], [12, 2], [10.5, 2], [10, 2]];
  const parts = (name) => {
    const cuts = []; for (let i = 1; i < name.length - 1; i++) if (name[i] === ' ' || name[i] === '-') cuts.push(i);
    if (!cuts.length) return [name];
    const best = cuts.reduce((b, c) => (Math.abs(c - name.length / 2) < Math.abs(b - name.length / 2) ? c : b));
    return name[best] === ' ' ? [name.slice(0, best), name.slice(best + 1)] : [name.slice(0, best + 1), name.slice(best + 1)];
  };
  function setLabel(m, level, clip = 0) {
    const [size, lines] = LEVELS[level]; const { text, c, s, name } = m;
    let list = lines === 2 ? parts(name) : [name];
    if (clip) list = list.map((t) => (t.length > clip ? `${t.slice(0, Math.max(2, clip - 1))}\u2026` : t));
    text.style.fontSize = `${size}px`; text.replaceChildren();
    text.setAttribute('text-anchor', Math.abs(c) < 0.25 ? 'middle' : c > 0 ? 'start' : 'end');
    const lead = size * 1.08; const top = s * 93 + size * 0.33 - ((list.length - 1) * lead) / 2;
    list.forEach((t, k) => { const row = document.createElementNS(NS, 'tspan'); row.textContent = t; row.setAttribute('x', c * 91); row.setAttribute('y', top + k * lead); text.append(row); });
    m.level = level; m.clip = clip;
  }
  function box(m) { try { const b = m.text.getBBox(); return { l: b.x, r: b.x + b.width, t: b.y, b: b.y + b.height }; } catch { return null; } }
  const clash = (a, b) => a.l < b.r + 3 && b.l < a.r + 3 && a.t < b.b + 1 && b.t < a.b + 1;
  function fitNames() {
    if (!marks.length) return;
    marks.forEach((m) => setLabel(m, 0));
    for (let pass = 0; pass < 14; pass++) {
      const boxes = marks.map(box); if (boxes.some((b) => !b || b.r - b.l < 1)) return;      // not drawn yet: measured again when it is
      const bad = new Set();
      boxes.forEach((b, i) => {
        if (b.l < -EDGE || b.r > EDGE || b.t < -128 || b.b > 128) bad.add(i);
        for (let k = i + 1; k < boxes.length; k++) if (clash(b, boxes[k])) { bad.add(i); bad.add(k); }
      });
      if (!bad.size) break;
      let moved = false;
      for (const i of bad) {
        const m = marks[i];
        if (m.level < LEVELS.length - 1) { setLabel(m, m.level + 1); moved = true; continue; }
        const longest = Math.max(...[...m.text.children].map((t) => t.textContent.length));
        if (longest > 4) { setLabel(m, m.level, longest - 1); moved = true; }
      }
      if (!moved) break;
    }
    // One size for the whole dial unless a long name needed to go smaller than a reader should be asked to.
    const common = Math.max(12, Math.min(...marks.map((m) => LEVELS[m.level][0])));
    marks.forEach((m) => { if (LEVELS[m.level][0] > common) m.text.style.fontSize = `${common}px`; });
    marks.forEach((m) => { const b = box(m); if (!b) return; m.hit.setAttribute('x', b.l - 6); m.hit.setAttribute('y', b.t - 5); m.hit.setAttribute('width', b.r - b.l + 12); m.hit.setAttribute('height', b.b - b.t + 10); });
  }

  function draw() {
    const a0 = (angleOf(0) - 90) * (Math.PI / 180); const a1 = (angleOf(names.length - 1) - 90) * (Math.PI / 180);
    const rim = (r, shift) => { const f = (a) => `${Math.cos(a) * r + shift} ${Math.sin(a) * r + shift}`; return `M${f(a0)}A${r} ${r} 0 ${a1 - a0 > Math.PI ? 1 : 0} 1 ${f(a1)}`; };
    const arc = document.createElementNS(NS, 'path'); arc.setAttribute('d', rim(70, 0)); arc.setAttribute('data-arc', '');
    const arcLit = document.createElementNS(NS, 'path'); arcLit.setAttribute('d', rim(70, 0.9)); arcLit.setAttribute('data-arc-lit', '');
    marks = names.map((name, i) => {
      const a = (angleOf(i) - 90) * (Math.PI / 180); const c = Math.cos(a); const s = Math.sin(a);
      const tick = document.createElementNS(NS, 'path'); tick.setAttribute('d', `M${c * 76} ${s * 76}L${c * 85} ${s * 85}`);
      const hit = document.createElementNS(NS, 'rect'); const text = document.createElementNS(NS, 'text');
      hit.addEventListener('click', () => choose(i));
      return { name, c, s, tick, text, hit, level: 0, clip: 0 };
    });
    scale.replaceChildren(arcLit, arc, ...marks.flatMap((m) => [m.tick, m.hit, m.text]));
    fitNames();
  }
  function choose(i, quiet = false) {
    index = Math.min(names.length - 1, Math.max(0, i));
    aim = angleOf(index); raw = aim;
    knob.setAttribute('aria-valuemax', names.length);
    knob.setAttribute('aria-valuenow', index + 1);
    knob.setAttribute('aria-valuetext', names[index]);
    marks.forEach((m, k) => { m.tick.toggleAttribute('data-on', k === index); m.text.toggleAttribute('data-on', k === index); });
    if (!quiet) root.dispatchEvent(new CustomEvent('change', { bubbles: true, detail: { index, value: names[index] } }));
    run();
  }
  const show = () => { turn.style.setProperty('--turn', `${angle.toFixed(2)}deg`); paint(angle); };
  // A stiff, slightly under-damped spring: one small overshoot, then still.
  function tick(now) {
    const dt = Math.min(0.032, Math.max(0, now - last) / 1000 || 0.016); last = now;
    for (let k = 0; k < 4; k++) { speed += ((aim - angle) * 900 - speed * 34) * (dt / 4); angle += speed * (dt / 4); }
    if (Math.abs(aim - angle) > 0.05 || Math.abs(speed) > 0.5) { show(); frame = seen ? requestAnimationFrame(tick) : 0; }
    else { angle = aim; speed = 0; frame = 0; show(); }
  }
  function run() {
    if (calm.matches || !seen) { angle = aim; speed = 0; show(); return; }
    if (!frame) { last = performance.now(); frame = requestAnimationFrame(tick); }
  }
  const bearing = (e) => { const r = knob.getBoundingClientRect(); return Math.atan2(e.clientY - r.y - r.height / 2, e.clientX - r.x - r.width / 2) * (180 / Math.PI); };

  // Held at the rim it follows the hand round. Held near the middle, moving right or up turns it, because a bearing there means nothing.
  // The knob takes focus from the press itself, so a drag leaves no keyboard ring behind.
  on(knob, 'pointerdown', (e) => {
    const r = knob.getBoundingClientRect(); knob.setPointerCapture(e.pointerId); raw = angleOf(index);
    drag = { rim: Math.hypot(e.clientX - r.x - r.width / 2, e.clientY - r.y - r.height / 2) > r.width * 0.26, b: bearing(e), x: e.clientX, y: e.clientY };
  });
  on(knob, 'pointermove', (e) => {
    if (drag === null) return;
    const b = bearing(e); let d = drag.rim ? b - drag.b : (e.clientX - drag.x - (e.clientY - drag.y)) * 0.9;
    if (d > 180) d -= 360; if (d < -180) d += 360;
    drag = { ...drag, b, x: e.clientX, y: e.clientY };
    raw = Math.min(o.sweep / 2, Math.max(-o.sweep / 2, raw + d));
    const i = nearest(raw); const half = step() / 2; const away = raw - angleOf(i);
    if (i !== index) { const r = raw; choose(i); raw = r; }
    aim = angleOf(i) + Math.sign(away) * half * 0.55 * (Math.abs(away) / half) ** 2.4;
    run();
  });
  const drop = () => { if (drag !== null) { drag = null; aim = angleOf(index); run(); } };
  on(knob, 'pointerup', drop); on(knob, 'pointercancel', drop);
  on(knob, 'keydown', (e) => {
    const to = { ArrowRight: index + 1, ArrowUp: index + 1, ArrowLeft: index - 1, ArrowDown: index - 1, Home: 0, End: names.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault(); choose(to);
  });

  const size = new ResizeObserver(fitMetal); size.observe(knob);
  const sight = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) { fitNames(); run(); } }); sight.observe(root);
  if (document.fonts) { document.fonts.ready.then(() => { if (!off.signal.aborted) fitNames(); }); on(document.fonts, 'loadingdone', fitNames); }

  function set(next) {
    o = { ...o, ...next };
    const list = String(o.choices).split(',').map((s) => s.trim()).filter(Boolean).slice(0, MAX);
    names = list.length > 1 ? list : ['One', 'Two'];
    colours(); still(); draw(); choose(next.value ?? index, true);
  }
  set({ value: o.value }); fitMetal(); angle = aim; show();
  return {
    update: (next) => { set(next); paint(angle); },
    destroy() {
      off.abort(); size.disconnect(); sight.disconnect(); cancelAnimationFrame(frame);
      scale.replaceChildren(); turn.style.removeProperty('--turn');
      metal.removeAttribute('width'); metal.removeAttribute('height'); px = 0; fixed = null;
    },
  };
}
