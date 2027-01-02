/* Scanner colours: organic things orange, metal blue, glass and mixed things green, very dense things dark. */
const PAL = { o: '255,134,30', b: '30,92,214', g: '18,166,96', k: '20,28,70' };
const f1 = (v) => Math.round(v * 10) / 10, pt = (a) => f1(a[0]) + ' ' + f1(a[1]), poly = (a, open) => 'M' + a.map(pt).join('L') + (open ? '' : 'Z');
const el = (x, y, rx, ry, rot) => { const p = new Path2D(); p.ellipse(x, y, rx, ry, rot || 0, 0, 6.2832); return p; }, circ = (x, y, r) => el(x, y, r, r);
const rr = (x, y, w, h, r) => { const p = new Path2D(); p.roundRect(x, y, w, h, r); return p; };
const ring = (x, y, r1, r2, ry1, ry2) => { const p = new Path2D(); p.ellipse(x, y, r1, ry1 || r1, 0, 0, 6.2832); p.moveTo(x + r2, y); p.ellipse(x, y, r2, ry2 || r2, 0, 0, 6.2832); return p; };
const rnd = (i, k) => { const v = Math.sin(i * 127.1 + (k || 0) * 311.7) * 43758.5453; return v - Math.floor(v); };
const spring = (x0, y0, x1, y1, n, amp) => { const a = [[x0, y0]], dx = x1 - x0, dy = y1 - y0, m = Math.hypot(dx, dy) || 1; for (let i = 1; i < n * 2; i++) { const t = i / (n * 2), s = i % 2 ? amp : -amp; a.push([x0 + dx * t - dy / m * s, y0 + dy * t + dx / m * s]); } a.push([x1, y1]); return poly(a, true); };
const gear = (x, y, r, n, d, rot) => { const a = [], P = 6.2832 / n, ri = r * (1 - d); for (let i = 0; i < n; i++) { const s = (rot || 0) + i * P; for (const [q, u] of [[ri, 0], [r, .16], [r, .5], [ri, .66]]) a.push([x + Math.cos(s + u * P) * q, y + Math.sin(s + u * P) * q]); } return poly(a); };
const ribbon = (at, wd, n) => { const A = [], B = [], N = n || 30; for (let i = 0; i <= N; i++) { const t = i / N, q = at(t), a = at(Math.max(0, t - .01)), b = at(Math.min(1, t + .01)), dx = b[0] - a[0], dy = b[1] - a[1], m = Math.hypot(dx, dy) || 1, w = wd(t) / 2; A.push([q[0] - dy / m * w, q[1] + dx / m * w]); B.push([q[0] + dy / m * w, q[1] - dx / m * w]); } return poly(A.concat(B.reverse())); };
const track = (at, n, off) => { const A = [], N = n || 30; for (let i = 0; i <= N; i++) { const t = i / N, q = at(t), a = at(Math.max(0, t - .01)), b = at(Math.min(1, t + .01)), dx = b[0] - a[0], dy = b[1] - a[1], m = Math.hypot(dx, dy) || 1, w = typeof off === 'function' ? off(t) : (off || 0); A.push([q[0] - dy / m * w, q[1] + dx / m * w]); } return poly(A, true); };
const lens = (x, cy, ry, b) => 'M' + x + ' ' + (cy - ry) + 'Q' + (x + b) + ' ' + cy + ' ' + x + ' ' + (cy + ry) + 'Q' + (x - b) + ' ' + cy + ' ' + x + ' ' + (cy - ry) + 'Z';

/** The drawing tools: every layer is a translucent colour that multiplies with whatever lies under it (light ground), or adds to it (dark ground). */
function tools(c, ex, dark, mis) {
  c.globalCompositeOperation = dark ? 'screen' : 'multiply';
  const P = (d) => (typeof d === 'string' ? new Path2D(d) : d), col = (m, a) => 'rgba(' + PAL[m] + ',' + Math.min(.96, a * ex * (dark ? 1.3 : 1)).toFixed(3) + ')';
  const sh = (m, f) => { c.save(); if (m === 'b') c.translate(mis, -mis * .6); else if (m === 'g') c.translate(-mis * .5, mis * .7); f(); c.restore(); };
  return {
    c,
    /** a flat layer */ L: (m, a, d, rule) => sh(m, () => { c.fillStyle = col(m, a); c.fill(P(d), rule || 'nonzero'); }),
    /** the wall of a hollow thing: a band of width w just inside the outline, darker than the middle */ E: (m, a, d, w, rule) => sh(m, () => { const p = P(d); c.clip(p, rule || 'nonzero'); c.lineJoin = 'round'; for (const [k, q] of [[2.6, .3], [1.6, .32], [.8, .42]]) { c.strokeStyle = col(m, a * q * 1.7); c.lineWidth = w * k; c.stroke(p); } }),
    /** a wire, a spring, a seam */ S: (m, a, d, w, dash) => sh(m, () => { c.strokeStyle = col(m, a); c.lineWidth = w; c.lineCap = dash ? 'butt' : 'round'; c.lineJoin = 'round'; c.setLineDash(dash || []); c.stroke(P(d)); }),
    /** draw only inside a shape */ C: (d, f) => { c.save(); c.clip(P(d)); f(); c.restore(); },
  };
}

