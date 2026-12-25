// The pictures are rendered (studio/parts/lever-frame.py): orthographic, from the front, 24 degrees above.
// du = design units, about a millimetre, x right and y up on the screen, measured from the foot of a lever.
const DEG = Math.PI / 180;
const SE = Math.sin(24 * DEG), CE = Math.cos(24 * DEG);
const ARC = 26, NF = 7, STEP = (2 * ARC) / (NF - 1);
const BASE = '/assets/parts/lever-frame/';
const FILES = { light: 'paint-light', gloss: 'paint-gloss', steel: 'steel', shade: 'shade', unit: 'unit', unitShade: 'unit-shade', slab: 'slab', beam: 'beam', door: 'door' };
const LEVER = { x0: -300, y1: 590, w: 600, h: 570 };
const UNIT = { x0: -260, y1: 340, w: 640, h: 410 };
const SHADE = { x0: -300, y1: 640, w: 1000, h: 720, pw: 450, ph: 324, px: 166.3, py: 49.7 };   // px, py: the shadow of the pivot on the door
const PIVOT = 104 * CE;
const BACK = 136 * SE, WALL = 130 * SE, FRONT = 120 * SE, APRON = 150 * CE, SLAB = BACK + FRONT + APRON;
const TOP = 575;
const TILE = 512, BEAM = 150;
const MAX = 6;
const PULL = 12.5, FASTEST = 7;       // doors: widths per second, per second
const FALL = 30, RISE = 34;           // leaves of the low form: heights per second, per second

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const upper = (t) => String(t).toUpperCase();

let pictures = null;
function load() {
  pictures ??= Promise.all(Object.entries(FILES).map(([k, f]) => new Promise((done) => {
    const im = new Image(); im.decoding = 'async'; im.crossOrigin = 'anonymous';
    im.onload = () => done([k, im]); im.onerror = () => done([k, null]); im.src = `${BASE}${f}.webp`;
  }))).then((all) => Object.fromEntries(all));
  return pictures;
}

