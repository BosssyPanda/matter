// Paper streamers. Each ribbon is a rope of 40 points (fixed lengths, bending stiffness with a natural curl, a twist angle per point, air drag that depends on the
// angle of the paper) that falls onto round-cornered boxes taken from the real page. WebGL2 draws every ribbon as a strip with a true width direction and depth.
// Designers: dispatch `new CustomEvent('streamers:shoot')` on the root to fire one shot from code.
const N = 40, SUB = 4, DT = 1 / 120, CAP = 30, QUADS = 6000;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const SEED = 4; // the shot that looks best as the first picture
const sm = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
const rand = (seed) => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const DEFAULT_COLOURS = '#e0261c, #f4b719, #2556d8, #f6f1e7';
const FALL = 1700, CN0 = 3.4, CN1 = 0.0042, CW = 1.0, CT = 1.6, HK = 9, HD = 5, MUS = 1.3, MUK = 0.9, KB = 0.5, KW = 0.5, ITER = 7;

// ---------------------------------------------------------------- the world: boxes and ribbons
function newWorld(W, H, k) { return { W, H, k, walls: [], rs: [], rnd: rand(1), age: 0, calm: 0, slow: 1, ids: 0, head: new Int32Array(4096), next: new Int32Array(80 * N), tmp: [0, 0, 0] }; }

/** Signed distance from a point to a rounded box that reaches from far behind to depth D in front of the page; out gets the way out. */
function probe(b, x, y, z, out) {
  const hx = (b.x1 - b.x0) / 2, hy = (b.y1 - b.y0) / 2, hz = (b.D + 300) / 2, r = b.r;
  const dx = x - (b.x0 + b.x1) / 2, dy = y - (b.y0 + b.y1) / 2, dz = z - (b.D - 300) / 2;
  const qx = Math.abs(dx) - (hx - r), qy = Math.abs(dy) - (hy - r), qz = Math.abs(dz) - (hz - r);
  const mx = Math.max(qx, 0), my = Math.max(qy, 0), mz = Math.max(qz, 0), l = Math.hypot(mx, my, mz), sx = dx < 0 ? -1 : 1, sy = dy < 0 ? -1 : 1, sz = dz < 0 ? -1 : 1;
  if (l > 0) { out[0] = (mx / l) * sx; out[1] = (my / l) * sy; out[2] = (mz / l) * sz; return l - r; }
  const m = Math.max(qx, qy, qz); out[0] = qx === m ? sx : 0; out[1] = qy === m && qx !== m ? sy : 0; out[2] = qz === m && qx !== m && qy !== m ? sz : 0;
  return m - r;
}
/** How high the thing under (x, y) reaches in front of the page: 0 on the ground, the depth of a box on it, softly across the edge. */
function under(w, x, y) {
  let z = 0;
  for (const b of w.walls) {
    if (b.keep || b.floor) continue;
    const hx = (b.x1 - b.x0) / 2, hy = (b.y1 - b.y0) / 2, qx = Math.abs(x - (b.x0 + b.x1) / 2) - (hx - b.r), qy = Math.abs(y - (b.y0 + b.y1) / 2) - (hy - b.r);
    const d = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - b.r; z = Math.max(z, b.D * (1 - sm((d + 3) / 9)));
  }
  return z;
}

/** One rolled-up streamer: a tight roll that a shot will unroll from its free end. o: x, y, z, dir (from straight up, radians), speed, len, hw, col, delay */
function ribbon(w, o) {
  const k = w.k, rnd = w.rnd, P = new Float32Array(N * 3), Q = new Float32Array(N * 3), a = rnd() * 6.283;
  let wx = Math.cos(a), wy = Math.sin(a) * 0.6, wz = (rnd() - 0.5) * 0.5; const wl = Math.hypot(wx, wy, wz); wx /= wl; wy /= wl; wz /= wl;
  let dx = Math.sin(o.dir), dy = -Math.cos(o.dir), dz = 0; const dd = dx * wx + dy * wy; dx -= wx * dd; dy -= wy * dd; dz -= wz * dd; const dl = Math.hypot(dx, dy, dz); dx /= dl; dy /= dl; dz /= dl;
  const s0 = 1.7 * k, cs = rnd() < 0.5 ? -1 : 1, al = (cs * s0) / (7.5 * k), ca = Math.cos(al), sa = Math.sin(al);
  const vx = Math.sin(o.dir) * o.speed, vy = -Math.cos(o.dir) * o.speed, vz = -(55 + rnd() * 45) * k;
  let px = o.x, py = o.y, pz = o.z;
  for (let i = 0; i < N; i++) {
    P[i * 3] = px; P[i * 3 + 1] = py; P[i * 3 + 2] = pz; Q[i * 3] = px - vx * DT; Q[i * 3 + 1] = py - vy * DT; Q[i * 3 + 2] = pz - vz * DT;
    px += dx * s0; py += dy * s0; pz += dz * s0;
    const cx = wy * dz - wz * dy, cy = wz * dx - wx * dz, cz = wx * dy - wy * dx, dw = wx * dx + wy * dy + wz * dz;
    const nx = dx * ca + cx * sa + wx * dw * (1 - ca), ny = dy * ca + cy * sa + wy * dw * (1 - ca), nz = dz * ca + cz * sa + wz * dw * (1 - ca); dx = nx; dy = ny; dz = nz;
  }
  const tw = (rnd() < 0.5 ? -1 : 1) * (0.0016 + rnd() * 0.0034) / k, th = new Float32Array(N), kap = new Float32Array(N), sF = o.len / (N - 1);
  const f0 = o.curl * (0.8 + rnd() * 0.4);
  for (let i = 0; i < N; i++) { th[i] = ((rnd() < 0.5 ? 1 : -1) * 0.0) + tw * i * sF; const f = 1 - i / (N - 1); kap[i] = cs * f0 * mix(1 / (260 * k), 1 / (95 * k), f * f); }
  return { id: w.ids++, col: o.col, hw: o.hw, len: o.len, sF, s0, delay: o.delay, age: 0, P, Q, th, om: new Float32Array(N), kap, tw, cs, b0: [wx, wy, wz], hold: 0, still: 0, asleep: false, loose: false, hide: false,
    T: new Float32Array(N * 3), B: new Float32Array(N * 3), C: new Float32Array(N * 3), Wd: new Float32Array(N * 3), Nn: new Float32Array(N * 3), Cn: new Float32Array(N * 3), Cf: new Uint8Array(N),
    tx: o.tx, snag: o.snag, pin: null, touch: false, ab: new Uint8Array(N * 8), relax: 0, rest: new Float32Array(N - 1).fill(s0), ramp: new Float32Array(N - 1), near: new Float32Array(N).fill(99), grab: null, phase: rnd() * 6.283, fade: 0, hs: rnd() < 0.5 ? -1 : 1, ph0: rnd() * 6.283, rh: (13 + rnd() * 5) * k * clamp(o.curl, 0, 1.6), pitch: (74 + rnd() * 30) * k };
}

