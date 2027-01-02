// Long shadows. The headline becomes a picture of heights: every letter a flat-roofed block of its own height, a little crooked where a hand set it, washed in its own
// shade of plaster. A few carry what a building has (a door, a flight of steps, a water tank). The shader looks at that picture from above at a slight lean, finds what each
// pixel sees, and walks from there towards the sun. What it bumps into throws the shadow. The date and the place are painted on the ground like road lettering.
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const rnd = (i, k) => { const x = Math.sin(i * 127.1 + k * 311.7 + 7.13) * 43758.5453; return x - Math.floor(x); };
const STRETCH = (v) => { const n = parseFloat(v) || 100; return [[50, 'ultra-condensed'], [62.5, 'extra-condensed'], [75, 'condensed'], [87.5, 'semi-condensed'], [100, 'normal'], [112.5, 'semi-expanded'], [125, 'expanded'], [150, 'extra-expanded'], [200, 'ultra-expanded']].reduce((a, c) => (Math.abs(c[0] - n) < Math.abs(a[0] - n) ? c : a))[1]; };
const LEAN = .4;
const ROAD = '"Reddit Sans Condensed", sans-serif';
const VERT = `#version 300 es
in vec2 p; void main() { gl_Position = vec4(p, 0., 1.); }`;
const FRAG = `#version 300 es
precision highp float;
uniform sampler2D town, marks; uniform vec2 size, sun; uniform vec3 plaster, cloth, paint; uniform vec4 pole; uniform float fine, high, rise, map; uniform int fineness; out vec4 o;
const float LEAN = ${LEAN};
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y); }
float H(vec2 p, float l) { return textureLod(town, p / size, l).r * high; }
vec4 M(vec2 p) { return textureLod(marks, p / size, 0.); }
vec4 T(vec2 p) { return texelFetch(marks, ivec2(clamp(p * map, vec2(0.), vec2(textureSize(marks, 0)) - 1.)), 0); }
vec3 scr(vec3 c) { c = 1. - exp(-1.3 * c); return mix(c * 12.92, 1.055 * pow(max(c, 0.), vec3(1. / 2.4)) - .055, step(.0031308, c)); }
float seg(vec2 p, vec2 a, vec2 b) { vec2 d = b - a, q = p - a; return length(q - d * clamp(dot(q, d) / dot(d, d), 0., 1.)); }
float pennant(vec2 p, vec2 top, vec2 dir, float l) { vec2 q = p - top; float u = q.x * dir.x / l, v = q.y; return max(max(-u, u - 1.) * l, abs(v - l * .3 - .06 * l * sin(u * 5.)) - l * .3 * (1. - u * .55)); }
/** How much sun reaches a point: a walk towards it, looking at a softer picture the further it gets, as a real half-shadow does. */
float sunAt(vec3 p, float jump) {
  float far = min((high * 1.02 - p.z) / rise, size.x), lit = 1.; if (far <= 0.) return 1.;
  for (int i = 0; i < 60; i++) { float t = far * pow((float(i) + jump) / 60., 1.35) + 1.2, soft = .7 + t * .045; float h = H(p.xy + sun * t, log2(max(1., t * .03 * map))); lit = min(lit, clamp(.5 + (p.z + t * rise - h) / soft, 0., 1.)); if (lit < .01) break; }
  return lit;
}
vec3 look(vec2 q, float jump) {
  float top = size.y; vec3 alb = plaster * (.93 + .1 * noise(q * .55) + .06 * noise(q * .035) + .07 * (noise(q * .011) - .5));
  float s = sin(atan(rise)); vec3 warm = mix(vec3(1., .62, .34), vec3(1., .9, .74), smoothstep(.16, .8, rise)) * 2.5, sky = mix(vec3(.16, .1, .19), plaster * .22, .35);
  // What does this pixel see? From the highest roof downwards.
  float z = high, dz = high / 36., y; bool wall = false;
  for (int i = 0; i < 37; i++) { y = q.y + z * LEAN; if (y < top && H(vec2(q.x, y), 0.) >= z) { wall = i > 0; break; } z -= dz; if (z <= 0.) { z = 0.; break; } }
  if (wall) { float a = z, b = z + dz; for (int i = 0; i < 6; i++) { float m = (a + b) * .5; if (H(vec2(q.x, q.y + m * LEAN), 0.) >= m) a = m; else b = m; } z = a; }
  vec3 p = vec3(q.x, min(q.y + z * LEAN, top - 1.), z); float h1 = H(p.xy + vec2(3., 0.), 0.), h2 = H(p.xy - vec2(3., 0.), 0.), h3 = H(p.xy + vec2(0., 3.), 0.), h4 = H(p.xy - vec2(0., 3.), 0.), roof = max(max(h1, h2), max(h3, h4)), lowest = min(min(h1, h2), min(h3, h4)); bool side = z > 0. && roof - z > high * .05; // a wall: something higher stands right beside it
  vec2 g = vec2(H(p.xy + vec2(2., 0.), 1.) - H(p.xy - vec2(2., 0.), 1.), H(p.xy + vec2(0., 2.), 1.) - H(p.xy - vec2(0., 2.), 1.)); vec3 n = side ? normalize(vec3(-g * 30., .001)) : vec3(0., 0., 1.);
  if (side && length(g) < .5) n = vec3(0., 1., 0.);
  vec3 L = normalize(vec3(sun, rise)); float e = 1.1; vec2 rough = vec2(noise(q * .8 + e) - noise(q * .8), noise(q.yx * .8 + e) - noise(q.yx * .8)) * .16;
  // What stands here: the wash of its letter, the door, the tank, the paint on the ground.
  vec4 mk = side ? T(p.xy - n.xy * 2.) : T(p.xy); float k = side ? clamp(z / max(roof, 1.), 0., 1.) : 1.; bool door = false, frame = false, tank = false;
  if (z > 0.) {
    float t = mk.r > .02 ? mk.r : .6; vec3 wash = vec3(.8 + .4 * t) * (1. + (t - .6) * vec3(.3, .05, -.42));
    alb = plaster * wash * (.975 + .025 * noise(q * .05));
    if (side) { float grime = pow(1. - k, 1.7), streak = smoothstep(.52, .9, noise(vec2(p.x * .21 + t * 41., z * .02))); alb *= 1. - .3 * grime - .12 * streak * (1. - .6 * k);
      door = mk.b > .6 && z < high * .56; frame = !door && mk.b > .2 && z < high * .62; }
    else { alb *= vec3(1.16, 1.13, 1.07) * (1. + .1 * (noise(q * .013 + t * 23.) - .5) + .035 * (noise(q * .09 + t * 7.) - .5)); alb *= 1. + .2 * smoothstep(high * .04, high * .14, z - lowest); }
    tank = mk.g > .5;
    if (tank) { alb = mix(alb, vec3(.46, .53, .57) * (.9 + .2 * noise(q * .3)), .93); if (side) alb *= 1. - .3 * smoothstep(.3, .42, abs(fract(z / (high * .1) + .2) - .5)); }
  } else { n = normalize(vec3(rough, 1.)); }
  float cover = 0., rim = 0.;
  if (!side && z <= 0.) { // road paint: the edge a little ragged, the body worn thin in patches where wheels would have gone
    vec2 jit = (vec2(noise(q * 1.3), noise(q.yx * 1.3 + 7.)) - .5) * 1.7; float m = M(q + jit).g; rim = clamp(M(q + jit + sun * 1.7).g - m, 0., 1.); float w = noise(q * .13) * .55 + noise(q * .5) * .3 + noise(q * 1.9) * .15;
    cover = m * mix(.84, 1., smoothstep(.33, .55, w)) * .99; alb = mix(alb, paint * (.92 + .08 * noise(q * .8)), cover);
  }
  float facing = max(0., dot(n, L)), lit = facing > 0. ? sunAt(vec3(p.xy + (side ? n.xy * 2.2 : vec2(0.)), z + .6), jump) : 0.;
  // The flag: a pole on a roof, its cloth, and the shadow of both.
  vec2 foot = pole.xy; float long_ = pole.z; if (!side && abs(z - pole.w) < high * .05) { vec2 tip = -sun * long_ / rise; float w = .5 * size.y * .006; lit *= smoothstep(-.6, .9, seg(p.xy, foot, foot + tip) - w); vec2 d = p.xy - foot - tip * .62; lit *= smoothstep(-1., 2., max(abs(dot(d, normalize(tip))) - length(tip) * .36, abs(dot(d, normalize(vec2(-tip.y, tip.x)))) - long_ * .16)); }
  // Corners get less sky, and lit ground throws a little warm light back at the walls.
  float around = (H(p.xy, 4.) + H(p.xy, 5.) + H(p.xy, 6.)) / 3., open_ = clamp(1. - max(0., around - z) / high * 1.35, .22, 1.); if (side) open_ *= .55 + .45 * k;
  vec3 c = alb * (warm * lit * mix(facing / s, facing * 1.15, side ? 1. : .0) * .62 + sky * 1.55 * open_ + (side ? warm * .05 * (1. - k) : vec3(0.)));
  if (!side && z <= 0.) c *= (.93 - .4 * rim * (1. - cover)); // the paint has a thickness of its own: a hair of shade beside it
  c += paint * cover * .3 * (1. - lit); // road paint carries glass beads: it keeps some light of its own in the shade
  if (door) c = vec3(.016, .012, .02) + cloth * .12 * (.55 + .45 * k) + c * .05; else if (frame) c = c * 1.6 + plaster * .04;
  vec2 a = vec2(foot.x, foot.y - pole.w * LEAN), b = a - vec2(0., long_ * .62); float w = max(.8, size.y * .0024), kk = smoothstep(w + .7, w - .3, seg(q, a, b)); c = mix(c, vec3(.05, .022, .02), kk);
  float f = pennant(q, b, vec2(sun.x > 0. ? -1. : 1., 0.), long_ * .62); c = mix(c, cloth * (1.5 + .5 * sin((q.x - b.x) * .22 + 1.)), smoothstep(.6, -.6, f));
  return c;
}
void main() {
  vec2 q = vec2(gl_FragCoord.x, size.y * fine - gl_FragCoord.y) / fine; vec3 c = vec3(0.); float n = float(fineness), r = hash(gl_FragCoord.xy);
  for (int i = 0; i < fineness; i++) { float k = (float(i) + .5) / n; c += scr(look(q + (fineness > 1 ? vec2(k - .5, fract(k * 2.618 + .3) - .5) / fine : vec2(0.)), fract(r + k))); }
  o = vec4(c / n + (r - .5) / 255., 1.);
}`;

