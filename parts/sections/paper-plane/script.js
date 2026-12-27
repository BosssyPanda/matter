// Paper plane. One white sheet on a deep blue wall: a paper plane that was opened flat again, every crease still in it.
// Send it and the sheet presses itself flat, folds into a dart (seven real folds, every one a rotation of flat triangles round a crease),
// rocks, slides, lifts, and then flies one banking curve over the whole page and out through the upper right corner.
// Everything on the sheet is printed into its texture; the real text and the real field lie on it, transparent, so that they can be used.

const GAP = 0.12;                      // px between two layers of folded paper
const SQ = Math.SQRT1_2;
const A5 = 210 / 148;
const SPREAD = 80 * Math.PI / 180;     // hinge angle of the wings in flight
const DEPTH = 2400;                    // distance of the eye from the wall
const CAM_REST = 24000;                // the sheet at rest is seen almost without perspective, so that words and field stay where they were
const KZ = 0.714;                      // shadow offset per px of height (lamp at 45 degrees)
const DMAX = 520;                      // blur distance that maps to the full range of the shadow mask
const FOLDS = 9;
const NOSE = 5;                        // the one crease that does not run through the tip of the sheet
const REST_TILT = [4, -7, -3.2, 7, -7.4, 6.5, -7];   // degrees between neighbouring facets of the rest sheet, one for each crease that starts at the tip (chosen so that every facet leans 2 to 7 degrees and no two neighbours have the same tone)

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const seg = (t, a, b) => clamp((t - a) / (b - a), 0, 1);
const io = (u) => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2);
const smooth = (x) => x * x * (3 - 2 * x);
const rad = (d) => (d * Math.PI) / 180;
const wrapPi = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };

// ------------------------------------------------------------------------------------------------ the folds
function axisOf(fold, phi) { const w = smooth(clamp((Math.abs(phi) - 0.55 * Math.PI) / (0.45 * Math.PI), 0, 1)); return [fold.Q[0], fold.Q[1], fold.zj + (fold.Q[2] - fold.zj) * w]; }
/** Rotate P about the line through Q with unit direction d by phi (right hand rule). */
function rot(P, Q, d, phi) {
  const vx = P[0] - Q[0], vy = P[1] - Q[1], vz = P[2] - Q[2];
  const c = Math.cos(phi), s = Math.sin(phi), k = (d[0] * vx + d[1] * vy + d[2] * vz) * (1 - c);
  return [
    Q[0] + vx * c + (d[1] * vz - d[2] * vy) * s + d[0] * k,
    Q[1] + vy * c + (d[2] * vx - d[0] * vz) * s + d[1] * k,
    Q[2] + vz * c + (d[0] * vy - d[1] * vx) * s + d[2] * k,
  ];
}
const mat = (d, phi) => {   // rotation matrix about a unit axis d
  const c = Math.cos(phi), s = Math.sin(phi), t = 1 - c, [x, y, z] = d;
  return [t * x * x + c, t * x * y - s * z, t * x * z + s * y, t * x * y + s * z, t * y * y + c, t * y * z - s * x, t * x * z - s * y, t * y * z + s * x, t * z * z + c];
};
const mul3 = (A, B) => { const o = new Array(9); for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) o[r * 3 + c] = A[r * 3] * B[c] + A[r * 3 + 1] * B[3 + c] + A[r * 3 + 2] * B[6 + c]; return o; };

/**
 * The sheet as flat triangles that are cut along every crease, in the order the creases are made. A crease is a line in the world of the moment it is
 * made (the stack that is already folded); everything on its moving side, in every layer, turns about it. A face keeps the list of the folds it
 * takes part in, so its place at any time is the chain of those rotations. The axis sits a hair above (valley) or below (mountain) the stack, so
 * folded layers lie on each other in order and never fight for the same depth.
 *
 * The same cuts give the crease pattern of the flat sheet. All of its creases but one run through the tip, so the rest sheet is a fan of facets round
 * the tip: each facet is tilted a few degrees against its neighbour, about the crease between them. That surface has no seam anywhere.
 */
function buildMesh(W, H) {
  const a = W / 2, b = H / 2, hn = H * 0.11;
  const defs = [
    { n: [1, 0], Q: [0, 0], sign: 1, fin: 0 },                                                   // 0 long middle crease: folds, opens again
    { n: [-SQ, SQ], Q: [0, b], sign: 1, fin: Math.PI },                                          // 1 left corner in
    { n: [SQ, SQ], Q: [0, b], sign: 1, fin: Math.PI },                                           // 2 right corner in
    { n: [-0.92388, 0.38268], Q: [0, b], sign: 1, fin: Math.PI },                                // 3 the new edge in again, left
    { n: [0.92388, 0.38268], Q: [0, b], sign: 1, fin: Math.PI },                                 // 4 and right
    { n: [0, 1], Q: [0, b - hn], sign: 1, fin: Math.PI },                                        // 5 nose
    { n: [1, 0], Q: [0, 0], sign: -1, fin: -Math.PI },                                           // 6 in half along the middle crease
    { n: [-0.98079, 0.19509], Q: [0, b], sign: 1, fin: Math.PI, test: (p) => p[2] > -GAP / 2 },  // 7 wing down, front layers
    { n: [-0.98079, 0.19509], Q: [0, b], sign: -1, fin: -Math.PI, test: (p) => p[2] < -GAP / 2 },// 8 wing down, back layers
  ];
  let faces = [{ p: [[-a, -b], [a, -b], [a, b]], ks: [] }, { p: [[-a, -b], [a, b], [-a, b]], ks: [] }];
  const folds = [], creases = [], rays = [], seen = new Set();
  const at = (f, i, k) => { let P = [f.p[i][0], f.p[i][1], 0]; for (const j of f.ks) { if (j >= k) break; P = rot(P, folds[j].Q, folds[j].d, folds[j].fin); } return P; };
  defs.forEach((def, k) => {
    const n = def.n, d = [n[1], -n[0], 0];
    const Q0 = [def.Q[0], def.Q[1], 0];
    const dist = (P) => (P[0] - Q0[0]) * n[0] + (P[1] - Q0[1]) * n[1];
    const next = [];
    for (const f of faces) {
      const P = [0, 1, 2].map((i) => at(f, i, k)); const s = P.map(dist);
      const clip = (keep) => {
        const out = [];
        for (let i = 0; i < 3; i++) {
          const j = (i + 1) % 3, si = s[i] * keep, sj = s[j] * keep;
          if (si >= -1e-6) out.push(f.p[i]);
          if ((si > 1e-6 && sj < -1e-6) || (si < -1e-6 && sj > 1e-6)) { const t = s[i] / (s[i] - s[j]); out.push([f.p[i][0] + t * (f.p[j][0] - f.p[i][0]), f.p[i][1] + t * (f.p[j][1] - f.p[i][1])]); }
        }
        return out;
      };
      if (!(Math.min(...s) < -1e-6 && Math.max(...s) > 1e-6)) { next.push(f); continue; }
      for (const keep of [1, -1]) {
        const poly = clip(keep);
        for (let i = 1; i + 1 < poly.length; i++) {
          const tri = [poly[0], poly[i], poly[i + 1]];
          const area = (tri[1][0] - tri[0][0]) * (tri[2][1] - tri[0][1]) - (tri[1][1] - tri[0][1]) * (tri[2][0] - tri[0][0]);
          if (Math.abs(area) > 0.02) next.push({ p: tri, ks: f.ks.slice() });
        }
      }
    }
    // who turns, and where the axis has to sit so that the turned layers land just above (or below) what stays
    let sMax = 0, sMin = 0, mMax = -1e9, mMin = 1e9; const onLine = [];
    for (const f of next) {
      const C = [0, 1, 2].map((i) => at(f, i, k)); const cen = [(C[0][0] + C[1][0] + C[2][0]) / 3, (C[0][1] + C[1][1] + C[2][1]) / 3, (C[0][2] + C[1][2] + C[2][2]) / 3];
      f.turns = dist(cen) > 1e-4 && (!def.test || def.test(cen));
      for (const P of C) { if (f.turns) { mMax = Math.max(mMax, P[2]); mMin = Math.min(mMin, P[2]); } else { sMax = Math.max(sMax, P[2]); sMin = Math.min(sMin, P[2]); } if (Math.abs(dist(P)) < 1e-3) onLine.push(P[2]); }
      // the crease itself, as a line on the flat sheet
      for (let i = 0; i < 3; i++) {
        const j = (i + 1) % 3; if (Math.abs(dist(C[i])) > 1e-3 || Math.abs(dist(C[j])) > 1e-3) continue;
        const p = f.p[i], q = f.p[j];
        if ((Math.abs(Math.abs(p[0]) - a) < 1e-3 && Math.abs(Math.abs(q[0]) - a) < 1e-3 && p[0] * q[0] > 0) || (Math.abs(Math.abs(p[1]) - b) < 1e-3 && Math.abs(Math.abs(q[1]) - b) < 1e-3 && p[1] * q[1] > 0)) continue;   // an edge of the sheet that happens to lie on the line
        const key = [p, q].map((v) => `${v[0].toFixed(1)},${v[1].toFixed(1)}`).sort().join('|');
        if (seen.has(key)) continue; seen.add(key); creases.push([p, q]);
        if (k !== NOSE) { const rp = Math.hypot(p[0], p[1] - b), rq = Math.hypot(q[0], q[1] - b), far = rp > rq ? p : q; if (Math.min(rp, rq) < 1.5 && Math.max(rp, rq) > 1) rays.push(Math.atan2(far[0], b - far[1])); }   // only a crease that starts at the tip is a hinge of the fan
      }
    }
    if (mMax < mMin) { mMax = mMin = 0; }
    const zh = def.sign > 0 ? (sMax + GAP + mMax) / 2 : (sMin - GAP + mMin) / 2;
    folds.push({ Q: [Q0[0], Q0[1], zh], d, fin: def.fin, sign: def.sign, zj: onLine.length ? onLine.reduce((x, y) => x + y, 0) / onLine.length : 0 });
    for (const f of next) if (f.turns) f.ks.push(k);
    faces = next;
  });
  // the fan of the rest sheet: rays from the tip, sorted; sector j is carried by the hinges 1..j (first hinge outermost)
  const ang = [...new Set(rays.map((r) => Math.round(r * 2000) / 2000))].sort((x, y) => x - y);
  const sectors = [[1, 0, 0, 0, 1, 0, 0, 0, 1]];
  ang.forEach((phi, i) => { const tilt = rad(REST_TILT[i % REST_TILT.length]); sectors.push(mul3(sectors[i], mat([Math.sin(phi), -Math.cos(phi), 0], tilt))); });
  const sectorOf = faces.map((f) => { const cx = (f.p[0][0] + f.p[1][0] + f.p[2][0]) / 3, cy = (f.p[0][1] + f.p[1][1] + f.p[2][1]) / 3; const phi = Math.atan2(cx, b - cy); let s = 0; while (s < ang.length && ang[s] < phi) s++; return s; });
  // lift the whole rest sheet so that no facet lies behind the wall
  let low = 0; faces.forEach((f, fi) => { const R = sectors[sectorOf[fi]]; for (const p of f.p) low = Math.min(low, R[6] * p[0] + R[7] * (p[1] - b)); });

  const stat = new Float32Array(faces.length * 3 * 8);
  const on = (f, i, j) => (Math.abs(Math.abs(f.p[i][0]) - a) < 1e-3 && Math.abs(Math.abs(f.p[j][0]) - a) < 1e-3 && Math.sign(f.p[i][0]) === Math.sign(f.p[j][0])) || (Math.abs(Math.abs(f.p[i][1]) - b) < 1e-3 && Math.abs(Math.abs(f.p[j][1]) - b) < 1e-3 && Math.sign(f.p[i][1]) === Math.sign(f.p[j][1]));
  faces.forEach((f, fi) => {
    const edge = [on(f, 1, 2) ? 1 : 0, on(f, 2, 0) ? 1 : 0, on(f, 0, 1) ? 1 : 0];   // edge i is the one opposite vertex i
    for (let i = 0; i < 3; i++) {
      const o = (fi * 3 + i) * 8;
      stat[o] = (f.p[i][0] + a) / W; stat[o + 1] = (b - f.p[i][1]) / H;
      stat[o + 2] = i === 0 ? 1 : 0; stat[o + 3] = i === 1 ? 1 : 0; stat[o + 4] = i === 2 ? 1 : 0;
      stat[o + 5] = edge[0]; stat[o + 6] = edge[1]; stat[o + 7] = edge[2];
    }
  });
  return { W, H, a, b, faces, folds, stat, creases, sectors, sectorOf, restLift: -low + 3, rays: ang };
}