/** Tangent, the frame that is carried along the curve, and the width direction w and the face normal n (the carried frame turned by the twist angle). */
function frames(r) {
  const { P, T, B, C, Wd, Nn, th } = r;
  for (let i = 0; i < N; i++) {
    const a = Math.max(i - 1, 0) * 3, b = Math.min(i + 1, N - 1) * 3, o = i * 3, x = P[b] - P[a], y = P[b + 1] - P[a + 1], z = P[b + 2] - P[a + 2], l = Math.hypot(x, y, z) || 1;
    T[o] = x / l; T[o + 1] = y / l; T[o + 2] = z / l;
  }
  let bx = r.b0[0], by = r.b0[1], bz = r.b0[2];
  for (let i = 0; i < N; i++) {
    const o = i * 3, tx = T[o], ty = T[o + 1], tz = T[o + 2], d = bx * tx + by * ty + bz * tz; bx -= tx * d; by -= ty * d; bz -= tz * d;
    let l = Math.hypot(bx, by, bz);
    if (l < 1e-4) { bx = Math.abs(tx) < 0.8 ? 1 : 0; by = bx ? 0 : 1; bz = 0; const e = bx * tx + by * ty; bx -= tx * e; by -= ty * e; bz -= tz * e; l = Math.hypot(bx, by, bz); }
    bx /= l; by /= l; bz /= l;
    if (i === 0) { r.b0[0] = bx; r.b0[1] = by; r.b0[2] = bz; }
    const cx = ty * bz - tz * by, cy = tz * bx - tx * bz, cz = tx * by - ty * bx, c = Math.cos(th[i]), s = Math.sin(th[i]);
    B[o] = bx; B[o + 1] = by; B[o + 2] = bz; C[o] = cx; C[o + 1] = cy; C[o + 2] = cz;
    Wd[o] = bx * c + cx * s; Wd[o + 1] = by * c + cy * s; Wd[o + 2] = bz * c + cz * s; Nn[o] = -bx * s + cx * c; Nn[o + 1] = -by * s + cy * c; Nn[o + 2] = -bz * s + cz * c;
  }
}

