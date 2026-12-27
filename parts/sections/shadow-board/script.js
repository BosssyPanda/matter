// Shadow board. A painted wall, six real tools rendered in Blender, each on its painted outline. Choosing a tool lifts it off its hooks towards you,
// its shadow lets go and slides away, the empty outline stays and the name and the sentence stand in the place it left. Every tool is a spring with a weight.
// The pictures are laid out in stage units (a 1600 x 800 wall); the stage is scaled to fit the block.
const STAGE_W = 1600;
const STAGE_H = 800;
const TALL_W = 900;
const U = 16;                                   // stage units per centimetre in the renders, before a layout scales them
const BASE = 0.98;                              // every tool is shown at this share of its rendered size
const ORDER = ['hammer', 'brace', 'rule', 'plane', 'chisel', 'spanner'];
const DEFAULT_POINTS = 'Parts: Real pieces of a website, made one at a time and lit by hand. | Words: Type your own words in and the part keeps its shape around them. | Sizes: Checked from a phone to a wide screen, so it fits wherever it lands. | Surfaces: Steel, wood and paint are rendered, not faked, and catch one lamp. | Edges: Every edge is cut to the pixel, so nothing is cropped by accident. | Colours: Hand it your page colours and the whole part tightens to them.';
const DATA = {"hammer":{"tool":{"x":-8.625,"y":19.45,"w":17.35,"h":35.65},"sh":{"x":-9.625,"y":20.0,"w":29.25,"h":47.125},"far":{"x":-9.625,"y":20.0,"w":41.75,"h":51.25},"line":{"x":-11.125,"y":21.95,"w":22.35,"h":40.65},"peg":[{"x":-8.075,"y":17.65,"w":8.2,"h":8.2},{"x":1.775,"y":18.3,"w":8.2,"h":8.2}],"hull":[[4.3,16.1],[5.8,14.7],[8.6,12.6],[18.7,7.7],[23.1,6.3],[34.6,3.5],[43.2,2.1],[70.6,1.4],[74.9,1.4],[90.8,2.8],[95.1,3.5],[96.5,4.2],[96.5,9.8],[67.7,96.1],[64.8,97.5],[62.0,98.2],[53.3,98.2],[50.4,97.5],[47.6,96.1],[4.3,17.5]],"weight":0.9,"size":[16.35,34.65],"bot":[null,null,11.95,11.5,11.15,11.0,11.0,11.1,11.25,11.6,11.95,12.25,12.55,12.75,12.9,-15.25,-16.4,-16.85,-17.15,-17.35,-17.5,-17.6,-17.65,-17.6,-17.55,-17.35,-17.1,-16.7,-16.3,-14.1,13.25,13.4,13.4,13.4,13.5,13.7,13.9,14.5,16.35,null]},"brace":{"tool":{"x":-17.925,"y":8.1,"w":35.85,"h":16.25},"sh":{"x":-19.0,"y":8.625,"w":50.25,"h":30.125},"far":{"x":-19.0,"y":8.625,"w":62.75,"h":39.875},"line":{"x":-20.425,"y":10.6,"w":40.85,"h":21.25},"peg":[{"x":-13.675,"y":-3.95,"w":8.2,"h":8.2},{"x":7.275,"y":-0.55,"w":8.2,"h":8.2}],"hull":[[1.4,81.5],[2.1,75.4],[41.8,10.8],[51.6,6.2],[55.1,4.6],[69.0,4.6],[73.9,6.2],[74.6,7.7],[96.2,58.5],[96.9,61.5],[98.3,69.2],[98.3,70.8],[97.6,76.9],[96.9,81.5],[93.4,89.2],[92.1,90.8],[90.0,92.3],[23.7,95.4],[6.3,95.4],[3.5,93.8],[2.1,92.3]],"weight":0.65,"size":[34.85,15.25],"bot":[null,-8.3,-8.95,-9.2,-9.4,-9.4,-9.45,-9.45,-9.4,-9.45,-9.5,-9.45,-9.0,-7.5,-7.35,-7.25,-7.15,-6.8,-6.25,-4.95,1.9,1.85,1.8,1.8,1.85,2.0,2.15,-3.85,-5.15,-5.85,-7.65,-8.45,-8.8,-8.85,-8.85,-8.6,-8.25,-7.45,-6.35,null]},"rule":{"tool":{"x":-21.125,"y":10.1,"w":42.25,"h":20.2},"sh":{"x":-22.125,"y":10.625,"w":50.75,"h":28.25},"far":{"x":-22.125,"y":10.625,"w":63.25,"h":40.75},"line":{"x":-23.625,"y":12.6,"w":47.25,"h":25.2},"peg":[{"x":-15.575,"y":9.55,"w":8.2,"h":8.2},{"x":9.175,"y":2.45,"w":8.2,"h":8.2}],"hull":[[1.2,21.0],[1.8,18.6],[2.4,17.3],[5.9,14.9],[24.3,6.2],[29.6,3.7],[33.7,3.7],[79.3,38.4],[80.5,39.6],[98.2,89.1],[98.2,94.1],[97.0,96.5],[95.3,96.5],[49.7,61.9],[3.0,26.0],[1.8,24.8]],"weight":0.3,"size":[41.25,19.2],"bot":[null,3.4,2.85,2.75,2.85,3.1,3.4,3.65,3.95,4.2,4.5,4.75,4.65,3.25,1.55,0.05,-1.5,-3.1,-4.0,-4.35,-4.35,-4.15,-3.9,-3.6,-3.3,-3.1,-2.8,-2.55,-2.25,-3.1,-4.65,-6.3,-7.8,-9.4,-10.7,-11.35,-11.45,-11.35,-10.85,-8.85]},"plane":{"tool":{"x":-13.325,"y":8.3,"w":26.7,"h":16.6},"sh":{"x":-14.375,"y":8.875,"w":41.125,"h":30.625},"far":{"x":-14.375,"y":8.875,"w":53.625,"h":40.125},"line":{"x":-15.825,"y":10.8,"w":31.7,"h":21.6},"peg":[{"x":-10.875,"y":-4.5,"w":8.2,"h":8.2},{"x":4.525,"y":-4.5,"w":8.2,"h":8.2}],"hull":[[1.9,63.3],[4.7,30.1],[6.6,21.1],[7.5,18.1],[9.4,13.6],[13.1,7.5],[16.9,4.5],[21.5,3.0],[25.3,4.5],[92.7,51.2],[97.4,61.7],[97.4,94.9],[96.4,96.4],[3.7,96.4],[1.9,93.4]],"weight":1.0,"size":[25.7,15.6],"bot":[null,-8.4,-9.25,-9.55,-9.7,-9.7,-9.65,-9.7,-9.7,-9.7,-9.7,-9.7,-9.7,-9.7,-9.7,-9.7,-9.7,-9.7,-9.7,-9.7,-9.7,-9.7,-9.7,-9.7,-9.7,-9.7,-9.7,-9.7,-9.65,-9.7,-9.7,-9.7,-9.7,-9.7,-9.7,-9.7,-9.55,-9.3,-8.45,null]},"chisel":{"tool":{"x":-13.675,"y":8.2,"w":27.35,"h":16.4},"sh":{"x":-14.75,"y":8.75,"w":37.0,"h":25.5},"far":{"x":-14.75,"y":8.75,"w":49.5,"h":38.0},"line":{"x":-16.175,"y":10.7,"w":32.35,"h":21.4},"peg":[{"x":-11.125,"y":6.35,"w":8.2,"h":8.2},{"x":4.725,"y":-2.6,"w":8.2,"h":8.2}],"hull":[[1.8,13.7],[3.7,7.6],[5.5,4.6],[6.4,4.6],[81.4,67.1],[97.8,83.8],[97.8,86.9],[96.0,93.0],[94.1,96.0],[92.3,96.0],[66.7,74.7]],"weight":0.35,"size":[26.35,15.4],"bot":[null,4.75,4.1,3.65,3.3,2.8,2.35,1.95,1.55,1.1,0.7,0.2,-0.2,-0.65,-1.05,-1.5,-1.9,-2.3,-2.8,-3.4,-3.95,-4.4,-5.0,-5.45,-5.95,-6.35,-6.75,-7.2,-7.6,-7.9,-8.35,-8.65,-9.05,-9.4,-9.55,-9.55,-9.25,-8.75,-7.5,null]},"spanner":{"tool":{"x":-14.025,"y":7.95,"w":28.05,"h":15.9},"sh":{"x":-15.125,"y":8.5,"w":37.0,"h":24.375},"far":{"x":-15.125,"y":8.5,"w":49.5,"h":36.875},"line":{"x":-16.525,"y":10.45,"w":33.05,"h":20.9},"peg":[{"x":-11.325,"y":5.5,"w":8.2,"h":8.2},{"x":4.925,"y":-1.8,"w":8.2,"h":8.2}],"hull":[[1.8,17.3],[2.7,12.6],[4.5,7.9],[8.0,4.7],[14.3,4.7],[93.6,67.6],[96.3,72.3],[97.1,75.5],[97.1,80.2],[94.5,92.8],[93.6,94.3],[91.8,95.9],[87.3,95.9],[84.7,94.3],[8.0,34.6],[6.2,33.0],[2.7,26.7],[1.8,20.4]],"weight":0.5,"size":[27.05,14.9],"bot":[null,2.75,1.65,1.0,0.6,0.35,0.25,0.3,0.4,0.2,-0.1,-0.4,-0.8,-1.1,-1.4,-1.8,-2.05,-2.45,-2.8,-3.2,-3.6,-4.0,-4.4,-4.8,-5.2,-5.6,-6.0,-6.45,-7.4,-8.25,-8.85,-9.1,-9.3,-9.35,-9.3,-9.1,-8.7,-8.0,-6.1,null]}};
const LAYOUTS = {"6":{"hammer":{"x":165,"y":450,"s":1.0,"lift":{"dx":-8,"dy":12,"r":-5,"s":1.1},"tx":0.5,"say":[340,340,330,"l",165]},"brace":{"x":660,"y":190,"s":1.0,"lift":{"dx":90,"dy":-8,"r":5,"s":1.12},"tx":0.8,"say":[380,344,330,"l",165]},"rule":{"x":1250,"y":190,"s":1.0,"lift":{"dx":-70,"dy":-5,"r":-4,"s":1.1},"tx":0.55,"say":[960,362,520,"l",160]},"plane":{"x":500,"y":612,"s":0.9,"lift":{"dx":100,"dy":-20,"r":-3,"s":1.12},"tx":0.4,"say":[340,340,330,"l",165]},"chisel":{"x":940,"y":560,"s":1.0,"lift":{"dx":-90,"dy":70,"r":4,"s":1.12},"tx":0.7,"say":[1170,360,400,"l",150]},"spanner":{"x":1368,"y":645,"s":1.0,"lift":{"dx":-60,"dy":15,"r":-4,"s":1.1},"tx":0.5,"say":[960,358,420,"l",140]}},"5":{"hammer":{"x":165,"y":450,"s":1.0,"lift":{"dx":-8,"dy":12,"r":-5,"s":1.1},"tx":0.5,"say":[340,340,330,"l",165]},"brace":{"x":660,"y":190,"s":1.0,"lift":{"dx":90,"dy":-8,"r":5,"s":1.12},"tx":0.8,"say":[380,344,330,"l",165]},"rule":{"x":1250,"y":190,"s":1.0,"lift":{"dx":-70,"dy":-5,"r":-4,"s":1.1},"tx":0.55,"say":[960,362,520,"l",160]},"plane":{"x":500,"y":612,"s":0.9,"lift":{"dx":100,"dy":-20,"r":-3,"s":1.12},"tx":0.4,"say":[340,340,330,"l",165]},"chisel":{"x":1090,"y":565,"s":1.2,"lift":{"dx":-100,"dy":60,"r":4,"s":1.1},"tx":0.7,"say":[950,362,420,"l",150]}},"4":{"hammer":{"x":190,"y":410,"s":1.12,"lift":{"dx":0,"dy":10,"r":-5,"s":1.08},"tx":0.5,"say":[380,330,330,"l",200]},"brace":{"x":720,"y":185,"s":1.1,"lift":{"dx":100,"dy":0,"r":5,"s":1.1},"tx":0.5,"say":[380,330,330,"l",200]},"rule":{"x":1240,"y":200,"s":1.05,"lift":{"dx":-90,"dy":10,"r":-4,"s":1.1},"tx":0.55,"say":[380,330,330,"l",200]},"plane":{"x":1000,"y":570,"s":1.25,"lift":{"dx":60,"dy":-30,"r":-3,"s":1.1},"tx":0.4,"say":[380,330,330,"l",200]}},"3":{"hammer":{"x":200,"y":395,"s":1.2,"lift":{"dx":15,"dy":0,"r":-5,"s":1.08},"tx":0.5,"say":[370,130,290,"l",260]},"brace":{"x":1030,"y":185,"s":1.25,"lift":{"dx":60,"dy":10,"r":4,"s":1.08},"tx":0.5,"say":[370,130,290,"l",260]},"rule":{"x":1000,"y":545,"s":1.15,"lift":{"dx":50,"dy":15,"r":3,"s":1.08},"tx":0.55,"say":[370,130,290,"l",260]}},"2":{"hammer":{"x":260,"y":395,"s":1.2,"lift":{"dx":15,"dy":0,"r":-5,"s":1.08},"tx":0.5,"say":[600,470,520,"l",230]},"brace":{"x":1060,"y":220,"s":1.7,"lift":{"dx":60,"dy":10,"r":4,"s":1.08},"tx":0.5,"say":[600,470,520,"l",230]}},"1":{"hammer":{"x":400,"y":395,"s":1.2,"lift":{"dx":10,"dy":0,"r":-5,"s":1.08},"tx":0.5,"say":[760,260,620,"l",300]}}};
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const boxOf = (el) => { const c = getComputedStyle(el); return { width: parseFloat(c.width) || el.offsetWidth, height: parseFloat(c.height) || el.offsetHeight }; };