/** Place every vertex: the chain of its folds (blended into the rest sheet by rw), then the placement of the whole paper G = { R (3x3), c (centre of turning), t, rw }. */
function poseMesh(mesh, ang, G, pos, nrm) {
  const { faces, folds, b } = mesh, R = G.R, rw = G.rw || 0;
  const w = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (let fi = 0; fi < faces.length; fi++) {
    const f = faces[fi], Rs = rw > 0 ? mesh.sectors[mesh.sectorOf[fi]] : null;
    for (let i = 0; i < 3; i++) {
      let P = [f.p[i][0], f.p[i][1], 0];
      for (const j of f.ks) { if (ang[j] !== 0) P = rot(P, axisOf(folds[j], ang[j]), folds[j].d, ang[j]); }
      if (Rs) {
        const x = f.p[i][0], y = f.p[i][1] - b;
        P = [P[0] + (Rs[0] * x + Rs[1] * y - x) * rw, P[1] + (Rs[3] * x + Rs[4] * y - y) * rw, P[2] + (Rs[6] * x + Rs[7] * y + mesh.restLift) * rw];
      }
      const x = P[0] - G.c[0], y = P[1] - G.c[1], z = P[2] - G.c[2];
      w[i] = [R[0] * x + R[1] * y + R[2] * z + G.t[0], R[3] * x + R[4] * y + R[5] * z + G.t[1], R[6] * x + R[7] * y + R[8] * z + G.t[2]];
    }
    const ux = w[1][0] - w[0][0], uy = w[1][1] - w[0][1], uz = w[1][2] - w[0][2], vx = w[2][0] - w[0][0], vy = w[2][1] - w[0][1], vz = w[2][2] - w[0][2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    for (let i = 0; i < 3; i++) { const o = (fi * 3 + i) * 3; pos[o] = w[i][0]; pos[o + 1] = w[i][1]; pos[o + 2] = w[i][2]; nrm[o] = nx; nrm[o + 1] = ny; nrm[o + 2] = nz; }
  }
}

function turn(yaw, pitch, roll) {   // Rz(yaw) Rx(pitch) Ry(roll)
  const cz = Math.cos(yaw), sz = Math.sin(yaw), cx = Math.cos(pitch), sx = Math.sin(pitch), cy = Math.cos(roll), sy = Math.sin(roll);
  const Ry = [cy, 0, sy, 0, 1, 0, -sy, 0, cy], Rx = [1, 0, 0, 0, cx, -sx, 0, sx, cx], Rz = [cz, -sz, 0, sz, cz, 0, 0, 0, 1];
  return mul3(Rz, mul3(Rx, Ry));
}

// ------------------------------------------------------------------------------------------------ the time lines (ms at speed 100)
// Sending: press flat, fold (2.05 s), rock once, slide over the wall, lift, then one curve over the whole page (1.7 s).
const T = { relax: [0, 220], c1: [210, 380], c2: [410, 550], corners: [600, 780], again: [820, 990], nose: [1030, 1170], half: [1210, 1410], wing1: [1450, 1610], flip: [1640, 1860], wing2: [1890, 2050], rock: [2050, 2450], slide: [2450, 2750], lift: [2750, 3200], fly: [3200, 4900] };
const END_FOLDS = 2050, END_ALL = 4900, THANKS_AT = 4350;
// Coming back: the plane arrives, lands, slides, rocks once and opens into the sheet.
const BK = { fly: [0, 1000], slide: [1000, 1180], rock: [1180, 1320], unfold: [1320, 1960] };
const END_BACK = 1960;

function foldAngles(tf, lean) {
  const ang = new Float64Array(FOLDS);
  ang[0] = rad(172) * io(seg(tf, ...T.c1)) * (1 - io(seg(tf, ...T.c2)));
  ang[1] = ang[2] = Math.PI * io(seg(tf, ...T.corners));
  ang[3] = ang[4] = Math.PI * io(seg(tf, ...T.again));
  ang[5] = Math.PI * io(seg(tf, ...T.nose));
  ang[6] = -Math.PI * io(seg(tf, ...T.half));
  const w = (Math.PI - (Math.PI - SPREAD) * lean) / Math.PI;
  ang[7] = Math.PI * io(seg(tf, ...T.wing1)) * w;
  ang[8] = -Math.PI * io(seg(tf, ...T.wing2)) * w;
  return ang;
}
/** The paper itself at fold time tf with the wings spread by `lean` (0..1): folds, turning centre, attitude, rest blend, camera, shadow sweep. Position is added by the caller. */
function paperAt(tf, lean, S) {
  const ang = foldAngles(tf, lean);
  const cx = (-S.a + Math.max(0, S.a * Math.cos(Math.abs(ang[6])))) / 2;
  const flip = Math.PI * io(seg(tf, ...T.flip));
  const relax = smooth(seg(tf, ...T.relax));
  return {
    ang, c: [cx, 0, 0], yaw: S.yaw, pitch: rad(10) * lean, roll: flip - rad(72) * lean, rw: 1 - relax,
    cam: CAM_REST + (DEPTH - CAM_REST) * relax, sweep: 10 + (S.L0 - 10) * (1 - io(seg(tf, 80, 900))), win: false, x: S.x, y: S.y, z: 0,
  };
}
const forward = (yaw) => [-Math.sin(yaw), Math.cos(yaw)];
const bezier = (p0, p1, p2, p3, q) => { const m = 1 - q; return [m * m * m * p0[0] + 3 * m * m * q * p1[0] + 3 * m * q * q * p2[0] + q * q * q * p3[0], m * m * m * p0[1] + 3 * m * m * q * p1[1] + 3 * m * q * q * p2[1] + q * q * q * p3[1]]; };
const headingOf = (B, u) => { const p1 = B(Math.max(0, u - 0.01)), p2 = B(Math.min(1, u + 0.01)); return Math.atan2(-(p2[0] - p1[0]), p2[1] - p1[1]); };

/** Heading and turning rate of a path at u, and the bank that goes with the turn (right turn: positive). */
function along(B, u) {
  const h = (q) => headingOf(B, q), a = h(Math.max(0, u - 0.03)), b = h(Math.min(1, u + 0.03));
  return { head: h(u), turn: wrapPi(b - a) / (Math.min(1, u + 0.03) - Math.max(0, u - 0.03)) };
}
/** The whole state of the paper while it is sent. env = the box in the window (only needed from the lift on). */
function poseSend(t, S, env) {
  const tf = Math.min(t, END_FOLDS), lv = io(seg(t, ...T.lift));
  const p = paperAt(tf, lv, S);
  p.sweep *= 1 - io(seg(t, 2250, 2750));
  const slideD = S.H * 0.07, liftD = S.H * 0.03;
  const rr = seg(t, ...T.rock); p.roll += rad(7) * Math.sin(rr * 2 * Math.PI) * (1 - 0.4 * rr);
  const adv = slideD * io(seg(t, ...T.slide)) + liftD * lv, f = forward(S.yaw);
  p.x = S.x + f[0] * adv; p.y = S.y + f[1] * adv; p.z = 110 * lv;
  const g = seg(t, ...T.fly);
  if (g > 0 && env) {
    const A = slideD + liftD, P0 = [S.x + f[0] * A + env.ox, S.y + f[1] * A + env.oy];
    // one wide curve: away to the left over the page, round below, and up through the upper right corner
    const E = [env.ww / 2 + S.H * 0.95, env.wh / 2 + S.H * 0.95];
    const P1 = [P0[0] - env.ww * 0.34, P0[1] + env.wh * 0.06], P2 = [-env.ww * 0.2, -env.wh * 0.42];
    const B = (q) => bezier(P0, P1, P2, E, q), u = Math.pow(g, 1.55);
    const pos = B(u), a = along(B, u), mix = io(seg(g, 0, 0.22)), env2 = Math.sin(Math.PI * seg(g, 0.03, 0.9));
    p.win = true; p.x = pos[0]; p.y = pos[1];
    p.yaw = S.yaw + wrapPi(a.head - S.yaw) * mix;
    p.pitch = rad(10) + rad(8) * g;
    p.roll += -rad(68) * clamp(a.turn / 4, -1, 1) * Math.pow(env2, 0.8);
    p.z = 110 + 790 * smooth(seg(g, 0.04, 0.8));
  }
  return p;
}
/** The plane comes back: it arrives over the page, lands behind the place of the sheet, slides on, rocks once and opens. */
function poseBack(t, S, env) {
  const slideD = S.H * 0.07, f = forward(S.yaw);
  const fl = seg(t, ...BK.fly), unf = seg(t, ...BK.unfold);
  const tf = t < BK.unfold[0] ? END_FOLDS : END_FOLDS * (1 - unf);
  const lean = 1 - io(seg(fl, 0.5, 1));
  const p = paperAt(tf, lean, S);
  const rr = seg(t, ...BK.rock); p.roll += rad(7) * Math.sin(rr * 2 * Math.PI) * (1 - 0.4 * rr);
  const sl = io(seg(t, ...BK.slide)), adv = -slideD * (1 - sl);
  p.x = S.x + f[0] * adv; p.y = S.y + f[1] * adv; p.z = 0;
  p.sweep *= io(seg(t, BK.slide[0], BK.slide[1]));
  if (fl < 1 && env) {
    const Ein = [env.ww / 2 + S.H * 0.95, env.wh / 2 + S.H * 0.95], Pl = [S.x - f[0] * slideD + env.ox, S.y - f[1] * slideD + env.oy];
    const P1 = [Ein[0] - env.ww * 0.04, Ein[1] - env.wh * 0.78], P2 = [Pl[0] + env.ww * 0.2, Pl[1] - env.wh * 0.34];
    const B = (q) => bezier(Ein, P1, P2, Pl, q), u = 1 - Math.pow(1 - fl, 1.35);
    const pos = B(u), a = along(B, u), mix = io(seg(fl, 0.72, 1));
    p.win = true; p.x = pos[0]; p.y = pos[1];
    p.yaw = a.head + wrapPi(S.yaw - a.head) * mix;
    p.pitch = rad(10) * lean + rad(8) * (1 - fl);
    p.roll += -rad(68) * clamp(a.turn / 4, -1, 1) * Math.pow(Math.sin(Math.PI * seg(fl, 0.02, 0.9)), 0.8) * (1 - io(seg(fl, 0.8, 1)));
    p.z = 900 * Math.pow(1 - fl, 1.5);
    p.sweep = 0;
  }
  return p;
}

// ------------------------------------------------------------------------------------------------ colour and words
let swatch = null;
/** Any CSS colour as [r, g, b]: a one pixel canvas does the conversion, also for oklch() and color-mix(). */
function rgbOf(str, fb) {
  try {
    swatch ??= document.createElement('canvas').getContext('2d', { willReadFrequently: true }); swatch.clearRect(0, 0, 1, 1);
    swatch.fillStyle = '#000'; swatch.fillStyle = str; swatch.fillRect(0, 0, 1, 1);
    const d = swatch.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2]];
  } catch { return fb; }
}
const css = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
function oklabL([r, g, b]) {
  const R = lin(r), G = lin(g), B = lin(b);
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B), m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B), s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  return 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
}
const lum = (c) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);

