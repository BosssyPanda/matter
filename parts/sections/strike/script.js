// three is loaded on demand. A page with an import map gets the plain build file named there (the package has no .min.js from r183 on); a bundled project gets the package.
let THREE;
async function loadThree() {
  if (THREE) return THREE;
  let url = '';
  for (const sc of document.scripts) {
    if (sc.type !== 'importmap') continue;
    try { url = (JSON.parse(sc.textContent).imports || {}).three || ''; } catch { url = ''; }
  }
  THREE = url ? await import(/* @vite-ignore */ url.replace('.module.min.js', '.module.js')) : await import('three');
  return THREE;
}
// Normals that stay sharp on edges beyond the crease angle and smooth round the bevels: a plain copy of what toCreasedNormals does.
function creased(geo, crease) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone(), pos = g.attributes.position, n = pos.count, cos = Math.cos(crease);
  const fn = new Float32Array(n * 3), key = new Array(n), at = new Map(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < n; i += 3) {
    a.fromBufferAttribute(pos, i); b.fromBufferAttribute(pos, i + 1); c.fromBufferAttribute(pos, i + 2);
    c.sub(b); b.sub(a); b.cross(c).normalize();
    for (let j = 0; j < 3; j++) {
      fn[(i + j) * 3] = b.x; fn[(i + j) * 3 + 1] = b.y; fn[(i + j) * 3 + 2] = b.z;
      const k = `${Math.round(pos.getX(i + j) * 1e4)},${Math.round(pos.getY(i + j) * 1e4)},${Math.round(pos.getZ(i + j) * 1e4)}`; key[i + j] = k;
      let l = at.get(k); if (!l) at.set(k, l = []); l.push(i);
    }
  }
  const out = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const f = i - (i % 3); let x = 0, y = 0, z = 0;
    for (const t of at.get(key[i])) {
      // the face t shares this corner; its normal counts when it leans within the crease angle
      const nx = fn[t * 3], ny = fn[t * 3 + 1], nz = fn[t * 3 + 2];
      if (nx * fn[f * 3] + ny * fn[f * 3 + 1] + nz * fn[f * 3 + 2] >= cos) { x += nx; y += ny; z += nz; }
    }
    const l = Math.hypot(x, y, z) || 1; out[i * 3] = x / l; out[i * 3 + 1] = y / l; out[i * 3 + 2] = z / l;
  }
  g.setAttribute('normal', new THREE.BufferAttribute(out, 3)); return g;
}

// World: metres-ish. The camera looks down the lane towards -z. The ball starts near z = ZB, the letters stand from Z0 backwards.
const PULL = 0.8, HW = 1.02, WALL = HW + 0.34, RB = 0.16, ZB = -1.2, ZFOUL = -1.85, ZARROW = -2.55, Z0 = -3.3, GD = 0.1, ZFRONT = 2.2;
const APRON = 0.8, EL0 = 0.27, TH = 0.09, SR = TH / 2, BT = 0.011, BS = 0.009, DROP = 2.6, G = -9.8, RW = 1.85, HMAX = 0.46;
const FACE = '"Rubik Mono One", sans-serif';
const LANES = { 'Honey maple': ['#c28436', '#ecc272'], 'Dark walnut': ['#3d2113', '#7b4a2b'], 'Pale ash': ['#b59a6d', '#e4d2a6'] };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const sm = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const outC = (t) => 1 - (1 - clamp(t, 0, 1)) ** 3;
const rnd = (s) => { const x = Math.sin(s * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

/* ---------- letters: outlines traced from the typeface ---------- */
const meter = document.createElement('canvas').getContext('2d');
function raster(ch) {
  const S = 240, pad = 14, c = document.createElement('canvas');
  meter.font = `${S}px ${FACE}`; const adv = meter.measureText('M').width;
  c.width = Math.ceil(adv + pad * 2); c.height = Math.ceil(S * 1.3);
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.font = `${S}px ${FACE}`; ctx.fillStyle = '#fff'; ctx.textBaseline = 'alphabetic';
  const by = Math.round(S * 1.02); ctx.fillText(ch, pad, by);
  const d = ctx.getImageData(0, 0, c.width, c.height).data, W = c.width, H = c.height, a = new Uint8Array(W * H);
  for (let i = 0; i < a.length; i++) a[i] = d[i * 4 + 3];
  return { a, W, H, by, adv, cx: pad + adv / 2 };
}
function contours(a, W, H, x0, y0, x1, y1) {
  const v = (x, y) => (x < 0 || y < 0 || x >= W || y >= H ? 0 : a[y * W + x] / 255), next = new Map(), pos = new Map();
  const at = (key, ax, ay, bx, by, va, vb) => { if (!pos.has(key)) { const t = (0.5 - va) / (vb - va); pos.set(key, [ax + (bx - ax) * t, ay + (by - ay) * t]); } return key; };
  for (let y = y0 - 1; y <= y1; y++) for (let x = x0 - 1; x <= x1; x++) {
    const tl = v(x, y), tr = v(x + 1, y), br = v(x + 1, y + 1), bl = v(x, y + 1), i0 = tl > 0.5, i1 = tr > 0.5, i2 = br > 0.5, i3 = bl > 0.5;
    if (i0 === i1 && i1 === i2 && i2 === i3) continue;
    const ev = [];
    if (i0 !== i1) ev.push([at(`h${x},${y}`, x, y, x + 1, y, tl, tr), i1]);
    if (i1 !== i2) ev.push([at(`v${x + 1},${y}`, x + 1, y, x + 1, y + 1, tr, br), i2]);
    if (i2 !== i3) ev.push([at(`h${x},${y + 1}`, x + 1, y + 1, x, y + 1, br, bl), i3]);
    if (i3 !== i0) ev.push([at(`v${x},${y}`, x, y + 1, x, y, bl, tl), i0]);
    for (let k = 0; k < ev.length; k++) if (ev[k][1]) next.set(ev[k][0], ev[(k + 1) % ev.length][0]);
  }
  const loops = [], seen = new Set();
  for (const k0 of next.keys()) {
    if (seen.has(k0)) continue; const pts = []; let k = k0;
    while (k !== undefined && !seen.has(k)) { seen.add(k); pts.push(pos.get(k)); k = next.get(k); }
    if (pts.length > 6) loops.push(pts);
  }
  return loops;
}
function simp(p, eps) {
  const keep = new Uint8Array(p.length); keep[0] = keep[p.length - 1] = 1; const st = [[0, p.length - 1]];
  while (st.length) {
    const [s, e] = st.pop(), [x1, y1] = p[s], [x2, y2] = p[e], dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy) || 1e-9; let md = -1, mi = -1;
    for (let i = s + 1; i < e; i++) { const d = Math.abs((p[i][0] - x1) * dy - (p[i][1] - y1) * dx) / L; if (d > md) { md = d; mi = i; } }
    if (md > eps) { keep[mi] = 1; st.push([s, mi], [mi, e]); }
  }
  return p.filter((_, i) => keep[i]);
}
function rdp(pts, eps) {
  let fi = 0, fd = -1; for (let i = 0; i < pts.length; i++) { const d = (pts[i][0] - pts[0][0]) ** 2 + (pts[i][1] - pts[0][1]) ** 2; if (d > fd) { fd = d; fi = i; } }
  return simp(pts.slice(0, fi + 1), eps).slice(0, -1).concat(simp(pts.slice(fi).concat([pts[0]]), eps).slice(0, -1));
}
const area = (p) => { let s = 0; for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; s += p[i][0] * q[1] - q[0] * p[i][1]; } return s / 2; };
const inPoly = (pt, p) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > pt[1]) !== (p[j][1] > pt[1]) && pt[0] < ((p[j][0] - p[i][0]) * (pt[1] - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; };

function glyph(ch, capPx) {
  const r = raster(ch), { a, W, H } = r; let x0 = W, x1 = 0, y0 = H, y1 = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (a[y * W + x] > 127) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < x0) return { ...r, empty: true, cap: capPx || r.by * 0.7, outers: [] };
  const loops = contours(a, W, H, x0, y0, x1, y1).map((l) => { const s = rdp(l, 0.28); return { pts: s, ar: area(s) }; }).filter((l) => l.pts.length > 3 && Math.abs(l.ar) > 20);
  loops.sort((p, q) => Math.abs(q.ar) - Math.abs(p.ar));
  const sign = Math.sign(loops[0]?.ar || 1), outers = loops.filter((l) => Math.sign(l.ar) === sign).map((l) => ({ ...l, holes: [] }));
  for (const h of loops.filter((l) => Math.sign(l.ar) !== sign)) { const o = outers.filter((q) => inPoly(h.pts[0], q.pts)).sort((p, q) => Math.abs(p.ar) - Math.abs(q.ar))[0]; if (o) o.holes.push(h.pts); }
  let tx = 0, tn = 0; for (let x = x0; x <= x1; x++) if (a[y0 * W + x] > 127) { tx += x; tn++; }
  return { ...r, x0, x1, y0, y1, outers, attach: [tx / Math.max(1, tn) - r.cx, r.by - y0], cap: capPx || r.by - y0 };
}
function geometryOf(g, k) {
  if (!g.outers.length) return new THREE.BoxGeometry(0.01, 0.01, 0.01);
  const P = (p) => new THREE.Vector2((p[0] - g.cx) * k, (g.by - p[1]) * k);
  const shapes = g.outers.map((o) => { const s = new THREE.Shape(o.pts.map(P)); for (const h of o.holes) s.holes.push(new THREE.Path(h.map(P))); return s; });
  const geo = new THREE.ExtrudeGeometry(shapes, { depth: TH - 2 * BT, bevelEnabled: true, bevelThickness: BT, bevelSize: BS, bevelOffset: 0, bevelSegments: 3, curveSegments: 1, steps: 1 });
  geo.translate(0, 0, -(TH - 2 * BT) / 2); const out = creased(geo, 0.72); geo.dispose(); return out;
}
function lattice(g, k) {
  const rp = SR / k, step = rp * 1.55, out = [], { a, W, H } = g;
  const inside = (x, y) => { const ix = Math.round(g.cx + x), iy = Math.round(g.by - y); return ix >= 0 && iy >= 0 && ix < W && iy < H && a[iy * W + ix] > 127; };
  const nx = Math.ceil(g.adv / 2 / step) + 1, ny = Math.ceil(g.cap / step) + 1;
  for (let j = 0; j <= ny; j++) { const y = rp + j * step; if (y > g.cap - rp * 0.5) break; for (let i = -nx; i <= nx; i++) { const x = i * step; if (inside(x, y) && inside(x + rp * 0.5, y) && inside(x - rp * 0.5, y) && inside(x, y + rp * 0.5) && inside(x, y - rp * 0.5)) out.push([x * k, y * k, 0]); } }
  if (!out.length) out.push([((g.x0 + g.x1) / 2 - g.cx) * k, Math.max(SR, ((g.by - g.y0) / 2) * k), 0]);
  return out;
}