function parsePoints(text) {
  const out = [];
  const raw = String(text || '');
  for (const part of raw.split(raw.includes('|') || raw.includes(':') ? '|' : ',')) {
    const t = part.trim();
    if (!t) continue;
    const i = t.indexOf(':');
    out.push(i < 0 ? { name: t.slice(0, 18), what: '' } : { name: t.slice(0, i).trim().slice(0, 18), what: t.slice(i + 1).trim().slice(0, 110) });
    if (out.length === 6) break;
  }
  return out.length ? out : parsePoints(DEFAULT_POINTS);
}

export function mount(root, options = {}) {
  const original = root.innerHTML;
  let o = { points: DEFAULT_POINTS, taken: '1', lift: 100, ...options };
  const stage = root.querySelector('.mt-shadow-board__stage');
  const items = ORDER.map((tool) => {
    const el = root.querySelector(`[data-tool="${tool}"]`);
    const q = (c) => el.querySelector('.mt-shadow-board__' + c);
    return {
      tool, el, d: DATA[tool], line: q('line'), pegs: [...el.querySelectorAll('.mt-shadow-board__peg')], shade: q('shade'), far: q('far'), pic: q('tool'),
      tag: q('tag'), pick: q('pick'), ring: q('ring'), say: q('say'), name: q('name'), what: q('what'), sr: q('sr'),
      used: false, active: false, hover: false, p: 0, v: 0, delay: 0, lay: null, nameSize: 0,
    };
  });
  let used = [];
  let scale = 1;
  let mode = 'wide';
  let stageH = STAGE_H;
  let raf = 0;
  let last = 0;
  let reduced = false;
  let opening = true;
  let ro = null;
  let io = null;
  let mq = null;
  const cleanup = [];
  const on = (t, e, f, opt) => { t.addEventListener(e, f, opt); cleanup.push(() => t.removeEventListener(e, f, opt)); };

  // ---------------------------------------------------------------- placement
  const px = (n) => `${Math.round(n * 100) / 100}px`;
  function put(el, r, ox, oy, s, extra) {
    // r: a region in centimetres (x, y up from the middle of the tool, w, h); the tool's middle stands at (ox, oy) in stage units.
    const k = U * BASE * s;
    el.style.left = px(ox + r.x * k);
    el.style.top = px(oy - r.y * k);
    el.style.width = px(r.w * k);
    el.style.height = px(r.h * k);
    el.style.transformOrigin = `${px(-r.x * k)} ${px(r.y * k)}`;
    if (extra) extra(el);
  }
  function tallPose(it, i, n) {
    // two columns that fill the whole box: every tool is fitted to its own cell
    const rows = Math.ceil(n / 2), top = 120, rowH = (stageH - top - 16) / rows;
    const alone = n % 2 === 1 && i === n - 1;
    const col = alone ? 0.5 : i % 2, row = Math.floor(i / 2);
    const cx = alone ? TALL_W / 2 : (i % 2) * (TALL_W / 2) + TALL_W / 4, cy = top + (row + 0.5) * rowH;
    const w = it.d.size[0] + 4.2, h = it.d.size[1] + 4.2;
    const k = Math.min(((alone ? TALL_W : TALL_W / 2) - 40) / w, (rowH * 0.8) / h, 21);
    const s = k / (U * BASE);
    const upright = it.d.size[1] > it.d.size[0] * 1.3 && !alone;
    const sx = upright ? (i % 2 === 0 ? TALL_W / 2 + 20 : 20) : (alone ? 40 : (i % 2) * (TALL_W / 2) + 20);
    const sw = upright ? TALL_W / 2 - 40 : (alone ? TALL_W - 80 : TALL_W / 2 - 40);
    const sy = upright ? cy - rowH * 0.3 : cy + rowH * 0.12;
    const sh = upright ? rowH * 0.6 : rowH * 0.36;
    return { x: cx, y: cy, s, lift: { dx: 0, dy: upright ? 0 : -rowH * 0.2, r: (i % 2 ? 3 : -3), s: 1.1 }, tx: 0.5, say: [sx, sy, sw, 'l', sh] };
  }
  function tagAt(it, L, k) {
    // the same small distance under the painted outline, whatever the outline does below the word
    const d = it.d, N = d.bot.length, half = Math.ceil((it.tag.offsetWidth / 2 + 6) / k / (d.line.w / N));
    const mid = clamp(Math.round(L.tx * (N - 1)), 0, N - 1);
    let low = null;
    for (let j = Math.max(0, mid - half); j <= Math.min(N - 1, mid + half); j++) if (d.bot[j] != null && (low === null || d.bot[j] < low)) low = d.bot[j];
    if (low === null) low = d.line.y - d.line.h;
    const xcm = d.line.x + ((mid + 0.5) / N) * d.line.w;
    return [L.x + xcm * k, L.y - low * k + 15];
  }
  function layout() {
    const n = used.length;
    const set = LAYOUTS[Math.max(1, n)];
    let i = 0;
    for (const it of items) {
      it.el.hidden = !it.used;
      if (!it.used) continue;
      const L = mode === 'tall' ? tallPose(it, i, n) : set[it.tool];
      i++;
      const s = L.s || 1;
      const d = it.d;
      it.lay = L;
      put(it.line, d.line, L.x, L.y, s);
      d.peg.forEach((r, j) => put(it.pegs[j], r, L.x, L.y, s));
      put(it.shade, d.sh, L.x, L.y, s);
      put(it.far, d.far, L.x, L.y, s);
      put(it.pic, d.tool, L.x, L.y, s);
      // the hit shape: the tool's convex outline, grown by a finger, on the box of the painted outline
      const k = U * BASE * s, tl = d.tool, ln = d.line;
      const tw = tl.w * k, th = tl.h * k, tx = L.x + tl.x * k, ty = L.y - tl.y * k, lx = L.x + ln.x * k, ly = L.y - ln.y * k, lw = ln.w * k, lh = ln.h * k;
      const pts = d.hull.map(([a, b]) => [tx + (a / 100) * tw, ty + (b / 100) * th]);
      const cx = L.x, cy = L.y;
      const grown = pts.map(([a, b]) => { const dx = a - cx, dy = b - cy, m = Math.hypot(dx, dy) || 1; return [a + (dx / m) * 26, b + (dy / m) * 26]; });
      it.pick.style.left = px(lx); it.pick.style.top = px(ly); it.pick.style.width = px(lw); it.pick.style.height = px(lh);
      it.pick.style.clipPath = `polygon(${grown.map(([a, b]) => `${px(a - lx)} ${px(b - ly)}`).join(',')})`;
      it.ring.style.left = px(lx + 22); it.ring.style.top = px(ly + 22); it.ring.style.width = px(lw - 44); it.ring.style.height = px(lh - 44);
      // the small painted name, always the same small distance under its outline, and the place where the large words stand
      const tg = tagAt(it, L, k), sy = L.say;
      it.tag.style.left = px(tg[0]); it.tag.style.top = px(tg[1]);
      it.say.style.left = px(sy[0]); it.say.style.top = px(sy[1]); it.say.style.width = px(sy[2]); it.say.dataset.a = sy[3] || 'l';
      it.say.style.minHeight = px(sy[4] || 160);
    }
    fitText();
    for (const it of items) if (it.used) render(it);
  }

  // ---------------------------------------------------------------- text that has to fit
  const canvas = document.createElement('canvas').getContext('2d');
  function fitText() {
    for (const it of items) {
      if (!it.used) continue;
      const w = it.lay.say[2];
      const cs = getComputedStyle(it.name);
      canvas.font = `${cs.fontWeight} 100px ${cs.fontFamily}`;
      const text = it.name.textContent.toUpperCase();
      const width100 = canvas.measureText(text).width * (1 + 0.012 * 0) || 1;
      let size = clamp(Math.min((w * 0.98) / (width100 / 100), ((it.lay.say[4] || 160) - 56) * 0.62), 34, 118);
      it.nameSize = size;
      it.name.style.fontSize = px(size);
      it.what.style.fontSize = '';
      let f = 28;
      it.what.style.fontSize = px(f);
      const maxH = (it.lay.say[4] || 160) - size * 0.95 - 24;
      for (let i = 0; i < 14 && it.what.offsetHeight > Math.max(maxH, 3 * f) && f > 15; i++) { f -= 1; it.what.style.fontSize = px(f); } // two lines at most, or the words run into the outline below
    }
  }

  // ---------------------------------------------------------------- pose: one number per tool, 0 on its hooks, 1 held up
  function render(it) {
    const L = it.lay, g = L.lift, ls = (o.lift / 100);
    const p = it.p;
    const s = 1 + (g.s - 1) * p * ls, dx = g.dx * p * ls, dy = g.dy * p * ls, r = g.r * p;
    const t = `translate(${px(dx)}, ${px(dy)}) rotate(${r.toFixed(2)}deg) scale(${s.toFixed(4)})`;
    it.pic.style.transform = t;
    it.far.style.transform = t;
    it.far.style.opacity = (smooth(0.06, 0.8, p) * 0.42).toFixed(3);
    // the near shadow lets go: it slides away down and to the right and thins out while the far one grows
    const sl = clamp(p, 0, 1.2);
    it.shade.style.transform = `translate(${px(70 * sl * ls)}, ${px(54 * sl * ls)}) scale(${(1 + 0.12 * sl).toFixed(3)})`;
    it.shade.style.opacity = (1 - smooth(0.0, 0.55, p)).toFixed(3);
    const q = smooth(0.4, 0.92, p);
    it.say.style.setProperty('--q', q.toFixed(3));
    it.tag.style.opacity = (1 - smooth(0.2, 0.7, p)).toFixed(3);
    it.pic.style.zIndex = p > 0.02 ? '6' : '';
    it.far.style.zIndex = p > 0.02 ? '5' : '';
  }
  function step(dt) {
    let moving = false;
    for (const it of items) {
      if (!it.used) continue;
      if (it.delay > 0) { it.delay -= dt * 1000; moving = true; continue; }
      const tgt = it.active ? 1 : (it.hover ? 0.07 : 0);
      const w = it.d.weight;
      const lifting = tgt > it.p + 0.0005 && it.active;
      const k = lifting ? 210 - 110 * w : 320 - 60 * w;
      const zeta = lifting ? 1.05 : 0.56;
      const c = zeta * 2 * Math.sqrt(k);
      for (let i = 0; i < 3; i++) { const h = dt / 3; it.v += (k * (tgt - it.p) - c * it.v) * h; it.p += it.v * h; }
      if (Math.abs(tgt - it.p) < 0.0006 && Math.abs(it.v) < 0.012) { it.p = tgt; it.v = 0; } else moving = true;
      render(it);
    }
    return moving;
  }
  function frame(t) {
    raf = 0;
    const dt = Math.min(0.034, Math.max(0.004, (t - last) / 1000 || 0.016));
    last = t;
    if (step(dt)) raf = requestAnimationFrame(frame);
  }
  let seen = true;
  function wake() { if (!raf && seen) { last = performance.now(); raf = requestAnimationFrame(frame); } }

  // ---------------------------------------------------------------- choosing
  function choose(it, on, instant) {
    if (!it.used) return;
    const now = on === undefined ? !it.active : on;
    if (now === it.active) return;
    if (now) for (const other of used) if (other !== it && other.active) choose(other, false, instant);
    it.active = now;
    it.pick.setAttribute('aria-pressed', String(now));
    it.el.classList.toggle('is-up', now);
    root.classList.toggle('has-pick', used.some((u) => u.active));
    if (reduced || instant) { it.p = now ? 1 : 0; it.v = 0; it.delay = 0; render(it); return; }
    it.delay = now ? 60 + 90 * it.d.weight : 0;
    it.v = now ? 0 : it.v;
    wake();
  }
  function select(i, focus) {
    const it = used[(i + used.length) % used.length];
    if (focus) it.pick.focus({ focusVisible: true });
    choose(it, true);
  }
  function setRoving(it) { for (const u of used) u.pick.tabIndex = u === it ? 0 : -1; }

  function applyPoints() {
    const pts = parsePoints(o.points);
    used = [];
    items.forEach((it, i) => {
      const pt = pts[i];
      it.used = !!pt;
      if (!pt) { it.el.hidden = true; return; }
      it.name.textContent = pt.name;
      it.what.textContent = pt.what;
      it.tag.textContent = pt.name;
      it.sr.textContent = pt.name;
      used.push(it);
    });
    layout();
    const taken = o.taken === 'none' ? -1 : clamp((parseInt(o.taken, 10) || 1) - 1, 0, used.length - 1);
    used.forEach((it, i) => {
      it.pick.tabIndex = i === 0 ? 0 : -1;
      if (i === taken) { if (!it.active) { choose(it, true, !opening); if (opening && !reduced) it.delay = 700; } } else if (it.active) choose(it, false, true);
    });
    opening = false;
    root.classList.toggle('has-pick', used.some((u) => u.active));
    layout();
  }

  function size() {
    const w = root.offsetWidth, h = root.offsetHeight;
    if (!w || !h) return;
    const tall = w / h < 0.92;
    const next = tall ? 'tall' : 'wide';
    if (tall) {
      scale = w / TALL_W;
      stageH = clamp(h / scale, 1100, 2400);
    } else { scale = Math.min(w / STAGE_W, h / STAGE_H); stageH = STAGE_H; }
    stage.style.width = px(tall ? TALL_W : STAGE_W);
    stage.style.height = px(stageH);
    stage.style.setProperty('--sh', String(Math.round(stageH)));
    stage.style.transform = `translate(-50%, -50%) scale(${scale.toFixed(5)})`;
    root.dataset.small = scale < 0.5 ? 'yes' : 'no';
    if (next !== mode) { mode = next; root.dataset.mode = mode; if (used.length) layout(); } else if (tall && used.length) layout();
  }

  // ---------------------------------------------------------------- events
  for (const it of items) {
    on(it.pick, 'click', () => { setRoving(it); choose(it); });
    on(it.pick, 'pointerenter', (e) => { if (e.pointerType === 'mouse') { it.hover = true; wake(); } });
    on(it.pick, 'pointerleave', () => { it.hover = false; wake(); });
    on(it.pic, 'click', () => { if (it.active) choose(it, false); });
    on(it.pick, 'keydown', (e) => {
      const i = used.indexOf(it);
      const go = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
      if (go) { e.preventDefault(); const nx = used[(i + go + used.length) % used.length]; setRoving(nx); select(used.indexOf(nx), true); }
      else if (e.key === 'Home') { e.preventDefault(); setRoving(used[0]); select(0, true); }
      else if (e.key === 'End') { e.preventDefault(); setRoving(used[used.length - 1]); select(used.length - 1, true); }
      else if (e.key === 'Escape' && it.active) { e.preventDefault(); choose(it, false); }
    });
  }
  mq = window.matchMedia('(prefers-reduced-motion: reduce)');
  reduced = mq.matches;
  const onMq = () => { reduced = mq.matches; };
  mq.addEventListener('change', onMq);
  cleanup.push(() => mq.removeEventListener('change', onMq));
  ro = new ResizeObserver(() => size());
  ro.observe(root);
  io = new IntersectionObserver((es) => { seen = es[es.length - 1].isIntersecting; if (seen) wake(); else if (raf) { cancelAnimationFrame(raf); raf = 0; } });
  io.observe(root);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (root.isConnected) fitText(); });

  size();
  applyPoints();
  root.dataset.mode = mode;

  return {
    update(next) {
      const prev = o;
      o = { ...o, ...next };
      if (next.points !== undefined && next.points !== prev.points) applyPoints();
      else if (next.taken !== undefined && next.taken !== prev.taken) {
        const taken = o.taken === 'none' ? -1 : clamp((parseInt(o.taken, 10) || 1) - 1, 0, used.length - 1);
        used.forEach((it, i) => choose(it, i === taken));
      } else if (next.lift !== undefined) for (const it of used) render(it);
      size(); layout();
    },
    destroy() {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      if (ro) ro.disconnect();
      if (io) io.disconnect();
      for (const f of cleanup) f();
      cleanup.length = 0;
      root.classList.remove('has-pick');
      delete root.dataset.small;
      delete root.dataset.mode;
      root.innerHTML = original;
    },
  };
}