const DRAW = {
  dryer: {
    name: 'Hair dryer', line: 'A heating coil, a fan and a motor behind one switch.', w: 1000, h: 760, len: .62, draw(T) {
      const { L, E, S } = T, barrel = 'M40 150 L250 56 L738 56 Q812 56 812 126 L812 304 Q812 376 738 376 L250 376 L40 282 Z', cap = rr(796, 96, 80, 240, 24), handle = 'M486 368 L692 368 L736 610 Q740 646 704 646 L596 646 Q560 646 556 612 Z';
      L('o', .14, barrel); L('o', .14, handle); L('o', .2, cap);
      for (let i = 0; i < 8; i++) { const y = 96 + i * 32; S('o', .3, 'M650 ' + y + 'L756 ' + (y + 26), 11); }
      const mot = rr(668, 140, 118, 124, 14); L('b', .3, mot); for (let x = 678; x < 782; x += 9) S('b', .26, 'M' + x + ' 150L' + x + ' 254', 3.5); E('b', .46, mot, 6); S('b', .5, 'M560 204L672 204', 9);
      const w1 = [], w2 = []; for (let x = 206; x <= 520; x += 5) { const a = (x - 206) / 11; w1.push([x, 214 + 66 * Math.sin(a)]); w2.push([x, 214 + 66 * Math.sin(a + 3.1416)]); }
      S('b', .3, poly(w2, true), 8); S('b', .58, poly(w1, true), 8);
      for (const x of [196, 358, 512]) { const m = rr(x, 110, 16, 208, 3); L('g', .22, m); E('g', .4, m, 4); }
      const sw = rr(556, 382, 76, 64, 9); L('o', .32, sw); E('o', .3, sw, 5); for (const [x, y] of [[572, 400], [616, 400], [572, 430], [616, 430]]) L('b', .6, circ(x, y, 7));
      S('b', .55, 'M440 270L440 336L574 400', 5); S('b', .55, 'M522 220Q590 300 640 392', 5); S('b', .5, 'M604 446L606 560L640 620', 5); S('b', .5, 'M586 446L584 560L612 622', 5);
      const cord = (x) => 'M' + (x) + ' 640C' + (x + 6) + ' 720 780 736 862 700C940 664 968 600 924 552';
      S('o', .2, cord(650), 26); S('o', .22, cord(650), 15); S('b', .5, cord(646), 4); S('b', .5, cord(656), 4);
      for (const [x, y] of [[286, 100], [286, 330], [436, 330], [740, 330]]) { L('b', .5, circ(x, y, 13)); S('k', .6, 'M' + (x - 8) + ' ' + (y - 3) + 'L' + (x + 8) + ' ' + (y + 3), 3); }
      for (let y = 124; y < 320; y += 22) S('b', .26, 'M802 ' + y + 'L864 ' + y, 3);
      E('o', .36, barrel, 11); E('o', .36, handle, 11); E('o', .32, cap, 8);
    },
  },
  scissors: {
    name: 'Scissors', line: 'Two blades on one screw. Close them before they go in.', w: 1000, h: 620, len: .46, draw(T) {
      const { L, E, S, c } = T, cx = 590, cy = 310;
      const half = (ang, sg) => {
        c.save(); c.translate(cx, cy); c.rotate(ang);
        const blade = 'M-30 -46C130 -52 290 -32 400 0L-30 24Z', shank = rr(-200, -30, 190, 48, 10), loop = ring(-330, 0, 128, 76, 88, 44);
        L('b', .3, blade); E('b', .46, blade, 7); S('b', .6, 'M-20 20L394 3', 5); L('b', .3, shank); E('b', .35, shank, 4);
        const ringI = ring(-330, 0, 112, 78, 74, 46); L('b', .28, ringI, 'evenodd'); L('o', .34, loop, 'evenodd'); E('o', .34, loop, 8, 'evenodd');
        c.restore();
      };
      half(-.245, 1); half(.245, -1);
      L('b', .5, circ(cx, cy, 30)); E('b', .55, circ(cx, cy, 30), 7); S('k', .55, 'M' + (cx - 16) + ' ' + cy + 'L' + (cx + 16) + ' ' + cy, 5); L('b', .2, circ(cx + 6, cy + 4, 38));
    },
  },
  camera: {
    name: 'Camera', line: 'A body, a zoom lens and one battery.', w: 1000, h: 640, len: .52, draw(T) {
      const { L, E, S } = T, body = rr(30, 120, 520, 420, 44), mount = rr(540, 150, 56, 360, 10), bar = rr(596, 160, 236, 340, 10), focus = rr(832, 130, 104, 400, 14), front = rr(936, 176, 50, 308, 12);
      L('o', .1, body); L('b', .2, mount); L('b', .2, bar); L('b', .16, focus); L('b', .22, front);
      const pcb = rr(96, 172, 230, 310, 8); L('g', .15, pcb); E('g', .3, pcb, 4);
      for (let i = 0; i < 16; i++) { const x = 110 + rnd(i, 1) * 190, y = 186 + rnd(i, 2) * 270, w = 14 + rnd(i, 3) * 30, h = 10 + rnd(i, 4) * 22; L('b', .34, rr(x, y, w, h, 2)); }
      for (let i = 0; i < 9; i++) S('g', .38, 'M' + (106 + i * 22) + ' 182L' + (106 + rnd(i, 5) * 40 + i * 22) + ' ' + (470 - rnd(i, 6) * 80), 2.4);
      const bat = rr(350, 190, 170, 156, 12); L('k', .34, bat); L('b', .2, bat); E('b', .4, bat, 6); L('k', .5, rr(520, 244, 16, 48, 3)); for (let y = 210; y < 330; y += 12) S('b', .2, 'M360 ' + y + 'L510 ' + y, 2);
      L('b', .28, rr(350, 380, 170, 120, 10)); E('b', .38, rr(350, 380, 170, 120, 10), 5); S('b', .42, 'M372 400L372 480M398 400L398 480', 4);
      for (let x = 604; x < 700; x += 9) S('o', .3, 'M' + x + ' 166L' + x + ' 494', 3.4);
      for (let x = 840; x < 930; x += 9) S('o', .34, 'M' + x + ' 136L' + x + ' 524', 3.6);
      for (const [x, ry, b] of [[712, 150, 26], [750, 148, 32], [790, 130, 20], [858, 168, 40], [890, 166, 30], [910, 160, 34], [960, 140, 24]]) { const l = lens(x, 320, ry, b); L('g', .22, l); E('g', .42, l, 5); }
      for (const y of [224, 416]) { L('b', .6, rr(742, y, 10, 70, 3)); L('b', .4, rr(766, y + 10, 8, 52, 3)); }
      S('g', .55, 'M546 160L546 480', 9); S('b', .4, 'M560 190L560 450', 3);
      const dial = circ(120, 178, 46); L('b', .36, dial); E('b', .5, dial, 6); for (let i = 0; i < 24; i++) { const a = i / 24 * 6.2832; S('b', .5, 'M' + (120 + Math.cos(a) * 36) + ' ' + (178 + Math.sin(a) * 36) + 'L' + (120 + Math.cos(a) * 46) + ' ' + (178 + Math.sin(a) * 46), 3); }
      L('b', .4, rr(230, 128, 110, 40, 6)); E('b', .5, rr(230, 128, 110, 40, 6), 5); L('b', .34, rr(4, 280, 30, 50, 8)); L('b', .34, rr(520, 120, 30, 30, 8));
      for (const [x, y] of [[60, 160], [60, 500], [500, 500], [330, 210], [330, 470]]) { L('b', .56, circ(x, y, 9)); }
      E('o', .3, body, 9); E('b', .38, bar, 6); E('b', .34, mount, 5);
    },
  },
  shoes: {
    name: 'Shoes', line: 'One pair: nails in the heels, a steel strip in each sole.', w: 1000, h: 760, len: .5, draw(T) {
      const { L, E, S, c } = T, out = 'M8 100C8 38 50 22 110 26C185 32 235 58 300 50C380 38 455 34 488 78C502 110 490 158 440 168C380 178 330 158 270 156C210 154 170 182 110 178C46 174 8 158 8 100Z';
      const shoe = (x, y, k, rot, fl) => {
        c.save(); c.translate(x, y); c.rotate(rot); c.scale(k * fl, k);
        const op = 'M40 100C40 70 66 56 106 58C148 60 190 76 232 90L322 90L322 112L232 112C190 126 148 142 106 144C66 146 40 130 40 100Z', up = new Path2D(); up.addPath(new Path2D(out)); up.addPath(new Path2D(op)); L('o', .16, out); L('o', .2, up, 'evenodd'); E('o', .4, out, 8); E('o', .3, op, 5); S('o', .3, 'M322 90L322 112', 6);
        const heel = rr(10, 46, 96, 108, 36); L('o', .36, heel); L('k', .1, heel); E('o', .3, heel, 5);
        const nails = []; for (let i = 0; i < 11; i++) { const a = 1.75 + i / 10 * 2.8; nails.push([64 + Math.cos(a) * 46, 100 + Math.sin(a) * 60]); }
        nails.forEach(([nx, ny], i) => S('b', .8, 'M' + nx + ' ' + ny + 'L' + (nx + .2) + ' ' + ny, 10 + (i % 3 === 0 ? 2 : 0)));
        for (const [nx, ny] of [[46, 100], [72, 100], [60, 76], [60, 124]]) S('b', .5, 'M' + nx + ' ' + ny + 'L' + (nx + .2) + ' ' + ny, 8);
        const sk = rr(140, 91, 126, 17, 8); L('b', .42, sk); E('b', .4, sk, 3); for (const x of [156, 200, 250]) L('b', .6, circ(x, 99.5, 4));
        for (let i = 0; i < 6; i++) { const ex = 300 + i * 22, ey = 100 - 14 - Math.sin(i / 5 * 1.6) * 2; S('b', .6, 'M' + ex + ' ' + (ey - 0) + 'L' + (ex + .2) + ' ' + ey, 9); S('b', .6, 'M' + ex + ' ' + (200 - ey) + 'L' + (ex + .2) + ' ' + (200 - ey), 9); }
        S('o', .36, 'M300 86L322 114L344 86L366 114L388 86L410 114', 5); S('o', .3, 'M300 114L322 86L344 114L366 86L388 114L410 86', 4);
        const tg = rr(300, 88, 150, 24, 12); L('o', .2, tg); E('o', .24, tg, 3);
        S('o', .4, 'M430 58C462 88 462 132 430 160', 3.4, [9, 6]); S('o', .3, 'M28 60C60 40 110 42 140 64', 3, [7, 6]);
        c.restore();
      };
      shoe(40, 44, 1.86, 0, 1); shoe(960, 716, 1.86, Math.PI, 1);
    },
  },
  umbrella: {
    name: 'Umbrella', line: 'Folded, with the strap done up.', w: 1000, h: 300, len: .82, draw(T) {
      const { L, E, S } = T, Y = 120, at = (t) => [100 + 560 * t, Y + 5 * Math.sin(t * 3)], wd = (t) => 8 + 150 * Math.pow(Math.sin(Math.PI * Math.min(1, t * .93)), .75) * (.7 + .3 * t), can = ribbon(at, wd, 50);
      const shaft = rr(60, Y - 9, 810, 18, 8); L('b', .22, shaft); E('b', .42, shaft, 5); L('b', .3, rr(14, Y - 16, 120, 32, 16)); S('b', .6, 'M20 ' + Y + 'L140 ' + Y, 8);
      L('o', .2, can); L('o', .14, ribbon(at, (t) => wd(t) * .7, 50));
      for (const o of [-.42, -.27, -.12, .05, .2, .36]) S('o', .3, track(at, 50, (t) => wd(t) * o), 5);
      for (const o of [-.34, -.18, 0, .16, .3]) S('b', .4, track(at, 50, (t) => wd(t) * o * .9), 2.6);
      E('o', .34, can, 8);
      const run = rr(640, Y - 30, 70, 60, 10); L('b', .34, run); E('b', .5, run, 6); S('b', .55, spring(720, Y, 796, Y, 6, 19), 3.4); L('b', .6, rr(760, Y - 24, 16, 48, 4));
      const strap = rr(420, Y - 92, 40, 184, 6); L('o', .32, strap); E('o', .3, strap, 4); L('b', .55, circ(440, Y, 15)); S('k', .5, 'M440 ' + (Y - 7) + 'L440 ' + (Y + 7), 4);
      const hook = 'M858 ' + Y + 'L896 ' + Y + 'A56 56 0 0 1 952 ' + (Y + 56) + 'L952 ' + (Y + 96); S('o', .14, hook, 54); S('o', .14, hook, 38); S('o', .14, hook, 22); S('b', .5, 'M858 ' + Y + 'L940 ' + Y, 9); L('b', .4, rr(852, Y - 24, 24, 48, 4));
    },
  },
  clock: {
    name: 'Alarm clock', line: 'A wound spring, a train of brass gears and two bells.', w: 880, h: 1000, len: .5, draw(T) {
      const { L, E, S, C } = T, X = 440, Y = 590, R = 340;
      for (const bx of [250, 630]) { const bell = 'M' + (bx - 150) + ' 268A150 150 0 0 1 ' + (bx + 150) + ' 268Z'; L('b', .24, bell); E('b', .46, bell, 7); S('b', .4, 'M' + bx + ' 140L' + bx + ' 268', 6); }
      S('b', .56, 'M440 300L440 178', 9); L('b', .6, circ(440, 164, 22)); S('b', .5, spring(440, 300, 440, 252, 4, 14), 4);
      for (const s of [-1, 1]) S('b', .4, 'M' + (440 + s * 230) + ' 860L' + (440 + s * 290) + ' 956', 30);
      const cs = ring(X, Y, R, R - 34); L('b', .16, cs, 'evenodd'); E('b', .46, cs, 9, 'evenodd');
      const gl = circ(X, Y, R - 40); L('g', .12, gl); E('g', .42, gl, 5); L('o', .08, circ(X, Y, R - 50));
      const G = (x, y, r, n, rot) => { const g = gear(x, y, r, n, .11, rot); L('b', .26, g); E('b', .42, g, 3.5); for (let i = 0; i < 5; i++) { const a = rot + i * 1.2566; S('b', .32, 'M' + x + ' ' + y + 'L' + (x + Math.cos(a) * r * .78) + ' ' + (y + Math.sin(a) * r * .78), 5); } L('b', .6, circ(x, y, 12)); };
      G(X, Y, 112, 26, .1); G(237, 660, 110, 24, .3); G(594, 634, 72, 17, .2); G(642, 742, 50, 13, 0); G(300, 490, 66, 16, .6);
      const bal = ring(400, 812, 86, 72); L('b', .3, bal, 'evenodd'); E('b', .5, bal, 5, 'evenodd'); for (let i = 0; i < 3; i++) { const a = i * 2.0944 + .4; S('b', .45, 'M400 812L' + (400 + Math.cos(a) * 80) + ' ' + (812 + Math.sin(a) * 80), 5); }
      const hs = []; for (let i = 0; i <= 60; i++) { const a = i / 60 * 17, r = 8 + i / 60 * 54; hs.push([400 + Math.cos(a) * r, 812 + Math.sin(a) * r]); } S('b', .5, poly(hs, true), 2.6);
      const ms = []; for (let i = 0; i <= 90; i++) { const a = i / 90 * 24, r = 10 + i / 90 * 70; ms.push([237 + Math.cos(a) * r, 660 + Math.sin(a) * r]); } S('b', .4, poly(ms, true), 3);
      L('b', .46, poly([[560, 804], [606, 784], [614, 800], [574, 826], [556, 828]])); S('b', .5, 'M590 800L486 812', 4);
      S('b', .6, 'M440 590L352 500', 17); S('b', .6, 'M440 590L518 404', 12); S('b', .32, 'M440 590L560 660', 6); L('b', .66, circ(X, Y, 22));
      for (const [x, y] of [[X, Y - R + 46], [X, Y + R - 46], [X - R + 46, Y], [X + R - 46, Y]]) L('b', .28, circ(x, y, 12));
    },
  },
  charger: {
    name: 'Charger', line: 'A wall plug with a USB cable, coiled.', w: 1000, h: 760, len: .42, draw(T) {
      const { L, E, S, C } = T, bx = 150, by = 60, bw = 380, bh = 340, brick = rr(bx, by, bw, bh, 38);
      L('o', .16, brick);
      for (const y of [140, 276]) { const pr = rr(36, y, 116, 44, 5); L('b', .48, pr); E('b', .5, pr, 5); L('b', .04, el(70, y + 22, 14, 9)); L('k', .2, rr(60, y + 10, 16, 24, 3)); }
      const pcb = rr(184, 90, 330, 276, 14); L('g', .14, pcb); E('g', .32, pcb, 4);
      const tr = rr(214, 120, 158, 124, 10); L('k', .36, tr); L('o', .16, tr); for (let x = 224; x < 366; x += 10) S('b', .36, 'M' + x + ' 128L' + x + ' 236', 5); E('b', .4, tr, 5);
      for (const [x, y] of [[392, 290], [450, 290]]) { const cp = rr(x, y, 50, 86, 14); L('b', .3, cp); E('b', .46, cp, 6); L('k', .34, rr(x + 6, y + 6, 38, 12, 4)); }
      for (let i = 0; i < 14; i++) L('b', .42, rr(214 + rnd(i, 1) * 150, 270 + rnd(i, 2) * 84, 14 + rnd(i, 3) * 20, 8 + rnd(i, 4) * 10, 2));
      for (let i = 0; i < 6; i++) S('g', .4, 'M' + (200 + i * 40) + ' 364L' + (230 + i * 44) + ' ' + (300 - rnd(i, 7) * 40) + 'L' + (360 + i * 20) + ' 260', 2.6);
      const port = rr(446, 156, 100, 120, 6); L('b', .26, port); E('b', .5, port, 6); L('o', .34, rr(456, 200, 70, 28, 3)); for (const y of [168, 254]) L('b', .5, rr(478, y, 20, 8, 2));
      for (const [x, y] of [[172, 78], [510, 78], [172, 382], [510, 382]]) { L('b', .5, circ(x, y, 9)); }
      E('o', .36, brick, 11);
      const P = (t) => { const u = 1 - t; return [u * u * u * 540 + 3 * u * u * t * 940 + 3 * u * t * t * 960 + t * t * t * 640, u * u * u * 220 + 3 * u * u * t * 190 + 3 * u * t * t * 560 + t * t * t * 610]; };
      const cab = 'M540 220C940 190 960 560 640 610C470 636 420 520 520 508C600 498 700 550 700 650C700 716 600 724 574 690';
      S('o', .18, cab, 30); S('o', .2, cab, 19); S('o', .18, cab, 9); S('b', .5, 'M542 214C930 182 950 554 636 604C474 630 424 522 522 512C598 504 694 552 696 650C698 710 604 716 580 688', 3.6);
      const plug = rr(466, 650, 124, 72, 8); L('b', .26, plug); E('b', .5, plug, 7); L('o', .3, rr(400, 660, 70, 52, 10)); L('b', .42, rr(498, 672, 70, 14, 3)); L('b', .42, rr(498, 692, 70, 14, 3)); L('b', .3, circ(420, 685, 0.1));
    },
  },
  banana: {
    name: 'Banana', line: 'One banana, for the journey.', w: 1000, h: 520, len: .54, draw(T) {
      const { L, E, S } = T, at = (t) => { const u = 1 - t; return [u * u * 60 + 2 * u * t * 430 + t * t * 950, u * u * 100 + 2 * u * t * 600 + t * t * 230]; }, wd = (t) => 40 + 160 * Math.pow(Math.sin(Math.PI * Math.min(1, Math.max(0, (t - .03) / .94))), .6);
      const peel = ribbon(at, wd, 60); L('o', .24, peel); L('o', .2, ribbon(at, (t) => wd(t) * .78, 60)); L('o', .16, ribbon(at, (t) => wd(t) * .5, 60)); L('k', .1, ribbon(at, (t) => wd(t) * .2, 60)); E('o', .36, peel, 11);
      for (const o of [-.34, -.16, .12, .3]) S('o', .26, track(at, 60, (t) => wd(t) * o), 3.5);
      for (let i = 0; i < 22; i++) { const t = .12 + i / 22 * .78, q = at(t); S('k', .5, 'M' + q[0] + ' ' + (q[1] + (rnd(i, 3) - .5) * 6) + 'L' + (q[0] + .2) + ' ' + (q[1] + (rnd(i, 3) - .5) * 6), 5); }
      const a = at(0), b = at(.07); S('o', .3, 'M' + a[0] + ' ' + a[1] + 'L' + b[0] + ' ' + b[1], 34); L('k', .3, circ(a[0] + 2, a[1] - 2, 20)); const e = at(1); L('k', .42, circ(e[0], e[1], 15));
    },
  },
  bottle: {
    name: 'Bottle', line: 'Glass, half full, with a steel cap.', w: 300, h: 1000, len: .6, draw(T) {
      const { L, E, S, C } = T, body = 'M104 104L196 104L196 232C248 258 262 300 262 360L262 942Q262 984 220 984L80 984Q38 984 38 942L38 360C38 300 52 258 104 232Z';
      L('g', .14, body); C(body, () => { L('o', .2, 'M30 430L270 430L270 990L30 990Z'); S('o', .5, 'M34 430Q150 444 266 430', 6); L('o', .16, rr(30, 560, 240, 190, 0)); });
      for (const [x, y, r] of [[120, 520, 7], [170, 620, 5], [100, 800, 9], [180, 880, 6], [140, 470, 4]]) S('g', .4, 'M' + (x + r) + ' ' + y + 'A' + r + ' ' + r + ' 0 1 0 ' + (x - r) + ' ' + y + 'A' + r + ' ' + r + ' 0 1 0 ' + (x + r) + ' ' + y, 2.4);
      E('g', .26, body, 30); E('g', .46, body, 13); S('g', .34, 'M70 940Q150 968 230 940', 5); S('g', .26, 'M104 232L196 232', 5);
      const cap = rr(94, 16, 112, 100, 14); L('b', .34, cap); E('b', .5, cap, 8); for (let x = 104; x < 200; x += 10) S('b', .3, 'M' + x + ' 26L' + x + ' 106', 3.4); L('b', .3, rr(98, 112, 104, 34, 6)); for (let x = 112; x < 196; x += 24) S('b', .5, 'M' + x + ' 114L' + x + ' 144', 5); S('b', .4, 'M94 70L206 70', 4);
    },
  },
  torch: {
    name: 'Torch', line: 'Two cells and a spring inside an aluminium tube.', w: 1000, h: 250, len: .58, draw(T) {
      const { L, E, S } = T, tube = rr(110, 52, 640, 146, 22), head = 'M738 34L800 34L850 6L968 6L968 244L850 244L800 216L738 216Z', tail = rr(30, 70, 100, 110, 24);
      L('b', .2, tube); L('b', .22, head); L('b', .3, tail);
      for (let x = 170; x < 690; x += 16) { S('b', .2, 'M' + x + ' 54L' + x + ' 68', 4); S('b', .2, 'M' + x + ' 182L' + x + ' 196', 4); }
      for (const x of [196, 430]) { const bt = rr(x, 72, 210, 106, 14); L('k', .34, bt); L('b', .14, bt); E('b', .4, bt, 6); L('k', .5, rr(x + 210, 106, 16, 38, 4)); S('o', .4, 'M' + (x + 28) + ' 96L' + (x + 28) + ' 154', 14); }
      S('b', .56, spring(132, 125, 194, 125, 7, 34), 4.5); S('b', .56, spring(642, 125, 790, 125, 7, 34), 4.5);
      const refl = 'M800 58L954 26L954 224L800 192Z'; L('b', .16, refl); E('b', .34, refl, 4); for (let i = 1; i < 7; i++) S('b', .22, 'M800 ' + (58 + i * 22) + 'L954 ' + (26 + i * 33), 2.4);
      L('b', .46, rr(778, 106, 26, 38, 4)); L('g', .36, rr(782, 110, 16, 30, 3)); const gl = el(962, 125, 14, 112); L('g', .4, gl); E('g', .5, gl, 4);
      S('b', .36, 'M740 40L740 210M752 40L752 210M764 40L764 210', 4); L('o', .44, circ(80, 125, 26)); E('o', .4, circ(80, 125, 26), 6);
      E('b', .4, tube, 7); E('b', .4, head, 6); E('b', .4, tail, 6); S('b', .5, 'M34 125L10 125', 6);
    },
  },
  notebook: {
    name: 'Notebook', line: 'Paper pages on a wire spiral.', w: 760, h: 1000, len: .5, draw(T) {
      const { L, E, S } = T, cover = new Path2D(), pages = new Path2D(); cover.addPath(rr(20, 10, 720, 980, 26)); pages.addPath(rr(56, 24, 672, 952, 16));
      for (let i = 0; i < 17; i++) { const y = 66 + i * 55.5; cover.moveTo(56, y); cover.ellipse(48, y, 9, 9, 0, 0, 6.2832); pages.moveTo(78, y); pages.ellipse(70, y, 9, 9, 0, 0, 6.2832); }
      L('o', .16, cover, 'evenodd'); L('o', .34, pages, 'evenodd'); L('k', .07, pages, 'evenodd'); E('o', .34, rr(20, 10, 720, 980, 26), 10);
      L('k', .08, rr(56, 24, 70, 952, 10)); for (let i = 0; i < 26; i++) S('o', .13, 'M' + (684 + i * 1.7) + ' 40L' + (684 + i * 1.7) + ' 960', 1.6);
      for (let i = 0; i < 17; i++) { const y = 66 + i * 55.5; S('b', .62, 'M2 ' + y + 'C44 ' + (y - 24) + ' 88 ' + (y - 24) + ' 92 ' + y + 'C88 ' + (y + 22) + ' 44 ' + (y + 22) + ' 2 ' + y, 7.5); }
      const band = rr(540, -10, 30, 1020, 0); L('o', .3, band); E('o', .3, band, 4);
      const pen = rr(636, 150, 52, 720, 24); L('b', .18, pen); E('b', .46, pen, 6); S('b', .55, spring(662, 200, 662, 420, 9, 12), 3); L('b', .5, rr(654, 240, 16, 30, 4)); L('k', .3, rr(646, 800, 32, 60, 10));
    },
  },
  padlock: {
    name: 'Padlock', line: 'A brass body, a steel shackle and one key.', w: 640, h: 1000, len: .4, draw(T) {
      const { L, E, S, C } = T, body = rr(60, 410, 520, 540, 44), shackle = 'M170 424L170 260C170 70 470 70 470 260L470 424';
      S('b', .26, shackle, 62); S('b', .26, shackle, 42); S('b', .3, shackle, 22); L('b', .3, body); L('o', .12, body); L('k', .12, body); E('b', .52, body, 14);
      for (const [x, y] of [[100, 450], [540, 450], [100, 910], [540, 910]]) { L('b', .5, circ(x, y, 15)); S('k', .5, 'M' + (x - 9) + ' ' + y + 'L' + (x + 9) + ' ' + (y + 3), 3); }
      [220, 270, 320, 370, 420].forEach((x, i) => { const h1 = 46 + i % 2 * 10, h2 = 70 + (i * 37 % 40); S('b', .5, spring(x, 444, x, 496, 5, 11), 3.4); L('b', .5, rr(x - 13, 496, 26, h1, 3)); L('b', .4, rr(x - 13, 496 + h1, 26, h2, 3)); });
      const cyl = rr(200, 676, 240, 190, 30); L('k', .24, cyl); E('b', .44, cyl, 6); L('k', .66, circ(320, 740, 52)); L('k', .5, rr(302, 744, 36, 90, 10)); L('b', .3, rr(194, 452, 40, 26, 5)); L('b', .3, rr(406, 452, 40, 26, 5));
    },
  },
  apple: {
    name: 'Apple', line: 'One apple, with the seeds still in.', w: 800, h: 840, len: .28, draw(T) {
      const { L, E, S, c } = T, skin = 'M400 178C280 84 70 148 70 420C70 630 200 796 330 796C372 796 382 780 400 780C418 780 428 796 470 796C600 796 730 630 730 420C730 148 520 84 400 178Z';
      L('o', .2, skin); c.save(); c.translate(400, 440); c.scale(.86, .86); c.translate(-400, -440); L('o', .2, skin); c.restore(); E('o', .4, skin, 14);
      for (let i = 0; i < 12; i++) { const a = -.7 + i / 11 * 4.4; S('o', .14, 'M' + (400 + Math.cos(a) * 80) + ' ' + (470 + Math.sin(a) * 120) + 'L' + (400 + Math.cos(a) * 270) + ' ' + (470 + Math.sin(a) * 290), 3.4); }
      const core = 'M400 250C324 330 322 580 400 670C478 580 476 330 400 250Z'; L('o', .3, core); L('k', .16, core); E('o', .42, core, 7);
      [[368, 390, -.3], [432, 390, .3], [362, 480, -.2], [438, 480, .2], [400, 560, 0]].forEach(([x, y, r]) => { const sd = el(x, y, 12, 24, r); L('k', .6, sd); });
      S('o', .4, 'M400 180C410 130 426 96 452 60', 20); L('k', .34, circ(400, 190, 22));
    },
  },
  phones: {
    name: 'Headphones', line: 'A folded band, two ear cups and a plug.', w: 1000, h: 900, len: .48, draw(T) {
      const { L, E, S } = T, band = 'M176 500C172 90 828 90 824 500';
      S('o', .14, band, 64); S('o', .14, band, 44); S('o', .14, band, 24); S('b', .4, band, 12); S('b', .3, 'M176 500C172 90 828 90 824 500', 3);
      for (const x of [176, 824]) { L('b', .4, rr(x - 24, 340, 48, 72, 10)); E('b', .5, rr(x - 24, 340, 48, 72, 10), 5); S('b', .46, 'M' + x + ' 410L' + x + ' 520', 22); }
      for (const [x, y] of [[176, 620], [824, 620]]) {
        const sh = el(x, y, 124, 168); L('o', .2, sh); E('o', .4, sh, 12); const cu = ring(x, y, 104, 70, 148, 112); L('o', .3, cu, 'evenodd'); E('o', .26, cu, 6, 'evenodd');
        const mg = ring(x, y, 70, 40, 100, 58); L('b', .34, mg, 'evenodd'); E('b', .48, mg, 6, 'evenodd'); L('g', .16, el(x, y, 66, 94)); for (let i = 0; i < 5; i++) S('b', .44, 'M' + (x - 32 + i * 5) + ' ' + (y - 40) + 'L' + (x - 32 + i * 5) + ' ' + (y + 40), 2.4);
        const co = circ(x, y, 34); L('b', .4, co); E('b', .5, co, 5); L('b', .4, rr(x + (x < 500 ? -112 : 60), y + 70, 52, 58, 6));
      }
      const cab = 'M168 782C150 866 324 884 404 822C470 770 610 874 676 826'; S('o', .2, cab, 22); S('o', .22, cab, 12); S('b', .5, cab, 3.4);
      const jk = rr(676, 800, 120, 52, 10); L('b', .3, jk); E('b', .5, jk, 6); S('b', .5, 'M676 826L640 826', 14); const tip = rr(796, 810, 104, 32, 16); L('b', .36, tip); E('b', .5, tip, 5);
      for (const x of [834, 862]) S('k', .6, 'M' + x + ' 812L' + x + ' 840', 7); L('o', .4, rr(700, 802, 40, 48, 8));
    },
  },
};
DRAW.dryer.key = 'dryer';