/* ---------- a small rigid body world made of spheres ---------- */
const STATIC = { invM: 0, p: new Float64Array(3), v: new Float64Array(3), w: new Float64Array(3), Iw: new Float64Array(9), asleep: true, stat: true };
function inv3(m) {
  const [a, b, c, d, e, f, g, h, i] = m, A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g, s = 1 / (a * A + b * B + c * C);
  return [A * s, -(b * i - c * h) * s, (b * f - c * e) * s, B * s, (a * i - c * g) * s, -(a * f - c * d) * s, C * s, -(a * h - b * g) * s, (a * e - b * d) * s];
}
function makeBody(local, rad, mass, kin) {
  const n = local.length, m = mass / n; let xx = 0, yy = 0, zz = 0, xy = 0, xz = 0, yz = 0, br = 0;
  for (const [x, y, z] of local) { const k = 0.4 * m * rad * rad; xx += m * (y * y + z * z) + k; yy += m * (x * x + z * z) + k; zz += m * (x * x + y * y) + k; xy -= m * x * y; xz -= m * x * z; yz -= m * y * z; br = Math.max(br, Math.hypot(x, y, z)); }
  return {
    invM: kin ? 0 : 1 / mass, kin: !!kin, Ib: kin ? new Float64Array(9) : inv3([xx, xy, xz, xy, yy, yz, xz, yz, zz]), br: br + rad, n, rad,
    p: new Float64Array(3), q: new Float64Array([0, 0, 0, 1]), v: new Float64Array(3), w: new Float64Array(3), R: new Float64Array(9), Iw: new Float64Array(9), T: new Float64Array(9),
    sl: new Float64Array(local.flat()), wp: new Float64Array(n * 3), asleep: true, off: false, still: 0,
  };
}
function worldOf(b) {
  const q = b.q, x = q[0], y = q[1], z = q[2], w = q[3], R = b.R;
  R[0] = 1 - 2 * (y * y + z * z); R[1] = 2 * (x * y - z * w); R[2] = 2 * (x * z + y * w); R[3] = 2 * (x * y + z * w); R[4] = 1 - 2 * (x * x + z * z); R[5] = 2 * (y * z - x * w); R[6] = 2 * (x * z - y * w); R[7] = 2 * (y * z + x * w); R[8] = 1 - 2 * (x * x + y * y);
  if (b.invM) { const I = b.Ib, T = b.T, O = b.Iw; for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) T[r * 3 + c] = R[r * 3] * I[c] + R[r * 3 + 1] * I[3 + c] + R[r * 3 + 2] * I[6 + c]; for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) O[r * 3 + c] = T[r * 3] * R[c * 3] + T[r * 3 + 1] * R[c * 3 + 1] + T[r * 3 + 2] * R[c * 3 + 2]; }
  const s = b.sl, wp = b.wp, p = b.p;
  for (let i = 0; i < b.n; i++) { const lx = s[i * 3], ly = s[i * 3 + 1], lz = s[i * 3 + 2]; wp[i * 3] = p[0] + R[0] * lx + R[1] * ly + R[2] * lz; wp[i * 3 + 1] = p[1] + R[3] * lx + R[4] * ly + R[5] * lz; wp[i * 3 + 2] = p[2] + R[6] * lx + R[7] * ly + R[8] * lz; }
}
function velAt(b, rx, ry, rz, o) { o[0] = b.v[0] + b.w[1] * rz - b.w[2] * ry; o[1] = b.v[1] + b.w[2] * rx - b.w[0] * rz; o[2] = b.v[2] + b.w[0] * ry - b.w[1] * rx; }
function push(b, rx, ry, rz, jx, jy, jz, s) {
  if (!b.invM) return; const m = b.invM * s, I = b.Iw; b.v[0] += jx * m; b.v[1] += jy * m; b.v[2] += jz * m;
  const tx = ry * jz - rz * jy, ty = rz * jx - rx * jz, tz = rx * jy - ry * jx;
  b.w[0] += s * (I[0] * tx + I[1] * ty + I[2] * tz); b.w[1] += s * (I[3] * tx + I[4] * ty + I[5] * tz); b.w[2] += s * (I[6] * tx + I[7] * ty + I[8] * tz);
}
function eff(b, rx, ry, rz, dx, dy, dz) {
  if (!b.invM) return 0; const I = b.Iw, cx = ry * dz - rz * dy, cy = rz * dx - rx * dz, cz = rx * dy - ry * dx;
  const ex = I[0] * cx + I[1] * cy + I[2] * cz, ey = I[3] * cx + I[4] * cy + I[5] * cz, ez = I[6] * cx + I[7] * cy + I[8] * cz;
  return b.invM + (ey * rz - ez * ry) * dx + (ez * rx - ex * rz) * dy + (ex * ry - ey * rx) * dz;
}
const ground = (x, z, zEnd) => {
  const ax = Math.abs(x); let h = ax > HW ? -GD * sm((ax - HW) / 0.1) : 0;
  if (z < zEnd + 0.04) { const t = sm((zEnd + 0.04 - z) / 0.1); h *= 1 - t; }
  return h;
};

/* ---------- shaders ---------- */
const NOISE = `
float nh3(vec3 p){ p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float nv3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(mix(nh3(i), nh3(i + vec3(1,0,0)), f.x), mix(nh3(i + vec3(0,1,0)), nh3(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(nh3(i + vec3(0,0,1)), nh3(i + vec3(1,0,1)), f.x), mix(nh3(i + vec3(0,1,1)), nh3(i + vec3(1,1,1)), f.x), f.y), f.z); }
float nf3(vec3 p){ float a = .5, s = 0.; for (int i = 0; i < 4; i++) { s += a * nv3(p); p = p * 2.03 + 11.7; a *= .5; } return s; }
float nh2(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float nv2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(nh2(i), nh2(i + vec2(1,0)), f.x), mix(nh2(i + vec2(0,1)), nh2(i + vec2(1,1)), f.x), f.y); }
float nf2(vec2 p){ float a = .5, s = 0.; for (int i = 0; i < 4; i++) { s += a * nv2(p); p = p * 2.03 + 17.1; a *= .5; } return s; }`;

function patch(mat, key, head, body, rough, vertex, uniforms) {
  mat.customProgramCacheKey = () => key; mat.userData.u = uniforms;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vObj; varying vec3 vNO; varying vec3 vWP;').replace('#include <begin_vertex>', `#include <begin_vertex>\nvObj = position; vNO = normal; vWP = (modelMatrix * vec4(transformed, 1.0)).xyz;${vertex || ''}`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vObj; varying vec3 vNO; varying vec3 vWP;\n${NOISE}\n${head}`).replace('#include <color_fragment>', body).replace('#include <roughnessmap_fragment>', rough.pre).replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${rough.post || ''}`);
  };
}