const dot = document.createElement('canvas'); dot.width = dot.height = 1;
const probe = dot.getContext('2d', { willReadFrequently: true });
function rgb(text) {
  probe.clearRect(0, 0, 1, 1); probe.fillStyle = '#555'; probe.fillStyle = String(text).trim() || '#555'; probe.fillRect(0, 0, 1, 1);
  return [...probe.getImageData(0, 0, 1, 1).data].slice(0, 3);
}
const luminance = (c) => { const f = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
const ruler = document.createElement('canvas').getContext('2d');

function namesOf(text) {
  const names = String(text ?? '').split(',').map((s) => s.trim()).filter(Boolean).slice(0, MAX);
  return names.length ? names : ['Home'];
}

export function mount(root, options = {}) {
  const found = [...root.childNodes].map((nd) => nd.cloneNode(true));
  let o = { links: 'Materials, Process, Journal, About', text: 'Cast iron, painted by hand and left to age.|Heavy at the bottom, light at the top.|Steel goes bright where hands go.|Two ends, two notches, nothing in between.', at: 2, ...options };
  const q = (s) => root.querySelector(`.mt-lever-frame__${s}`), all = (s) => [...root.querySelectorAll(`.mt-lever-frame__${s}`)];
  const layer = (n) => root.querySelector(`[data-layer="${n}"]`);
  const stage = q('stage'), titleEl = q('title'), doorsBox = q('doors'), tabsBox = q('tabs');
  const back = layer('back'), floor = layer('floor'), front = layer('front');
  const tabs = all('tab'), doors = all('door'), bays = all('bay'), leaves = bays.map((b) => b.firstElementChild);
  const wheels = doors.map((d) => [...d.querySelectorAll('.mt-lever-frame__wheel')]);
  const cast = { bevel: q('bevel'), spec: q('spec'), dif: q('dif'), drop: q('drop'), soft: q('soft') };
  const ctx = front.getContext('2d');
  const calm = matchMedia('(prefers-reduced-motion: reduce)');

  let art = null, alive = true, seen = true, names = [], n = 0, cur = 0;
  let W = 0, H = 0, dpr = 1, L = null, C = null;
  let lev = [], raf = 0, last = 0, making = 0, makingFrame = 0;
  const rail = { order: [0], pos: 0, v: 0, target: 0, side: -1, wait: 0, hits: 0, held: false };
  const shock = { t: -1e9, power: 0 };
  let dust = [];
  const undo = [];
  const listen = (el, ev, fn, opt) => { el.addEventListener(ev, fn, opt); undo.push(() => el.removeEventListener(ev, fn, opt)); };

  // ---------------------------------------------------------------- colours
  function colours() {
    const cs = getComputedStyle(root), ground = rgb(cs.getPropertyValue('--ground')), l = luminance(ground);
    const deep = 1 - Math.min(1, l * 5), up = (v) => Math.min(255, v * (1 + 0.16 * deep) + 5 * deep);   // very dark paint still shows its relief
    const paints = leaves.map((x) => getComputedStyle(x).backgroundColor);
    const next = { tint: `rgb(${ground.map((v) => Math.round(up(v))).join(' ')})`, light: l, family: cs.fontFamily || 'sans-serif', paints };
    if (!C || next.paints.join() !== C.paints.join()) stamps.clear();
    C = next;
    root.style.setProperty('--dusk', (0.52 - 0.26 * Math.min(1, l * 1.6)).toFixed(3));
  }

  // ---------------------------------------------------------------- words that fit
  function wide(text, size, spacing = 0) {
    ruler.font = `800 ${size}px ${C.family}`;
    try { ruler.letterSpacing = `${spacing}em`; } catch { /* older engines measure without it */ }
    return ruler.measureText(text).width;
  }
  /** Narrower letters first, then smaller ones, then more lines. */
  function setTitle(boxW, boxH, most) {
    const t = upper(titleEl.textContent.trim()), st = titleEl.style;
    if (!t) { st.fontSize = '0px'; return 0; }
    const one = wide(t, 100, 0.015) / 100;
    let size = Math.min(most, boxH), narrow = clamp(boxW / (one * size), 0.78, 1), lines = 1;
    if (one * size * narrow > boxW) size = boxW / (one * narrow);
    while (size < 20 && lines < 4 && size * lines < boxH) { lines += 1; size = Math.min(boxH / lines, (boxW * lines * 0.86) / (one * narrow), most); }
    st.whiteSpace = lines > 1 ? 'normal' : 'nowrap'; st.width = lines > 1 ? `${boxW / narrow}px` : ''; st.fontSize = `${size.toFixed(2)}px`; st.transform = `scaleX(${narrow.toFixed(4)})`;
    const k = size / 110, set = (el, a, v) => el.setAttribute(a, v.toFixed(2));
    set(cast.bevel, 'stdDeviation', 1.5 * Math.max(0.42, k)); set(cast.spec, 'surfaceScale', 4.5 * Math.max(0.5, k)); set(cast.dif, 'surfaceScale', 4.5 * Math.max(0.5, k));
    set(cast.drop, 'dx', 3.4 * Math.max(0.4, k)); set(cast.drop, 'dy', 4.4 * Math.max(0.4, k)); set(cast.soft, 'stdDeviation', 2.6 * Math.max(0.34, k));
    return { size, w: lines > 1 ? boxW : one * size * narrow, h: size * lines };
  }

  // ---------------------------------------------------------------- layout: tall blocks get doors, low ones a row of bays
  function layout() {
    W = Math.max(1, root.offsetWidth); H = Math.max(1, root.offsetHeight); dpr = Math.min(2, window.devicePixelRatio || 1);
    const form = W / H >= 3 ? 'rail' : H < 320 ? 'stack' : 'panel';
    const m = clamp(Math.min(W, H) * 0.05, 9, 34), tall = TOP + FRONT + APRON;
    let hb = 0, x0 = m, s = 0, title = null, apron = 0, ph = 0, rows = 1;
    const size = (space, share) => {
      const slot = (W - m - x0) / n;
      rows = n > 2 && slot < 128 ? 2 : 1;
      s = Math.min(slot / 560, (space * share) / tall);
      ph = clamp(APRON * s * 0.7, 26, 60); apron = Math.max(APRON * s, rows * (ph + 5) + 7);
      const over = TOP * s + FRONT * s + apron - space * share;
      if (over > 0) s = Math.max(0.06, s - over / (TOP + FRONT));
    };
    if (form === 'rail') {
      size(H, 0.985);
      const wall = H - apron - FRONT * s - BACK * s;
      title = setTitle(W * 0.33, wall * 0.76, 190);
      x0 = title ? m * 1.5 + title.w + m * 1.5 : m; size(H, 0.985);
    } else {
      hb = form === 'panel' ? clamp(H * 0.135, 44, 88) : clamp(H * 0.15, 24, 44);
      size(H - hb, form === 'panel' ? 0.66 : 0.985);
    }
    const footY = H - apron - FRONT * s, slot = (W - m - x0) / n;
    L = { form, m, s, hb, x0, slot, footY, apron, ph, rows, wall: footY - WALL * s, title };
    L.cx = Array.from({ length: n }, (_, i) => x0 + slot * (i + 0.5));
    L.kb = hb / BEAM;
  }

  function place() {
    root.dataset.form = L.form;
    const { form, m, s, hb, footY, slot, ph, rows, apron } = L;
    // the name
    if (form === 'rail') {
      if (L.title) { titleEl.style.left = `${m * 1.5}px`; titleEl.style.top = `${(L.wall - L.title.h) / 2 + 2}px`; }
    } else {
      const space = form === 'panel' ? hb * 0.62 : hb * 0.82;
      const t = setTitle((W - 2.4 * m) * (form === 'panel' ? 0.6 : 1), space, 54); L.title = t;
      if (t) { titleEl.style.left = `${m * 1.2}px`; titleEl.style.top = `${Math.max(1, (space - t.h) / 2 + hb * 0.05)}px`; }
    }
    // name plates and the reach of every lever
    const reach = Math.max(0, footY - TOP * s), type = clamp(ph * 0.46, 14, 25);
    tabs.forEach((tab, i) => {
      tab.hidden = i >= n; if (i >= n) return;
      const x = L.x0 + slot * i, plate = tab.firstElementChild, lamp = plate.firstElementChild, label = plate.lastElementChild, full = names[i];
      Object.assign(tab.style, { left: `${x}px`, width: `${slot}px`, top: `${reach}px`, height: `${H - reach}px` });
      const most = rows > 1 ? Math.min(slot * 1.92, 220) : Math.min(slot * 0.94, 340), pad = ph * 0.36, room = type * 1.42;
      const natural = wide(upper(full), type, 0.045);
      const lit = most - 2 * pad - room > Math.min(natural * 0.8, 44);
      lamp.style.display = lit ? '' : 'none';
      const free = most - 2 * pad - (lit ? room : 0), narrow = clamp(free / natural, 0.7, 1);
      let text = full; while (text.length > 1 && wide(upper(text === full ? text : `${text}…`), type, 0.045) * narrow > free + 0.5) text = text.slice(0, -1).trimEnd();
      if (text !== full) text += '…';
      const w = wide(upper(text), type, 0.045);
      label.textContent = text; tab.setAttribute('aria-label', full);
      Object.assign(label.style, { fontSize: `${type}px`, transform: `scaleX(${narrow.toFixed(4)})`, marginInline: `${((w * narrow - w) / 2).toFixed(2)}px` });
      const pw = clamp(w * narrow + 2 * pad + (lit ? room : 0), Math.min(most, ph * 2.5), most);
      const top = H - apron + (apron - rows * ph - (rows - 1) * 5) / 2 + (rows > 1 && i % 2 ? ph + 5 : 0) + (rows > 1 ? 1 : ph * 0.03);
      Object.assign(plate.style, { width: `${pw}px`, height: `${ph}px`, borderWidth: `${(ph * 0.324).toFixed(2)}px`, fontSize: `${type}px`, left: `${clamp(x + slot / 2 - pw / 2, 3, Math.max(3, W - 3 - pw)) - x}px`, top: `${top - reach}px` });
    });
    // bays of the low forms
    bays.forEach((b, i) => {
      b.hidden = form === 'panel' || i >= n; if (b.hidden) return;
      const g = clamp(slot * 0.035, 3, 9), t = form === 'stack' ? hb : g;
      Object.assign(b.style, { left: `${L.x0 + slot * i + g}px`, top: `${t}px`, width: `${slot - 2 * g}px`, height: `${L.wall - t}px` });
      b.firstElementChild.style.setProperty('--edge', `${clamp((L.wall - t) * 0.26, 20, 62)}px`);
    });
    if (form === 'panel') placeDoors(); else for (const p of ['left', 'top', 'width', 'height']) doorsBox.style[p] = '';
  }

  function placeDoors() {
    const { m, hb, s, kb, wall, footY } = L, side = Math.max(6, m * 0.55), dw = W - 2 * side, dh = wall - hb + 8;
    L.dw = dw; L.step = dw + side;
    Object.assign(doorsBox.style, { left: `${side}px`, top: `${hb}px`, width: `${dw}px`, height: `${dh}px` });
    const edge = clamp(dh * 0.19, 34, 78), rim = edge * 0.47, pad = edge * 0.72;
    const clear = footY - (TOP - 24) * s - hb, broad = dw > 620 || (dw > 400 && dh < dw * 0.75), r = 58 * kb, wheel = 120 * kb;
    const free = L.title ? m * 1.2 + L.title.w + wheel * 0.85 - side : 0, first = clamp(free, dw * 0.13, dw * 0.68);   // the first wheel keeps clear of the name
    doors.forEach((d, i) => {
      if (i >= n) { d.hidden = true; return; }
      const leaf = d.querySelector('.mt-lever-frame__leaf'), pic = leaf.querySelector('.mt-lever-frame__pic'), words = leaf.querySelector('.mt-lever-frame__words');
      const name = words.firstElementChild, text = words.lastElementChild;
      leaf.style.setProperty('--edge', `${edge}px`); leaf.style.setProperty('--under', `${46 * kb + 14}px`); leaf.dataset.print = luminance(rgb(C.paints[i])) > 0.24 ? 'dark' : 'light';
      const box = broad ? { x: pad * 1.15, y: pad * 0.86, w: dw * 0.5 - pad * 1.5, h: clear - pad * 0.86 } : { x: pad, y: Math.max(pad, clear * 0.44), w: dw - 2 * pad, h: clear * 0.56 };
      Object.assign(pic.style, broad ? { left: `${dw * 0.5}px`, top: `${rim}px`, width: `${dw * 0.5 - rim}px`, height: `${dh - rim}px` } : { left: `${rim}px`, top: `${rim}px`, width: `${dw - 2 * rim}px`, height: `${Math.max(20, clear * 0.44 - rim - 8)}px` });
      Object.assign(words.style, { left: `${box.x}px`, top: `${box.y}px`, width: `${box.w}px` });
      // the name as large as the free part of the door allows, the sentence under it
      const one = wide(upper(names[i]) || 'A', 100) / 100, says = !!text.textContent;
      let size = Math.min(box.w / one, box.h * (says ? 0.74 : 0.95), 230), small = clamp(box.h * 0.155, 15, 27);
      size = Math.max(size, 20);
      name.style.fontSize = `${size.toFixed(1)}px`; text.style.fontSize = `${small}px`; text.hidden = !says;
      while (small > 14 && words.offsetHeight > box.h) { small -= 1; size = Math.max(20, size * 0.95); text.style.fontSize = `${small}px`; name.style.fontSize = `${size.toFixed(1)}px`; }
      while (size > 20 && words.offsetHeight > dh - box.y - rim) { size *= 0.9; name.style.fontSize = `${size.toFixed(1)}px`; }
      [...d.querySelectorAll('.mt-lever-frame__hang')].forEach((h, j) => {
        h.style.left = `${j ? dw * 0.88 : first}px`; h.style.top = `${-14 * kb - r}px`;                    // the axle: the wheel stands on the rail
        Object.assign(h.firstElementChild.style, { width: `${wheel}px`, height: `${wheel}px`, left: `${-wheel / 2}px`, top: `${-wheel / 2}px` });
        Object.assign(h.lastElementChild.style, { width: `${60 * kb}px`, height: `${150 * kb}px`, left: `${-30 * kb}px`, top: `${-23 * kb}px` });
      });
    });
    L.turn = r;
  }

  // ---------------------------------------------------------------- what stands still, painted in slices beside the page and put on it in one go
  const snap = (v) => Math.round(v * dpr) / dpr;                              // whole pixels: two pieces that overlap would show a line
  function tiles(g, img, x0, x1, y, h, k) {
    const w = img.naturalWidth * k; for (let i = 0; x0 + i * w < x1; i++) { const a = snap(x0 + i * w), b = snap(x0 + (i + 1) * w); g.drawImage(img, a, y, b - a, h); }
  }
  function plate(g, x, y, w, h, edge) {                                       // a pressed plate from the door picture: corners, rivets, flat field
    const im = art.door; if (!im || w < 2 * edge || h < 2 * edge) return;
    const S = 512, c = 110, mid = S - 2 * c, part = mid * edge / c, nx = Math.max(1, Math.round((w - 2 * edge) / part)), ny = Math.max(1, Math.round((h - 2 * edge) / part));
    const xs = [x, ...Array.from({ length: nx + 1 }, (_, i) => x + edge + (i * (w - 2 * edge)) / nx), x + w].map(snap), ys = [y, ...Array.from({ length: ny + 1 }, (_, i) => y + edge + (i * (h - 2 * edge)) / ny), y + h].map(snap);
    const from = (i, many) => (i === 0 ? [0, c] : i === many ? [S - c, c] : [c, mid]);
    for (let i = 0; i <= nx + 1; i++) for (let j = 0; j <= ny + 1; j++) {
      if (i && j && i <= nx && j <= ny) continue;
      const [sx, sw] = from(i, nx + 1), [sy, sh] = from(j, ny + 1); g.drawImage(im, sx, sy, sw, sh, xs[i], ys[j], xs[i + 1] - xs[i], ys[j + 1] - ys[j]);
    }
  }
  function sheet() { const c = document.createElement('canvas'); c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.scale(dpr, dpr); return [c, g]; }
  function* still() {
    const { form, hb, kb, s, wall, footY, slot, apron } = L, [a, g] = sheet();
    g.fillStyle = C.tint; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'hard-light'; yield;
    if (form === 'panel') {
      const many = Math.max(1, Math.round(W / 560)), w = W / many; for (let i = 0; i < many; i++) { plate(g, w * i, hb, w, wall - hb + 6, 40); yield; }
      g.globalCompositeOperation = 'source-over'; g.fillStyle = 'rgb(0 0 0 / .5)'; g.fillRect(0, hb, W, H - hb); yield;   // behind the doors it is dark
      g.fillStyle = C.tint; g.fillRect(0, 0, W, hb); g.globalCompositeOperation = 'hard-light'; if (art.beam) tiles(g, art.beam, 0, W, 0, hb, kb);
    } else {
      const e = clamp((wall - hb) * 0.26, 20, 62), gap = clamp(slot * 0.035, 3, 9) - 2;
      if (form === 'rail' && L.title) plate(g, gap, gap, L.x0 - 2 * gap, wall - gap, e); 
      const top = form === 'stack' ? hb : gap;
      for (let i = 0; i < n; i++) { plate(g, L.x0 + slot * i + gap, top, slot - 2 * gap, wall - top, e); yield; }
    }
    g.globalCompositeOperation = 'source-over';
    const [b, f] = sheet(); yield;
    // floor and apron; a taller apron only stretches its flat field
    const top = footY - BACK * s, im = art.slab;
    if (im) {
      const w = TILE * s, px = im.naturalHeight / SLAB, tall = im.naturalHeight, one = BACK + 99, two = BACK + 140;      // the bolts sit above the first cut and below the second
      const cuts = [[0, one * px, top, top + one * s], [one * px, two * px, top + one * s, H - (SLAB - two) * s], [two * px, tall, H - (SLAB - two) * s, H]];
      f.fillStyle = C.tint; f.fillRect(0, top + 1, W, H - top); f.globalCompositeOperation = 'hard-light';
      for (let i = 0; i * w < W; i++) { const x = snap(i * w), wide = snap((i + 1) * w) - x; for (const [a0, a1, y0, y1] of cuts) f.drawImage(im, 0, a0, im.naturalWidth, a1 - a0, x, snap(y0), wide, snap(y1) - snap(y0)); }
      f.globalCompositeOperation = 'source-over'; yield;
    }
    const lean = f.createLinearGradient(0, wall - 14 * s, 0, wall + 40 * s); lean.addColorStop(0, 'rgba(0,0,0,0)'); lean.addColorStop(0.3, 'rgba(0,0,0,.42)'); lean.addColorStop(1, 'rgba(0,0,0,0)');
    f.fillStyle = lean; f.fillRect(0, wall - 14 * s, W, 54 * s);
    for (const x of L.cx) { if (art.unitShade) f.drawImage(art.unitShade, x + UNIT.x0 * s, footY - UNIT.y1 * s, UNIT.w * s, UNIT.h * s); }
    yield;
    for (const x of L.cx) { if (art.unit) f.drawImage(art.unit, x + UNIT.x0 * s, footY - UNIT.y1 * s, UNIT.w * s, UNIT.h * s); }
    yield;
    for (const [to, from] of [[back, a], [floor, b]]) { to.width = from.width; to.height = from.height; to.getContext('2d').drawImage(from, 0, 0); }
    root.dataset.ready = '';
  }
  function paintStill() {
    const mine = ++making, work = still(); cancelAnimationFrame(makingFrame);
    const go = () => {
      if (!alive || mine !== making) return;
      const t = performance.now(); while (performance.now() - t < 4) if (work.next().done) return;
      makingFrame = requestAnimationFrame(go);
    };
    go();
  }

  // ---------------------------------------------------------------- the levers
  const stamps = new Map(); let grain = 0;
  function stamp(paint, f, seated) {                                          // one painted lever at one angle, kept while it is needed
    const key = `${paint}|${f}|${seated}`; let c = stamps.get(key);
    if (c) { stamps.delete(key); stamps.set(key, c); return c; }
    if (stamps.size >= 20) { const [old, first] = stamps.entries().next().value; stamps.delete(old); c = first; } else c = document.createElement('canvas');
    const w = Math.round(LEVER.w * grain), h = Math.round(LEVER.h * grain); c.width = w; c.height = h;
    const g = c.getContext('2d'); g.imageSmoothingQuality = 'high';
    const put = (im, at) => { const pw = im.naturalWidth / (im === art.steel ? NF + 2 : NF); g.drawImage(im, at * pw, 0, pw, im.naturalHeight, 0, 0, w, h); };
    if (art.light) {
      put(art.light, f); g.globalCompositeOperation = 'multiply'; g.fillStyle = paint; g.fillRect(0, 0, w, h);
      g.globalCompositeOperation = 'destination-in'; put(art.light, f);
      if (art.gloss) { g.globalCompositeOperation = 'lighter'; put(art.gloss, f); g.globalCompositeOperation = 'destination-in'; put(art.light, f); }
      g.globalCompositeOperation = 'source-over';
    }
    if (art.steel) put(art.steel, seated ? (f ? NF + 1 : NF) : f);
    stamps.set(key, c); return c;
  }
  function turned(g, im, sx, sw, sh, box, px, py, turn, x, y, k) {             // turned about a point of the upright plane, seen from above
    g.save(); g.translate(x + px * k, y - py * k);
    if (turn) { g.scale(1, CE); g.rotate(turn * DEG); g.scale(1, 1 / CE); }
    g.drawImage(im, sx, 0, sw, sh, (box.x0 - px) * k, (py - box.y1) * k, box.w * k, box.h * k); g.restore();
  }
  function drawLever(g, i, th, x, y, k) {
    const f = clamp((th + ARC) / STEP, 0, NF - 1), a = Math.min(NF - 1, Math.floor(f + 1e-6)), t = f - a, rest = !lev[i].lift && (a === NF - 1 || (a === 0 && t < 0.4));
    const over = th - (-ARC + a * STEP), one = stamp(C.paints[i], a, rest);
    turned(g, one, 0, one.width, one.height, LEVER, 0, PIVOT, over, x, y, k);
    if (t > 0.04 && a < NF - 1 && !rest) { const two = stamp(C.paints[i], a + 1, false); g.globalAlpha = t; turned(g, two, 0, two.width, two.height, LEVER, 0, PIVOT, over - STEP, x, y, k); g.globalAlpha = 1; }
  }
  function draw(now) {
    const w = Math.round(W * dpr), h = Math.round(H * dpr);
    if (front.width !== w || front.height !== h) { front.width = w; front.height = h; }
    const g = ctx, k = L.s * dpr, y = L.footY * dpr; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, h); g.imageSmoothingQuality = 'high';
    const t = (now - shock.t) / 1000, rattle = t < 0.4 ? shock.power * Math.exp(-t / 0.085) : 0;
    const at = lev.map((l, i) => clamp(l.th - (l.th > 0 ? 1 : -1) * Math.abs(rattle * Math.sin(t * 74 + i * 1.7)), -ARC, ARC));
    if (art.shade) at.forEach((th, i) => { const f = clamp(Math.round((th + ARC) / STEP), 0, NF - 1); turned(g, art.shade, f * SHADE.pw, SHADE.pw, SHADE.ph, SHADE, SHADE.px, SHADE.py, th + ARC - f * STEP, L.cx[i] * dpr, y, k); });
    at.forEach((th, i) => { if (i !== cur) drawLever(g, i, th, L.cx[i] * dpr, y, k); });
    drawLever(g, cur, at[cur], L.cx[cur] * dpr, y, k);
    for (const p of dust) {
      const a = (now - p.t) / 1000; if (a < 0) continue;
      g.globalAlpha = p.a * Math.max(0, 1 - a / p.life); g.fillStyle = '#efe3c8'; const r = p.r * dpr;
      g.fillRect((p.x + p.vx * a) * dpr, (p.y + p.vy * a + 260 * a * a) * dpr, r, r);
    }
    g.globalAlpha = 1;
  }

  // ---------------------------------------------------------------- doors and leaves
  function showDoors() {
    if (L.form !== 'panel') { doors.forEach((d, i) => { d.hidden = i !== cur; d.style.transform = ''; d.inert = false; }); return; }
    doors.forEach((d, i) => {
      const at = rail.order.indexOf(i), off = at - rail.pos, out = at < 0 || Math.abs(off) >= 0.999;
      if (d.hidden !== out) d.hidden = out;
      d.inert = i !== cur;
      if (out) return;
      const x = off * L.step; d.style.transform = x ? `translate3d(${x.toFixed(2)}px,0,0)` : '';
      for (const w of wheels[i]) w.style.transform = x ? `rotate(${(x / L.turn).toFixed(3)}rad)` : '';
    });
  }
  function showLeaves() { leaves.forEach((el, i) => { if (i < n) el.style.transform = `translateY(${((lev[i].leaf - 1) * 101).toFixed(3)}%)`; }); }
  function throwDoor(i) {                                                     // the new door comes from the left: the lever runs to the right and takes it along
    const at = rail.order.indexOf(i);
    if (at < 0) { rail.order.unshift(i); rail.pos += 1; rail.target = 0; rail.v = Math.min(0, rail.v); } else rail.target = at;
    rail.side = Math.sign(rail.target - rail.pos) || -1; rail.hits = 0; rail.held = false; rail.wait = 60;
  }
  function moveRail(ms) {                                                     // a steady pull, then the stop takes the speed away
    if (rail.held || (rail.pos === rail.target && !rail.v)) return false;
    if (calm.matches) { rail.pos = rail.target; rail.v = 0; settle(); return false; }
    if (rail.wait > 0) { rail.wait -= ms; return true; }
    for (let left = ms; left > 0; left -= 4) {
      const d = Math.min(4, left) / 1000, dir = Math.sign(rail.target - rail.pos) || rail.side;
      rail.v = clamp(rail.v + dir * PULL * d, -FASTEST, FASTEST);
      const next = rail.pos + rail.v * d;
      if ((rail.target - next) * dir > 0) { rail.pos = next; continue; }
      const speed = Math.abs(rail.v); rail.pos = rail.target; rail.side = dir;
      if (!rail.hits++) slam(speed);
      if (speed < 0.7) { rail.v = 0; settle(); return false; }
      rail.v *= -0.13;
    }
    return true;
  }
  function settle() { rail.order = [rail.order[rail.target] ?? cur]; rail.pos = 0; rail.target = 0; rail.v = 0; }
  function moveLeaves(ms) {
    let busy = false;
    lev.forEach((l, i) => {
      if (l.hold) { busy = true; return; }
      const to = i === cur ? 1 : 0; if (l.leaf === to && !l.lv) return;
      if (calm.matches) { l.leaf = to; l.lv = 0; return; }
      busy = true;
      for (let left = ms; left > 0; left -= 4) {
        const d = Math.min(4, left) / 1000; l.lv += (to ? FALL : -RISE) * d; const next = l.leaf + l.lv * d;
        if (to ? next < 1 : next > 0) { l.leaf = next; continue; }
        const speed = Math.abs(l.lv); l.leaf = to;
        if (to && speed > 1.1) { if (speed > 4) knock(0.5); l.lv = -l.lv * 0.2; } else { l.lv = 0; break; }
      }
    });
    return busy;
  }

  // ---------------------------------------------------------------- blows
  function knock(power) { if (!calm.matches) { shock.t = performance.now(); shock.power = power; } }
  function slam(speed) {
    if (calm.matches) return;
    const p = clamp(speed / 5, 0.15, 1), px = 4.5 * p; knock(1.1 * p);
    stage.animate([{ transform: 'translate3d(0,0,0)' }, { transform: `translate3d(${px}px,${px * 0.25}px,0)`, offset: 0.12 }, { transform: `translate3d(${-px * 0.45}px,0,0)`, offset: 0.4 }, { transform: `translate3d(${px * 0.18}px,0,0)`, offset: 0.7 }, { transform: 'translate3d(0,0,0)' }], { duration: 210, easing: 'linear' });
    if (L.form !== 'panel' || p < 0.5) return;
    const now = performance.now();
    for (let i = 0; i < 34; i++) dust.push({ x: Math.random() * W, y: L.hb + 2, vx: (Math.random() - 0.3) * 26, vy: Math.random() * 40, t: now + Math.random() * 90, life: 0.35 + Math.random() * 0.45, r: 0.8 + Math.random() * 1.3, a: 0.35 + Math.random() * 0.5 });
  }

  // ---------------------------------------------------------------- one lever over, the others back
  const restOf = (i) => (i === cur ? ARC : -ARC);
  function swing(i, kind, wait = 0) {
    const l = lev[i], to = restOf(i), way = Math.abs(to - l.th); l.hold = false; l.lean = 0; l.leanTo = 0;
    if (calm.matches || way < 0.05) { l.th = to; l.run = null; l.lift = false; return; }
    const pull = kind === 'pull';
    l.run = { t0: performance.now() + wait, from: l.th, to, ms: Math.max(60, (pull ? 165 : 140) * Math.sqrt(way / (2 * ARC))), pull, back: clamp(way * 0.11, 0.8, 5.6) * (pull ? 1 : 0.75), hit: false }; l.lift = true;
  }
  function runLever(l, now) {
    const r = l.run; if (!r) return false;
    const t = now - r.t0; if (t < 0) return true;
    const dir = Math.sign(r.to - r.from);
    if (t < r.ms) { l.th = r.from + (r.to - r.from) * (t / r.ms) ** 2.1; return true; }
    if (!r.hit) { r.hit = true; const y = r.pull ? 2.2 : 1.4; stage.animate([{ transform: 'translate3d(0,0,0)' }, { transform: `translate3d(${r.pull ? 1.4 : -0.8}px,${y}px,0)`, offset: 0.25 }, { transform: `translate3d(0,${-y * 0.4}px,0)`, offset: 0.6 }, { transform: 'translate3d(0,0,0)' }], { duration: 130, easing: 'linear' }); }
    const u = (t - r.ms) / (r.pull ? 125 : 100);
    if (u < 1) { l.th = r.to - dir * r.back * 4 * u * (1 - u); if (u > 0.5) l.lift = false; return true; }
    l.th = r.to; l.run = null; l.lift = false; return true;
  }

  function select(i, own) {
    i = clamp(i | 0, 0, n - 1); if (i === cur) return;
    const was = cur; cur = i;
    lev.forEach((l, j) => { if (j === i) swing(j, 'pull'); else if (j === was || l.th > -ARC || l.run) swing(j, 'fall', 12); });
    throwDoor(i); mark(); wake();
    if (own) root.dispatchEvent(new CustomEvent('matter:value', { bubbles: true, detail: { values: { at: i + 1 }, own: true } }));
  }
  function mark() { tabs.forEach((t, j) => { const on = j === cur; t.setAttribute('aria-selected', String(on)); t.tabIndex = on ? 0 : -1; }); }

  // ---------------------------------------------------------------- the loop runs only while something moves
  function wake() { if (!raf && alive && L) { last = performance.now(); raf = requestAnimationFrame(tick); } }
  function tick(now) {
    raf = 0; if (!alive || !L || !W) return;
    const ms = clamp(now - last, 0, 50); last = now; let busy = false;
    lev.forEach((l, i) => {
      if (l.run) busy = runLever(l, now) || busy;
      else if (!l.hold) {
        if (Math.abs(l.leanTo - l.lean) > 0.01) { l.lean += (l.leanTo - l.lean) * (1 - Math.exp(-ms / 60)); busy = true; } else l.lean = l.leanTo;
        l.th = restOf(i) + (i === cur ? 0 : l.lean);
      }
      const want = i === cur && !l.run ? 1 : 0;
      if (l.lamp !== want) { l.lamp = Math.abs(want - l.lamp) < 0.01 ? want : l.lamp + (want - l.lamp) * (1 - Math.exp(-ms / (want ? 45 : 110))); tabs[i].firstElementChild.firstElementChild.style.setProperty('--on', l.lamp.toFixed(3)); busy = true; }
    });
    if (L.form === 'panel') busy = moveRail(ms) || busy; else { settle(); busy = moveLeaves(ms) || busy; showLeaves(); }
    showDoors();
    dust = dust.filter((p) => now - p.t < p.life * 1000);
    if (dust.length || now - shock.t < 400) busy = true;
    draw(now);
    if (busy && seen) raf = requestAnimationFrame(tick);
  }

  // ---------------------------------------------------------------- hands and keys
  let pulled = false;
  function onDown(e) {
    const tab = e.target.closest?.('.mt-lever-frame__tab'); if (!tab || e.button > 0) return;
    const i = +tab.dataset.i, x0 = e.clientX, id = e.pointerId, scale = (tab.getBoundingClientRect().width / Math.max(1, tab.offsetWidth)) || 1; pulled = false;
    if (i === cur) return;
    const way = Math.max(60, 2 * (TOP - 104) * L.s * Math.sin(ARC * DEG)) * scale, was = cur;
    const move = (ev) => {
      const dx = ev.clientX - x0; if (!pulled && Math.abs(dx) < 6) return;
      if (cur !== was) return;
      if (!pulled) {                                                          // the levers are locked to each other: the one that is over comes back as this one goes
        pulled = true; for (const j of [i, was]) { lev[j].run = null; lev[j].hold = true; } lev[i].lift = lev[was].lift = true;
        rail.order = [i, was]; rail.held = true; rail.v = 0;
      }
      const p = clamp(dx / way, 0, 1); lev[i].th = -ARC + 2 * ARC * p; lev[was].th = ARC - 2 * ARC * p; lev[i].leaf = p; lev[was].leaf = 1 - p; rail.pos = 1 - p; wake();
    };
    const up = () => {
      for (const [ev, fn] of [['pointermove', move], ['pointerup', up], ['pointercancel', up]]) tab.removeEventListener(ev, fn);
      if (!pulled || cur !== was) return;
      lev[i].hold = lev[was].hold = false; lev[i].lv = lev[was].lv = 0;
      if (rail.pos < 0.5) { cur = i; swing(i, 'pull'); swing(was, 'fall'); mark(); root.dispatchEvent(new CustomEvent('matter:value', { bubbles: true, detail: { values: { at: i + 1 }, own: true } })); } else { swing(i, 'fall'); swing(was, 'pull'); }
      rail.held = false; rail.target = rail.order.indexOf(cur); rail.side = Math.sign(rail.target - rail.pos) || -1; rail.hits = 0; rail.wait = 0; rail.v = 0; wake();
      setTimeout(() => { pulled = false; }, 0);
    };
    for (const [ev, fn] of [['pointermove', move], ['pointerup', up], ['pointercancel', up]]) tab.addEventListener(ev, fn);
    try { tab.setPointerCapture(id); } catch { /* the pointer is gone */ }
  }
  listen(tabsBox, 'pointerdown', onDown);
  listen(tabsBox, 'click', (e) => { const tab = e.target.closest?.('.mt-lever-frame__tab'); if (tab && !pulled) select(+tab.dataset.i, true); });
  listen(tabsBox, 'keydown', (e) => {
    const i = tabs.indexOf(e.target.closest?.('.mt-lever-frame__tab')); if (i < 0) return;
    const to = { ArrowRight: (i + 1) % n, ArrowDown: (i + 1) % n, ArrowLeft: (i + n - 1) % n, ArrowUp: (i + n - 1) % n, Home: 0, End: n - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault(); select(to, true); tabs[to].focus({ preventScroll: true });
  });
  const lean = (to) => (e) => {                                               // a lever within reach gives a little
    const tab = e.target.closest?.('.mt-lever-frame__tab'), l = tab && lev[+tab.dataset.i];
    if (!l || e.pointerType === 'touch' || calm.matches || (to && (+tab.dataset.i === cur || l.run || l.hold))) return;
    l.leanTo = to; wake();
  };
  listen(tabsBox, 'pointerover', lean(1.9)); listen(tabsBox, 'pointerout', lean(0));

  // ---------------------------------------------------------------- build and rebuild
  function fill() {
    names = namesOf(o.links); n = names.length; cur = clamp(Math.round(Number(o.at) || 1) - 1, 0, n - 1);
    lev = names.map((_, i) => ({ th: i === cur ? ARC : -ARC, lean: 0, leanTo: 0, run: null, lift: false, hold: false, lamp: i === cur ? 1 : 0, leaf: i === cur ? 1 : 0, lv: 0 }));
    tabs.forEach((t, i) => { t.hidden = i >= n; if (i < n) t.firstElementChild.firstElementChild.style.setProperty('--on', i === cur ? '1' : '0'); });
    Object.assign(rail, { order: [cur], pos: 0, v: 0, target: 0, held: false, wait: 0 });
    mark(); say();
  }
  function say() {
    const texts = String(o.text ?? '').split('|').map((s) => s.trim());
    doors.forEach((d, i) => { if (i < n) { d.querySelector('.mt-lever-frame__name').textContent = names[i]; d.querySelector('.mt-lever-frame__text').textContent = texts[i] ?? ''; } });
  }

  function build() {
    if (!art || !root.offsetWidth) return;
    layout(); const g = clamp(L.s * dpr * 1.05, 0.2, 1); if (Math.abs(g - grain) > 0.02) { grain = g; stamps.clear(); }
    if (L.form === 'panel') { root.dataset.form = 'panel'; for (let i = 0; i < doors.length; i++) doors[i].hidden = i >= n; }
    place(); showDoors(); showLeaves(); paintStill(); draw(performance.now());
  }

  let sizing = 0;
  const watch = new ResizeObserver(() => { cancelAnimationFrame(sizing); sizing = requestAnimationFrame(() => { if (alive && art && root.offsetWidth && (root.offsetWidth !== W || root.offsetHeight !== H)) build(); }); });
  watch.observe(root);
  const view = new IntersectionObserver((es) => { seen = es[es.length - 1].isIntersecting; if (seen) wake(); });
  view.observe(root);
  titleEl.style.filter = `url(#${root.querySelector('filter').id})`;

  colours(); fill();
  load().then((a) => {
    if (!alive) return; art = a; build();
    document.fonts?.ready.then(() => { if (alive) { colours(); build(); } });
  });

  return {
    update(next) {
      const before = o; o = { ...o, ...next }; if (!art) return;
      colours();
      if (o.links !== before.links) fill();
      else {
        if (o.text !== before.text) say();
        if (o.at !== before.at) select(clamp(Math.round(Number(o.at) || 1) - 1, 0, n - 1), false);
      }
      build(); wake();
    },
    replay() {
      if (!art) return;
      const home = cur; select(home ? 0 : Math.min(1, n - 1), false);
      const t = setTimeout(() => { if (alive) select(home, false); }, 1200); undo.push(() => clearTimeout(t));
    },
    destroy() {
      alive = false; making += 1; for (const f of [raf, makingFrame, sizing]) cancelAnimationFrame(f);
      watch.disconnect(); view.disconnect(); undo.forEach((f) => f()); stamps.clear();
      stage.getAnimations().forEach((a) => a.cancel());
      root.style.removeProperty('--dusk'); delete root.dataset.form; delete root.dataset.ready;
      root.replaceChildren(...found);
    },
  };
}