/** The two bags, drawn on their long side: A along the belt, B across it. The zip, the frame and the straps are seen through everything else. */
const BAGS = [
  /* the case: a hard shell with an aluminium frame, a zip all round, a trolley handle, two wheels at the far end */
  (T, A, B) => {
    const { L, E, S, C, c } = T, u = B / 1000, rw = B * .034, shell = rr(0, 0, A, B, B * .05), inner = rr(rw, rw, A - rw * 2, B - rw * 2, B * .03), rail = new Path2D();
    rail.addPath(new Path2D(shell)); rail.addPath(inner);
    L('o', .08, shell); L('o', .06, rr(B * .06, B * .06, A - B * .12, B - B * .12, B * .03));
    for (const y of [.16, .3, .44, .58, .72, .86]) S('o', .05, 'M' + (A * .02) + ' ' + (B * y) + 'L' + (A * .98) + ' ' + (B * y), B * .05);
    L('b', .13, rail, 'evenodd'); E('b', .24, rail, rw * .5, 'evenodd');
    for (const [x, y, fx, fy] of [[0, 0, 1, 1], [A, 0, -1, 1], [0, B, 1, -1], [A, B, -1, -1]]) { const w = rw * 2.6, cb = rr(fx > 0 ? x : x - w, fy > 0 ? y : y - w, w, w, rw * .8); L('b', .2, cb); E('b', .3, cb, rw * .4); for (const [dx, dy] of [[.9, .9], [2.5, .9], [.9, 2.5]]) L('b', .62, circ(x + fx * rw * dx + (fx < 0 ? 0 : 0), y + fy * rw * dy, rw * .2)); }
    const zi = B * .085, zip = rr(zi, zi, A - zi * 2, B - zi * 2, B * .03);
    S('o', .1, zip, B * .034); S('b', .36, zip, B * .012, [B * .006, B * .007]); S('b', .4, rr(A * .38, B - zi - B * .02, B * .05, B * .04, B * .01), B * .006);
    const seam = rr(B * .14, B * .14, A - B * .28, B - B * .28, B * .02); S('o', .2, seam, B * .0035, [B * .014, B * .01]);
    for (const x of [.2, .66]) { const h = rr(A * x, -B * .004, A * .08, B * .05, B * .006); L('b', .36, h); E('b', .4, h, B * .005); for (let i = 0; i < 4; i++) L('b', .6, circ(A * x + A * .08 * (.14 + i * .24), B * .025, B * .006)); }
    const y1 = B * .37, y2 = B * .63, tw = B * .03, x0 = A * .06, x1 = A * .8;
    for (const y of [y1, y2]) { const o = rr(x0, y - tw / 2, x1 - x0, tw, tw * .3), n = rr(x0 + A * .04, y - tw * .3, x1 - x0 - A * .3, tw * .6, tw * .2); L('b', .16, o); E('b', .36, o, tw * .3); L('b', .12, n); E('b', .34, n, tw * .2); for (const x of [.3, .5, .7]) S('b', .4, 'M' + (A * x) + ' ' + (y - tw * .5) + 'L' + (A * x) + ' ' + (y + tw * .5), B * .004); }
    const bar = rr(x0 - A * .012, y1 - tw, A * .026, y2 - y1 + tw * 2, 8); L('o', .32, bar); E('o', .34, bar, B * .006); L('b', .5, rr(x0 - A * .005, (y1 + y2) / 2 - tw * .6, A * .012, tw * 1.2, 4));
    const pl = rr(x1, y1 - tw * 1.5, A * .04, y2 - y1 + tw * 3, 6); L('b', .34, pl); E('b', .42, pl, B * .006); for (const [dx, y] of [[.3, y1 - tw * .9], [.7, y1 - tw * .9], [.3, y2 + tw * .9], [.7, y2 + tw * .9]]) L('b', .64, circ(x1 + A * .04 * dx, y, B * .007));
    for (const y of [.3, .62]) { const b = rr(A * .04, B * (y - .02), A * .42, B * .04, B * .004); L('o', .2, b); E('o', .3, b, B * .004); S('o', .4, 'M' + (A * .05) + ' ' + (B * y) + 'L' + (A * .45) + ' ' + (B * y), B * .003, [B * .01, B * .008]); const bk = rr(A * .41, B * (y - .03), A * .036, B * .06, B * .008); S('b', .55, bk, B * .006); S('b', .5, 'M' + (A * .428) + ' ' + (B * (y - .03)) + 'L' + (A * .428) + ' ' + (B * (y + .03)), B * .005); }
    const mesh = rr(A * .5, B * .12, A * .45, B * .76, B * .015); L('g', .04, mesh); E('g', .14, mesh, B * .004); const hm = [], step = B * .022; for (let x = A * .5; x < A * .95; x += step) hm.push('M' + f1(x) + ' ' + f1(B * .12) + 'L' + f1(x) + ' ' + f1(B * .88)); for (let y = B * .12; y < B * .88; y += step) hm.push('M' + f1(A * .5) + ' ' + f1(y) + 'L' + f1(A * .95) + ' ' + f1(y)); C(mesh, () => S('g', .08, hm.join(''), B * .0022));
    S('b', .4, 'M' + (A * .5) + ' ' + (B * .12) + 'L' + (A * .5) + ' ' + (B * .88), B * .008, [B * .004, B * .005]); L('o', .22, rr(A * .5 + B * .02, B * .2, A * .06, B * .09, B * .006));
    const lk = rr(A * .53, B * .93, A * .05, B * .045, B * .008); L('b', .3, lk); E('b', .42, lk, B * .005); for (let i = 0; i < 3; i++) { const cx = A * .538 + i * A * .015; S('b', .6, circ(cx, B * .952, B * .011), B * .003); S('k', .4, 'M' + cx + ' ' + (B * .945) + 'L' + cx + ' ' + (B * .959), B * .003); }
    for (const y of [.075, .925]) for (const dx of [-.026, .026]) { const x = A - B * .07 + A * dx * .6, h = B * .085, w = B * .05, wh = rr(x - w / 2, B * y - h / 2, w, h, w * .45); L('o', .3, wh); E('o', .4, wh, B * .01); S('b', .56, 'M' + x + ' ' + (B * y - h * .8) + 'L' + x + ' ' + (B * y + h * .8), B * .008); L('b', .5, circ(x, B * y, B * .012)); }
    for (const y of [.075, .925]) S('b', .34, 'M' + (A - B * .13) + ' ' + (B * y - B * .06) + 'L' + (A - B * .13) + ' ' + (B * y + B * .06), B * .006);
  },
  /* the rucksack, lying on its back: a padded back panel with two stays, shoulder straps, zips, buckled straps, a mesh pocket */
  (T, A, B) => {
    const { L, E, S, C } = T, body = rr(0, 0, A, B, B * .17), back = rr(A * .05, B * .08, A * .74, B * .84, B * .09), q = (v) => B * v;
    L('o', .09, body); L('o', .07, rr(q(.03), q(.03), A - q(.06), B - q(.06), B * .15)); E('o', .24, body, q(.014));
    L('o', .1, back); E('o', .2, back, q(.008)); for (let i = 0; i < 6; i++) { const ch = rr(A * (.08 + i * .118), B * .13, A * .1, B * .74, B * .045); L('o', .06, ch); E('o', .24, ch, q(.006)); }
    for (const y of [.36, .64]) { const st = rr(A * .06, B * y - q(.011), A * .86, q(.022), q(.011)); L('b', .16, st); E('b', .4, st, q(.005)); for (const x of [.09, .47, .91]) L('b', .62, circ(A * x, B * y, q(.009))); }
    for (const s of [-1, 1]) { const y0 = B * (.5 + s * .3), y1 = B * (.5 + s * .4), band = 'M' + (A * .9) + ' ' + y0 + 'C' + (A * .66) + ' ' + (y0 + s * q(.04)) + ' ' + (A * .44) + ' ' + (y1 - s * q(.06)) + ' ' + (A * .16) + ' ' + (y1 - s * q(.02)) + 'C' + (A * .1) + ' ' + y1 + ' ' + (A * .04) + ' ' + (y1 + s * q(.04)) + ' ' + (-A * .02) + ' ' + (y1 + s * q(.08));
      S('o', .15, band, q(.09)); S('o', .15, band, q(.062)); S('o', .3, band, q(.004), [q(.016), q(.012)]);
      const bk = rr(A * .42, y1 - s * q(.035) - q(.03), q(.07), q(.06), q(.008)); L('b', .24, bk); S('b', .56, bk, q(.006)); S('b', .5, 'M' + (A * .42 + q(.035)) + ' ' + (y1 - s * q(.035) - q(.03)) + 'L' + (A * .42 + q(.035)) + ' ' + (y1 - s * q(.035) + q(.03)), q(.006));
      const bx = rr(A * .86, y0 - q(.03), q(.06), q(.06), q(.004)); S('o', .4, bx, q(.004)); S('o', .36, 'M' + (A * .86) + ' ' + (y0 - q(.03)) + 'L' + (A * .86 + q(.06)) + ' ' + (y0 + q(.03)) + 'M' + (A * .86 + q(.06)) + ' ' + (y0 - q(.03)) + 'L' + (A * .86) + ' ' + (y0 + q(.03)), q(.004)); }
    const lid = new Path2D(); lid.moveTo(A * .3, B * .16); lid.bezierCurveTo(A * .5, B * .06, A * .78, B * .08, A * .96, B * .2); lid.lineTo(A * .96, B * .8); lid.bezierCurveTo(A * .78, B * .92, A * .5, B * .94, A * .3, B * .84);
    S('o', .1, lid, q(.05)); S('b', .4, lid, q(.014), [q(.007), q(.008)]); L('b', .5, rr(A * .3 - q(.012), B * .16 - q(.01), q(.04), q(.028), q(.006)));
    const pk = rr(A * .6, B * .3, A * .3, B * .4, B * .06); L('o', .1, pk); E('o', .24, pk, q(.008)); S('b', .36, 'M' + (A * .62) + ' ' + (B * .4) + 'C' + (A * .7) + ' ' + (B * .3) + ' ' + (A * .82) + ' ' + (B * .3) + ' ' + (A * .88) + ' ' + (B * .4), q(.012), [q(.006), q(.007)]); L('b', .5, rr(A * .875, B * .39, q(.03), q(.024), q(.006)));
    for (const x of [.4, .64, .85]) { const sx = A * x, sb = rr(sx - q(.02), 0, q(.04), B, 0); L('o', .16, sb); E('o', .26, sb, q(.006)); for (const y of [.08, .9]) { const a = rr(sx - q(.03), B * y - q(.025), q(.06), q(.05), q(.008)); L('b', .3, a); E('b', .5, a, q(.006)); S('b', .5, spring(sx, B * y - q(.02), sx, B * y + q(.02), 3, q(.012)), q(.003)); } }
    S('o', .3, 'M' + (A * .94) + ' 0C' + (A * .98) + ' ' + (-B * .02) + ' ' + (A * 1.02) + ' ' + (B * .06) + ' ' + (A * .98) + ' ' + (B * .16), B * .02);
    const mesh = rr(A * .5, B * .72, A * .42, B * .24, B * .04); L('g', .1, mesh); E('g', .26, mesh, q(.005)); const hm = []; for (let x = A * .5; x < A * .92; x += q(.02)) hm.push('M' + f1(x) + ' ' + f1(B * .72) + 'L' + f1(x) + ' ' + f1(B * .96)); for (let y = B * .72; y < B * .96; y += q(.02)) hm.push('M' + f1(A * .5) + ' ' + f1(y) + 'L' + f1(A * .92) + ' ' + f1(y)); C(mesh, () => S('g', .16, hm.join(''), q(.002)));
    for (const [x, y] of [[.2, .26], [.52, .5], [.3, .76], [.74, .2]]) { S('o', .36, 'M' + (A * x) + ' ' + (B * y) + 'C' + (A * (x + .02)) + ' ' + (B * (y + .06)) + ' ' + (A * (x - .02)) + ' ' + (B * (y + .1)) + ' ' + (A * x) + ' ' + (B * (y + .15)), q(.004)); L('b', .56, rr(A * x - q(.009), B * (y + .14), q(.018), q(.034), q(.005))); }
    for (const [x, y] of [[.06, .14], [.06, .86], [.78, .14], [.78, .86], [.5, .08]]) L('b', .6, circ(A * x, B * y, q(.009)));
  },
];