/** One fixed step of one ribbon. */
function step(w, r) {
  const { P, Q, T, Wd, Nn, rest, ramp, th, om, kap, Cn, Cf } = r, k = w.k, tmp = w.tmp, iDT = 1 / DT;
  r.age += DT; r.hold = Math.max(0, r.hold - DT);
  for (let i = 0; i < N - 1; i++) { ramp[i] = sm((r.age - r.delay - ((N - 2 - i) / (N - 2)) * 0.34) / 0.3); rest[i] = r.s0 + (r.sF - r.s0) * ramp[i]; }
  frames(r);
  if (r.snag && !r.pin && !r.loose && !r.grab && r.age > r.snag.t0) { // the paper catches on its place: the whole ribbon is carried so that one point sits there, and from then on it hangs from it
    const g = r.snag, o = g.i * 3; if (!g.d) g.d = [g.x - P[o], g.y - P[o + 1], g.z - P[o + 2]];
    const du = sm((r.age - g.t0) / 0.35) - sm((r.age - DT - g.t0) / 0.35);
    for (let i = 0; i < N * 3; i += 3) { for (let j = 0; j < 3; j++) { P[i + j] += g.d[j] * du; Q[i + j] += g.d[j] * du; } }
    if (r.age - g.t0 >= 0.35) r.pin = { i: g.i, x: P[o], y: P[o + 1], z: P[o + 2] };
  }
  let hx = 0;
  if (!r.loose && !r.pin && !r.grab && r.age < (r.snag ? r.snag.t0 + 0.3 : 3)) { let cx = 0, vc = 0; for (let i = 0; i < N; i++) { cx += P[i * 3]; vc += P[i * 3] - Q[i * 3]; } cx /= N; vc = (vc / N) * iDT; hx = clamp(HK * (r.tx - cx) - HD * vc, -1400 * k, 1400 * k) * sm(r.age / 0.35); }
  r.relax += ((r.touch ? 1 : 0) - r.relax) * 0.03; const g = FALL * k * (r.loose ? 1.7 : 1) * (1 - 0.45 * r.relax), still = sm((w.calm - 1.4) / 0.8);
  for (let i = 0; i < N; i++) {
    const o = i * 3, vx = (P[o] - Q[o]) * iDT, vy = (P[o + 1] - Q[o + 1]) * iDT, vz = (P[o + 2] - Q[o + 2]) * iDT;
    const wt = 0.6 + 0.4 * (i === 0 ? ramp[0] : i === N - 1 ? ramp[N - 2] : (ramp[i - 1] + ramp[i]) / 2);
    const vn = vx * Nn[o] + vy * Nn[o + 1] + vz * Nn[o + 2], vw = vx * Wd[o] + vy * Wd[o + 1] + vz * Wd[o + 2], vt = vx * T[o] + vy * T[o + 1] + vz * T[o + 2];
    const cn = (CN0 + (CN1 / k) * Math.abs(vn)) * wt * (r.loose ? 0.55 : 1), cw = CW * wt, ct = CT * wt;
    const sway = Math.sin(w.age * 1.7 + r.phase + P[o + 1] * 0.006) * 70 * k * (1 - still);
    let ax = -(cn * vn * Nn[o] + cw * vw * Wd[o] + ct * vt * T[o]) + sway + hx, ay = g - (cn * vn * Nn[o + 1] + cw * vw * Wd[o + 1] + ct * vt * T[o + 1]), az = -(cn * vn * Nn[o + 2] + cw * vw * Wd[o + 2] + ct * vt * T[o + 2]) - 34 * (P[o + 2] - 30 * k) - 8 * vz;
    let dm = r.loose ? 0.9992 : mix(0.9992, 0.97, sm((r.age - 0.8) / 0.6));
    if (still > 0 && !r.loose && Math.hypot(vx, vy, vz) < 300 * k) dm -= 0.22 * still;
    const nx = P[o] + (P[o] - Q[o]) * dm + ax * DT * DT, ny = P[o + 1] + (P[o + 1] - Q[o + 1]) * dm + ay * DT * DT, nz = P[o + 2] + (P[o + 2] - Q[o + 2]) * dm + az * DT * DT;
    let sx = nx - P[o], sy = ny - P[o + 1], sz = nz - P[o + 2]; const sl = Math.hypot(sx, sy, sz), top = (r.age < 0.9 || r.loose ? 60 : 8) * k; // once it hangs, paper does not whip: its speed is limited
    if (sl > top) { const c = top / sl; sx *= c; sy *= c; sz *= c; }
    Q[o] = P[o]; Q[o + 1] = P[o + 1]; Q[o + 2] = P[o + 2]; P[o] += sx; P[o + 1] += sy; P[o + 2] += sz;
  }
  const pr = 2.4 * k;
  r.touch = false; for (let i = 0; i < N; i++) if (Cf[i]) { r.touch = true; break; }
  Cf.fill(0);
  for (let it = 0; it < ITER; it++) {
    for (let s = 0; s < N - 1; s++) {
      const i = it & 1 ? N - 2 - s : s, a = i * 3, b = a + 3, dx = P[b] - P[a], dy = P[b + 1] - P[a + 1], dz = P[b + 2] - P[a + 2], l = Math.hypot(dx, dy, dz) || 1e-6, e = ((l - rest[i]) / l) * 0.5;
      P[a] += dx * e; P[a + 1] += dy * e; P[a + 2] += dz * e; P[b] -= dx * e; P[b + 1] -= dy * e; P[b + 2] -= dz * e;
    }
    for (let i = 1; i < N - 1; i++) { // the curl the paper remembers from its roll, and its stiffness
      const o = i * 3, p = o - 3, q = o + 3, rp = (ramp[i - 1] + ramp[i]) / 2, kp = mix(r.cs * cwound(k), kap[i] * (1 - 0.9 * still), rp), al = kp * rest[i];
      let dx = P[o] - P[p], dy = P[o + 1] - P[p + 1], dz = P[o + 2] - P[p + 2]; const dl = Math.hypot(dx, dy, dz) || 1e-6; dx /= dl; dy /= dl; dz /= dl;
      const ax = Wd[o], ay = Wd[o + 1], az = Wd[o + 2], c = Math.cos(al), s = Math.sin(al), dw = ax * dx + ay * dy + az * dz;
      const tx = dx * c + (ay * dz - az * dy) * s + ax * dw * (1 - c), ty = dy * c + (az * dx - ax * dz) * s + ay * dw * (1 - c), tz = dz * c + (ax * dy - ay * dx) * s + az * dw * (1 - c);
      const ex = (P[o] + tx * rest[i] - P[q]) * KB, ey = (P[o + 1] + ty * rest[i] - P[q + 1]) * KB, ez = (P[o + 2] + tz * rest[i] - P[q + 2]) * KB;
      P[q] += ex * 0.5; P[q + 1] += ey * 0.5; P[q + 2] += ez * 0.5; P[o] -= ex * 0.25; P[o + 1] -= ey * 0.25; P[o + 2] -= ez * 0.25; P[p] -= ex * 0.25; P[p + 1] -= ey * 0.25; P[p + 2] -= ez * 0.25;
      const m = (P[q] - 2 * P[o] + P[p]) * ax + (P[q + 1] - 2 * P[o + 1] + P[p + 1]) * ay + (P[q + 2] - 2 * P[o + 2] + P[p + 2]) * az, f = m * KW;   // paper does not bend sideways
      P[q] -= ax * f * 0.25; P[q + 1] -= ay * f * 0.25; P[q + 2] -= az * f * 0.25; P[p] -= ax * f * 0.25; P[p + 1] -= ay * f * 0.25; P[p + 2] -= az * f * 0.25; P[o] += ax * f * 0.5; P[o + 1] += ay * f * 0.5; P[o + 2] += az * f * 0.5;
    }
    for (let i = 0; i < N; i++) {
      const o = i * 3; if (P[o + 2] < pr) { P[o + 2] = pr; }
      if (r.loose) continue;
      if (P[o + 1] < -4 * k) { P[o + 1] = -4 * k; Q[o + 1] = Math.max(Q[o + 1], P[o + 1]); } // the upper edge of the stage: paper that flies past it comes back down in front of it
      for (let wi = 0; wi < w.walls.length; wi++) {
        const b = w.walls[wi], f = i * 8 + wi; if (b.slab) continue; if (!b.keep && !r.ab[f]) { if (P[o + 1] < b.y0 - 2 * k) r.ab[f] = 1; else continue; } // paper only lands on a thing from above: it can rise through it from underneath
        if (P[o] < b.x0 - 12 || P[o] > b.x1 + 12 || P[o + 1] < b.y0 - 12 || P[o + 1] > b.y1 + 12 || P[o + 2] > b.D + 12) continue;
        if (b.keep) { // the word of the button: a point that comes from one side leaves on that side, however fast it flew
          const x = P[o], y = P[o + 1], qx = Q[o], qy = Q[o + 1];
          if (x > b.x0 && x < b.x1 && y > b.y0 && y < b.y1 && !(qx > b.x0 && qx < b.x1 && qy > b.y0 && qy < b.y1)) {
            if (qy <= b.y0) P[o + 1] = b.y0 - pr; else if (qy >= b.y1) P[o + 1] = b.y1 + pr; else if (qx <= b.x0) P[o] = b.x0 - pr; else P[o] = b.x1 + pr;
            const vert = qy <= b.y0 || qy >= b.y1; Cn[o] = vert ? 0 : (qx <= b.x0 ? -1 : 1); Cn[o + 1] = vert ? (qy <= b.y0 ? -1 : 1) : 0; Cn[o + 2] = 0; Cf[i] = 1; continue;
          }
        }
        const d = probe(b, P[o], P[o + 1], P[o + 2], tmp);
        if (d < pr) {
          const push = pr - d; P[o] += tmp[0] * push; P[o + 1] += tmp[1] * push; P[o + 2] += tmp[2] * push; Cn[o] = tmp[0]; Cn[o + 1] = tmp[1]; Cn[o + 2] = tmp[2]; Cf[i] = 1;
          const mx = P[o] - Q[o], my = P[o + 1] - Q[o + 1], mz = P[o + 2] - Q[o + 2], dn = mx * tmp[0] + my * tmp[1] + mz * tmp[2], tx = mx - tmp[0] * dn, ty = my - tmp[1] * dn, tz = mz - tmp[2] * dn, tl = Math.hypot(tx, ty, tz);
          if (tl > 1e-6) { const f = tl < MUS * push * b.mu ? 1 : Math.min(MUK * push * b.mu / tl, 1); P[o] -= tx * f; P[o + 1] -= ty * f; P[o + 2] -= tz * f; }
        }
      }
    }
    if (r.pin && !r.loose && !r.grab) { const o = r.pin.i * 3; P[o] = r.pin.x; P[o + 1] = r.pin.y; P[o + 2] = r.pin.z; }
    if (r.grab) { const gr = r.grab, o = gr.i * 3; P[o] = gr.x; P[o + 1] = gr.y; P[o + 2] += (gr.z - P[o + 2]) * 0.3; }
  }
  for (let i = 0; i < N; i++) { // paper rubs on what it lies on
    const o = i * 3;
    if (still > 0 && !r.loose) { const c = 1 - 0.6 * still; Q[o] = P[o] - (P[o] - Q[o]) * c; Q[o + 1] = P[o + 1] - (P[o + 1] - Q[o + 1]) * c; Q[o + 2] = P[o + 2] - (P[o + 2] - Q[o + 2]) * c; } // what the constraints stir up in the end is let out of the paper
    if (Cf[i]) { const dx = P[o] - Q[o], dy = P[o + 1] - Q[o + 1], dz = P[o + 2] - Q[o + 2], d = dx * Cn[o] + dy * Cn[o + 1] + dz * Cn[o + 2]; Q[o] += (dx - Cn[o] * d) * 0.1; Q[o + 1] += (dy - Cn[o + 1] * d) * 0.1; Q[o + 2] += (dz - Cn[o + 2] * d) * 0.1; }
    else if (P[o + 2] < pr + 0.6) { Q[o] += (P[o] - Q[o]) * 0.05; Q[o + 1] += (P[o + 1] - Q[o + 1]) * 0.05; }
  }
  // the twist: neighbours pull each other level, the air turns the paper broadside to the wind, what it lies on turns it flat
  const { B: B1, C: B2 } = r;
  for (let i = 0; i < N; i++) {
    const o = i * 3, vx = (P[o] - Q[o]) * iDT, vy = (P[o + 1] - Q[o + 1]) * iDT, vz = (P[o + 2] - Q[o + 2]) * iDT, vt = vx * T[o] + vy * T[o + 1] + vz * T[o + 2];
    const ux = vx - T[o] * vt, uy = vy - T[o + 1] * vt, uz = vz - T[o + 2] * vt, a1 = ux * B1[o] + uy * B1[o + 1] + uz * B1[o + 2], a2 = ux * B2[o] + uy * B2[o + 1] + uz * B2[o + 2], sp = Math.hypot(a1, a2);
    let tq = 0;
    if (sp > 25) tq -= 70 * Math.min(sp / (450 * k), 1) * Math.sin(2 * (th[i] - Math.atan2(a2, a1) + 1.5708));
    if (Cf[i]) { const g1 = Cn[o] * B1[o] + Cn[o + 1] * B1[o + 1] + Cn[o + 2] * B1[o + 2], g2 = Cn[o] * B2[o] + Cn[o + 1] * B2[o + 1] + Cn[o + 2] * B2[o + 2]; if (Math.hypot(g1, g2) > 0.3) tq -= 600 * Math.sin(2 * (th[i] - Math.atan2(g2, g1) + 1.5708)); }
    const dth = r.tw * r.sF; // the paper remembers its twist as well as its curl: the curl turns into a spring
    if (i > 0) tq += 1400 * (th[i - 1] + dth - th[i]); if (i < N - 1) tq += 1400 * (th[i + 1] - dth - th[i]);
    om[i] = (om[i] + tq * DT) * 0.93;
  }
  for (let i = 0; i < N; i++) th[i] += om[i] * DT;
}
const cwound = (k) => 1 / (7.5 * k);