/** What is wrong with an address, in plain words. Empty string: nothing. */
function mistake(v) {
  if (!v) return 'Write your e-mail address.';
  if (/\s/.test(v)) return 'No spaces in an address.';
  if (!v.includes('@')) return 'An address needs an @.';
  if (v.indexOf('@') !== v.lastIndexOf('@')) return 'Only one @, please.';
  const [name, host] = v.split('@');
  if (!name) return 'Write a name before the @.';
  if (!host || !/^[^\s.]+(\.[^\s.]+)+$/.test(host)) return 'Add a dot and an ending.';
  return '';
}

// ------------------------------------------------------------------------------------------------ the shaders
const VS_MESH = `#version 300 es
precision highp float;
in vec3 aPos; in vec3 aNrm; in vec2 aUV; in vec3 aBary; in vec3 aEdge;
uniform vec3 uCam; uniform vec3 uEye; uniform float uBias; uniform vec2 uShift;
out vec3 vW; out vec3 vN; out vec2 vUV; out vec3 vB; flat out vec3 vE;
void main(){
  vec3 p = aPos;
  if (uBias > 0.) {
    vec3 n = normalize(aNrm); vec3 nv = dot(n, uEye - p) > 0. ? n : -n; p -= nv * uBias;
    // the copy slides sideways along its own plane, so that it only shows where it overhangs a lower layer
    if (abs(nv.z) > .2) { p.xy += uShift; p.z -= (nv.x * uShift.x + nv.y * uShift.y) / nv.z; }
  }
  float e = uCam.z - p.z; float nr = uCam.z - 1500., fr = uCam.z + 1500.;
  gl_Position = vec4(p.x * uCam.z / uCam.x, p.y * uCam.z / uCam.y, (fr + nr) / (fr - nr) * e - 2. * fr * nr / (fr - nr), e);
  vW = aPos; vN = aNrm; vUV = aUV; vB = aBary; vE = aEdge;
}`;
const FS_PAPER = `#version 300 es
precision highp float;
in vec3 vW; in vec3 vN; in vec2 vUV; in vec3 vB; flat in vec3 vE;
uniform sampler2D tFront; uniform sampler2D tBack; uniform vec3 uEye; uniform vec3 uSky;
out vec4 o;
const vec3 L = vec3(-.5, .5, .70710678);
void main(){
  vec3 n = normalize(vN);
  bool front = dot(n, uEye - vW) > 0.;
  vec3 nv = front ? n : -n;
  float d = max(dot(nv, L), 0.);
  vec3 base = (front ? texture(tFront, vUV) : texture(tBack, vUV)).rgb;
  vec3 c;
  if (front) {
    // white: from #FFFFFF in the sun to #D3D6DC for a facet that lies a few degrees away from it, and down to #C9D0E0, cool, for a facet turned away
    vec3 lo = mix(vec3(.788, .816, .878), vec3(.827, .839, .863), smoothstep(0., .62, d));
    float a = clamp((d - .635) / .10, 0., 1.);
    c = base * mix(lo, vec3(1.), a) + base * uSky * .03 * (1. - a);
  } else {
    // the colour of the back: 1.08 of it in the sun, .55 of it in the shade, and a little of the blue ground thrown back into the shade
    float s = smoothstep(.05, .95, d);
    c = base * mix(.55, 1.08, s) + base * uSky * .5 * (1. - s);
  }
  float e = 1e3;
  for (int i = 0; i < 3; i++) if (vE[i] > .5) e = min(e, vB[i] / max(fwidth(vB[i]), 1e-6));
  float rim = 1. - smoothstep(.35, 1.35, e);
  c = mix(c, vec3(1.), rim * .32);
  o = vec4(clamp(c, 0., 1.), 1.);
}`;
const FS_CONTACT = `#version 300 es
precision highp float;
in vec3 vW; in vec3 vN; in vec2 vUV; in vec3 vB; flat in vec3 vE;
out vec4 o;
void main(){ o = vec4(.02, .03, .1, .26); }`;
const VS_MASK = `#version 300 es
precision highp float;
in vec3 aP; uniform vec2 uHalf; out float vG;
void main(){ vG = aP.z; gl_Position = vec4(aP.x / uHalf.x, aP.y / uHalf.y, 0., 1.); }`;
const FS_MASK = `#version 300 es
precision highp float;
in float vG; out vec4 o;
void main(){ o = vec4(1., vG, 0., 1.); }`;
const VS_SKY = `#version 300 es
void main(){ vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); gl_Position = vec4(p * 2. - 1., 0., 1.); }`;
// the shadow is laid over whatever is behind the canvas (the sky of the part, then the page), so it is an alpha, not a colour
const FS_SKY = `#version 300 es
precision highp float;
uniform sampler2D tM; uniform vec2 uRes; uniform float uDpr; uniform vec3 uShade; uniform float uDmax; uniform float uStrength;
out vec4 o;
vec2 vogel(int i, int n){ float r = sqrt((float(i) + .5) / float(n)); float th = float(i) * 2.39996323; return r * vec2(cos(th), sin(th)); }
void main(){
  vec2 uv = gl_FragCoord.xy / uRes, px = 1. / uRes;
  float rs = 15. * uDpr, sum = 0., cnt = 0.;
  for (int i = 0; i < 16; i++) { vec4 m = texture(tM, uv + vogel(i, 16) * rs * px); if (m.r > .5) { sum += (1. - m.g) * uDmax; cnt += 1.; } }
  float sh = 0., sb = 0.;
  if (cnt > 0.) {
    sb = sum / cnt;
    float r = (.55 + .05 * sb) * uDpr;
    for (int j = 0; j < 32; j++) sh += texture(tM, uv + vogel(j, 32) * r * px).r;
    sh /= 32.;
  }
  float k = sh * uStrength * (1. - .38 * clamp(sb / uDmax * 2.2, 0., 1.));
  o = vec4(uShade * k, k);
}`;