export function mount(root, options = {}) {
  let o = { ground: '#e9b488', hour: 90, tall: 62, flag: '#d5301e', ...options };
  const q = (n) => root.querySelector(`.mt-long-shadows__${n}`), title = q('title'), when = q('when'), where = q('where'), dial = q('sun'), still = matchMedia('(prefers-reduced-motion: reduce)');
  const old = q('town'), canvas = old.cloneNode(false); old.replaceWith(canvas); const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
  const probe = document.createElement('i'); probe.hidden = true; root.append(probe); root.style.setProperty('--ground-set', o.ground);
  const wipe = () => { probe.remove(); root.style.removeProperty('--ground-set'); if (!root.getAttribute('style')) root.removeAttribute('style'); };
  if (!gl) return { update(n) { o = { ...o, ...n }; root.style.setProperty('--ground-set', o.ground); }, destroy: wipe };
  const make = (type, text) => { const s = gl.createShader(type); gl.shaderSource(s, text); gl.compileShader(s); return s; }, prog = gl.createProgram(); gl.attachShader(prog, make(gl.VERTEX_SHADER, VERT)); gl.attachShader(prog, make(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(prog); gl.useProgram(prog);
  const U = {}; for (const n of ['size', 'sun', 'plaster', 'cloth', 'paint', 'pole', 'fine', 'high', 'rise', 'map', 'fineness', 'town', 'marks']) U[n] = gl.getUniformLocation(prog, n);
  gl.uniform1i(U.town, 0); gl.uniform1i(U.marks, 1);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(gl.getAttribLocation(prog, 'p'), 2, gl.FLOAT, false, 0, 0);
  const texture = (unit, min) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, min], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return t; };
  const sheet = texture(0, gl.LINEAR_MIPMAP_LINEAR), tags = texture(1, gl.LINEAR);

  let W = 0, E = 0, fine = 1, map = 1, high = 60, pole = [-999, -999, 1, 0], at = [-.25, .5], goal = [o.hour / 100, .5], frame = 0, last = 0, seen = false, dead = false, begun = false, taken = false, face = '';
  const pen = document.createElement('canvas').getContext('2d', { willReadFrequently: true }), tag = document.createElement('canvas').getContext('2d'), flat = document.createElement('canvas').getContext('2d'), ruler = document.createElement('canvas').getContext('2d');
  const splits = (l, n) => { if (n === 1) return [[l.join(' ')]]; const out = []; for (let i = 1; i <= l.length - n + 1; i++) for (const rest of splits(l.slice(i), n - 1)) out.push([l.slice(0, i).join(' '), ...rest]); return out; };
  const grey = (v) => { const g = Math.round(clamp(v, 0, 1) * 255); return `rgb(${g},${g},${g})`; };

  /** Words painted on the road: as large as the width allows, in as few lines as will do. Returns lines with their size in px, flat and unsquashed. */
  const ROAD_SPACE = .05;
  const roadWide = (t) => { ruler.font = `800 100px ${ROAD}`; return [...t].reduce((a, c) => a + ruler.measureText(c).width / 100 + ROAD_SPACE, -ROAD_SPACE); };
  function roadFit(text, target, cap, maxW) {
    const list = text.split(' ').filter(Boolean); if (!list.length) return { lines: [], em: 0 }; let pick = null;
    for (let n = 1; n <= Math.min(3, list.length); n++) {
      let best = null; for (const lines of splits(list, n)) { const wide = Math.max(...lines.map(roadWide)); if (!best || wide < best.wide) best = { lines, wide }; }
      pick = { lines: best.lines, em: Math.min(cap, maxW / best.wide) }; if (pick.em >= target * .95) break;
    }
    return pick;
  }

  /** Draws the town: letters as large as the ground allows, one grey for each height. The last letter of the widest line runs out of the picture. */
  function build() {
    const s = getComputedStyle(title); let t = title.textContent.trim().replace(/\s+/g, ' ').slice(0, 70); if (s.textTransform === 'uppercase') t = t.toUpperCase(); if (s.textTransform === 'lowercase') t = t.toLowerCase();
    map = Math.min(1.6, 2200 / W); const w = Math.round(W * map), h = Math.round(E * map); for (const c of [pen, tag]) { c.canvas.width = w; c.canvas.height = h; c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = '#000'; c.fillRect(0, 0, w, h); c.setTransform(map, 0, 0, map, 0, 0); }
    const set = (px) => { for (const c of [pen, tag]) { c.font = `${s.fontWeight} ${px}px ${s.fontFamily}`; try { c.fontStretch = STRETCH(s.fontStretch); } catch { /* Safari: none */ } } };

    // The words on the ground come first, because they keep their place at the bottom and the town takes what is left above them.
    const x0 = Math.max(16, W * .05), base = E - Math.max(14, E * .055), SQUASH = .54, FAR = .955, ground = [[String(when.textContent || '').trim().toUpperCase().replace(/\s+/g, ' '), 1], [String(where.textContent || '').trim().toUpperCase().replace(/\s+/g, ' '), .56]];
    const wideMax = Math.min(W - 2 * x0, W * .8), emA = Math.max(Math.min(W * .058, E * .12), 24), lines = []; let emFirst = 0;
    for (const [text, rel] of ground) { const em = text ? roadFit(text, Math.max(emA * rel, 17), emFirst ? emFirst * .6 : Math.min(W * .09, E * .17), wideMax) : null; if (!em?.lines.length) continue; emFirst ||= em.em; em.lines.forEach((l, i) => lines.push({ text: l, em: em.em, gap: lines.length && !i ? em.em * .45 : 0 })); }
    let flatH = lines.reduce((a, l) => a + l.gap + l.em * 1.08, 0), flatW = Math.max(1, ...lines.map((l) => roadWide(l.text) * l.em)), shrink = 1; if (flatH * SQUASH > E * .34) shrink = E * .34 / (flatH * SQUASH);
    flatH *= shrink; flatW *= shrink; const roadH = lines.length ? flatH * SQUASH : 0, reserve = lines.length ? roadH + (E - base) + E * .035 : E * .04;
    const paintRoad = (top) => {
      const pad = 6, fw = Math.ceil(flatW + 2 * pad), fh = Math.ceil(flatH + 2 * pad); flat.canvas.width = fw; flat.canvas.height = fh; flat.fillStyle = 'rgb(0,255,0)'; flat.textBaseline = 'alphabetic'; let y = pad;
      for (const l of lines) { y += l.gap * shrink; const em = l.em * shrink; flat.font = `800 ${em}px ${ROAD}`; let x = pad; for (const c of l.text) { flat.fillText(c, x, y + em * .82); x += flat.measureText(c).width + em * ROAD_SPACE; } y += em * 1.08; }
      // Seen from above and a little from the side: the far end is narrower and the whole lies a hair off the square.
      tag.save(); tag.translate(x0 + flatW / 2, top + roadH / 2); tag.rotate(-.011); tag.globalCompositeOperation = 'lighter'; tag.imageSmoothingQuality = 'high';
      const rows = Math.ceil(roadH * map), sh = flatH / rows; for (let r = 0; r < rows; r++) { const f = r / (rows - 1 || 1), sc = FAR + (1 - FAR) * f; tag.drawImage(flat.canvas, 0, pad + r * sh, fw, Math.max(1, sh), -(fw * sc) / 2, -roadH / 2 + r / map, fw * sc, 1 / map + .02); }
      tag.restore();
    };

    // The town: the best way to break the words into lines, with its last letter running out of the right-hand edge.
    set(100); const space = (parseFloat(s.letterSpacing) || 0) / 100 + .035, wide = (x) => [...x].reduce((a, c) => a + pen.measureText(c).width / 100 + space, -space), m = pen.measureText(t || 'H'), up = Math.max(.5, m.actualBoundingBoxAscent / 100), down = Math.max(0, m.actualBoundingBoxDescent / 100), step = up + Math.max(.2, down * .7 + .1);
    const list = t.split(' '), leanEm = (.1 + .5 * o.tall / 100) * LEAN, room = E - reserve - E * .06; let best = { size: 0, lines: [t], score: -1 };
    for (let n = 1; n <= Math.min(3, list.length); n++) for (const ls of splits(list, n)) {
      const wides = ls.map(wide), wmax = Math.max(.5, ...wides), tail = [...ls[wides.indexOf(Math.max(...wides))]].pop() || 'H', g = pen.measureText(tail).width / 100;
      const byWidth = (W - x0) / Math.max(.3, wmax - .4 * g), byHeight = room / (up + down + step * (n - 1) + leanEm), size = Math.min(byWidth, byHeight), score = size * (byWidth <= byHeight ? 1 : .78);
      if (score > best.score) best = { size, lines: ls, score, wides, runs: byWidth <= byHeight, wmax, g };
    }
    const size = Math.max(6, best.size); high = clamp(size * (.1 + .5 * o.tall / 100), 8, E * .36); set(size); pen.textBaseline = 'alphabetic';
    const lean = high * LEAN, tall = (up + down + step * (best.lines.length - 1)) * size, free = Math.max(0, room - tall - lean);
    const span = best.wmax * size, xs = best.runs || span < W * .45 ? x0 : Math.max(x0, W + .4 * best.g * size - span); // a word that the height keeps short still runs out of the right-hand edge
    let yb = E * .06 + free * .32 + lean + up * size, gi = 0; const glyphs = [], all = [...t.replace(/ /g, '')], ink = all.length, round = all.map((c, i) => [c, i]).filter(([c]) => /[oOeacCGsSQ0689]/.test(c)).map(([, i]) => i), tankAt = ink > 2 ? (round.length ? round : all.map((_, i) => i)).sort((p, q) => Math.abs(p - ink * .62) - Math.abs(q - ink * .62))[0] : -1;
    for (const [n, line] of best.lines.entries()) {
      let x = xs;
      for (const c of line) {
        const cw = pen.measureText(c).width;
        if (c !== ' ') {
          const a = gi === tankAt ? .6 + .16 * rnd(gi, 1) : .6 + .4 * rnd(gi, 2) ** .8, rot = (rnd(gi, 3) - .5) * .026, yj = (rnd(gi, 4) - .5) * .012 * size, tv = .22 + .78 * rnd(gi, 5), cy = yb + yj - up * size * .4, cx = x + cw / 2;
          for (const [ctx, fill] of [[pen, grey(a)], [tag, `rgb(${Math.round(tv * 255)},0,0)`]]) { ctx.save(); ctx.translate(cx, cy); ctx.rotate(rot); ctx.fillStyle = fill; ctx.fillText(c, -cw / 2, yb + yj - cy); ctx.restore(); }
          glyphs.push({ c, x, y: yb + yj, cw, a, tv, gi, line: n, cx, cy, rot }); gi += 1;
        }
        x += cw + space * size;
      }
      yb += step * size;
    }

    if (lines.length) paintRoad(Math.min(base - roadH, yb - step * size + down * size + size * .03 + lean * .3));

    // What a letter is built with. Measured on the drawn letters, so each thing sits where its letter is really solid and free.
    const at8 = (px, py, pw, ph) => pen.getImageData(clamp(Math.round(px * map), 0, w - 1), clamp(Math.round(py * map), 0, h - 1), clamp(Math.round(pw * map), 1, w), clamp(Math.round(ph * map), 1, h)).data;
    const run = (y, x1, x2, mid) => { const d = at8(x1, y, x2 - x1, 1 / map), r = []; let from = -1; for (let i = 0; i <= d.length / 4; i++) { const on = i < d.length / 4 && d[i * 4] > 24; if (on && from < 0) from = i; if (!on && from >= 0) { r.push([x1 + from / map, x1 + i / map]); from = -1; } } return (mid === undefined ? r.sort((p, q) => q[1] - q[0] - (p[1] - p[0]))[0] : r.find((z) => z[0] <= mid && z[1] >= mid)) || null; };
    const footOf = (g) => { if (/[gjpqy,;]/.test(g.c) || g.c.charCodeAt(0) > 0x24f || g.x + g.cw > W * .97) return null; const a = run(g.y - .012 * size, g.x - .04 * size, g.x + g.cw + .04 * size); if (!a || a[1] - a[0] < .16 * size) return null; const b = run(g.y - .07 * size, g.x - .04 * size, g.x + g.cw + .04 * size, (a[0] + a[1]) / 2); if (!b || Math.abs(b[1] - b[0] - (a[1] - a[0])) > (a[1] - a[0]) * .12) return null;
      const d = at8((a[0] + a[1]) / 2, g.y - .012 * size, 1 / map, .1 * size); let k = 0; for (let i = 0; i < d.length / 4 && d[i * 4] > 24; i++) k = i; return { x1: a[0], x2: a[1], y: g.y - .012 * size + (k + 1) / map }; };
    /** A straight vertical flank on one side of a letter, at least a third of its height long, with free ground beside it. Returns where the wall stands and which rows. */
    const flankOf = (g, dir, reach) => {
      if (/[,;]/.test(g.c) || g.c.charCodeAt(0) > 0x24f || g.x + g.cw + reach > W * .97 || g.x - reach < 2) return null; const top = g.y - up * size * .9, rows = Math.round(up * size * .9 * map), x1 = g.x - .08 * size, wpx = Math.round((g.cw + .16 * size) * map), d = at8(x1, top, g.cw + .16 * size, up * size * .9), edge = [];
      for (let r = 0; r < rows; r++) { let x = -1; if (dir > 0) { for (let i = wpx - 1; i >= 0; i--) if (d[(r * wpx + i) * 4] > 24) { x = i; break; } } else { for (let i = 0; i < wpx; i++) if (d[(r * wpx + i) * 4] > 24) { x = i; break; } } edge.push(x); }
      let best = null, from = 0; for (let r = 1; r <= rows; r++) { if (r === rows || edge[r] < 0 || edge[from] < 0 || Math.abs(edge[r] - edge[from]) > 3.4 * map) { if (edge[from] >= 0 && (!best || r - from > best.len)) best = { from, len: r - from, x: edge[from] }; from = r; } }
      if (!best || best.len < up * size * .3 * map) return null; const wall = x1 + (best.x + (dir > 0 ? 1 : 0)) / map, len = Math.min(best.len / map, size * .42), y2 = top + (best.from + best.len) / map - .02 * size, y1 = y2 - len;
      return free_(dir > 0 ? wall + 4 : wall - reach, y1, dir > 0 ? wall + reach : wall - 4, y2) ? { wall, y1, y2 } : null; };
    const thick = (px, py, pw, ph, low = 90) => { const d = at8(px, py, pw, ph), Wd = Math.round(clamp(Math.round(pw * map), 1, w)), Hd = d.length / 4 / Wd, R = size * .16 * map; let most = 0, spot = null, v = 0;
      for (let b = 4; b < Hd - 4; b += 4) for (let a = 4; a < Wd - 4; a += 4) { const gv = d[(b * Wd + a) * 4]; if (gv < low) continue; let r = 2; while (r < R && [[r, 0], [-r, 0], [0, r], [0, -r]].every(([c, e]) => a + c >= 0 && a + c < Wd && b + e >= 0 && b + e < Hd && d[((b + e) * Wd + a + c) * 4] === gv)) r += 2; if (r > most) { most = r; spot = [a, b]; v = gv; } }
      return spot ? { x: px + spot[0] / map, y: py + spot[1] / map, r: most / map, v: v / 255 } : null; };
    function free_(x1, y1, x2, y2) { const d = at8(x1, y1, x2 - x1, y2 - y1); for (let i = 0; i < d.length; i += 4) if (d[i] > 6) return false; return true; }
    const used = new Set([tankAt]), u = size * .01, count = glyphs.length, want = count <= 2 ? 1 : count <= 4 ? 2 : 3, order = [], tint = (g) => `rgb(${Math.round(g.tv * 255)},0,0)`, near = (aim) => glyphs.filter((g) => !used.has(g.gi)).sort((p, q) => Math.abs(p.gi - aim) - Math.abs(q.gi - aim)); pole = [-999, -999, size * .42, 0];
    // A flight of steps down the flank of a wall: each step a block of its own height.
    if (want >= 3) { const depth = clamp(size * .07, 4, 28), dir = o.hour >= 50 ? 1 : -1; for (const g of near(count * .3)) { const fl = flankOf(g, dir, depth * 3 + 2); if (!fl) continue; used.add(g.gi);
      const sin = Math.sin(g.rot), cos = Math.cos(g.rot), loc = (px, py) => [cos * (px - g.cx) + sin * (py - g.cy), -sin * (px - g.cx) + cos * (py - g.cy)], [lx, ly1] = loc(fl.wall, fl.y1), [, ly2] = loc(fl.wall, fl.y2);
      for (let j = 2; j >= 0; j--) { const x = dir > 0 ? lx - .5 + j * depth : lx + .5 - (j + 1) * depth; for (const [ctx, fill] of [[pen, grey(g.a * (.74 - .25 * j))], [tag, tint(g)]]) { ctx.save(); ctx.translate(g.cx, g.cy); ctx.rotate(g.rot); ctx.globalCompositeOperation = 'lighten'; ctx.fillStyle = fill; ctx.fillRect(x, ly1, depth + (dir > 0 ? 1.4 : .5), ly2 - ly1); ctx.restore(); } } order.push('steps'); break; } }
    // A door in a front wall, with its step.
    if (want >= 1) for (const g of near(count * .66)) { const f = footOf(g); if (!f) continue; used.add(g.gi); const dw = clamp((f.x2 - f.x1) * .7, 4, size * .16), cx = (f.x1 + f.x2) / 2 + (rnd(g.gi, 6) - .5) * (f.x2 - f.x1) * .16;
      pen.globalCompositeOperation = tag.globalCompositeOperation = 'lighten'; pen.fillStyle = grey(.08); pen.fillRect(cx - dw * .75, f.y - .4 * u, dw * 1.5, 2.8 * u); tag.fillStyle = tint(g); tag.fillRect(cx - dw * .75, f.y - .4 * u, dw * 1.5, 2.8 * u); pen.globalCompositeOperation = 'source-over';
      tag.globalCompositeOperation = 'lighter'; tag.fillStyle = 'rgb(0,0,128)'; tag.fillRect(cx - dw / 2 - 1.6 * u, f.y - 6 * u, dw + 3.2 * u, 7 * u); tag.fillStyle = 'rgb(0,0,127)'; tag.fillRect(cx - dw / 2, f.y - 6 * u, dw, 7 * u); tag.globalCompositeOperation = 'source-over'; order.push('door'); break; }
    // A water tank on a roof.
    const tk = glyphs.find((g) => g.gi === tankAt); if (tk && want >= 2) { const sp = thick(tk.x, tk.y - up * size, tk.cw, up * size * .95); if (sp && sp.r >= size * .045) { const r = Math.min(sp.r * .84, size * .085), top = Math.min(1, tk.a + .3);
      pen.fillStyle = grey(top); pen.beginPath(); pen.arc(sp.x, sp.y, r, 0, 7); pen.fill(); tag.globalCompositeOperation = 'lighter'; tag.fillStyle = 'rgb(0,255,0)'; tag.beginPath(); tag.arc(sp.x, sp.y, r, 0, 7); tag.fill(); tag.globalCompositeOperation = 'source-over'; order.push('tank'); } }
    // The flag stands on the tallest roof that is left (not the first or the last letter, which the frame may cut).
    const roofs = glyphs.filter((g) => !used.has(g.gi) && g.gi > 0 && g.gi < count - 1 && g.x + g.cw < W * .94).sort((p, q) => q.a - p.a)[0] || glyphs.filter((g) => !used.has(g.gi))[0]; if (roofs) { const sp = thick(roofs.x, roofs.y - up * size, roofs.cw, up * size * .8); if (sp) pole = [sp.x, sp.y, size * .42, sp.v * high]; }
    pen.setTransform(1, 0, 0, 1, 0, 0); tag.setTransform(1, 0, 0, 1, 0, 0);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, sheet); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, pen.canvas); gl.generateMipmap(gl.TEXTURE_2D);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, tags); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, tag.canvas); root.dataset.gl = 'on';
  }
  const tone = (c) => { probe.style.color = c; const k = document.createElement('canvas').getContext('2d'); k.canvas.width = k.canvas.height = 1; k.fillStyle = getComputedStyle(probe).color; k.fillRect(0, 0, 1, 1); return [...k.getImageData(0, 0, 1, 1).data].slice(0, 3).map((v) => { const x = v / 255; return x <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4; }); };
  let plaster = [0, 0, 0], cloth = [0, 0, 0]; const paint = tone('#ecebd9');
  function draw(rest) {
    const f = rest ? Math.min(2, devicePixelRatio || 1) : Math.min(1.25, devicePixelRatio || 1), w = Math.round(W * f), h = Math.round(E * f); if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; } fine = f; gl.viewport(0, 0, w, h);
    const [x, y] = at, turn = (-1.12 + 2.24 * x), up = .17 + .5 * (1 - Math.abs(2 * x - 1) ** 1.6) * .62 + .34 * clamp(y - .5, -.5, .5) * -1; // left: morning; the middle of the day is high; further up is higher still
    gl.uniform2f(U.size, W, E); gl.uniform2f(U.sun, Math.sin(turn), -Math.cos(turn)); gl.uniform1f(U.rise, clamp(up, .12, 1.1)); gl.uniform3fv(U.plaster, plaster); gl.uniform3fv(U.cloth, cloth); gl.uniform3fv(U.paint, paint); gl.uniform4f(U.pole, pole[0], pole[1], pole[2], pole[3]); gl.uniform1f(U.fine, f); gl.uniform1f(U.high, high); gl.uniform1f(U.map, map); gl.uniform1i(U.fineness, rest ? (f > 1.5 ? 4 : 8) : 1);
    gl.drawArrays(gl.TRIANGLES, 0, 3); const v = Math.round(clamp(at[0], 0, 1) * 100); if (dial.getAttribute('aria-valuenow') !== String(v)) { dial.setAttribute('aria-valuenow', v); dial.setAttribute('aria-valuetext', v < 30 ? 'Morning' : v < 70 ? 'Noon' : 'Evening'); }
  }
  function tick(now) {
    frame = 0; const dt = Math.min(.05, Math.max(0, now - last) / 1000 || .016); last = now; const k = still.matches ? 1 : 1 - Math.exp(-dt * (taken ? 5.5 : 2.9)); at = at.map((v, i) => v + (goal[i] - v) * k);
    const near = Math.hypot(goal[0] - at[0], goal[1] - at[1]) < .0012; if (near) { at = [...goal]; draw(true); } else { draw(false); run(); }
  }
  const run = () => { if (!frame && seen && !dead && W) { if (performance.now() - last > 80) last = performance.now(); frame = requestAnimationFrame(tick); } };
  function lay() {
    const s = getComputedStyle(root), w = parseFloat(s.width) || root.offsetWidth, h = parseFloat(s.height) || root.offsetHeight; if (!w || !h || dead) return; W = w; E = h;
    root.style.setProperty('--ground-set', o.ground); plaster = tone('var(--plaster)'); cloth = tone(o.flag); build(); run();
  }
  const where_ = (e) => { const r = dial.getBoundingClientRect(); return [clamp((e.clientX - r.left) / r.width, 0, 1), clamp((e.clientY - r.top) / r.height, 0, 1)]; };
  const over = (e) => { if (e.pointerType === 'touch' && !e.buttons) return; taken = true; goal = where_(e); run(); };
  const key = (e) => { const d = { ArrowRight: [.06, 0], ArrowLeft: [-.06, 0], ArrowUp: [0, -.12], ArrowDown: [0, .12] }[e.key]; if (d) goal = [clamp(goal[0] + d[0], 0, 1), clamp(goal[1] + d[1], 0, 1)]; else if (e.key === 'Home') goal = [0, goal[1]]; else if (e.key === 'End') goal = [1, goal[1]]; else return; taken = true; e.preventDefault(); run(); };
  const gone = (e) => e.preventDefault();
  dial.addEventListener('pointermove', over); dial.addEventListener('pointerdown', over); dial.addEventListener('keydown', key); canvas.addEventListener('webglcontextlost', gone);
  const size = new ResizeObserver(lay); size.observe(root); const eye = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) { if (!begun) { begun = true; at = still.matches ? [...goal] : [-.2, .95]; } run(); } }); eye.observe(root);
  const load = () => { const s = getComputedStyle(title), f = `${s.fontWeight} 60px ${s.fontFamily}`, r = `800 60px ${ROAD}`, all = `${f}|${r}`; if (all === face) return; face = all; const text = `${title.textContent || 'A'}${when.textContent}${where.textContent}`; Promise.all([f, r].map((x) => (document.fonts.check(x, text) ? null : document.fonts.load(x, text)))).then(() => { if (!dead) lay(); }, () => {}); }; load();

  return {
    update(next) { const was = o.hour; o = { ...o, ...next }; if (o.hour !== was) goal = [o.hour / 100, .5]; load(); lay(); },
    destroy() { dead = true; cancelAnimationFrame(frame); size.disconnect(); eye.disconnect(); dial.removeEventListener('pointermove', over); dial.removeEventListener('pointerdown', over); dial.removeEventListener('keydown', key); canvas.removeEventListener('webglcontextlost', gone); gl.getExtension('WEBGL_lose_context')?.loseContext(); delete root.dataset.gl; canvas.removeAttribute('width'); canvas.removeAttribute('height'); dial.setAttribute('aria-valuenow', '90'); dial.removeAttribute('aria-valuetext'); wipe(); },
  };
}