/** Ribbons from different shots keep a little air between them where they cross, and know what lies just under them (for the tight shadow). */
function separate(w) {
  const { head, next, rs } = w; head.fill(-1); let n = 0; const cell = 10;
  for (const r of rs) for (let i = 0; i < N; i++) { const o = i * 3, key = (((Math.floor(r.P[o] / cell) * 73856093) ^ (Math.floor(r.P[o + 1] / cell) * 19349663)) >>> 0) & 4095; next[n] = head[key]; head[key] = n++; }
  const gap = 4.6 * w.k; let m = 0;
  for (const r of rs) {
    for (let i = 0; i < N; i++, m++) {
      if (r.asleep) continue;
      const o = i * 3, cx = Math.floor(r.P[o] / cell), cy = Math.floor(r.P[o + 1] / cell); let near = 99;
      for (let ax = -1; ax <= 1; ax++) for (let ay = -1; ay <= 1; ay++) {
        for (let j = head[((((cx + ax) * 73856093) ^ ((cy + ay) * 19349663)) >>> 0) & 4095]; j >= 0; j = next[j]) {
          const rj = w.rs[Math.floor(j / N)] ?? null; if (!rj || rj === r) continue;
          const oj = (j % N) * 3, dx = rj.P[oj] - r.P[o], dy = rj.P[oj + 1] - r.P[o + 1]; if (dx * dx + dy * dy > 100) continue;
          const dz = r.P[o + 2] - rj.P[oj + 2];
          if (dz >= 0) near = Math.min(near, dz);
          if (Math.abs(dz) < gap) { const push = (gap - Math.abs(dz)) * 0.25 * (dz > 0 || (dz === 0 && r.id > rj.id) ? 1 : -1); r.P[o + 2] += push; r.Q[o + 2] += push; }
        }
      }
      r.near[i] = near;
    }
  }
}
// the head/next lists are indexed in the order of w.rs, so the loops above must see the same order
function advance(w) {
  if (!w.rs.length) return;
  w.age += DT; w.calm += DT;
  for (const r of w.rs) if (!r.asleep) step(w, r);
  separate(w);
  for (const r of w.rs) {
    if (r.asleep) continue;
    let top = 0, lowest = 1e9, wide = 0; for (let i = 0; i < N; i++) { const o = i * 3, s = Math.hypot(r.P[o] - r.Q[o], r.P[o + 1] - r.Q[o + 1], r.P[o + 2] - r.Q[o + 2]) / DT; if (s > top) top = s; lowest = Math.min(lowest, r.P[o + 1]); if (r.P[o] > -300 && r.P[o] < w.W + 300) wide = 1; }
    if (!r.loose && !r.grab) { r.still = top < 4 * w.k * (1 + 9 * sm((w.calm - 2.2) / 1)) ? r.still + DT : 0; if (r.still > 0.3 || r.age > 9 || w.calm > 3.4) r.asleep = true; }
    if (r.loose && lowest > w.H + 60) r.dead = true; if (!wide) r.dead = true;
  }
  w.rs = w.rs.filter((r) => !r.dead);
}
const awake = (w) => w.rs.some((r) => !r.asleep);

/** Where the paper will catch: along the upper edge, over the headline, on the corners of the button, and a few simply fall to the floor. */
function places(w, n) {
  const rnd = w.rnd, k = w.k, edge = w.walls.find((b) => b.slab), floor = w.walls.find((b) => b.floor), things = w.walls.filter((b) => !b.slab && !b.floor && !b.keep);
  const btn = things.find((b) => b.btn), heads = things.filter((b) => b !== btn).sort((a, b) => (b.x1 - b.x0) * (b.y1 - b.y0) - (a.x1 - a.x0) * (a.y1 - a.y0));
  const nFloor = floor ? Math.max(1, Math.round(n * 0.14)) : 0, nBtn = btn ? Math.max(2, Math.round(n * 0.17)) : 0, nHead = heads.length ? Math.round(n * 0.25) : 0, nEdge = n - nFloor - nBtn - nHead, out = [];
  const spread = (m, lo, hi) => { const list = []; for (let i = 0; i < m; i++) list.push(lo + ((i + 0.5 + (rnd() - 0.5) * 0.6) / m) * (hi - lo)); return list; };
  const at = (x, b, hover, z) => ({ x, y: b.y0 - 3 * k, z: z ?? b.D * 0.5, hover });
  for (const x of spread(nEdge, 0.03 * w.W, 0.97 * w.W)) out.push(at(x, edge, 30 + rnd() * 70));
  for (let j = 0; j < nHead; j++) { const b = heads[j % heads.length], m = Math.ceil((nHead - (j % heads.length)) / heads.length), q = Math.floor(j / heads.length), pad = (b.x1 - b.x0) * 0.08; out.push(at(spread(m, b.x0 + pad, b.x1 - pad)[q] ?? (b.x0 + b.x1) / 2, b, 30 + rnd() * 70)); }
  for (let j = 0; j < nBtn; j++) { const b = btn, wd = b.x1 - b.x0, side = j % 2 ? 1 : -1; out.push(at(side < 0 ? b.x0 + wd * (0.06 + rnd() * 0.12) : b.x1 - wd * (0.06 + rnd() * 0.12), b, 30 + rnd() * 50)); }
  for (const x of spread(nFloor, 0.08 * w.W, 0.92 * w.W)) out.push({ x, y: floor.y0 - 40 * k, z: 9 * k, hover: 0, free: true });
  return out.sort((a, b) => a.x - b.x);
}

/** One shot: n rolls fly up in a fan from (x, y). */
function shoot(w, n, o) {
  const { k, H } = w, rnd = w.rnd, out = []; w.calm = 0; if (!w.rs.length) w.age = 0; // the same shot, the same fall every time
  const order = Array.from({ length: n }, (_, i) => i).sort(() => rnd() - 0.5), at = o.col0 ?? Math.floor(rnd() * 4), spots = places(w, n);
  for (let j = 0; j < n; j++) {
    const c = o.cols[(order[j] + at) % o.cols.length], sp = spots[j], rise = Math.max(160 * k, o.y - (sp.y - sp.hover * k)), dx = sp.x - o.x;
    const r = ribbon(w, { tx: sp.x, snag: sp.free ? null : { i: 8 + Math.floor(rnd() * (N - 16)) + (rnd() < 0.25 ? (rnd() < 0.5 ? -7 : 7) : 0), x: sp.x, y: sp.y, z: sp.z, t0: 0.74 + rnd() * 0.12 + sp.hover / 1500 }, x: o.x + (rnd() - 0.5) * 50 * k, y: o.y, z: (52 + rnd() * 18) * k,
      dir: clamp(Math.atan2(dx, rise) * 0.85, -0.78, 0.78) + (rnd() - 0.5) * 0.08, speed: clamp(rise * 4.6, 900, 4400) * o.punch, len: H * 1.3 * o.len * (0.8 + rnd() * 0.4), hw: o.hw * (0.9 + rnd() * 0.2), col: c, curl: o.curl, delay: rnd() * 0.1 });
    out.push(r); w.rs.push(r);
  }
  // too many on the page: the oldest let go and fall
  const live = w.rs.filter((r) => !r.loose);
  for (let i = 0; i < live.length - CAP; i++) { live[i].loose = true; live[i].pin = null; live[i].asleep = false; live[i].still = 0; }
  return out;
}
const wake = (w) => { for (const r of w.rs) { r.asleep = false; r.still = 0; } };