const LETTER_HEAD = 'uniform vec3 uWhite; uniform vec3 uRed; uniform float uH; uniform float uSeed; float lRough = .34;';
const LETTER_BODY = `{
  float t = vObj.y / uH;
  vec3 q = vObj * 14. + uSeed * 13.7;
  float n1 = nf3(q * .6);
  vec3 col = uWhite * (.93 + .09 * n1);
  col = mix(col, col * vec3(1., .92, .8), .4 * smoothstep(.35, .8, nf3(q * .35 + 3.)));
  float tt = t + .014 * (nf3(vec3(vObj.x * 9., vObj.y * 3., uSeed)) - .5) * 2.;
  float b1 = smoothstep(.555, .563, tt) * (1. - smoothstep(.645, .653, tt));
  float b2 = smoothstep(.705, .712, tt) * (1. - smoothstep(.775, .782, tt));
  col = mix(col, uRed * (.93 + .12 * nf3(q * .5 + 9.)), max(b1, b2));
  float side = 1. - smoothstep(.55, .92, abs(vNO.z));
  float chip = smoothstep(.82, .88, nv3(vObj * vec3(60., 30., 60.) + uSeed * 5.)) * side;
  col = mix(col, vec3(.08, .055, .04), chip * .9);
  float sc = smoothstep(.6, .8, nf3(vec3(vObj.x * 10., vObj.y * 75., vObj.z * 10.) + uSeed * 3.)) * (1. - smoothstep(0., .7, t));
  col *= 1. - .38 * sc;
  col *= 1. - .7 * smoothstep(.22, 0., t) * (.15 + .5 * nf3(q * .8 + 5.));
  lRough = .3 + .16 * n1 + .25 * chip + .25 * sc;
  diffuseColor.rgb = col;
}`;
const BALL_HEAD = 'uniform vec3 uRed; uniform float uSeed; uniform vec3 uHole[3]; uniform float uHoleR[3]; float lRough = .38;';
const BALL_BODY = `{
  vec3 d = normalize(vObj);
  float w = nf3(d * 2.3 + uSeed);
  float sw = sin((d.y * 1.6 + w * 2.8 + d.x * .7) * 9.) * .5 + .5;
  vec3 col = uRed * (.5 + .55 * smoothstep(.15, .95, sw));
  col = mix(col, col * vec3(.3, .1, .12), .85 * smoothstep(.6, .92, nf3(d * 5. + 3.)));
  float hole = 0., rim = 0.;
  for (int i = 0; i < 3; i++) { float ang = acos(clamp(dot(d, uHole[i]), -1., 1.)); hole = max(hole, 1. - smoothstep(uHoleR[i] * .8, uHoleR[i], ang)); rim = max(rim, smoothstep(uHoleR[i] * 1.5, uHoleR[i], ang)); }
  float sc = smoothstep(.93, .99, nv3(d * vec3(110., 16., 70.) + uSeed));
  col = col * (1. + .25 * rim) + .06 * sc;
  col = mix(col, vec3(.004, .002, .002), hole);
  lRough = .42 - .2 * rim + .3 * hole;
  diffuseColor.rgb = col;
}`;
const LANE_HEAD = `uniform vec3 uLo; uniform vec3 uHi; uniform float uFoul; uniform float uArrow; uniform float uZEnd; uniform vec3 uSpots[32]; uniform int uN;
uniform mat4 uMirror; uniform sampler2D uRefl; uniform float uK; float gR = .2;
vec3 laneColour(vec2 p, out float rough) {
  float bw = ${(2 * HW / 39).toFixed(5)};
  float bx = p.x / bw + 19.5, id = floor(bx), f = fract(bx);
  float r1 = nh2(vec2(id, 1.7));
  float zj = p.y * .4 + r1 * 11., jid = floor(zj), fj = fract(zj);
  float r2 = nh2(vec2(id + 40., jid));
  float g = nf2(vec2(p.x * 150. + r1 * 60., p.y * 4.2 + id * 3.1 + jid * 7.7));
  float ring = sin((g * 1.9 + p.x * 1.3 + r2) * 22.) * .5 + .5;
  vec3 col = mix(uLo, uHi, clamp(.2 + (g - .25) * 1.7 + (r1 - .5) * .4 + (r2 - .5) * .35, 0., 1.));
  col *= 1. - .16 * ring * ring;
  float seam = smoothstep(0., fwidth(bx) * 1.4 + .012, min(f, 1. - f));
  float jseam = smoothstep(0., fwidth(zj) * 1.4 + .004, min(fj, 1. - fj));
  col *= mix(.45, 1., seam) * mix(.62, 1., jseam);
  float oil = smoothstep(.25, .85, nf2(p * vec2(2., .5) + 4.));
  float appr = smoothstep(uFoul + .05, uFoul + 1.3, p.y);
  rough = mix(.1, .22, (1. - oil) * .7) + appr * .2;
  float trk = exp(-pow((p.x - (.25 + .11 * sin(p.y * .85))) / .2, 2.));
  col *= 1. - .2 * trk * (.4 + oil);
  rough += trk * .05;
  vec2 q = vec2(p.x * 40. + p.y * 6., p.y * 2.6);
  float s1 = smoothstep(.83, .97, nv2(q)) * nv2(q * .2 + 7.);
  col = mix(col, col * 1.25 + .03, s1 * .5); rough += s1 * .2;
  float fl = 1. - smoothstep(.011, .017, abs(p.y - uFoul));
  col = mix(col, vec3(.012, .008, .006), fl * .9);
  for (int i = -3; i <= 3; i++) {
    float fi = float(i), ax = fi * bw * 5., tip = uArrow + abs(fi) * .11, u = p.x - ax, v = p.y - tip, e = .0024;
    float a = smoothstep(-e, e, v) * smoothstep(-e, e, .26 - v) * smoothstep(-e, e, .022 * v / .26 - abs(u));
    col = mix(col, vec3(.16, .07, .03), a * .62);
  }
  float dark = 0., haze = 0.;
  for (int i = 0; i < 32; i++) { if (i >= uN) break; vec2 dd = p - uSpots[i].xy; float rr = length(dd * vec2(1., 1.3)); dark = max(dark, 1. - smoothstep(.022, .033, rr)); haze += exp(-rr * rr / .03) * (.5 + .5 * nv2(dd * 60. + float(i))); }
  col *= 1. - .3 * clamp(haze, 0., 1.); col = mix(col, vec3(.02, .014, .01), dark * .85);
  return col;
}
vec3 mirrorAt(vec3 wp, float rough) {
  vec4 rp = uMirror * vec4(wp, 1.); vec2 uv = rp.xy / rp.w;
  uv.x += (nv2(vec2(wp.x * 160., wp.z * 2.5)) - .5) * .0022;
  float sp = .0012 + rough * .007; vec3 s = vec3(0.); float ws = 0.;
  for (int i = -3; i <= 3; i++) { float fi = float(i), w = exp(-fi * fi * .18); s += w * textureLod(uRefl, uv + vec2(0., fi * sp), .05 + rough * 1.1).rgb; ws += w; }
  return s / ws;
}`;
const LANE_BODY = `{ float r; diffuseColor.rgb = laneColour(vWP.xz, r); gR = r; }`;
const LANE_POST = `{ vec3 V = normalize(cameraPosition - vWP); float F = .15 + .85 * pow(1. - clamp(V.y, 0., 1.), 3.); F *= 1. - smoothstep(.15, .5, gR) * .55;
  totalEmissiveRadiance += mirrorAt(vWP, gR) * F * uK * 1.15; }`;