const ALIAS = { hairdryer: 'dryer', scissor: 'scissors', shoe: 'shoes', alarmclock: 'clock', headphones: 'phones', headphone: 'phones', book: 'notebook', flashlight: 'torch', lock: 'padlock', plug: 'charger' };
/* Where each thing lies, as [x, y, turn in degrees]: x and y in parts of the width and the height. The last room of the height is left for the name. */
const SLOTS = {
  wide: [[[.15, .2, -6], [.36, .1, 14], [.43, .33, -8], [.18, .39, 2], [.57, .29, -16], [.8, .27, 8], [.66, .42, 6], [.7, .1, -4], [.92, .42, 0]], [[.15, .27, 78], [.4, .14, -8], [.36, .38, -12], [.6, .38, 20], [.72, .18, 0], [.84, .38, 6], [.58, .12, 30]]],
  tall: [[[.33, 0.12, -8], [.76, 0.16, 24], [.62, 0.32, -6], [.3, 0.42, 84], [.5, 0.51, -80], [.75, 0.60, 8], [.28, 0.70, -12], [.6, 0.77, -20], [.8, 0.80, 0]], [[.3, 0.16, 70], [.62, 0.16, -8], [.36, 0.42, -12], [.72, 0.44, 20], [.3, 0.68, 0], [.7, 0.70, 6], [.5, 0.58, 30]]],
};