// ---------------------------------------------------------------- the picture
const VERT = `#version 300 es
precision highp float; precision highp int;
in vec2 aC; in vec2 aD; in vec4 aA; in vec3 aN; in vec4 aK; in vec4 aS; in vec2 aG; in float aE; in vec2 aT;
uniform vec2 uBox; uniform int uPass;
out float vV; out float vE; out float vU; out float vHw; out float vAs; out vec3 vN; out vec4 vK; out vec4 vS; out vec2 vG; out vec3 vL;
void main() {
  float hw = aA.y, mg = uPass == 1 ? aG.x * 2.6 + 2.0 : 4.0, e = hw + mg;
  vec2 p = aC + aD * aA.x * e; vL = vec3(0.);
  // the shadow of one piece is a bar with round ends, so that in a tight curl the pieces melt into each other instead of spreading like a fan
  if (uPass == 1) { float en = float((gl_VertexID >> 1) & 1), sd = float(gl_VertexID & 1) * 2. - 1., ln = length(aT); vec2 d = ln > .001 ? aT / ln : vec2(1., 0.); p = aC + aS.zw + d * (en * 2. - 1.) * e + vec2(-d.y, d.x) * sd * e; vL = vec3(en * ln + (en * 2. - 1.) * e, sd * e, ln); }
  vV = aA.x * e / hw; vU = aA.z; vE = aE; vHw = hw; vAs = aA.w; vN = aN; vK = aK; vS = aS; vG = aG;
  gl_Position = vec4(p.x / uBox.x * 2. - 1., 1. - p.y / uBox.y * 2., 0., 1.);
}`;
const FRAG = `#version 300 es
precision highp float; precision highp int;
in float vV; in float vE; in float vU; in float vHw; in float vAs; in vec3 vN; in vec4 vK; in vec4 vS; in vec2 vG; in vec3 vL;
uniform int uPass; uniform vec3 uLine; out vec4 o;
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(i + vec2(1., 0.)), f.x), mix(h21(i + vec2(0., 1.)), h21(i + 1.), f.x), f.y); }
void main() {
  float x = vV * vHw, ds = vHw - abs(x);
  if (uPass == 1) { float s = vG.x, I = smoothstep(-1.7 * s, 1.7 * s, vHw - length(vec2(max(max(-vL.x, vL.x - vL.z), 0.), vL.y))) * clamp(vHw / (1.4 * s + 0.4), 0., 1.) * vG.y * vAs; o = vec4(vec3(.03, 0., .05) * I, I); return; }
  float nt = vHw * 1.3 * (1. - abs(x) / vHw), de = (min(vU, vE) - nt) * .62;
  float fw = max(fwidth(x), 1e-4), fe = max(fwidth(de), 1e-4), cov = clamp(ds / fw + .5, 0., 1.) * clamp(de / fe + .5, 0., 1.) * vAs; ds = min(ds, de);
  float sh = smoothstep(-1.6, 2.4, vHw - abs(x - vS.x)) * vS.y * .5;
  if (cov < .004 && sh < .004) discard;
  vec3 n = normalize(vN); bool back = n.z < 0.; vec3 ne = back ? -n : n; ne = normalize(vec3(ne.xy * smoothstep(0., .55, ne.z), max(ne.z, .42))); // seen edge-on, paper is a bright rim and no black line
 
  vec3 alb = vK.rgb; if (back) alb *= vec3(.8, .78, .82);
  float line = (1. - smoothstep(.6, 1.5, abs(x + vHw * .36))) * vK.a; alb = mix(alb, uLine, line * (back ? .3 : .95));
  float fib = vn(vec2(vU * .045, x * 1.1)) * .6 + vn(vec2(vU * .21, x * 2.7)) * .4; alb *= .93 + .14 * fib;
  alb = mix(alb, alb * 1.2 + .03, (1. - smoothstep(0., 1.4, ds)) * .8);
  vec3 L = normalize(vec3(-.46, -.56, .69)); float d = dot(ne, L), dif = max(d, 0.), tr = max(-d, 0.);
  vec3 lin = alb * (vec3(.17, .12, .21) + vec3(1., .9, .76) * .98 * dif + vec3(1., .72, .5) * .2 * tr);
  vec3 c = pow(lin / (1. + .25 * lin), vec3(1. / 2.2));
  o = vec4(c * cov + (1. - cov) * vec3(.03, 0., .05) * sh, cov + (1. - cov) * sh);
}`;
const FLOATS = 24;