/* ---------- the part ---------- */
function build(root, options = {}) {
  let o = { lane: 'Honey maple', ...options }, dead = false, raf = 0, last = 0, visible = true, W = 0, H = 0, built = false;
  const $ = (s) => root.querySelector(`.mt-strike__${s}`), stage = $('stage'), ballBtn = $('ball'), skip = $('skip'), live = $('live'), titleEl = $('title');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const off = new AbortController(), on = { signal: off.signal };
  const toRgb = (s) => { const c = document.createElement('canvas'); c.width = c.height = 1; const x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#000'; x.fillStyle = s || '#000'; x.fillRect(0, 0, 1, 1); const d = x.getImageData(0, 0, 1, 1).data; return [d[0] / 255, d[1] / 255, d[2] / 255]; };
  const colour = (hex) => new THREE.Color().setRGB(...toRgb(hex), THREE.SRGBColorSpace);
  const theme = () => { const cs = getComputedStyle(root); return { ground: cs.getPropertyValue('--ground').trim() || '#0c2a20', red: cs.getPropertyValue('--red').trim() || '#a5121b' }; };

  let renderer, scene, cam, mcam, rt, spot, hemi, envTex, canvas, ro, io;
  const texMat = new THREE.Matrix4(), tmpV = new THREE.Vector3(), tmpQ = new THREE.Quaternion(), ray = new THREE.Raycaster();
  const mats = [], geos = [], texs = [];
  const track = (x, list) => { list.push(x); return x; };
  const L = { list: [], rows: 0, zEnd: -3.4, h: 0.24, pitch: 0.4, k: 1 };
  let backMat, railMat, troughMat, pitMat, laneMat, ballMat, ball, ballMesh, sweeper, sweepMesh, deck, floorGrp, hallMat, hint, hintMat, aimLine, aimMat, spots = [];
  let bodies = [], glyphs = new Map(), cap = 0, adv = 0, title = '', building = 0, envScene;
  let throwN = 0, st = 'off', tS = 0, lk = 0.1, hintK = 1, handed = false, aim = null, ignoreClick = false, ballX = 0, ballTargetX = 0, yawSeed = 0, throwT = 0, hitT = -1, ret = null, setter = null, sweepT = 0, frameBudget = 0;
  const home = () => new THREE.Vector3(ballTargetX, RB, ZB);
  const ballPos = new THREE.Vector3(0, RB, ZB), aimPos = new THREE.Vector3();
  const lightOf = { k: 1 };

  /* --- scene --- */
  function init() {
    canvas = document.createElement('canvas'); stage.append(canvas);
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1;
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.autoUpdate = false;
    scene = new THREE.Scene(); cam = new THREE.PerspectiveCamera(22, 1.6, 0.5, 40); mcam = new THREE.PerspectiveCamera(22, 1.6, 0.5, 40); mcam.layers.enable(1);
    const half = renderer.extensions.has('EXT_color_buffer_half_float') || renderer.extensions.has('EXT_color_buffer_float');
    rt = new THREE.WebGLRenderTarget(512, 320, { type: half ? THREE.HalfFloatType : THREE.UnsignedByteType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: true });
    const th = theme(), hall = colour(th.ground), red = colour(th.red);
    renderer.setClearColor(hall);

    // a small room for the glossy things to reflect: dark green and three long lamps
    envScene = new THREE.Scene();
    const room = new THREE.Mesh(new THREE.BoxGeometry(12, 6, 12), new THREE.MeshBasicMaterial({ color: hall.clone().multiplyScalar(0.9), side: THREE.BackSide })); envScene.add(room);
    const lampM = new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB(9, 8, 6.2) });
    for (const [x, z] of [[-1.4, -1], [1.6, -2.5], [0.2, 2.5]]) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.05, 4), lampM); m.position.set(x, 2.6, z); envScene.add(m); }
    const pm = new THREE.PMREMGenerator(renderer); envTex = pm.fromScene(envScene, 0.03).texture; pm.dispose();
    envScene.traverse((n) => { n.geometry?.dispose(); n.material?.dispose(); });

    spot = new THREE.SpotLight(0xffe9c9, 560, 0, 0.5, 1, 2); spot.castShadow = true; spot.shadow.mapSize.set(2048, 2048); spot.shadow.bias = -0.0005; spot.shadow.normalBias = 0.03; spot.shadow.radius = 4; spot.shadow.camera.near = 1; spot.shadow.camera.far = 22;
    scene.add(spot, spot.target);
    hemi = new THREE.HemisphereLight(0x9fc6b4, 0x0a1a14, 0.42); scene.add(hemi);

    deck = new THREE.Group(); scene.add(deck);
    laneMat = track(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.2 }), mats);
    patch(laneMat, 'strike-lane', LANE_HEAD, LANE_BODY, { pre: 'float roughnessFactor = gR;', post: LANE_POST }, '', {
      uLo: { value: new THREE.Color() }, uHi: { value: new THREE.Color() }, uFoul: { value: ZFOUL }, uArrow: { value: ZARROW }, uZEnd: { value: -4 }, uSpots: { value: Array.from({ length: 32 }, () => new THREE.Vector3()) }, uN: { value: 0 },
      uMirror: { value: texMat }, uRefl: { value: rt.texture }, uK: { value: 1 },
    });
    const lane = new THREE.Mesh(track(new THREE.PlaneGeometry(2 * HW, 1), geos), laneMat); lane.rotation.x = -Math.PI / 2; lane.receiveShadow = true; deck.add(lane); deck.userData.lane = lane;
    hallMat = track(new THREE.MeshBasicMaterial({ color: hall }), mats); backMat = track(new THREE.MeshBasicMaterial({ color: hall.clone().multiplyScalar(0.8) }), mats);
    railMat = track(new THREE.MeshStandardMaterial({ color: hall.clone().multiplyScalar(0.16), emissive: hall.clone().multiplyScalar(0.2), roughness: 0.9 }), mats);
    troughMat = track(new THREE.MeshStandardMaterial({ color: hall.clone().multiplyScalar(0.55), roughness: 0.55 }), mats);
    for (const s of [-1, 1]) {
      const fl = new THREE.Mesh(track(new THREE.PlaneGeometry(30, 1), geos), hallMat); fl.rotation.x = -Math.PI / 2; fl.position.set(s * (WALL + 0.24 + 15), -0.002, 0); fl.receiveShadow = true; deck.add(fl); (deck.userData.floors ||= []).push(fl);
      const rail = new THREE.Mesh(track(new THREE.BoxGeometry(0.24, 0.5, 1), geos), railMat); rail.position.set(s * (WALL + 0.12), 0.25, 0); rail.castShadow = rail.receiveShadow = true; scene.add(rail); (deck.userData.rails ||= []).push(rail);
      const tr = new THREE.Mesh(new THREE.BufferGeometry(), troughMat); tr.scale.x = s; tr.receiveShadow = true; deck.add(tr); (deck.userData.troughs ||= []).push(tr);
    }
    const back = new THREE.Mesh(track(new THREE.PlaneGeometry(40, 3), geos), backMat); back.receiveShadow = true; scene.add(back); deck.userData.back = back;
    pitMat = track(new THREE.MeshStandardMaterial({ color: hall.clone().multiplyScalar(0.95), roughness: 0.95 }), mats); const pit = new THREE.Mesh(track(new THREE.PlaneGeometry(2 * WALL, 1), geos), pitMat); pit.rotation.x = -Math.PI / 2; pit.position.y = -0.0005; pit.receiveShadow = true; deck.add(pit); deck.userData.pit = pit;

    // ball
    ballMat = track(new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.4, clearcoat: 1, clearcoatRoughness: 0.05, envMap: envTex, envMapIntensity: 0.9 }), mats);
    const hd = [new THREE.Vector3(0.3, 0.86, 0.41).normalize()]; const ax = new THREE.Vector3(0, 1, 0).cross(hd[0]).normalize(), ax2 = hd[0].clone().cross(ax);
    hd.push(hd[0].clone().applyAxisAngle(ax2, 0.13), hd[0].clone().applyAxisAngle(ax2, -0.13)); hd[0] = hd[0].clone().applyAxisAngle(ax, 0.72);
    patch(ballMat, 'strike-ball', BALL_HEAD, BALL_BODY, { pre: 'float roughnessFactor = lRough;' }, '', { uRed: { value: red.clone() }, uSeed: { value: 3.3 }, uHole: { value: hd }, uHoleR: { value: [0.105, 0.088, 0.088] } });
    ballMesh = new THREE.Mesh(track(new THREE.SphereGeometry(RB, 64, 48), geos), ballMat); ballMesh.castShadow = ballMesh.receiveShadow = true; scene.add(ballMesh);
    ball = makeBody([[0, 0, 0]], RB, 18); ball.off = true; ball.ball = true;

    // the sweep bar
    const nB = Math.round((2 * WALL) / 0.09) + 1, bl = Array.from({ length: nB }, (_, i) => [-WALL + (i * 2 * WALL) / (nB - 1), 0, 0]);
    sweeper = makeBody(bl, 0.13, 1, true); sweeper.off = true;
    const steel = track(new THREE.MeshStandardMaterial({ color: 0x3a423f, roughness: 0.34, metalness: 0.85, envMap: envTex, envMapIntensity: 1 }), mats);
    sweepMesh = new THREE.Group(); const bar = new THREE.Mesh(track(new THREE.CylinderGeometry(0.13, 0.13, 2 * WALL + 0.1, 28), geos), steel); bar.rotation.z = Math.PI / 2; bar.castShadow = true; sweepMesh.add(bar);
    for (const s of [-1, 1]) { const arm = new THREE.Mesh(track(new THREE.CylinderGeometry(0.018, 0.018, 5, 8), geos), steel); arm.position.set(s * (WALL - 0.15), 2.5, 0); arm.castShadow = true; sweepMesh.add(arm); }
    sweepMesh.visible = false; scene.add(sweepMesh);

    // worn paint on the approach
    const hc = document.createElement('canvas'); hc.width = 1024; hc.height = 256; hint = hc;
    hintMat = track(new THREE.MeshStandardMaterial({ transparent: true, roughness: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), mats);
    const hm = new THREE.Mesh(track(new THREE.PlaneGeometry(1.7, 0.425), geos), hintMat); hm.rotation.x = -Math.PI / 2; hm.position.set(0, 0.0015, ZB + 0.5); hm.receiveShadow = true; hm.userData.hint = true; scene.add(hm); deck.userData.hintMesh = hm;
    aimMat = track(new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uA: { value: 0 } }, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }', fragmentShader: 'varying vec2 vUv; uniform float uA; void main(){ float e = smoothstep(0., .5, vUv.x) * (1. - smoothstep(.5, 1., vUv.x)); float a = (1. - vUv.y) * (1. - vUv.y); gl_FragColor = vec4(vec3(1., .86, .6) * e * a * uA * .5, 1.); }' }), mats);
    aimLine = new THREE.Mesh(track(new THREE.PlaneGeometry(0.02, 2.6), geos), aimMat); aimLine.rotation.order = 'YXZ'; aimLine.rotation.x = -Math.PI / 2; aimLine.visible = false; aimLine.renderOrder = 3; scene.add(aimLine);
    built = true;
  }

  function paintHint() {
    const c = hint, x = c.getContext('2d'); x.clearRect(0, 0, c.width, c.height); x.font = `96px ${FACE}`; x.fillStyle = '#efe6d2'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText('PULL BACK', c.width / 2, 72); x.fillText('AND LET GO', c.width / 2, 184);
    x.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 900; i++) { x.globalAlpha = 0.25 + rnd(i) * 0.6; const s = 1 + rnd(i + 9) * 3; x.fillRect(rnd(i + 3) * c.width, rnd(i + 5) * c.height, s * (1 + 6 * rnd(i + 7)), s * 0.6); }
    x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1;
    if (hintMat.map) hintMat.map.dispose(); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; hintMat.map = t; hintMat.needsUpdate = true;
  }

  /* --- laying out the headline --- */
  function rowsOf(words) {
    const n = words.length; let best = null;
    const cuts = (i, left) => (left === 1 ? [[words.slice(i)]] : Array.from({ length: n - i - left + 1 }, (_, k) => k + 1).flatMap((k) => cuts(i + k, left - 1).map((r) => [words.slice(i, i + k), ...r])));
    for (let r = 1; r <= Math.min(n, 4); r++) {
      const sets = cuts(0, r).map((p) => ({ p, m: Math.max(...p.map((w) => w.join(' ').length)) })).sort((a, b) => a.m - b.m)[0];
      const k = adv / cap * 1.06, h = Math.min(HMAX, RW / (sets.m * k), 2.3 / (r * 1.65));
      if (!best || h > best.h * 1.08) best = { h, rows: sets.p.map((w) => w.join(' ')) };
    }
    return best;
  }
  function glyphFor(ch) { if (!glyphs.has(ch)) glyphs.set(ch, glyph(ch, cap)); return glyphs.get(ch); }
  function clearLetters() {
    for (const l of L.list) { scene.remove(l.mesh, l.rod); l.mesh.geometry.dispose(); l.mesh.material.dispose(); l.rod.traverse((n) => { n.geometry?.dispose(); }); bodies = bodies.filter((b) => b !== l.body); }
    L.list = [];
  }
  function layout() {
    const id = ++building; title = (titleEl.textContent || '').trim();
    const words = title.toUpperCase().replace(/[^\p{L}\p{N}.,!?'&:-]+/gu, ' ').trim().split(/\s+/).filter(Boolean).slice(0, 5);
    clearLetters(); L.rows = 0;
    if (!cap) { const g = glyph('H'); cap = g.cap; adv = g.adv; glyphs.set('H', g); }
    const plan = words.length ? rowsOf(words) : { h: 0.24, rows: [] }; L.h = plan.h; L.rows = plan.rows.length;
    const k = plan.h / cap, step = (adv * k) * 1.06, pitch = Math.max(0.56, Math.min(3 * plan.h, plan.h * 1.14 / Math.tan(clamp(EL0 + 0.16 * Math.max(0, plan.rows.length - 1), EL0, 0.8))));
    const queue = [];
    plan.rows.forEach((row, ri) => { const z = Z0 - (plan.rows.length - 1 - ri) * pitch, n = row.length; [...row].forEach((ch, ci) => { if (ch !== ' ') queue.push({ ch, x: (ci - (n - 1) / 2) * step, z, ri }); }); });
    L.zEnd = Z0 - Math.max(0, L.rows - 1) * pitch - 0.5; L.pitch = pitch; L.k = k; L.homeRows = plan.rows.length;
    const mk = (q, i) => {
      const g = glyphFor(q.ch), geo = geometryOf(g, k), sp = lattice(g, k);
      const com = sp.reduce((s, p) => [s[0] + p[0] / sp.length, s[1] + p[1] / sp.length, 0], [0, 0, 0]);
      const mat = track(new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.34, clearcoat: 0.6, clearcoatRoughness: 0.12, envMap: envTex, envMapIntensity: 0.75 }), mats);
      const th = theme(); const seed = 1 + i * 1.37 + yawSeed;
      patch(mat, 'strike-letter', LETTER_HEAD, LETTER_BODY, { pre: 'float roughnessFactor = lRough;' }, '', { uWhite: { value: new THREE.Color().setRGB(0.9, 0.88, 0.82) }, uRed: { value: colour(th.red) }, uH: { value: plan.h }, uSeed: { value: seed } });
      const mesh = new THREE.Mesh(geo, mat); mesh.castShadow = mesh.receiveShadow = true; scene.add(mesh);
      const body = makeBody(sp.map((p) => [p[0] - com[0], p[1] - com[1], 0]), SR, 1.2); body.letter = true;
      const yaw = (rnd(seed) - 0.5) * 0.05, hq = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
      const homeP = new THREE.Vector3(q.x + (rnd(seed + 2) - 0.5) * 0.006, com[1], q.z);
      const steel = new THREE.MeshStandardMaterial({ color: 0x2b302e, roughness: 0.4, metalness: 0.85 });
      const rod = new THREE.Group(), chuck = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.038, 0.06, 16), steel), stem = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 8, 6), steel);
      stem.position.y = 4.03; chuck.position.y = 0.03; chuck.castShadow = stem.castShadow = true; rod.add(chuck, stem); rod.visible = false; scene.add(rod); mats.push(steel);
      const l = { ch: q.ch, mesh, body, com, homeP, hq, attach: [g.attach[0] * k, g.attach[1] * k], rod, i, row: q.ri };
      body.p.set(homeP.toArray()); body.q.set([hq.x, hq.y, hq.z, hq.w]); worldOf(body); body.asleep = true; return l;
    };
    const total = queue.length; let qi = 0;
    const done = () => {
      if (id !== building || dead) return;
      bodies = [ball, sweeper, ...L.list.map((l) => l.body)]; applyDeck(); posLetters(); frame();
      if (st === 'off') startIntro(); else { st = 'ready'; tS = 0; placeAll(); kick(); }
    };
    const work = () => {
      if (id !== building || dead) return; const t0 = performance.now();
      while (qi < total && performance.now() - t0 < 7) { L.list.push(mk(queue[qi], qi)); qi++; }
      if (qi < total) requestAnimationFrame(work); else done();
    };
    if (!total) done(); else work();
  }
  function posLetters() { for (const l of L.list) poseLetter(l); }
  function poseLetter(l, dy = 0) {
    const b = l.body; l.mesh.quaternion.set(b.q[0], b.q[1], b.q[2], b.q[3]);
    tmpV.set(l.com[0], l.com[1], 0).applyQuaternion(l.mesh.quaternion); l.mesh.position.set(b.p[0] - tmpV.x, b.p[1] - tmpV.y + dy, b.p[2] - tmpV.z);
  }

  /* --- the deck follows the headline --- */
  function applyDeck() {
    const zE = L.zEnd, len = ZFRONT + 2 - zE, cz = (ZFRONT + 2 + zE) / 2, lane = deck.userData.lane;
    lane.scale.set(1, len, 1); lane.position.set(0, 0, cz);
    for (const f of deck.userData.floors) { f.scale.y = len + 40; f.position.z = cz - 20; }
    for (const r of deck.userData.rails) { r.scale.z = ZFRONT + 2 - (zE - APRON); r.position.z = (ZFRONT + 2 + zE - APRON) / 2; }
    for (const t of deck.userData.troughs) {
      t.geometry.dispose();
      const s = new THREE.Shape([new THREE.Vector2(HW, 0), new THREE.Vector2(HW + 0.04, -0.065), new THREE.Vector2(HW + 0.1, -GD), new THREE.Vector2(WALL - 0.1, -GD), new THREE.Vector2(WALL - 0.04, -0.065), new THREE.Vector2(WALL, 0), new THREE.Vector2(WALL, -0.4), new THREE.Vector2(HW, -0.4)]);
      const g = new THREE.ExtrudeGeometry(s, { depth: len, bevelEnabled: false }); g.translate(0, 0, zE); t.geometry = g;
    }
    const back = deck.userData.back; back.position.set(0, 0.3, zE - APRON); const pit = deck.userData.pit; pit.scale.y = APRON; pit.position.z = zE - APRON / 2;
    const zc = (Z0 + zE) / 2; spot.position.set(-3.4, 5.6, zc + 2.6); spot.target.position.set(0.1, 0, zc + 1.2); spot.target.updateMatrixWorld();
    const U = laneMat.userData.u; if (U) { U.uZEnd.value = zE; U.uN.value = Math.min(32, L.list.length); L.list.forEach((l, i) => { if (i < 32) U.uSpots.value[i].set(l.homeP.x, l.homeP.z, 0); }); }
  }

  /* --- camera --- */
  const camEl = () => clamp(EL0 + 0.16 * Math.max(0, L.rows - 1), EL0, 0.8);
  function frame() {
    if (!W || !H) return; const a = W / H, wide = a >= 1.35, s = wide ? 0.12 : 0;
    const zt = (Z0 - Math.max(0, L.rows - 1) * L.pitch * 0.5 + ZB) / 2 - 0.1, tgt = new THREE.Vector3(0, 0.16, zt), el = camEl(), D = 11;
    cam.position.set(0, tgt.y + D * Math.sin(el), tgt.z + D * Math.cos(el)); cam.lookAt(tgt); cam.updateMatrixWorld();
    const half = (L.rows ? Math.max(...L.list.map((l) => Math.abs(l.homeP.x))) + 0.26 : 0.9) + 0.03, hh = L.h + 0.02, zBack = Z0 - Math.max(0, L.rows - 1) * L.pitch - 0.1, zApr = L.zEnd - APRON + 0.12;
    const pts = [[-half, hh, zBack], [half, hh, zBack], [-half, 0, Z0 + 0.1], [half, 0, Z0 + 0.1], [-half, 0.2, zApr], [half, 0.2, zApr], [0, 0, ZB + PULL + RB * 1.2], [-RB - 0.1, RB, ZB], [RB + 0.1, RB, ZB]];
    const inv = cam.matrixWorldInverse, tan = pts.map((p) => { tmpV.set(...p).applyMatrix4(inv); const zv = -tmpV.z; return [tmpV.x / zv / a, tmpV.y / zv]; });
    const y0 = Math.min(...tan.map((q) => q[1])), y1 = Math.max(...tan.map((q) => q[1])); let t = Math.max(0.01, (y1 - y0) / (2 * 0.86));
    for (const [cx] of tan) t = Math.max(t, cx > 0 ? cx / (0.95 - s) : -cx / (0.95 + s));
    cam.fov = THREE.MathUtils.radToDeg(2 * Math.atan(t)); cam.aspect = a; cam.near = 1; cam.far = 40; cam.updateProjectionMatrix(); cam.projectionMatrix.elements[8] = -s; cam.projectionMatrix.elements[9] = (y0 + y1) / 2 / t; cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
  }
  function resize() {
    if (!renderer || !W || !H) return; const dpr = Math.min(2, devicePixelRatio || 1);
    renderer.setPixelRatio(dpr); renderer.setSize(W, H, false); rt.setSize(Math.max(64, Math.floor(W * dpr * 0.75)), Math.max(64, Math.floor(H * dpr * 0.75)));
    frame(); if (built) placeAll(); kick();
  }

  /* --- states --- */
  const go = (s) => { st = s; tS = 0; root.dataset.state = s; };
  const say = (t) => { live.textContent = t; };
  function resetLetters() { for (const l of L.list) { const b = l.body; b.p.set(l.homeP.toArray()); b.q.set([l.hq.x, l.hq.y, l.hq.z, l.hq.w]); b.v.fill(0); b.w.fill(0); b.asleep = true; b.still = 0; b.off = false; worldOf(b); } }
  function startIntro() {
    resetLetters(); handed = false; root.removeAttribute('data-done'); hintK = 1; ret = null; ball.off = true;
    ballTargetX = 0; ballPos.set(0, RB, ZB); setBallQ(0, 0, 0, 1);
    if (reduce.matches) { lk = 1; for (const l of L.list) l.rod.visible = false; go('ready'); placeAll(); renderNow(); return; }
    lk = 0.1; ballMesh.visible = false; setter = { t: 0, base: 0.06, intro: true }; ret = { t: -0.2, intro: true }; for (const l of L.list) l.mesh.visible = false; go('intro'); kick();
  }
  function setBallQ(x, y, z, w) { ball.q.set([x, y, z, w]); ballMesh.quaternion.set(x, y, z, w); }
  function rollBall(to) {
    const d = tmpV.copy(to).sub(ballPos); d.y = 0; const len = d.length(); if (len > 1e-5) { const axis = new THREE.Vector3(0, 1, 0).cross(d).normalize(); tmpQ.setFromAxisAngle(axis, len / RB); ballMesh.quaternion.premultiply(tmpQ); ball.q.set([ballMesh.quaternion.x, ballMesh.quaternion.y, ballMesh.quaternion.z, ballMesh.quaternion.w]); }
    ballPos.copy(to);
  }
  // spindles put the letters down
  function runSetter(dt) {
    const s = setter; s.t += dt; let fin = true; const n = L.list.length;
    L.list.forEach((l, i) => {
      const t0 = s.base + i * 0.016, u = (s.t - t0) / 0.36, lift = (s.t - t0 - 0.37) / 0.2;
      if (u < 0) { l.mesh.visible = false; l.rod.visible = false; fin = false; return; }
      l.mesh.visible = true; const dy = DROP * (1 - outC(u)); poseLetter(l, dy);
      if (u >= 1 && l.body.off) { l.body.off = false; }
      if (lift >= 1) { l.rod.visible = false; return; }
      fin = false; l.rod.visible = true; tmpV.set(l.attach[0], l.attach[1], 0); l.mesh.localToWorld(tmpV); l.rod.position.copy(tmpV); l.rod.position.y += lift > 0 ? 3.6 * lift * lift : 0;
    });
    if (!n) fin = s.t > 0.3;
    return fin;
  }
  function startThrow(x0, z0, dx, dz, speed) {
    if (st !== 'ready' && st !== 'aim') return;
    const n = Math.hypot(dx, dz) || 1; dx /= n; dz /= n; const vx = dx * speed, vz = dz * speed;
    ball.off = false; ball.asleep = false; ball.still = 0; ball.p.set([x0, RB, z0]); ball.v.set([vx, 0, vz]); ball.w.set([vz / RB, 0, -vx / RB]); ball.q.set([ballMesh.quaternion.x, ballMesh.quaternion.y, ballMesh.quaternion.z, ballMesh.quaternion.w]); worldOf(ball);
    aim = null; aimLine.visible = false; throwT = 0; hitT = -1; throwN++; go('roll'); say('Thrown.'); kick();
  }
  function moved(l) { const b = l.body, h = l.homeP; return Math.hypot(b.p[0] - h.x, b.p[1] - h.y, b.p[2] - h.z) > 0.012 || Math.abs(b.q[0] * l.hq.x + b.q[1] * l.hq.y + b.q[2] * l.hq.z + b.q[3] * l.hq.w) < 0.9996; }
  function endChaos() {
    const any = L.list.some(moved);
    if (reduce.matches) { resetLetters(); posLetters(); ball.off = true; ballPos.set(ballTargetX, RB, ZB); ballMesh.visible = true; ballMesh.position.copy(ballPos); setBallQ(0, 0, 0, 1); finish(); return; }
    if (any) { sweepT = 0; sweeper.off = false; sweepMesh.visible = true; sweepMesh.position.set(0, 2.6, ZFOUL); ret = { t: -0.3 }; go('sweep'); } else { ret = { t: -0.4 }; go('back'); }
  }
  function finish() {
    for (const l of L.list) { l.mesh.visible = true; l.rod.visible = false; }
    go('ready'); placeAll(); say(`The headline is back: ${title}.`); if (!handed) handOver();
  }
  function handOver() { if (handed) return; handed = true; root.dataset.done = 'true'; root.dispatchEvent(new CustomEvent('matter:done', { bubbles: true })); kick(); }

  /* --- per frame --- */
  function tick(dt) {
    tS += dt;
    if (st === 'intro') {
      lk = 0.1 + 0.9 * sm(tS / 0.4); const fin = setter ? runSetter(dt) : true;
      if (fin && !ret) { lk = 1; setter = null; finish(); return; }
    }
    if (ret && (st === 'intro' || st === 'sweep' || st === 'reset' || st === 'back')) {
      ret.t += dt; const D = st === 'intro' ? 0.6 : 0.85, u = clamp(ret.t / D, 0, 1);
      if (ret.t >= 0) { const e = outC(u), to = new THREE.Vector3(lerp(ballTargetX + 2.6, ballTargetX, e), RB, lerp(ZB + 1.6, ZB, e)); if (!ret.started) { ret.started = true; ball.off = true; ballPos.set(ballTargetX + 2.6, RB, ZB + 1.6); } ballMesh.visible = true; rollBall(to); ballMesh.position.copy(ballPos); }
      if (u >= 1) { ret = null; if (st === 'back') { finish(); } }
    }
    if (st === 'roll' && !ball.off) scatter();
    if (st === 'roll' || st === 'sweep' || st === 'reset') {
      if (st === 'roll') throwT += dt; else if (st === 'sweep') sweepT += dt;
      let acc = Math.min(dt, 0.05); const h = 1 / 240; frameBudget += acc;
      while (frameBudget >= h) { frameBudget -= h; if (st === 'sweep') moveSweeper(sweepT - frameBudget, h); step(h); if (ball.v[1] > 0.45) ball.v[1] = 0.45; }
      for (const l of L.list) if (!l.body.off) poseLetter(l);
      if (!ball.off) { ballMesh.position.set(ball.p[0], ball.p[1], ball.p[2]); ballMesh.quaternion.set(ball.q[0], ball.q[1], ball.q[2], ball.q[3]); ballPos.copy(ballMesh.position); if (ball.p[2] < L.zEnd - 0.5 || ball.p[1] < -0.5) { ball.off = true; ballMesh.visible = false; } }
    }
    if (st === 'roll') {
      if (hitT < 0 && L.list.some((l) => !l.body.asleep)) hitT = throwT;
      const settled = L.list.every((l) => l.body.asleep || l.body.off) && (ball.off || ball.asleep);
      if (throwT > 2.3 || (hitT >= 0 && throwT - hitT > 0.7 && settled) || (hitT < 0 && throwT > 0.4 && (ball.off || ball.asleep) && settled)) endChaos();
    }
    if (st === 'sweep') {
      const PUSH = 1.0, LOW = 0.28;
      if (sweepT > LOW + PUSH - 0.02 && !setter) { resetLetters(); for (const l of L.list) { l.body.off = true; l.mesh.visible = false; } sweeper.off = true; sweeper.v.fill(0); setter = { t: 0, base: 0, intro: false }; go('reset'); sweepT = LOW + PUSH; }
    }
    if (st === 'reset') {
      sweepT += dt; const LOW = 0.28, PUSH = 1.0; const e = clamp((sweepT - LOW - PUSH) / 0.3, 0, 1);
      if (e < 1) { sweepMesh.position.y = lerp(0.13, 2.6, sm(e)); } else sweepMesh.visible = false;
      if (setter && runSetter(dt) && e >= 1) { setter = null; finish(); }
    }
    if (st === 'sweep') sweepMesh.position.set(0, sweeper.p[1], sweeper.p[2]);
    if (st === 'aim' || st === 'ready') {
      const goal = st === 'aim' && aim ? aimPos : home(), k = 1 - Math.pow(0.0001, dt);
      if (goal.distanceTo(ballPos) > 0.0004) { const to = ballPos.clone().lerp(goal, k); rollBall(to); ballMesh.position.copy(ballPos); }
      aimMat.uniforms.uA.value = lerp(aimMat.uniforms.uA.value, st === 'aim' ? 1 : 0, 1 - Math.pow(0.001, dt)); if (aimMat.uniforms.uA.value < 0.01 && st !== 'aim') aimLine.visible = false;
    }
    const tgt = handed ? 0 : 1; if (Math.abs(hintK - tgt) > 0.001) hintK = lerp(hintK, tgt, 1 - Math.pow(0.0004, dt)); else hintK = tgt;
  }
  // a fast ball throws the letters in front of it wide and spinning, so one throw can take several
  function scatter() {
    const sp = Math.hypot(ball.v[0], ball.v[2]); if (sp < 2.2) return;
    for (const l of L.list) {
      const b = l.body; if (b.off || l.kick === throwN) continue;
      const dx = b.p[0] - ball.p[0], dz = b.p[2] - ball.p[2], d = Math.hypot(dx, dz * 1.4); if (dz > 0.02 || d > 0.42) continue;
      l.kick = throwN; const f = 1 - d / 0.42, side = dx === 0 ? (rnd(l.i + throwN) - 0.5) : Math.sign(dx), r1 = rnd(l.i * 3.1 + throwN), r2 = rnd(l.i * 5.3 + throwN * 2);
      b.asleep = false; b.still = 0; b.v[0] += side * sp * (0.35 + 0.35 * r1) * f; b.v[2] += -sp * (0.2 + 0.2 * r2) * f; b.v[1] += (0.5 + r2) * f;
      b.w[2] += -side * (3 + 5 * r1) * f; b.w[1] += (r2 - 0.5) * 6 * f; b.w[0] += -(1 + 2 * r1) * f;
    }
  }
  function moveSweeper(t, h) {
    const LOW = 0.28, PUSH = 1.0, zs = ZFOUL + 0.15, ze = L.zEnd - 0.3, P = (tt) => { const a = sm(tt / LOW), b = sm((tt - LOW) / PUSH); return [lerp(2.6, 0.13, a), lerp(zs, ze, b)]; };
    const [y0, z0] = P(t), [y1, z1] = P(t + h); sweeper.p[1] = y0; sweeper.p[2] = z0; sweeper.v[1] = (y1 - y0) / h; sweeper.v[2] = (z1 - z0) / h;
  }
  function step(dt) {
    const B = bodies, cons = [];
    for (const b of B) { if (b.off || b.asleep || b.kin) continue; b.v[1] += G * dt; }
    for (const b of B) if (!b.off && (!b.asleep || b.kin)) worldOf(b);
    for (const b of B) {
      if (b.off || b.asleep || b.kin) continue; const zE = L.zEnd;
      for (let i = 0; i < b.n; i++) {
        const x = b.wp[i * 3], y = b.wp[i * 3 + 1], z = b.wp[i * 3 + 2], r = b.rad, h = ground(x, z, zE);
        if (y - r - h < 0.02) {
          const e = 0.004, gx = (ground(x + e, z, zE) - ground(x - e, z, zE)) / (2 * e), gz = (ground(x, z + e, zE) - ground(x, z - e, zE)) / (2 * e), nl = Math.hypot(gx, 1, gz), ux = -gx / nl, uy = 1 / nl, uz = -gz / nl, d = (y - h) * uy, pen = r - d;
          if (pen > 0) cons.push(con(b, STATIC, -ux, -uy, -uz, x - ux * r, y - uy * r, z - uz * r, pen, b.ball ? 0.16 : 0.28, 0.2));
        }
        if (x + r > WALL) cons.push(con(b, STATIC, 1, 0, 0, x + r, y, z, x + r - WALL, 0.2, 0.3)); if (x - r < -WALL) cons.push(con(b, STATIC, -1, 0, 0, x - r, y, z, -WALL - (x - r), 0.2, 0.3));
        if (z - r < zE - APRON) cons.push(con(b, STATIC, 0, 0, -1, x, y, z - r, zE - APRON - (z - r), 0.3, 0.2)); if (z + r > ZFRONT) cons.push(con(b, STATIC, 0, 0, 1, x, y, z + r, z + r - ZFRONT, 0.3, 0.2));
      }
    }
    for (let i = 0; i < B.length; i++) for (let j = i + 1; j < B.length; j++) {
      const A = B[i], C = B[j]; if (A.off || C.off) continue; if ((A.asleep && C.asleep) || (A.kin && C.kin)) continue;
      const dx = C.p[0] - A.p[0], dy = C.p[1] - A.p[1], dz = C.p[2] - A.p[2], rr = A.br + C.br; if (dx * dx + dy * dy + dz * dz > rr * rr) continue;
      const mobile = (b) => !b.asleep && (b.kin ? Math.abs(b.v[2]) + Math.abs(b.v[1]) > 0.05 : Math.hypot(b.v[0], b.v[1], b.v[2]) > 0.1);
      if ((A.asleep && !mobile(C)) || (C.asleep && !mobile(A))) continue;
      for (let a = 0; a < A.n; a++) for (let c = 0; c < C.n; c++) {
        const ax = A.wp[a * 3], ay = A.wp[a * 3 + 1], az = A.wp[a * 3 + 2], cx = C.wp[c * 3], cy = C.wp[c * 3 + 1], cz = C.wp[c * 3 + 2], ex = cx - ax, ey = cy - ay, ez = cz - az, s = A.rad + C.rad, d2 = ex * ex + ey * ey + ez * ez;
        if (d2 >= s * s) continue; const d = Math.sqrt(d2) || 1e-6, nx = ex / d, ny = ey / d, nz = ez / d;
        if (A.asleep && mobile(C)) { A.asleep = false; A.still = 0; } if (C.asleep && mobile(A)) { C.asleep = false; C.still = 0; }
        cons.push(con(A, C, nx, ny, nz, ax + nx * (A.rad - (s - d) / 2), ay + ny * (A.rad - (s - d) / 2), az + nz * (A.rad - (s - d) / 2), s - d, 0.22, 0.22));
      }
    }
    for (const c of cons) prep(c, dt);
    for (let it = 0; it < 8; it++) for (const c of cons) solve(c);
    for (const b of B) {
      if (b.off || (b.asleep && !b.kin)) continue;
      b.p[0] += b.v[0] * dt; b.p[1] += b.v[1] * dt; b.p[2] += b.v[2] * dt; if (b.kin) continue;
      const w = b.w, q = b.q, qx = q[0], qy = q[1], qz = q[2], qw = q[3];
      q[0] += 0.5 * dt * (w[0] * qw + w[1] * qz - w[2] * qy); q[1] += 0.5 * dt * (w[1] * qw + w[2] * qx - w[0] * qz); q[2] += 0.5 * dt * (w[2] * qw + w[0] * qy - w[1] * qx); q[3] += 0.5 * dt * (-w[0] * qx - w[1] * qy - w[2] * qz);
      const ql = Math.hypot(q[0], q[1], q[2], q[3]); q[0] /= ql; q[1] /= ql; q[2] /= ql; q[3] /= ql;
      const kd = 1 - 0.05 * dt, ad = 1 - 0.4 * dt; b.v[0] *= kd; b.v[1] *= kd; b.v[2] *= kd; w[0] *= ad; w[1] *= ad; w[2] *= ad;
      if (Math.hypot(b.v[0], b.v[1], b.v[2]) < 0.05 && Math.hypot(w[0], w[1], w[2]) < 0.35) { b.still += dt; if (b.still > 0.3) { b.asleep = true; b.v.fill(0); b.w.fill(0); } } else b.still = 0;
    }
  }
  function con(A, B, nx, ny, nz, cx, cy, cz, pen, mu, e) { return { A, B, nx, ny, nz, rax: cx - A.p[0], ray: cy - A.p[1], raz: cz - A.p[2], rbx: cx - B.p[0], rby: cy - B.p[1], rbz: cz - B.p[2], pen, mu, e, jn: 0, j1: 0, j2: 0 }; }
  const va = new Float64Array(3), vb = new Float64Array(3);
  function prep(c, dt) {
    const { nx, ny, nz } = c; let tx, ty, tz; if (Math.abs(nx) < 0.9) { tx = 0; ty = nz; tz = -ny; } else { tx = -nz; ty = 0; tz = nx; } const tl = Math.hypot(tx, ty, tz); tx /= tl; ty /= tl; tz /= tl;
    c.t1 = [tx, ty, tz]; c.t2 = [ny * tz - nz * ty, nz * tx - nx * tz, nx * ty - ny * tx];
    c.kn = effPair(c, nx, ny, nz); c.k1 = effPair(c, ...c.t1); c.k2 = effPair(c, ...c.t2);
    velAt(c.A, c.rax, c.ray, c.raz, va); velAt(c.B, c.rbx, c.rby, c.rbz, vb);
    const vn = (vb[0] - va[0]) * nx + (vb[1] - va[1]) * ny + (vb[2] - va[2]) * nz;
    c.target = Math.max(Math.min(1.5, (0.2 / dt) * Math.max(c.pen - 0.0006, 0)), vn < -0.9 ? -vn * c.e : 0);
  }
  function effPair(c, x, y, z) { return eff(c.A, c.rax, c.ray, c.raz, x, y, z) + eff(c.B, c.rbx, c.rby, c.rbz, x, y, z) || 1e-6; }
  function solve(c) {
    const { A, B } = c;
    velAt(A, c.rax, c.ray, c.raz, va); velAt(B, c.rbx, c.rby, c.rbz, vb);
    const rx = vb[0] - va[0], ry = vb[1] - va[1], rz = vb[2] - va[2], lim = c.mu * c.jn;
    for (const [t, key, kk] of [[c.t1, 'j1', c.k1], [c.t2, 'j2', c.k2]]) {
      const vt = rx * t[0] + ry * t[1] + rz * t[2]; let j = c[key] - vt / kk; j = clamp(j, -lim, lim); const d = j - c[key]; c[key] = j;
      push(B, c.rbx, c.rby, c.rbz, d * t[0], d * t[1], d * t[2], 1); push(A, c.rax, c.ray, c.raz, d * t[0], d * t[1], d * t[2], -1);
    }
    velAt(A, c.rax, c.ray, c.raz, va); velAt(B, c.rbx, c.rby, c.rbz, vb);
    const vn = (vb[0] - va[0]) * c.nx + (vb[1] - va[1]) * c.ny + (vb[2] - va[2]) * c.nz; let j = Math.max(c.jn + (c.target - vn) / c.kn, 0); const d = j - c.jn; c.jn = j;
    push(B, c.rbx, c.rby, c.rbz, d * c.nx, d * c.ny, d * c.nz, 1); push(A, c.rax, c.ray, c.raz, d * c.nx, d * c.ny, d * c.nz, -1);
  }

  /* --- drawing --- */
  function placeAll() { if (!built || !W) return; if (st === 'ready' || st === 'aim') { ballMesh.position.copy(ballPos); ballMesh.visible = true; } }
  function placeButton() {
    tmpV.copy(ballMesh.position).project(cam); const x = (tmpV.x * 0.5 + 0.5) * W, y = (-tmpV.y * 0.5 + 0.5) * H;
    const e = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0).multiplyScalar(RB).add(ballMesh.position).project(cam), r = Math.abs((e.x - tmpV.x) * 0.5 * W) * 1.08, s = Math.max(48, r * 2);
    root.style.setProperty('--bs', `${s.toFixed(1)}px`); root.style.setProperty('--bx', `${(x - s / 2).toFixed(1)}px`); root.style.setProperty('--by', `${(y - s / 2).toFixed(1)}px`);
  }
  function mirror() {
    mcam.position.set(cam.position.x, -cam.position.y, cam.position.z); tmpV.set(0, 0, -1).applyQuaternion(cam.quaternion).add(cam.position); tmpV.y *= -1;
    mcam.up.set(0, -1, 0); mcam.lookAt(tmpV); mcam.projectionMatrix.copy(cam.projectionMatrix); mcam.projectionMatrixInverse.copy(cam.projectionMatrixInverse); mcam.updateMatrixWorld();
    texMat.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(mcam.projectionMatrix).multiply(mcam.matrixWorldInverse);
    deck.visible = false; renderer.shadowMap.needsUpdate = true; renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, mcam); renderer.setRenderTarget(null); deck.visible = true;
  }
  function renderNow() {
    if (!built || !W) return;
    spot.intensity = 560 * lk; hemi.intensity = 0.05 + 0.2 * lk; const U = laneMat.userData.u; if (U) U.uK.value = lk;
    hintMat.opacity = hintK * lk; deck.userData.hintMesh.visible = hintK > 0.01;
    mirror(); renderer.render(scene, cam); placeButton();
  }
  const active = () => st === 'intro' || st === 'roll' || st === 'sweep' || st === 'reset' || st === 'back' || st === 'aim' || (st === 'ready' && (ballPos.distanceTo(home()) > 0.0004 || Math.abs(hintK - (handed ? 0 : 1)) > 0.001 || aimMat.uniforms.uA.value > 0.01));
  function loop(now) { raf = 0; if (dead) return; const dt = Math.min(0.05, Math.max(0, now - last) / 1000); last = now; tick(dt); if (root.dataset.state !== st) root.dataset.state = st; renderNow(); if (active() && visible) raf = requestAnimationFrame(loop); }
  function kick() { if (raf || dead || !built || !visible) return; last = performance.now(); raf = requestAnimationFrame(loop); }

  /* --- the ball in the hand --- */
  function pointerPoint(e) {
    const r = canvas.getBoundingClientRect(), nx = ((e.clientX - r.left) / r.width) * 2 - 1, ny = -((e.clientY - r.top) / r.height) * 2 + 1;
    ray.setFromCamera({ x: nx, y: ny }, cam); const pl = new THREE.Plane(new THREE.Vector3(0, 1, 0), -RB), out = new THREE.Vector3(); return ray.ray.intersectPlane(pl, out) ? out : null;
  }
    ballBtn.addEventListener('pointerdown', (e) => {
    if ((st !== 'ready' && st !== 'aim') || e.button > 0) return; e.preventDefault(); ballBtn.setPointerCapture(e.pointerId); aim = { id: e.pointerId, moved: false, from: home() }; aimPos.copy(ballPos); st = 'aim'; tS = 0; aimLine.visible = true; kick();
  }, on);
  ballBtn.addEventListener('pointermove', (e) => {
    if (!aim || e.pointerId !== aim.id) return; const p = pointerPoint(e); if (!p) return; const h = home();
    aimPos.set(clamp(p.x, -HW + RB + 0.05, HW - RB - 0.05), RB, clamp(p.z, h.z, h.z + PULL)); if (aimPos.distanceTo(h) > 0.03) aim.moved = true;
    const dx = h.x - aimPos.x, dz = h.z - aimPos.z, n = Math.hypot(dx, dz) || 1, ux = aim.moved ? dx / n : 0, uz = aim.moved ? dz / n : -1;
    aimLine.position.set(aimPos.x + ux * 1.3, 0.004, aimPos.z + uz * 1.3); aimLine.rotation.y = Math.atan2(-ux, -uz); kick();
  }, on);
  const release = (e) => {
    if (!aim || e.pointerId !== aim.id) return; const h = home(), pull = aimPos.distanceTo(h), moved = aim.moved; aim = null;
    if (ballBtn.hasPointerCapture(e.pointerId)) ballBtn.releasePointerCapture(e.pointerId); ignoreClick = true; setTimeout(() => { ignoreClick = false; }, 60);
    const from = moved ? aimPos.clone() : h; let dx = h.x - from.x, dz = h.z - from.z; if (!moved || pull < 0.06) { dx = 0; dz = -1; }
    const ang = clamp(Math.atan2(dx, -dz), -0.5, 0.5), sp = moved ? 3.3 + 2.1 * clamp(pull / PULL, 0, 1) : 4.6; st = 'ready'; startThrow(from.x, from.z, Math.sin(ang), -Math.cos(ang), sp);
  };
  ballBtn.addEventListener('pointerup', release, on); ballBtn.addEventListener('pointercancel', (e) => { if (!aim || e.pointerId !== aim.id) return; aim = null; st = 'ready'; kick(); }, on);
  ballBtn.addEventListener('click', (e) => { if (ignoreClick || e.detail > 0) return; const h = home(); startThrow(h.x, h.z, 0, -1, 4.6); }, on);
  ballBtn.addEventListener('keydown', (e) => {
    const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (!d || (st !== 'ready')) return; e.preventDefault();
    ballTargetX = clamp(ballTargetX + d * 0.14, -HW + RB + 0.08, HW - RB - 0.08); if (reduce.matches) { ballPos.set(ballTargetX, RB, ZB); ballMesh.position.copy(ballPos); renderNow(); } else kick();
  }, on);
  skip.addEventListener('click', () => {
    if (st === 'intro') { lk = 1; setter = null; ret = null; resetLetters(); posLetters(); ballPos.set(ballTargetX, RB, ZB); ballMesh.visible = true; ballMesh.position.copy(ballPos); finish(); renderNow(); } else handOver(); kick();
  }, on);

  /* --- life cycle --- */
  const fontsReady = () => document.fonts.load(`300px ${FACE}`, 'ABCDEFGHIJKLMNOPQRSTUVWXYZ').then(() => !dead);
  function begin() {
    if (built || dead || !W) return;
    try { init(); } catch { canvas?.remove(); root.dataset.mode = 'flat'; built = false; return; }
    tone(); paintHint(); resize(); renderNow();
    fontsReady().then((ok) => { if (ok && !dead) { paintHint(); layout(); } });
  }
  function tone() {
    const th = theme(), hall = colour(th.ground), red = colour(th.red), [lo, hi] = LANES[o.lane] || LANES['Honey maple'];
    renderer.setClearColor(hall); hallMat.color.copy(hall); backMat.color.copy(hall).multiplyScalar(0.8); railMat.color.copy(hall).multiplyScalar(0.16); railMat.emissive.copy(hall).multiplyScalar(0.2); pitMat.color.copy(hall).multiplyScalar(0.95); troughMat.color.copy(hall).multiplyScalar(0.55);
    const lu = laneMat.userData.u; lu.uLo.value.copy(colour(lo)); lu.uHi.value.copy(colour(hi)); ballMat.userData.u.uRed.value.copy(red);
    for (const l of L.list) l.mesh.material.userData.u.uRed.value.copy(red);
  }
  io = new IntersectionObserver((es) => { visible = es[es.length - 1].isIntersecting; if (visible) kick(); }, { threshold: 0 }); io.observe(root);
  ro = new ResizeObserver((es) => { const r = es[es.length - 1].contentRect; W = Math.round(r.width); H = Math.round(r.height); if (W < 2 || H < 2) return; if (!built) begin(); else resize(); });
  ro.observe(stage);

  return {
    update(next) {
      o = { ...o, ...next }; if (!built) return;
      tone(); const t = (titleEl.textContent || '').trim(); if (t !== title) { if (st === 'roll' || st === 'sweep' || st === 'reset') { bodies.forEach((b) => { b.asleep = true; }); } layout(); } else { resize(); renderNow(); }
    },
    replay() { if (!built) return; st = 'off'; layout(); },
    destroy() {
      dead = true; cancelAnimationFrame(raf); off.abort(); ro.disconnect(); io.disconnect();
      if (built) { clearLetters(); for (const g of geos) g.dispose(); for (const m of mats) { m.map?.dispose(); m.dispose(); } envTex?.dispose(); rt.dispose(); renderer.dispose(); renderer.getContext().getExtension('WEBGL_lose_context')?.loseContext(); canvas.remove(); }
      root.removeAttribute('data-done'); root.removeAttribute('data-mode'); ['--bs', '--bx', '--by'].forEach((p) => root.style.removeProperty(p));
    },
  };
}

export function mount(root, options = {}) {
  let inner = null, dead = false, latest = options, replayed = false;
  loadThree().then(() => { if (!dead) { inner = build(root, latest); if (replayed) inner.replay(); } }, () => {
    if (dead) return; root.dataset.mode = 'flat'; root.dataset.done = 'true'; root.dispatchEvent(new CustomEvent('matter:done', { bubbles: true }));
  });
  return {
    update(next) { latest = { ...latest, ...next }; inner?.update(next); },
    replay() { if (inner) inner.replay(); else replayed = true; },
    destroy() { dead = true; inner?.destroy(); inner = null; },
  };
}