export function mount(root, options = {}) {
  let o = { heading: 'What is in the bag', things: '', names: '', lines: '', start: 0, exposure: 50, ...options }, W = 0, H = 0, R = 1, tall = false, dark = false, gen = 0, beat = 0, last = 0, near = true, gone = false, ready = false;
  let items = [], bagCv = [null, null], p = 0, tp = 0, pv = 0, sel = -1, drag = null, dim = 0, dimT = 0, ex = 1.5, ground = [251, 251, 249], bw = 0, bh = 0, bx0 = 0, pitch = 0, U = 0, live = '';
  const q = (k) => root.querySelector('.mt-through-the-scanner__' + k), cv = root.querySelector('canvas'), c = cv.getContext('2d'), headEl = q('head'), nameEl = q('name'), lineEl = q('line'), list = q('list'), say = q('live'), still = matchMedia('(prefers-reduced-motion: reduce)'), stop = new AbortController();
  const probe = document.createElement('canvas'); probe.width = probe.height = 1; const pc = probe.getContext('2d', { willReadFrequently: true });
  const rgbOf = (css) => { pc.clearRect(0, 0, 1, 1); pc.fillStyle = '#fbfbf9'; pc.fillStyle = css; pc.fillRect(0, 0, 1, 1); const d = pc.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2]]; };
  const colours = () => { const e = document.createElement('i'); root.append(e); e.style.color = 'var(--ground)'; ground = rgbOf(getComputedStyle(e).color); e.remove(); dark = (ground[0] * .299 + ground[1] * .587 + ground[2] * .114) / 255 < .5; ex = .5 + Math.max(0, Math.min(100, +o.exposure)) / 50; };
  const on = (el, k, f, opt) => el.addEventListener(k, f, { signal: stop.signal, ...opt });

  /** The things of both bags, from the three lists. A slash in the list of things is where the rucksack starts. */
  function parse() {
    const key = (s) => { const k = s.toLowerCase().replace(/[^a-z]/g, ''); return DRAW[k] ? k : ALIAS[k] || ''; }, cut = (s, sep) => String(s || '').split(sep).map((v) => v.trim());
    const halves = String(o.things || '').split('/'), flat = [], names = cut(o.names, ','), lines = cut(o.lines, '|'); let at = 0, split = -1;
    halves.forEach((h, hi) => { for (const w of h.split(',')) { if (!w.trim()) continue; const k = key(w), i = at++; if (k) flat.push({ key: k, name: names[i] || DRAW[k].name, line: lines[i] || DRAW[k].line, half: hi }); } });
    const two = halves.length > 1; let cs = flat.filter((t) => (two ? t.half === 0 : true)), rs = flat.filter((t) => (two ? t.half > 0 : false));
    if (!two) { rs = flat.slice(8); cs = flat.slice(0, 8); }
    cs = cs.slice(0, 9); rs = rs.slice(0, 7); items = [...cs.map((t, i) => ({ ...t, bag: 0, slot: i })), ...rs.map((t, i) => ({ ...t, bag: 1, slot: i }))]; items.forEach((t, i) => { t.i = i; t.s = .5; t.st = .5; });
    if (sel >= items.length) sel = -1;
  }

  /** The belt, the bags and where things lie are all worked out from the size. */
  function geo() {
    tall = W / H < .9; U = tall ? Math.min(W * 1.3, H * .66) : Math.min(H * 1.08, W * .7); bx0 = -W * .02; bw = W * .965; bh = H * 1.05; pitch = W * .99;
    const spread = tall ? W : Math.min(W, U * 2.3), place = SLOTS[tall ? 'tall' : 'wide'];
    for (const t of items) { const d = DRAW[t.key], s = place[t.bag][t.slot] || place[t.bag][0], rot = s[2] * Math.PI / 180, k = d.len * U / Math.max(d.w, d.h), cw = Math.abs(Math.cos(rot)) * d.w + Math.abs(Math.sin(rot)) * d.h, ch = Math.abs(Math.sin(rot)) * d.w + Math.abs(Math.cos(rot)) * d.h; t.rot = rot; t.k = k; t.w = Math.ceil(cw * k + 8); t.h = Math.ceil(ch * k + 8); t.x = W / 2 + (s[0] - .5) * spread; t.y = s[1] * H; }
  }

  /** Every picture is painted once into a bitmap of its own, in slices, and then only moved about. */
  function* jobs(g) {
    const Rb = Math.min(R, 1.5), base = dark ? '#000' : '#fff', mis = 1.5;
    for (let b = 0; b < 2; b++) {
      const k = document.createElement('canvas'); k.width = Math.ceil(bw * Rb); k.height = Math.ceil(bh * Rb); const x = k.getContext('2d'); x.fillStyle = base; x.fillRect(0, 0, k.width, k.height); x.scale(Rb, Rb);
      if (tall) { x.translate(bw, 0); x.rotate(Math.PI / 2); } const T = tools(x, ex, dark, mis); BAGS[b](T, tall ? bh : bw, tall ? bw : bh); bagCv[b] = k; yield;
    }
    for (const t of items) {
      const d = DRAW[t.key], k = document.createElement('canvas'); k.width = Math.ceil(t.w * R); k.height = Math.ceil(t.h * R); const x = k.getContext('2d', { willReadFrequently: true }); x.fillStyle = base; x.fillRect(0, 0, k.width, k.height);
      x.scale(R, R); x.translate(t.w / 2, t.h / 2); x.rotate(t.rot); x.scale(t.k, t.k); x.translate(-d.w / 2, -d.h / 2); d.draw(tools(x, ex, dark, mis / t.k)); t.cv = k; yield;
      const im = x.getImageData(0, 0, k.width, k.height).data, cell = 8, mw = Math.ceil(k.width / cell), mh = Math.ceil(k.height / cell), m = new Uint8Array(mw * mh); let n = 0;
      for (let y = 0; y < k.height; y++) for (let xx = 0; xx < k.width; xx++) { const i = (y * k.width + xx) * 4, v = dark ? Math.max(im[i], im[i + 1], im[i + 2]) > 22 : Math.min(im[i], im[i + 1], im[i + 2]) < 236; if (v) m[((y / cell) | 0) * mw + ((xx / cell) | 0)] = 1; }
      const m2 = new Uint8Array(m.length); for (let y = 0; y < mh; y++) for (let xx = 0; xx < mw; xx++) if (m[y * mw + xx]) { n++; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const a = xx + dx, b = y + dy; if (a >= 0 && b >= 0 && a < mw && b < mh) m2[b * mw + a] = 1; } }
      t.mask = m2; t.mw = mw; t.cell = cell; t.cover = n; yield;
    }
  }
  let run = null;
  const work = () => { run = null; if (gone || !W) return; const t0 = performance.now(); for (;;) { const r = job.next(); if (r.done) { ready = true; paint(); return; } if (performance.now() - t0 > 7) break; } paint(); run = requestAnimationFrame(work); };
  let job = null;
  const rebuild = () => { gen++; cancelAnimationFrame(run); ready = false; bagCv = [null, null]; for (const t of items) { t.cv = null; t.mask = null; } colours(); geo(); lay(); job = jobs(gen); run = requestAnimationFrame(work); paint(); };

  function paint() {
    c.setTransform(R, 0, 0, R, 0, 0); c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1; c.fillStyle = 'rgb(' + ground.join(',') + ')'; c.fillRect(0, 0, W, H); c.globalCompositeOperation = dark ? 'screen' : 'multiply';
    const b0 = Math.floor(p);
    for (let n = 0; n < 2; n++) {
      const bi = b0 + n, kind = ((bi % 2) + 2) % 2, off = (bi - p) * pitch, x0 = bx0 + off; if (x0 > W || x0 + bw < 0 || !bagCv[kind]) continue;
      c.globalAlpha = .96 - dim * .44; c.drawImage(bagCv[kind], x0, -H * .06, bw, bh);
      c.globalAlpha = 1; c.fillStyle = dark ? 'rgba(90,130,230,.07)' : 'rgba(30,92,214,.07)'; for (const f of [.11, .27, .52, .63, .84]) c.fillRect(Math.max(0, x0), f * H, Math.min(W, x0 + bw) - Math.max(0, x0), 1.3);
      for (const t of items) { if (t.bag !== kind || !t.cv) continue; const a = t.s < .5 ? .34 + t.s / .5 * .58 : .92 + (t.s - .5) * .08; c.globalAlpha = a; c.drawImage(t.cv, Math.round(t.x + off - t.w / 2), Math.round(t.y - t.h / 2), t.w, t.h); if (t.s > .5) { c.globalAlpha = (t.s - .5) * 1.7; c.drawImage(t.cv, Math.round(t.x + off - t.w / 2), Math.round(t.y - t.h / 2), t.w, t.h); } }
    }
    c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
  }

  /** Name and line: the name as large as the width allows, standing on the lower edge. */
  function fit(el, maxW, maxFS) {
    el.style.fontSize = '100px'; el.style.fontStretch = '75%'; const a = el.offsetWidth || 1; el.style.fontStretch = '112.5%'; const b = el.offsetWidth || 1; let fs = maxFS, st = 75 + 37.5 * (maxW * 100 / fs - a) / Math.max(1, b - a);
    if (st > 112.5) st = 112.5; if (st < 75) { st = 75; fs = Math.min(maxFS, maxW * 100 / a); } el.style.fontStretch = st.toFixed(1) + '%'; el.style.fontSize = fs.toFixed(1) + 'px'; return fs;
  }
  let fs = 0;
  function lay() {
    if (!W) return; const pad = Math.max(12, Math.min(40, Math.min(W, H) * .04)); headEl.style.left = headEl.style.top = pad + 'px';
    const bag = ((Math.round(p) % 2) + 2) % 2, it = sel >= 0 ? items[sel] : null, mine = items.filter((t) => t.bag === bag), text = it ? it.name : (bag ? 'Rucksack' : 'Case'), ln = it ? it.line : mine.map((t) => t.name).join(', ');
    nameEl.textContent = text; lineEl.textContent = ln; fs = fit(nameEl, W - pad * 2, Math.min(H * .34, tall ? W * .3 : 9999));
    nameEl.style.left = pad + 'px'; nameEl.style.top = (H - pad * .7 - fs * 1.02) + 'px';
    const lfs = Math.max(12, Math.min(22, W * .012 + 5)), nw = nameEl.offsetWidth, room = W - pad * 2.4 - nw; lineEl.style.fontSize = lfs + 'px'; headEl.style.fontSize = Math.max(12, Math.min(18, W * .01 + 6)) + 'px';
    if (!tall && room > Math.max(240, W * .2)) { lineEl.style.left = (pad * 1.4 + nw) + 'px'; lineEl.style.maxWidth = (room - pad * .2) + 'px'; lineEl.style.bottom = (pad * .7 + fs * .2) + 'px'; }
    else { lineEl.style.left = pad + 'px'; lineEl.style.maxWidth = Math.min(W - pad * 2, tall ? 9999 : Math.max(280, W * .44)) + 'px'; lineEl.style.bottom = (pad * .7 + fs * .98 + pad * .25) + 'px'; }
    for (let k = lfs; k > 9 && lineEl.offsetHeight > H * .3; k--) lineEl.style.fontSize = k + 'px';
  }

  /** Choosing: the thing under the pointer gets dense, the rest go pale. */
  function choose(i, how) {
    if (i === sel) return; sel = i; dimT = i >= 0 ? 1 : 0; for (const t of items) t.st = i < 0 ? .5 : t.i === i ? 1 : 0; if (still.matches) { for (const t of items) t.s = t.st; dim = dimT; } wake(); lay(); paint();
    list.querySelectorAll('button').forEach((b, k) => { b.setAttribute('aria-pressed', k === sel ? 'true' : 'false'); b.tabIndex = k === (sel >= 0 ? sel : firstOf(Math.round(p))) ? 0 : -1; });
    if (i >= 0) { const t = items[i]; if (how !== 'hover') say.textContent = t.name + '. ' + t.line; root.dispatchEvent(new CustomEvent('mt-pick', { bubbles: true, detail: { index: i, thing: t.key, name: t.name, line: t.line, bag: t.bag ? 'rucksack' : 'case' } })); }
  }
  const firstOf = (r) => { const k = ((r % 2) + 2) % 2, i = items.findIndex((t) => t.bag === k); return i < 0 ? 0 : i; };
  const hit = (mx, my) => {
    if (!ready || Math.abs(p - Math.round(p)) > .02) return -1; const bag = ((Math.round(p) % 2) + 2) % 2, off = (Math.round(p) - p) * pitch; let best = -1, cover = 1e9;
    for (const t of items) { if (t.bag !== bag || !t.mask) continue; const lx = (mx - (t.x + off - t.w / 2)) * R, ly = (my - (t.y - t.h / 2)) * R; if (lx < 0 || ly < 0 || lx >= t.w * R || ly >= t.h * R) continue; if (t.mask[((ly / t.cell) | 0) * t.mw + ((lx / t.cell) | 0)] && t.cover < cover) { cover = t.cover; best = t.i; } }
    return best;
  };

  /** The belt: dragging moves it, letting go drops it on the nearest bag. */
    function tick(ms) {
    beat = 0; const dt = Math.min(.03, Math.max(0, ms - last) / 1000 || .016); last = ms; let busy = false;
    if (!drag) { const d = tp - p; pv += (d * 170 - pv * 26) * dt; p += pv * dt; if (Math.abs(d) < .0006 && Math.abs(pv) < .01) { p = tp; pv = 0; } else busy = true; }
    else busy = true;
    for (const t of items) { const d = t.st - t.s; if (Math.abs(d) > .002) { t.s += Math.sign(d) * Math.min(Math.abs(d), dt / .16); busy = true; } else t.s = t.st; }
    { const d = dimT - dim; if (Math.abs(d) > .002) { dim += Math.sign(d) * Math.min(Math.abs(d), dt / .16); busy = true; } else dim = dimT; }
    paint(); if (!busy) lay(); if (busy && near && !gone) beat = requestAnimationFrame(tick);
  }
  const wake = () => { if (!W || still.matches) { if (W) paint(); return; } if (!beat && near && !gone) { last = performance.now(); beat = requestAnimationFrame(tick); } };

  const at = (e) => { const b = root.getBoundingClientRect(), k = b.width / root.offsetWidth || 1; return [(e.clientX - b.left) / k, (e.clientY - b.top) / k]; };
  on(root, 'pointerdown', (e) => { if (e.button || !ready) return; const a = at(e); drag = { id: e.pointerId, x: a[0], p0: p, moved: false, v: 0, lx: a[0], lt: performance.now(), a }; try { root.setPointerCapture(e.pointerId); } catch (_) {} });
  on(root, 'pointermove', (e) => {
    const a = at(e);
    if (drag && e.pointerId === drag.id) { const dx = a[0] - drag.x; if (!drag.moved && Math.abs(dx) > 7) { drag.moved = true; root.setAttribute('data-drag', ''); if (sel >= 0) choose(-1); tp = Math.round(p); } if (drag.moved) { const now = performance.now(), dtt = Math.max(1, now - drag.lt); drag.v = drag.v * .6 + (-(a[0] - drag.lx) / pitch / dtt * 1000) * .4; drag.lx = a[0]; drag.lt = now; p = drag.p0 - dx / pitch; paint(); wake(); } return; }
    if (e.pointerType === 'mouse' && !e.buttons) { const i = hit(a[0], a[1]); if (i >= 0) choose(i, 'hover'); }
  });
  const lift = (e) => { if (!drag || e.pointerId !== drag.id) return; const d = drag; drag = null; root.removeAttribute('data-drag'); try { root.releasePointerCapture(e.pointerId); } catch (_) {}
    if (d.moved) { const base = Math.round(d.p0), to = Math.max(base - 1, Math.min(base + 1, Math.round(p + d.v * .16))); pv = d.v * .5; tp = to; if (still.matches) { p = tp; } lay(); wake(); paint(); if (e.type === 'pointerup') root.dispatchEvent(new CustomEvent('mt-belt', { bubbles: true, detail: { bag: ((to % 2) + 2) % 2 ? 'rucksack' : 'case' } })); return; }
    if (e.type === 'pointerup') { const i = hit(d.a[0], d.a[1]); choose(i === sel && i >= 0 ? -1 : i, 'tap'); } };
  on(root, 'pointerup', lift); on(root, 'pointercancel', lift);
  on(root, 'pointerleave', (e) => { if (e.pointerType === 'mouse' && !drag && sel >= 0 && !root.matches(':has(:focus-visible)')) choose(-1); });
  on(root, 'dragstart', (e) => e.preventDefault());

  /** The same things for the keyboard: a hidden button for each thing; arrows go from one to the next, over the belt. */
  function buttons() {
    list.replaceChildren(); items.forEach((t) => { const li = document.createElement('li'), b = document.createElement('button'); b.type = 'button'; b.className = 'mt-through-the-scanner__pick'; b.textContent = t.name + '. ' + t.line; b.setAttribute('aria-pressed', 'false'); b.tabIndex = t.i === 0 ? 0 : -1; li.append(b); list.append(li); });
  }
  const bring = (i) => { const t = items[i]; if (!t) return; const r = Math.round(p); let to = r; if (((r % 2) + 2) % 2 !== t.bag) to = r + (i > (sel < 0 ? firstOf(r) : sel) || sel < 0 ? 1 : -1); if (to !== r) root.dispatchEvent(new CustomEvent('mt-belt', { bubbles: true, detail: { bag: t.bag ? 'rucksack' : 'case' } })); tp = to; choose(i, 'key'); if (still.matches) { p = tp; paint(); } wake(); const b = list.children[i] && list.children[i].firstChild; if (b && document.activeElement !== b && root.contains(document.activeElement)) b.focus({ preventScroll: true }); };
  on(list, 'keydown', (e) => {
    const n = items.length; if (!n) return; const cur = sel >= 0 ? sel : Math.max(0, items.findIndex((t) => list.children[t.i].firstChild === document.activeElement)); let to = -2;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') to = (cur + 1) % n; else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') to = (cur + n - 1) % n; else if (e.key === 'Home') to = 0; else if (e.key === 'End') to = n - 1; else if (e.key === 'Escape') { choose(-1); return; }
    if (to === -2) return; e.preventDefault(); bring(to);
  });
  on(list, 'focusin', (e) => { const b = e.target.closest('button'); if (!b || !b.matches(':focus-visible')) return; const i = [...list.querySelectorAll('button')].indexOf(b); if (i >= 0 && i !== sel) bring(i); });
  on(list, 'click', (e) => { const b = e.target.closest('button'); if (!b) return; const i = [...list.querySelectorAll('button')].indexOf(b); if (i >= 0) bring(i); });

  const size = new ResizeObserver(() => { const w = root.clientWidth, h = root.clientHeight; if (!w || !h || (w === W && h === H)) return; W = w; H = h; R = Math.min(2, devicePixelRatio || 1); cv.width = Math.round(W * R); cv.height = Math.round(H * R); rebuild(); }),
    eye = new IntersectionObserver(([e]) => { near = e.isIntersecting; if (near) wake(); else { cancelAnimationFrame(beat); beat = 0; } }), look = new MutationObserver(() => { if (W) rebuild(); });
  const applySel = () => { const nc = items.filter((t) => !t.bag).length; sel = +o.start > 0 && nc ? Math.min(nc, +o.start) - 1 : -1; for (const t of items) t.st = t.s = sel < 0 ? .5 : t.i === sel ? 1 : 0; dimT = dim = sel < 0 ? 0 : 1; };
  parse(); buttons(); applySel();
  document.fonts.load('700 100px "Martian Mono"', 'Case').then(() => { if (gone) return; size.observe(root); eye.observe(root); look.observe(root, { attributes: true, attributeFilter: ['style', 'class'] }); });
  return {
    update(v) { const was = { ...o }; o = { ...o, ...v }; const fresh = o.things !== was.things || o.names !== was.names || o.lines !== was.lines; if (fresh) { parse(); buttons(); } if (fresh || +o.start !== +was.start) applySel(); if (W) rebuild(); },
    destroy() { gone = true; stop.abort(); cancelAnimationFrame(beat); cancelAnimationFrame(run); size.disconnect(); eye.disconnect(); look.disconnect(); list.replaceChildren(); nameEl.textContent = ''; lineEl.textContent = ''; cv.width = 0; bagCv = [null, null]; for (const t of items) { t.cv = null; t.mask = null; } },
  };
}