function lin(c) { return c.map((v) => Math.pow(v, 2.2)); }
function readColours(text) {
  const x = document.createElement('canvas').getContext('2d'), list = [];
  for (const t of String(text || '').match(/#[0-9a-f]{3,8}\b|[a-z]+\([^)]*\)|[a-z]+/gi) || []) {
    x.fillStyle = '#010203'; x.fillStyle = t; x.clearRect(0, 0, 1, 1); x.fillRect(0, 0, 1, 1); const d = x.getImageData(0, 0, 1, 1).data;
    if (d[3] && !(d[0] === 1 && d[1] === 2 && d[2] === 3 && t.toLowerCase() !== '#010203')) list.push([d[0] / 255, d[1] / 255, d[2] / 255]);
    if (list.length === 4) break;
  }
  return list;
}

export function mount(root, options = {}) {
  let o = { amount: 88, width: 12, colours: DEFAULT_COLOURS, length: 100, curl: 70, auto: true, ...options };
  const off = new AbortController(), on = (t, n, f, x) => t.addEventListener(n, f, { signal: off.signal, ...x });
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const canvas = Object.assign(document.createElement('canvas'), { className: 'mt-paper-streamers__canvas' }); canvas.setAttribute('aria-hidden', 'true'); root.append(canvas);
  let gl = null, prog = null, U = {}, vbo = null, ibo = null, vao = null, w = null, W = 0, H = 0, k = 1, dpr = 1, raf = 0, last = 0, acc = 0, seen = false, dead = false, fired = false, origin = [0, 0], timer = 0, mt = 0, cols = [], broken = false;
  let verts = new Float32Array(FLOATS * 4 * QUADS), idx = new Uint16Array(6 * QUADS), depth = new Float32Array(QUADS), order = [], work = null, autoMade = false, boxFlat = [], grab = null, hover = false, pulled = false, ts = 1;
  const later = () => { if (!raf && !dead && gl && seen) { last = performance.now(); raf = requestAnimationFrame(frame); } };

  // ---- the boxes ribbons fall on: taken from what is really there
  const place = (el) => {
    let x = 0, y = 0, e = el; for (; e && e !== root; e = e.offsetParent) { x += e.offsetLeft; y += e.offsetTop; }
    if (e !== root) { const a = el.getBoundingClientRect(), b = root.getBoundingClientRect(), s = root.offsetWidth / (b.width || 1); return [(a.left - b.left) * s, (a.top - b.top) * s, a.width * s, a.height * s]; }
    return [x, y, el.offsetWidth, el.offsetHeight];
  };
  let keep = null; // the word on the button: paper may lie across the button, never across its word
  function keepOut(btn) {
    keep = null; const rg = document.createRange(); rg.selectNodeContents(btn); const rs = [...rg.getClientRects()].filter((q) => q.width > 2); if (!rs.length) return;
    const a = root.getBoundingClientRect(), s = root.offsetWidth / (a.width || 1), px = 42 * k, py = 28 * k;
    const x0 = (Math.min(...rs.map((q) => q.left)) - a.left) * s - px, x1 = (Math.max(...rs.map((q) => q.right)) - a.left) * s + px, y0 = (Math.min(...rs.map((q) => q.top)) - a.top) * s - py, y1 = (Math.max(...rs.map((q) => q.bottom)) - a.top) * s + py;
    keep = { x0, y0, x1, y1, D: 900, r: Math.min(10 * k, (y1 - y0) / 2 - 1), el: null, mu: 1, head: false, btn: false, slab: false, floor: false, keep: true, fresh: false };
  }
  function boxes() {
    const list = [], seen_ = new Set(); keep = null;
    const add = (el, D, minW, minH) => {
      if (!el || seen_.has(el) || el === canvas || canvas.contains(el) || !el.offsetWidth) return; const [x, y, bw, bh] = place(el);
      if (bw < minW || bh < minH || bw * bh > W * H * 0.8 || x > W || y > H || x + bw < 0 || y + bh < 0) return; seen_.add(el);
      const rad = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0;
      list.push({ x0: x, y0: y, x1: x + bw, y1: y + bh, D: D * k, r: clamp(Math.max(rad, 9 * k), 4, Math.min(bw, bh) / 2 - 1), el, mu: 1, head: el.matches('h1, h2, h3'), btn: false, slab: false, floor: false, keep: false, fresh: false });
    };
    root.querySelectorAll('[data-streamers-hit]').forEach((e) => add(e, 30, 20, 12));
    const heads = root.querySelectorAll('h1, h2, h3'); if (heads[0]) add(heads[0], 26, 60, 24);
    let best = null; root.querySelectorAll('button, a[href], [role="button"]').forEach((e) => { if (!e.offsetWidth) return; const a = e.offsetWidth * e.offsetHeight; if (a > 2400 && (!best || a > best.a)) best = { e, a }; });
    if (best) { add(best.e, 34, 60, 28); const b = list.find((q) => q.el === best.e); if (b) { b.fresh = true; b.btn = true; origin = [(b.x0 + b.x1) / 2, b.y0 - 6 * k]; keepOut(best.e); } } else origin = [W / 2, H - 8 * k];
    let n = 0; root.querySelectorAll('img, picture, video, svg').forEach((e) => { if (n < 2 && !e.closest('button, a') && !e.closest('[aria-hidden="true"]')) { const before = list.length; add(e, 24, 120, 90); n += list.length - before; } });
    const wall = (b) => ({ el: null, mu: 1, head: false, btn: false, slab: false, floor: false, keep: false, fresh: false, ...b });
    const content = list.slice(0, 4); if (keep) content.push(keep);
    content.push(wall({ x0: -W, y0: -18 * k, x1: 2 * W, y1: 0, D: 30 * k, r: 8 * k, slab: true }), wall({ x0: -W, y0: H - 32 * k, x1: 2 * W, y1: H + 40 * k, D: 700 * k, r: 6 * k, floor: true }));
    return content;
  }
  function measure() {
    const nw = root.clientWidth, nh = root.clientHeight; if (nw < 8 || nh < 8) return false;
    W = nw; H = nh; k = clamp(H / 620, 0.55, 1.6); dpr = clamp(devicePixelRatio || 1, 1, 2);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    if (!w) w = newWorld(W, H, k); const had = w.rs.length > 0, nb = boxes(), flat = [W, H, ...nb.flatMap((b) => [b.x0, b.y0, b.x1, b.y1])];
    const moved = flat.length !== boxFlat.length || flat.some((v, i) => Math.abs(v - boxFlat[i]) > 3); // a few pixels of difference do not disturb the paper
    if (!moved) return true;
    boxFlat = flat; w.W = W; w.H = H; w.k = k; w.walls = nb;
    if (had && fired) { w.rs = []; work = null; fire(1, calm(), SEED); } else wake(w);
    return true;
  }
  const again = () => { if (!mt) mt = requestAnimationFrame(() => { mt = 0; if (!dead && measure()) later(); }); };

  // ---- a shot
  const count = () => Math.round((clamp(o.amount, 0, 100) / 100) * 18);
  function fire(times = 1, quick = false, seed = 0) {
    if (!w || !gl) return; const n = count(); if (!n) return;
    cols = readColours(o.colours); if (!cols.length) cols = readColours(DEFAULT_COLOURS);
    for (let t = 0; t < times; t++) {
      if (seed) w.rnd = rand(seed + t);
      const lum = cols.map((c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]);
      const made = shoot(w, n, { x: origin[0], y: origin[1], cols: cols.map((c, i) => ({ rgb: lin(c), print: lum[i] > 0.78 ? 1 : 0 })), len: clamp(o.length, 40, 200) / 100, curl: clamp(o.curl, 0, 100) / 70, hw: (clamp(o.width, 6, 40) / 2) * clamp(k, 0.6, 1.3), punch: 1, slow: 1 });
      if (quick || calm()) for (const r of made) r.hide = true;
      if (quick || calm()) work = { rs: made, steps: 0 };
    }
    ts = fired ? 1 : 1.5; fired = true; autoMade = !!seed; later();
  }
  function slice() { // reduced motion or a quick redo: the ribbons are let fall out of sight, a few milliseconds at a time, then shown lying still
    const t0 = performance.now();
    while (performance.now() - t0 < 14 && work.steps < 760) { advance(w); work.steps++; if (!awake(w)) break; }
    if (work.steps >= 760 || !awake(w)) { for (const r of work.rs) r.hide = false; for (const r of w.rs) { r.asleep = true; } work = null; }
  }

  // ---- drawing
  function setup() {
    gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, preserveDrawingBuffer: false }); if (!gl) return false;
    prog = gl.createProgram();
    for (const [t, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) { const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) return false; gl.attachShader(prog, s); gl.deleteShader(s); }
    gl.linkProgram(prog); if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { return false; }
    for (const n of ['uBox', 'uPass', 'uLine']) U[n] = gl.getUniformLocation(prog, n);
    vao = gl.createVertexArray(); gl.bindVertexArray(vao); vbo = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vbo); gl.bufferData(gl.ARRAY_BUFFER, verts.byteLength, gl.DYNAMIC_DRAW);
    let at = 0; for (const [n, c] of [['aC', 2], ['aD', 2], ['aA', 4], ['aN', 3], ['aK', 4], ['aS', 4], ['aG', 2], ['aE', 1], ['aT', 2]]) { const l = gl.getAttribLocation(prog, n); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, c, gl.FLOAT, false, FLOATS * 4, at * 4); at += c; }
    ibo = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx.byteLength, gl.DYNAMIC_DRAW);
    return true;
  }
  /** Every ribbon as quads: the curve is smoothed (three pieces for each piece of rope), and each piece knows its width direction, its face and its shadows. */
  function build() {
    const S = (N - 1) * SUB + 1; let q = 0; const sample = new Float32Array(S * 22), tmp = [0, 0, 0];
    for (const r of w.rs) {
      if (r.hide) continue; const { P, Wd, Nn, T } = r; let u = 0, px = 0, py = 0, pz = 0, qx = 0, qy = 0, qz = 0, phi = 0;
      for (let s = 0; s < S; s++) {
        const i = Math.min(N - 2, Math.floor(s / SUB)), t = s === S - 1 ? 1 : (s % SUB) / SUB, a = Math.max(i - 1, 0), b = i, c = i + 1, d = Math.min(i + 2, N - 1), t2 = t * t, t3 = t2 * t;
        const o = s * 22, pos = [0, 0, 0];
        for (let j = 0; j < 3; j++) pos[j] = 0.5 * (2 * P[b * 3 + j] + (-P[a * 3 + j] + P[c * 3 + j]) * t + (2 * P[a * 3 + j] - 5 * P[b * 3 + j] + 4 * P[c * 3 + j] - P[d * 3 + j]) * t2 + (-P[a * 3 + j] + 3 * P[b * 3 + j] - 3 * P[c * 3 + j] + P[d * 3 + j]) * t3);
        const lerpN = (A, j) => A[b * 3 + j] * (1 - t) + A[c * 3 + j] * t; let wx = lerpN(Wd, 0), wy = lerpN(Wd, 1), wz = lerpN(Wd, 2), nx = lerpN(Nn, 0), ny = lerpN(Nn, 1), nz = lerpN(Nn, 2);
        const wl = Math.hypot(wx, wy, wz) || 1, nl = Math.hypot(nx, ny, nz) || 1; wx /= wl; wy /= wl; wz /= wl; nx /= nl; ny /= nl; nz /= nl;
        // the paper keeps the curl of its roll: around the rope it is drawn as a spring, whose band turns its light side and its shade side towards you in turn
        let tx = lerpN(T, 0), ty = lerpN(T, 1), tz = lerpN(T, 2); const tl = Math.hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl;
        let ex = lerpN(r.B, 0), ey = lerpN(r.B, 1), ez = lerpN(r.B, 2); const ed = ex * tx + ey * ty + ez * tz; ex -= tx * ed; ey -= ty * ed; ez -= tz * ed; const el = Math.hypot(ex, ey, ez) || 1; ex /= el; ey /= el; ez /= el;
        const fx = ty * ez - tz * ey, fy = tz * ex - tx * ez, fz = tx * ey - ty * ex, frac = s / (S - 1);
        if (s > 0) phi += (r.hs * 6.2832 * Math.hypot(pos[0] - px, pos[1] - py, pos[2] - pz)) / (r.pitch * (1 + 0.45 * frac)); else phi = r.ph0;
        const rmp = r.ramp[Math.min(b, N - 2)] * (1 - t) + r.ramp[Math.min(c, N - 2)] * t, amp = rmp * (0.6 + 0.4 * sm((pos[2] - under(w, pos[0], pos[1]) - 5 * k) / (18 * k))), R = r.rh * amp * (1.15 - 0.3 * frac);
        if (R > 0.05) {
          const cp = Math.cos(phi), sp = Math.sin(phi), rx = cp * ex + sp * fx, ry = cp * ey + sp * fy, rz = cp * ez + sp * fz, om = (r.hs * 6.2832) / (r.pitch * (1 + 0.45 * frac));
          let hx = tx + R * om * (-sp * ex + cp * fx), hy = ty + R * om * (-sp * ey + cp * fy), hz = tz + R * om * (-sp * ez + cp * fz); const hl = Math.hypot(hx, hy, hz) || 1; hx /= hl; hy /= hl; hz /= hl;
          let mx = -rx, my = -ry, mz = -rz, kx = my * hz - mz * hy, ky = mz * hx - mx * hz, kz = mx * hy - my * hx; const kl = Math.hypot(kx, ky, kz) || 1; kx /= kl; ky /= kl; kz /= kl;
          if (kx * wx + ky * wy + kz * wz < 0) { kx = -kx; ky = -ky; kz = -kz; mx = -mx; my = -my; mz = -mz; }
          wx += (kx - wx) * amp; wy += (ky - wy) * amp; wz += (kz - wz) * amp; nx += (mx - nx) * amp; ny += (my - ny) * amp; nz += (mz - nz) * amp;
          const w2 = Math.hypot(wx, wy, wz) || 1, n2 = Math.hypot(nx, ny, nz) || 1; wx /= w2; wy /= w2; wz /= w2; nx /= n2; ny /= n2; nz /= n2;
          px = pos[0]; py = pos[1]; pz = pos[2]; pos[0] += R * rx; pos[1] += R * ry; pos[2] += R * rz;
        } else { px = pos[0]; py = pos[1]; pz = pos[2]; }
        if (s > 0) u += Math.hypot(pos[0] - qx, pos[1] - qy, pos[2] - qz); qx = pos[0]; qy = pos[1]; qz = pos[2];
        sample[o] = pos[0]; sample[o + 1] = pos[1]; sample[o + 2] = pos[2]; sample[o + 3] = wx; sample[o + 4] = wy; sample[o + 5] = wz; sample[o + 6] = nx; sample[o + 7] = ny; sample[o + 8] = nz; sample[o + 9] = u; sample[o + 10] = Math.min(r.near[b], r.near[c]);
      }
      const uT = u, fadeIn = clamp(r.age * 12, 0, 1); let lastDx = 0, lastDy = 0;
      for (let s = 0; s < S - 1; s++) {
        if (q >= QUADS - 4) break; const base = q * 4;
        for (let e = 0; e < 2; e++) {
          const o = (s + e) * 22, x = sample[o], y = sample[o + 1], z = sample[o + 2], wx = sample[o + 3], wy = sample[o + 4], wz = sample[o + 5], nx = sample[o + 6], ny = sample[o + 7], nz = sample[o + 8], uu = sample[o + 9], nr = sample[o + 10];
          const hw0 = Math.hypot(wx, wy) * r.hw; let dx = wx, dy = wy; const dl = Math.hypot(dx, dy);
          // the width direction on the screen; where the paper turns edge-on it is the line across the curve, and it never flips from one sample to the next
          const o2 = (Math.min(s + e + 1, S - 1)) * 22, o1 = Math.max(s + e - 1, 0) * 22, tx = sample[o2] - sample[o1], ty = sample[o2 + 1] - sample[o1 + 1], tl = Math.hypot(tx, ty) || 1; let cx = -ty / tl, cy = tx / tl;
          if (dl > 1e-4) { if (cx * dx + cy * dy < 0) { cx = -cx; cy = -cy; } const m = sm((dl - 0.05) / 0.3); dx = dx / dl * m + cx * (1 - m); dy = dy / dl * m + cy * (1 - m); const ll = Math.hypot(dx, dy) || 1; dx /= ll; dy /= ll; } else { dx = cx; dy = cy; }
          if (s + e > 0 || e) { if (dx * lastDx + dy * lastDy < 0) { dx = -dx; dy = -dy; } } lastDx = dx; lastDy = dy; const sg = dx * wx + dy * wy < 0 ? -1 : 1;
          const hw = Math.max(hw0, 0.9), alpha = Math.min(1, hw0 / 0.9) * fadeIn;
          // where the shadow falls: away from the lamp, as far as the paper hangs above what is under it
          let sx = x, sy = y, hg = 0; for (let t = 0; t < 2; t++) { hg = clamp(z - under(w, sx, sy), 0, 46 * k); sx = x + hg * 0.6; sy = y + hg * 0.82; }
          const touch = clamp(1 - Math.min(hg, nr) / (15 * k), 0, 1), sig = 2.2 * k + 0.1 * hg, gamt = (0.66 / (1 + hg / (90 * k))) * sm(Math.min(s + e, S - 1 - s - e) / 9); // the shadow thins out towards the cut ends of the paper
          for (let side = -1; side <= 1; side += 2) {
            const v = base + (e * 2) + (side < 0 ? 0 : 1) , f = v * FLOATS, bow = 0.34 * side * sg; let bx = nx + wx * bow, by = ny + wy * bow, bz = nz + wz * bow; const bl = Math.hypot(bx, by, bz) || 1;
            verts[f] = x; verts[f + 1] = y; verts[f + 2] = dx; verts[f + 3] = dy; verts[f + 4] = side; verts[f + 5] = hw; verts[f + 6] = uu; verts[f + 7] = alpha; verts[f + 8] = bx / bl; verts[f + 9] = by / bl; verts[f + 10] = bz / bl;
            verts[f + 11] = r.col.rgb[0]; verts[f + 12] = r.col.rgb[1]; verts[f + 13] = r.col.rgb[2]; verts[f + 14] = r.col.print;
            verts[f + 15] = 1.5 * k * dx + 2.2 * k * dy; verts[f + 16] = touch * 0.9; verts[f + 17] = hg * 0.6; verts[f + 18] = hg * 0.82; verts[f + 19] = sig; verts[f + 20] = gamt; verts[f + 21] = uT - uu; verts[f + 22] = sample[(s + 1) * 22] - sample[s * 22]; verts[f + 23] = sample[(s + 1) * 22 + 1] - sample[s * 22 + 1];
          }
        }
        depth[q] = (sample[s * 22 + 2] + sample[(s + 1) * 22 + 2]) / 2; q++;
      }
    }
    if (order.length !== q) order = Array.from({ length: q }, (_, i) => i); else for (let i = 0; i < q; i++) order[i] = i;
    order.sort((a, b) => depth[a] - depth[b]);
    for (let i = 0; i < q; i++) { const b = order[i] * 4, j = i * 6; idx[j] = b; idx[j + 1] = b + 1; idx[j + 2] = b + 2; idx[j + 3] = b + 2; idx[j + 4] = b + 1; idx[j + 5] = b + 3; }
    return q;
  }
  function draw() {
    if (!gl || !w) return; gl.viewport(0, 0, canvas.width, canvas.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    const q = build(); if (!q) return;
    gl.useProgram(prog); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vbo); gl.bufferSubData(gl.ARRAY_BUFFER, 0, verts, 0, q * 4 * FLOATS); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo); gl.bufferSubData(gl.ELEMENT_ARRAY_BUFFER, 0, idx, 0, q * 6);
    gl.uniform2f(U.uBox, W, H); gl.uniform3f(U.uLine, ...lin(cols[0] || [0.88, 0.15, 0.11])); gl.enable(gl.BLEND);
    gl.blendEquation(gl.MAX); gl.blendFunc(gl.ONE, gl.ONE); gl.uniform1i(U.uPass, 1); gl.drawElements(gl.TRIANGLES, q * 6, gl.UNSIGNED_SHORT, 0);
    gl.blendEquation(gl.FUNC_ADD); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.uniform1i(U.uPass, 0); gl.drawElements(gl.TRIANGLES, q * 6, gl.UNSIGNED_SHORT, 0);
  }
  function frame(now) {
    raf = 0; if (dead || !w) return; const dt = clamp((now - last) / 1000, 0, 0.05); last = now;
    if (work) { slice(); draw(); later(); return; }
    acc += dt * ts; let n = 0; while (acc >= DT && n < 8) { advance(w); acc -= DT; n++; } if (n === 8) acc = 0;
    if (w.calm > 3.2) ts = 1;
    draw(); if (awake(w) || grab) later();
  }

  // ---- the pointer: ribbons can be pulled
  const at = (e) => { const b = root.getBoundingClientRect(), s = root.offsetWidth / (b.width || 1); return [(e.clientX - b.left) * s, (e.clientY - b.top) * s]; };
  function pick(x, y) {
    if (!w) return null; let best = null, bd = 1e9;
    for (const r of w.rs) {
      if (r.hide || r.loose) continue;
      for (let i = 0; i < N - 1; i++) {
        const a = i * 3, b = a + 3, ax = r.P[a], ay = r.P[a + 1], bx = r.P[b], by = r.P[b + 1], dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy || 1, t = clamp(((x - ax) * dx + (y - ay) * dy) / l2, 0, 1);
        const d = Math.hypot(x - (ax + dx * t), y - (ay + dy * t)) - r.hw * 0.5 - r.P[a + 2] * 0.01; if (d < 13 * k && d < bd) { bd = d; best = { r, i: t > 0.5 ? i + 1 : i }; }
      }
    }
    return best;
  }
  on(root, 'pointerdown', (e) => {
    if (e.button || !w || !gl) return; const [x, y] = at(e), hit = pick(x, y); if (!hit) return;
    grab = { ...hit, x0: x, y0: y, id: e.pointerId, moved: 0 }; hit.r.grab = { i: hit.i, x, y, z: hit.r.P[hit.i * 3 + 2] }; hit.r.asleep = false; pulled = true; w.calm = 0; w.slow = 1;
    try { root.setPointerCapture(e.pointerId); } catch { /* the pointer is gone already */ } root.style.cursor = 'grabbing'; e.preventDefault(); later();
  }, { capture: true });
  on(root, 'pointermove', (e) => {
    if (grab) {
      const [x, y] = at(e), g = grab.r.grab; if (!g) return; g.x = x; g.y = y; grab.moved = Math.hypot(x - grab.x0, y - grab.y0); w.calm = 0; grab.r.asleep = false;
      if (grab.moved > 150 * k) { grab.r.grab = null; grab.r.loose = true; grab.r.asleep = false; grab = null; root.style.cursor = ''; }
      later(); return;
    }
    if (e.pointerType === 'touch' || !w || !w.rs.length) return; const [x, y] = at(e), h = !!pick(x, y); if (h !== hover) { hover = h; root.style.cursor = h ? 'grab' : ''; }
  });
  const let_go = (e) => { if (!grab || e.pointerId !== grab.id) return; grab.r.grab = null; grab.r.hold = 0; grab = null; root.style.cursor = ''; w.calm = 0; later(); setTimeout(() => { pulled = false; }, 60); };
  on(root, 'pointerup', let_go); on(root, 'pointercancel', let_go);
  on(root, 'click', (e) => { if (pulled) { pulled = false; return; } if (e.target.closest && e.target.closest('input, textarea, select, [contenteditable]')) return; fire(1); });
  on(root, 'streamers:shoot', () => fire(1));

  // ---- start
  const io = new IntersectionObserver((es) => { seen = es[es.length - 1].isIntersecting; if (seen) { if (!w) measure(); if (o.auto && !fired && w && !broken) timer = setTimeout(() => { Promise.resolve(document.fonts && document.fonts.ready).then(() => { if (!dead && o.auto && !fired) { measure(); fire(1, false, SEED); } }); }, 120); later(); } }, { threshold: 0.25 });
  const ro = new ResizeObserver(again), mo = new MutationObserver((l) => { if (l.some((m) => m.target !== canvas && !(m.addedNodes.length === 1 && m.addedNodes[0] === canvas))) again(); });
  broken = !setup(); if (broken) { canvas.remove(); return { update() {}, destroy() { dead = true; io.disconnect(); off.abort(); }, replay() {} }; }
  ro.observe(root); mo.observe(root, { childList: true, subtree: true, characterData: true }); io.observe(root); on(document.fonts, 'loadingdone', again);
  measure();

  return {
    update(next) {
      const was = o; o = { ...o, ...next };
      if (o.auto && !was.auto && seen && (!fired || !w.rs.length)) fire(1, false, SEED);
      if (!o.auto && was.auto && autoMade && w) { for (const r of w.rs) { r.loose = true; r.pin = null; r.asleep = false; r.still = 0; } if (calm()) w.rs = []; autoMade = false; } // switched off: the paper of the automatic shot lets go
      const redo = was.amount !== o.amount || was.length !== o.length || was.curl !== o.curl || was.colours !== o.colours || was.width !== o.width;
      if (redo && w && fired) { clearTimeout(timer); w.rs = []; work = null; fire(1, false, SEED); } // the new paper is shot again, the way the page is set up
      measure(); later();
    },
    replay() { if (!w) return; w.rs = []; work = null; fire(1, false, SEED); },
    destroy() {
      dead = true; clearTimeout(timer); cancelAnimationFrame(raf); cancelAnimationFrame(mt); io.disconnect(); ro.disconnect(); mo.disconnect(); off.abort(); root.style.cursor = '';
      gl?.getExtension('WEBGL_lose_context')?.loseContext(); canvas.remove(); gl = null; w = null;
    },
  };
}