// ------------------------------------------------------------------------------------------------ the part
export function mount(root, options = {}) {
  let o = { tilt: -4, speed: 100, ...options };
  const $ = (s) => root.querySelector(s);
  const P = 'mt-paper-plane__';
  const sheet = $('.' + P + 'sheet'), titleEl = $('.' + P + 'title'), ledeEl = $('.' + P + 'lede'), labelEl = $('.' + P + 'label'), field = $('.' + P + 'field');
  const errEl = $('.' + P + 'err'), send = $('.' + P + 'send'), sendText = $('.' + P + 'sendtext');
  const thanks = $('.' + P + 'thanks'), thanksTitle = $('.' + P + 'thankstitle'), honest = $('.' + P + 'honest'), again = $('.' + P + 'again'), live = $('.' + P + 'live');
  const sky = $('.' + P + 'sky');
  const mq = matchMedia('(prefers-reduced-motion: reduce)');
  const off = new AbortController();
  const timers = new Set();
  const later = (fn, ms) => { const id = setTimeout(() => { timers.delete(id); fn(); }, ms); timers.add(id); return id; };

  const words = { title: titleEl.textContent.trim(), text: ledeEl.textContent.trim(), action: sendText.textContent.trim(), thanks: thanksTitle.textContent.trim() };
  const wordEls = { title: titleEl, text: ledeEl, action: sendText, thanks: thanksTitle };
  const lastSet = {};
  const meas = document.createElement('canvas').getContext('2d');

  let gl = null, ok = false, seen = true, state = 'rest', anim = null, raf = 0, dead = false, mode = 'box', view = { w: 0, h: 0, dpr: 1 };
  let bw = 0, bh = 0, dpr = 1, S = null, L = null, mesh = null, meshKey = '', colors = null, fontsOk = true, paintQueued = 0;

  // ---------------------------------------------------------------------------------------------- WebGL
  const programs = {}, bufs = {}, tex = {}, locs = new Map();
  let rt = null, rtFbo = null, rtSize = '';
  const dyn = { pos: null, nrm: null, hull: null, box: [0, 0, 0, 0] };
  function compile(vs, fs) {
    const p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); gl.attachShader(p, s); }
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('link');
    return p;
  }
  const U = (p, n) => { const k = locs.get(p) ?? locs.set(p, {}).get(p); return (k[n] ??= gl.getUniformLocation(p, n)); };
  function initGL() {
    gl = sky.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: true, depth: true, stencil: true, powerPreference: 'high-performance' });
    if (!gl) return false;
    try {
      programs.paper = compile(VS_MESH, FS_PAPER); programs.contact = compile(VS_MESH, FS_CONTACT); programs.mask = compile(VS_MASK, FS_MASK); programs.sky = compile(VS_SKY, FS_SKY);
    } catch { return false; }
    bufs.dyn = gl.createBuffer(); bufs.stat = gl.createBuffer(); bufs.hull = gl.createBuffer();
    gl.getExtension('EXT_texture_filter_anisotropic');
    for (const n of ['front', 'back']) tex[n] = gl.createTexture();
    rt = gl.createTexture(); rtFbo = gl.createFramebuffer();
    return true;
  }
  const attr = (p, name, size, stride, offset) => { const l = gl.getAttribLocation(p, name); if (l < 0) return; gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, size, gl.FLOAT, false, stride, offset); };
  function upload(t, canvas) {
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const an = gl.getExtension('EXT_texture_filter_anisotropic'); if (an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, 4);
  }
  function sizeTargets() {
    const key = `${sky.width}x${sky.height}`; if (key === rtSize) return; rtSize = key;
    gl.bindTexture(gl.TEXTURE_2D, rt);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, sky.width, sky.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, rtFbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, rt, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  /** Where the canvas lives: in the part, or - while the plane flies - over the whole window, so that nothing clips it and its shadow falls on the page. */
  function setMode(next) {
    if (next === mode) return;
    mode = next;
    if (next === 'win') {
      const iw = window.innerWidth, ih = window.innerHeight;
      sky.style.cssText = `position:fixed;left:0;top:0;right:auto;bottom:auto;width:${iw}px;height:${ih}px;z-index:2147483000;pointer-events:none;margin:0;`;
      document.body.appendChild(sky); view = { w: iw, h: ih, dpr: Math.min(dpr, 1.5) };
    } else {
      sky.removeAttribute('style'); root.insertBefore(sky, root.firstChild); view = { w: bw, h: bh, dpr };
    }
    sky.width = Math.round(view.w * view.dpr); sky.height = Math.round(view.h * view.dpr);
  }
  function measureEnv() {
    const r = root.getBoundingClientRect(), ww = window.innerWidth, wh = window.innerHeight;
    return { ww, wh, ox: r.left + r.width / 2 - ww / 2, oy: -(r.top + r.height / 2 - wh / 2) };
  }

  /** The shadow: every triangle, thrown on the wall along the lamp, and swept from its foot out to `sweep` px. The hull of a triangle and its far copy is exact. */
  function hulls(pos, n, sweep) {
    const out = dyn.hull; let m = 0, x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    const g = (d) => 1 - Math.min(1, d / DMAX);
    for (let f = 0; f < n; f++) {
      const pts = [];
      for (let i = 0; i < 3; i++) {
        const o3 = (f * 3 + i) * 3, x = pos[o3], y = pos[o3 + 1], z = Math.max(0, pos[o3 + 2]);
        const wx = x + KZ * z, wy = y - KZ * z, d = 0.9 * z;
        pts.push([wx, wy, g(d)]);
        if (sweep > 0.5) pts.push([wx + sweep * SQ, wy - sweep * SQ, g(d + sweep)]);
      }
      let poly = pts;
      if (pts.length > 3) {
        pts.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
        const cross = (o, p, q) => (p[0] - o[0]) * (q[1] - o[1]) - (p[1] - o[1]) * (q[0] - o[0]);
        const lo = []; for (const p of pts) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
        const up = []; for (let i = pts.length - 1; i >= 0; i--) { const p = pts[i]; while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
        lo.pop(); up.pop(); poly = lo.concat(up);
      }
      for (const q of poly) { if (q[0] < x0) x0 = q[0]; if (q[0] > x1) x1 = q[0]; if (q[1] < y0) y0 = q[1]; if (q[1] > y1) y1 = q[1]; }
      for (let i = 1; i + 1 < poly.length; i++) for (const q of [poly[0], poly[i], poly[i + 1]]) { out[m++] = q[0]; out[m++] = q[1]; out[m++] = q[2]; }
    }
    dyn.box = [x0, y0, x1, y1];
    return m / 3;
  }

  /** One picture. pose = null draws nothing (nothing is lying there). */
  function draw(pose) {
    if (!ok || !S) return;
    setMode(pose?.win ? 'win' : 'box');
    const W = sky.width, Hh = sky.height, hw = view.w / 2, hh = view.h / 2, kx = W / view.w;
    sizeTargets();
    let nFaces = 0, nHull = 0;
    if (pose) {
      const R = turn(pose.yaw, pose.pitch, pose.roll);
      nFaces = mesh.faces.length;
      poseMesh(mesh, pose.ang, { R, c: pose.c, t: [pose.x, pose.y, pose.z], rw: pose.rw }, dyn.pos, dyn.nrm);
      nHull = hulls(dyn.pos, nFaces, pose.sweep);
    }
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.STENCIL_TEST); gl.disable(gl.SCISSOR_TEST);
    // 1. the mask of the shadow
    gl.bindFramebuffer(gl.FRAMEBUFFER, rtFbo); gl.viewport(0, 0, W, Hh); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    if (nHull) {
      gl.enable(gl.BLEND); gl.blendEquation(gl.MAX); gl.blendFunc(gl.ONE, gl.ONE);
      gl.useProgram(programs.mask); gl.uniform2f(U(programs.mask, 'uHalf'), hw, hh);
      gl.bindBuffer(gl.ARRAY_BUFFER, bufs.hull); gl.bufferData(gl.ARRAY_BUFFER, dyn.hull.subarray(0, nHull * 3), gl.DYNAMIC_DRAW);
      const vao = (bufs.vaoHull ??= gl.createVertexArray()); gl.bindVertexArray(vao); attr(programs.mask, 'aP', 3, 12, 0);
      gl.drawArrays(gl.TRIANGLES, 0, nHull);
      gl.disable(gl.BLEND); gl.blendEquation(gl.FUNC_ADD);
    }
    // 2. the shadow on the wall (an alpha over what lies behind the canvas), only where there is some
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, Hh); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT);
    if (nHull) {
      const [bx0, by0, bx1, by1] = dyn.box, mg = 60 * kx;
      const sx0 = clamp(Math.floor((bx0 + hw) * kx - mg), 0, W), sy0 = clamp(Math.floor((by0 + hh) * kx - mg), 0, Hh), sx1 = clamp(Math.ceil((bx1 + hw) * kx + mg), 0, W), sy1 = clamp(Math.ceil((by1 + hh) * kx + mg), 0, Hh);
      if (sx1 > sx0 && sy1 > sy0) {
        gl.enable(gl.SCISSOR_TEST); gl.scissor(sx0, sy0, sx1 - sx0, sy1 - sy0);
        gl.useProgram(programs.sky); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, rt);
        gl.uniform1i(U(programs.sky, 'tM'), 0); gl.uniform2f(U(programs.sky, 'uRes'), W, Hh); gl.uniform1f(U(programs.sky, 'uDpr'), kx);
        gl.uniform3fv(U(programs.sky, 'uShade'), colors.shadeN); gl.uniform1f(U(programs.sky, 'uDmax'), DMAX); gl.uniform1f(U(programs.sky, 'uStrength'), colors.strength);
        gl.bindVertexArray(bufs.vaoEmpty ??= gl.createVertexArray()); gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.disable(gl.SCISSOR_TEST);
      }
    }
    if (!pose) return;
    // 3. the paper, then the dark hairlines where one layer lies on another
    gl.bindBuffer(gl.ARRAY_BUFFER, bufs.dyn); gl.bufferData(gl.ARRAY_BUFFER, interleave(nFaces), gl.DYNAMIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, bufs.stat); if (bufs.statFor !== mesh) { gl.bufferData(gl.ARRAY_BUFFER, mesh.stat, gl.STATIC_DRAW); bufs.statFor = mesh; }
    const vao = (bufs.vaoMesh ??= gl.createVertexArray()); gl.bindVertexArray(vao);
    const bindAttrs = (p) => {
      gl.bindBuffer(gl.ARRAY_BUFFER, bufs.dyn); attr(p, 'aPos', 3, 24, 0); attr(p, 'aNrm', 3, 24, 12);
      gl.bindBuffer(gl.ARRAY_BUFFER, bufs.stat); attr(p, 'aUV', 2, 32, 0); attr(p, 'aBary', 3, 32, 8); attr(p, 'aEdge', 3, 32, 20);
    };
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LESS); gl.depthMask(true);
    gl.enable(gl.STENCIL_TEST); gl.stencilFunc(gl.ALWAYS, 1, 255); gl.stencilOp(gl.KEEP, gl.KEEP, gl.REPLACE);
    const pp = programs.paper; gl.useProgram(pp); bindAttrs(pp);
    gl.uniform3f(U(pp, 'uCam'), hw, hh, pose.cam); gl.uniform3f(U(pp, 'uEye'), 0, 0, pose.cam); gl.uniform1f(U(pp, 'uBias'), 0); gl.uniform2f(U(pp, 'uShift'), 0, 0);
    gl.uniform3fv(U(pp, 'uSky'), colors.skyN);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex.front); gl.uniform1i(U(pp, 'tFront'), 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, tex.back); gl.uniform1i(U(pp, 'tBack'), 1);
    gl.drawArrays(gl.TRIANGLES, 0, nFaces * 3);
    if (pose.rw > 0.02) return;   // nothing lies on anything yet: the sheet is a single layer
    const pc = programs.contact; gl.useProgram(pc); bindAttrs(pc);
    gl.uniform3f(U(pc, 'uCam'), hw, hh, pose.cam); gl.uniform3f(U(pc, 'uEye'), 0, 0, pose.cam); gl.uniform1f(U(pc, 'uBias'), GAP * 0.5); gl.uniform2f(U(pc, 'uShift'), 1.3, -1.3);
    gl.stencilFunc(gl.EQUAL, 1, 255); gl.stencilOp(gl.KEEP, gl.KEEP, gl.KEEP); gl.depthMask(false);
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.drawArrays(gl.TRIANGLES, 0, nFaces * 3);
    gl.disable(gl.BLEND); gl.depthMask(true); gl.disable(gl.STENCIL_TEST); gl.disable(gl.DEPTH_TEST);
  }
  function interleave(n) {
    const a = (dyn.inter ??= new Float32Array(dyn.pos.length * 2));
    for (let v = 0; v < n * 3; v++) { const q = v * 6, p = v * 3; a[q] = dyn.pos[p]; a[q + 1] = dyn.pos[p + 1]; a[q + 2] = dyn.pos[p + 2]; a[q + 3] = dyn.nrm[p]; a[q + 4] = dyn.nrm[p + 1]; a[q + 5] = dyn.nrm[p + 2]; }
    return a.subarray(0, n * 18);
  }

  // ---------------------------------------------------------------------------------------------- words, sizes and the layout of the sheet
  const fontOf = (wt, px, fam) => `${wt} ${px}px ${fam}`;
  function wrap(text, font, maxW, hard) {
    meas.font = font; const lines = []; let cur = '';
    for (const w of text.split(/\s+/).filter(Boolean)) {
      const t = cur ? `${cur} ${w}` : w;
      if (meas.measureText(t).width <= maxW) { cur = t; continue; }
      if (cur) { lines.push(cur); cur = ''; }
      if (meas.measureText(w).width <= maxW) { cur = w; continue; }
      if (!hard) return null;
      let piece = '';
      for (const ch of w) { if (piece && meas.measureText(piece + ch).width > maxW) { lines.push(piece); piece = ch; } else piece += ch; }
      cur = piece;
    }
    if (cur) lines.push(cur);
    return lines;
  }
  function ellipsis(line, font, maxW) { meas.font = font; let s = line; while (s.length > 1 && meas.measureText(`${s}…`).width > maxW) s = s.slice(0, -1); return `${s}…`; }
  const asc = (font) => { meas.font = font; const m = meas.measureText('Hxgé'); const A = m.fontBoundingBoxAscent ?? m.actualBoundingBoxAscent, D = m.fontBoundingBoxDescent ?? m.actualBoundingBoxDescent; return [Math.round(A), Math.round(D)]; };
  const baseOf = (top, lh, font, whole) => { const [A, D] = asc(font); const half = (lh - (A + D)) / 2; return top + (whole ? Math.floor(half) : half) + A; };

  function sizes() {
    const cs = getComputedStyle(root); bw = parseFloat(cs.width) || root.offsetWidth; bh = parseFloat(cs.height) || root.offsetHeight;
    if (!bw || !bh) return false;
    dpr = Math.min(2, window.devicePixelRatio || 1);
    let H = Math.round(bh * 0.84 / 2) * 2, Wd = Math.round(H / A5 / 2) * 2;
    if (Wd > bw * 0.84) { Wd = Math.round(bw * 0.84 / 2) * 2; H = Math.round(Wd * A5 / 2) * 2; }
    const wide = bw / bh > 1.5;
    const x = Math.round(wide ? bw * 0.04 : -bw * 0.035), y = Math.round(bh * 0.04), th = Math.abs(rad(o.tilt));
    const hx = (Wd * Math.cos(th) + H * Math.sin(th)) / 2, hy = (H * Math.cos(th) + Wd * Math.sin(th)) / 2;
    // the shadow runs to the lower right as far as the box leaves room (the sheet's own lift throws it another 25 px)
    const room = Math.min(bw / 2 - (x + hx), bh / 2 + y - hy) - 20;
    S = { W: Wd, H, a: Wd / 2, bw, bh, x, y, yaw: rad(-o.tilt), L0: clamp(room / SQ, 18, H * 0.27) };
    return true;
  }

  /** Where everything on the sheet stands, in px of the sheet. The DOM and the texture are both made from this one record. */
  function layout() {
    const { W, H } = S, u = clamp(W / 330, 1, 1.6);
    const m = clamp(Math.round(W * 0.1), 14, 56), x0 = m, cw = W - 2 * m;
    const fam = (el) => getComputedStyle(el).fontFamily, wt = (el) => getComputedStyle(el).fontWeight;
    const tf = fam(titleEl), tw = wt(titleEl), bf = fam(ledeEl);
    const smallPx = Math.max(14, Math.round(14 * u)), lab = { fs: smallPx, lh: Math.round(smallPx * 1.3) }, errp = { fs: smallPx, lh: Math.round(smallPx * 1.3) };
    const inFs = Math.max(18, Math.round(19 * u)), inH = Math.round(inFs * 1.75), bhn = clamp(Math.round(H * 0.088), 44, 72);
    const by = H - m - bhn, gh = lab.lh + 2 + inH + 4 + errp.lh * 2, gy = by - Math.round(14 * u) - gh;
    const y0 = Math.round(m * 0.95), zone = gy - Math.round(16 * u) - y0;
    const ledeFs = Math.max(15, Math.round(15 * u)), ledeLh = Math.round(ledeFs * 1.34), ledeFont = fontOf(500, ledeFs, bf);
    const tlh = 1.06;
    const fitTitle = (avail) => {
      const maxFs = Math.round(W * 0.15 / tlh);
      for (let fs = maxFs; fs >= 18; fs -= 1) {
        const font = fontOf(tw, fs, tf), lines = wrap(words.title, font, cw - 1);
        if (lines && lines.length * Math.round(fs * tlh) <= avail) return { fs, font, lines, ok: true };
      }
      const fs = 18, font = fontOf(tw, fs, tf), lh = Math.round(fs * tlh); let lines = wrap(words.title, font, cw - 1, true) || [words.title];
      const most = Math.max(1, Math.floor(avail / lh)); if (lines.length > most) { lines = lines.slice(0, most); lines[most - 1] = ellipsis(lines[most - 1], font, cw - 1); }
      return { fs, font, lines, ok: false };
    };
    let ledeLines = null, title = null;
    const alone = fitTitle(zone);
    for (const n of [3, 2, 1, 0]) {
      let ll = null, h = 0;
      if (n) { ll = wrap(words.text, ledeFont, cw - 1, true) || []; if (!ll.length) continue; if (ll.length > n) { if (n < 3) continue; ll = ll.slice(0, n); ll[n - 1] = ellipsis(ll[n - 1], ledeFont, cw - 1); } h = ll.length * ledeLh + Math.round(14 * u); }
      const t = fitTitle(zone - h);
      if (!n || (t.ok && t.fs >= Math.min(34, W * 0.16, alone.fs * 0.85))) { ledeLines = ll; title = t; break; }
    }
    if (!title) title = alone;
    const tlhPx = Math.round(title.fs * tlh), titleH = title.lines.length * tlhPx;
    const btnFs = Math.max(17, Math.round(19 * u)); let btnText = words.action, btnFont = fontOf(700, btnFs, bf); meas.font = btnFont;
    if (meas.measureText(btnText).width > cw - 16) btnText = ellipsis(btnText, btnFont, cw - 16);
    L = {
      W, H, x0, cw, m, u,
      title: { ...title, lh: tlhPx, top: y0, h: titleH },
      lede: ledeLines ? { lines: ledeLines, fs: ledeFs, lh: ledeLh, font: ledeFont, top: y0 + titleH + Math.round(14 * u) } : null,
      label: { ...lab, top: gy, font: fontOf(600, lab.fs, bf) },
      input: { top: gy + lab.lh + 2, h: inH, fs: inFs, font: fontOf(500, inFs, bf) },
      err: { ...errp, top: gy + lab.lh + 2 + inH + 4, font: fontOf(600, errp.fs, bf) },
      btn: { top: by, h: bhn, fs: btnFs, font: btnFont, text: btnText, r: 4 },
    };
  }

  function setLines(el, key, lines) {
    el.textContent = '';
    lines.forEach((ln, i) => { if (i) el.appendChild(document.createElement('br')); el.appendChild(document.createTextNode(ln)); });
    lastSet[key] = el.textContent;
  }
  function place(el, x, y, w, h, extra = '') { el.style.cssText = `left:${x}px;top:${y}px;width:${w}px;${h ? `height:${h}px;` : ''}${extra}`; }
  function applyDom() {
    const { W, H, x0, cw } = L;
    sheet.style.cssText = `left:${Math.round(bw / 2 + S.x - W / 2)}px;top:${Math.round(bh / 2 - S.y - H / 2)}px;width:${W}px;height:${H}px;transform:rotate(${o.tilt}deg);`;
    place(titleEl, x0, L.title.top, cw, L.title.lh * L.title.lines.length, `font-size:${L.title.fs}px;line-height:${L.title.lh}px;`);
    setLines(titleEl, 'title', L.title.lines);
    if (L.lede) { ledeEl.hidden = false; place(ledeEl, x0, L.lede.top, cw, L.lede.lh * L.lede.lines.length, `font-size:${L.lede.fs}px;line-height:${L.lede.lh}px;`); setLines(ledeEl, 'text', L.lede.lines); } else ledeEl.hidden = true;
    place(labelEl, x0, L.label.top, cw, L.label.lh, `font-size:${L.label.fs}px;line-height:${L.label.lh}px;`);
    place(field, x0, L.input.top, cw, L.input.h, `font-size:${L.input.fs}px;`);
    place(errEl, x0, L.err.top, cw, L.err.lh * 2, `font-size:${L.err.fs}px;line-height:${L.err.lh}px;`);
    place(send, x0, L.btn.top, cw, L.btn.h, `font-size:${L.btn.fs}px;`);
    sendText.textContent = L.btn.text; lastSet.action = sendText.textContent;
    if (L.btn.text !== words.action) send.setAttribute('aria-label', words.action); else send.removeAttribute('aria-label');
    // the thank-you stands where the sheet lay
    const tw = Math.min(bw * 0.92, Math.max(W * 1.5, 360));
    thanks.style.cssText = `left:${Math.round(bw / 2 + S.x - tw / 2)}px;top:${Math.round(bh / 2 - S.y)}px;width:${Math.round(tw)}px;`;
    thanksTitle.style.fontSize = `${clamp(Math.round(H * 0.146), 30, 100)}px`;
  }

  // ---------------------------------------------------------------------------------------------- colours and the two faces of the paper
  let tooth = null;
  function makeTooth() {
    const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); const img = g.createImageData(256, 256);
    let s = 7; const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    for (let i = 0; i < 256 * 256; i++) { const v = rnd(), k = i * 4, dark = v < 0.5; const a = Math.pow(rnd(), 2.2) * 15; img.data[k] = dark ? 40 : 255; img.data[k + 1] = dark ? 36 : 252; img.data[k + 2] = dark ? 30 : 244; img.data[k + 3] = a; }
    g.putImageData(img, 0, 0); return c;
  }
  function readColors() {
    const cs = getComputedStyle(root);
    const skyC = rgbOf(cs.backgroundColor, [23, 63, 181]);
    if (!cs.getPropertyValue('--mt-on-accent').trim()) {
      const h = lum(rgbOf(cs.getPropertyValue('--hit').trim(), [229, 49, 29])), vsWhite = 1.05 / (h + 0.05), vsPen = (h + 0.05) / (lum([21, 23, 28]) + 0.05);
      root.style.setProperty('--on-hit-auto', vsWhite >= vsPen ? '#FFFFFF' : '#15171C');
    }
    const hit = rgbOf(cs.getPropertyValue('--hit').trim(), [229, 49, 29]);
    const onHit = rgbOf(cs.getPropertyValue('--on-hit').trim(), [255, 255, 255]);
    const paper = rgbOf(cs.getPropertyValue('--paper').trim() || '#FFFFFF', [255, 255, 255]);
    const pen = rgbOf(cs.getPropertyValue('--pen').trim() || '#15171C', [21, 23, 28]);
    const soft = rgbOf(cs.getPropertyValue('--pen-soft').trim() || '#4B4F59', [75, 79, 89]);
    const holder = rgbOf(cs.getPropertyValue('--holder').trim() || '#6B6F79', [107, 111, 121]);
    const error = rgbOf(cs.getPropertyValue('--error').trim() || '#B3140F', [179, 20, 15]);
    const dark = oklabL(skyC) < 0.565;
    const ink = dark ? [255, 255, 255] : [20, 22, 28];
    const tintK = dark ? [0.5, 0.54, 0.68] : [0.62, 0.64, 0.72];
    const shadowRgb = skyC.map((v, i) => v * tintK[i]);
    colors = { sky: skyC, skyN: skyC.map((v) => v / 255), shadeN: shadowRgb.map((v) => v / 255), strength: dark ? 1.0 : 0.82, hit, onHit, paper, pen, soft, holder, error, ink, shadowRgb };
    root.style.setProperty('--thanks-ink', css(ink));
  }

  /** The creases of the flat sheet, each one fine bright line and one fine dark line side by side (the lamp is at the upper left). */
  function paintCreases(g, back) {
    const a = L.W / 2, b = L.H / 2;
    g.lineWidth = 1.1; g.lineCap = 'butt';
    for (const [p, q] of mesh.creases) {
      const x1 = p[0] + a, y1 = b - p[1], x2 = q[0] + a, y2 = b - q[1], len = Math.hypot(x2 - x1, y2 - y1) || 1;
      let nx = -(y2 - y1) / len, ny = (x2 - x1) / len; if (nx + ny > 0) { nx = -nx; ny = -ny; }   // towards the lamp: left and up
      const s = 0.6;
      g.strokeStyle = back ? 'rgba(70,6,0,.42)' : 'rgba(26,36,80,.30)';
      g.beginPath(); g.moveTo(x1 - nx * s, y1 - ny * s); g.lineTo(x2 - nx * s, y2 - ny * s); g.stroke();
      g.strokeStyle = back ? 'rgba(255,214,200,.42)' : 'rgba(255,255,255,.95)';
      g.beginPath(); g.moveTo(x1 + nx * s, y1 + ny * s); g.lineTo(x2 + nx * s, y2 + ny * s); g.stroke();
    }
  }
  function paintFace(cv, back) {
    const g = cv.getContext('2d'); const k = Math.min(dpr, 2);
    cv.width = Math.round(L.W * k); cv.height = Math.round(L.H * k);
    g.setTransform(k, 0, 0, k, 0, 0);
    g.fillStyle = css(back ? colors.hit : colors.paper); g.fillRect(0, 0, L.W, L.H);
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = g.createPattern(tooth ??= makeTooth(), 'repeat'); g.fillRect(0, 0, cv.width, cv.height); g.restore();
    paintCreases(g, back);
    if (back) return;
    g.textBaseline = 'alphabetic'; g.textAlign = 'left';
    g.fillStyle = css(colors.pen); g.font = L.title.font;
    L.title.lines.forEach((ln, i) => g.fillText(ln, L.x0, baseOf(L.title.top + i * L.title.lh, L.title.lh, L.title.font, true)));
    if (L.lede) { g.fillStyle = css(colors.soft); g.font = L.lede.font; L.lede.lines.forEach((ln, i) => g.fillText(ln, L.x0, baseOf(L.lede.top + i * L.lede.lh, L.lede.lh, L.lede.font, true))); }
    g.fillStyle = css(colors.pen); g.font = L.label.font; g.fillText(labelEl.textContent, L.x0, baseOf(L.label.top, L.label.lh, L.label.font, true));
    // the field: text or hint, and the ruled line
    const rule = 2, invalid = field.getAttribute('aria-invalid') === 'true', focused = document.activeElement === field;
    g.save(); g.beginPath(); g.rect(L.x0, L.input.top, L.cw, L.input.h); g.clip();
    g.font = L.input.font; const val = field.value, text = val || field.placeholder;
    g.fillStyle = css(val ? colors.pen : colors.holder);
    g.fillText(text, L.x0 - (val ? field.scrollLeft : 0), baseOf(L.input.top, L.input.h - rule, L.input.font));
    g.restore();
    g.fillStyle = css(invalid ? colors.error : focused ? colors.hit : colors.pen); g.fillRect(L.x0, L.input.top + L.input.h - rule, L.cw, rule);
    // the button
    const b = L.btn, r = b.r, x = L.x0, y = b.top, w = L.cw, h = b.h;
    g.fillStyle = css(colors.hit); g.beginPath();
    g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); g.fill();
    g.fillStyle = css(colors.onHit); g.font = b.font; g.textAlign = 'center'; g.fillText(b.text, x + w / 2, baseOf(y, h, b.font));
  }
  const faceCv = document.createElement('canvas'), backCv = document.createElement('canvas');
  function textures() { if (!ok || !L || !mesh) return; paintFace(faceCv, false); upload(tex.front, faceCv); }
  /** The sheet as it is now (typed letters, focus) goes into the texture; at most once per picture. */
  function repaint() {
    if (paintQueued || !ok || dead) return;
    paintQueued = requestAnimationFrame(() => { paintQueued = 0; if (dead) return; textures(); still(); });
  }

  // ---------------------------------------------------------------------------------------------- build everything for the current box
  function build() {
    if (!sizes()) return false;
    if (mode === 'win') setMode('box');
    readColors(); layout(); applyDom();
    const key = `${S.W}x${S.H}`;
    if (ok) {
      view = { w: bw, h: bh, dpr }; sky.width = Math.round(bw * dpr); sky.height = Math.round(bh * dpr);
      if (key !== meshKey) { meshKey = key; mesh = buildMesh(S.W, S.H); const n = mesh.faces.length; dyn.pos = new Float32Array(n * 9); dyn.nrm = new Float32Array(n * 9); dyn.hull = new Float32Array(n * 9 * 8); dyn.inter = null; }
      paintFace(backCv, true); upload(tex.back, backCv); textures();
    }
    return true;
  }
  function still() {
    if (!ok || !S) return;
    if (state === 'rest') draw(poseSend(0, S)); else if (state === 'gone') draw(null);
  }
  function relayout() {
    if (dead) return;
    if (anim) finishNow();
    if (!build()) return;
    sheet.style.visibility = state === 'rest' ? '' : 'hidden';
    still();
  }

  // ---------------------------------------------------------------------------------------------- the big move
  function frame(now) {
    raf = 0; if (!anim || dead) return;
    const ms = (now - anim.t0) * (o.speed / 100);
    if (anim.kind === 'send') {
      if (ms >= T.fly[0] - 40 && !anim.env) anim.env = measureEnv();
      if (seen || ms >= T.lift[0]) draw(poseSend(ms, S, anim.env));
      if (ms >= THANKS_AT && state === 'folding') showThanks();
      if (ms >= END_ALL) { endAnim(); draw(null); return; }
    } else {
      anim.env ||= measureEnv();
      draw(poseBack(ms, S, anim.env));
      if (ms >= END_BACK) { enterDone(); return; }
    }
    raf = requestAnimationFrame(frame);
  }
  function beginAnim(kind, extra) {
    const abort = new AbortController();
    anim = { kind, t0: performance.now(), env: null, abort, ...extra };
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') finishNow(); }, { signal: abort.signal });
    window.addEventListener('resize', () => finishNow(), { signal: abort.signal });
  }
  function endAnim() { anim?.abort.abort(); anim = null; }
  function finishNow() {
    if (!anim) return; const kind = anim.kind; cancelAnimationFrame(raf); raf = 0; endAnim();
    if (kind === 'send') { if (state === 'folding') showThanks(true); draw(null); } else enterDone();
  }
  function startSend(addr) {
    const detail = { email: addr, values: { email: addr } };
    const ev = new CustomEvent('submit', { bubbles: true, cancelable: true, detail });
    root.dispatchEvent(ev); handled = ev.defaultPrevented;
    if (!ok || mq.matches) { state = 'folding'; sheet.style.visibility = 'hidden'; showThanks(true); if (ok) draw(null); return; }
    state = 'folding'; field.blur(); textures();
    sheet.style.visibility = 'hidden';
    beginAnim('send', {});
    draw(poseSend(0, S)); raf = requestAnimationFrame(frame);
  }
  let handled = false;
  function showThanks(quiet) {
    state = 'gone'; sheet.style.visibility = 'hidden';
    thanksTitle.textContent = words.thanks; lastSet.thanks = thanksTitle.textContent;
    honest.hidden = handled; thanks.hidden = false; thanks.classList.toggle('is-quiet', !!quiet || mq.matches);
    again.disabled = false;
    live.textContent = `${words.thanks} ${handled ? '' : honest.textContent}`.trim();
    if (anim?.kind === 'send' || quiet) thanksTitle.focus({ preventScroll: true });
  }
  function enterStart(fromKey) {
    errEl.textContent = ''; field.removeAttribute('aria-invalid'); field.value = '';
    thanks.hidden = true; thanks.classList.remove('is-quiet'); live.textContent = '';
    state = 'entering'; textures();
    if (!ok || mq.matches) { enterDone(fromKey); return; }
    beginAnim('back', { key: fromKey });
    draw(poseBack(0, S, measureEnv())); raf = requestAnimationFrame(frame);
  }
  function enterDone(fromKey) {
    const key = fromKey ?? anim?.key; endAnim(); state = 'rest';
    if (ok) { setMode('box'); textures(); }
    sheet.style.visibility = ''; sky.classList.remove('is-in');
    if (mq.matches) { sheet.classList.add('is-in'); sky.classList.add('is-in'); later(() => { sheet.classList.remove('is-in'); sky.classList.remove('is-in'); }, 160); }
    still(); if (key) field.focus({ preventScroll: true });
  }

  // ---------------------------------------------------------------------------------------------- the form
  const onSubmit = (e) => {
    e.preventDefault(); e.stopPropagation(); if (state !== 'rest') return;
    const addr = field.value.trim(), bad = mistake(addr);
    errEl.textContent = bad;
    if (bad) { field.setAttribute('aria-invalid', 'true'); field.focus({ preventScroll: true, focusVisible: false }); repaint(); return; }
    field.removeAttribute('aria-invalid'); startSend(addr);
  };
  const onInput = () => { if (errEl.textContent) { errEl.textContent = ''; field.removeAttribute('aria-invalid'); } repaint(); };
  const onAgain = (e) => { if (state === 'gone') enterStart(e.detail === 0); };
  sheet.addEventListener('submit', onSubmit, { signal: off.signal });
  field.addEventListener('input', onInput, { signal: off.signal });
  field.addEventListener('focus', repaint, { signal: off.signal }); field.addEventListener('blur', repaint, { signal: off.signal });
  field.addEventListener('scroll', repaint, { signal: off.signal });
  again.addEventListener('click', onAgain, { signal: off.signal });

  // ---------------------------------------------------------------------------------------------- start
  function syncWords() {
    for (const k of Object.keys(words)) { const el = wordEls[k]; if (el.textContent !== (lastSet[k] ?? words[k])) words[k] = el.textContent.trim(); }
  }
  ok = initGL(); root.dataset.gl = ok ? 'on' : 'off';
  const refit = () => { relayout(); };
  const ro = new ResizeObserver(refit); ro.observe(root);
  const io2 = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) still(); }); io2.observe(root);
  const fontCheck = () => { const f = `700 40px ${getComputedStyle(titleEl).fontFamily}`; if (!document.fonts.check(f, words.title)) { fontsOk = false; document.fonts.load(f, words.title).then(() => { fontsOk = true; if (!dead) relayout(); }); } };
  document.fonts?.addEventListener?.('loadingdone', () => { if (!dead) relayout(); }, { signal: off.signal });
  fontCheck();
  relayout();

  return {
    update(next) {
      o = { ...o, ...next }; syncWords();
      if (anim) finishNow();
      if (state === 'gone') { thanksTitle.textContent = words.thanks; lastSet.thanks = words.thanks; }
      relayout();
    },
    destroy() {
      dead = true; off.abort(); ro.disconnect(); io2.disconnect(); cancelAnimationFrame(raf); cancelAnimationFrame(paintQueued); timers.forEach(clearTimeout); timers.clear(); anim?.abort.abort(); anim = null;
      for (const k of Object.keys(words)) wordEls[k].textContent = words[k];
      for (const el of [sheet, titleEl, ledeEl, labelEl, field, errEl, send, thanks]) { el.removeAttribute('style'); }
      ledeEl.hidden = false; thanks.hidden = true; honest.hidden = false; thanks.classList.remove('is-quiet'); send.removeAttribute('aria-label'); errEl.textContent = ''; live.textContent = '';
      field.removeAttribute('aria-invalid'); root.style.removeProperty('--thanks-ink'); root.style.removeProperty('--on-hit-auto'); root.removeAttribute('data-gl');
      if (gl) { gl.getExtension('WEBGL_lose_context')?.loseContext(); const fresh = sky.cloneNode(); fresh.removeAttribute('width'); fresh.removeAttribute('height'); fresh.removeAttribute('style'); fresh.classList.remove('is-in'); sky.replaceWith(fresh); }
    },
    replay() { if (state === 'gone') enterStart(false); },
  };
}
