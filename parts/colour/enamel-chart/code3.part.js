
// ---- The shopfront: flat paint, one lamp upper left, so every shadow falls down and to the right ----
const SHADOW = 'rgba(10,12,24,.24)';
const SIGN = { max: 250, cap: 60, minSize: 34 };
let clipCount = 0;

/** Paint of the shop for a mix: the four colours and the quiet tints derived from them. */
function palette(mix) {
  const [w, a, d, t] = mix.slice(0, 4).map((n) => hexRgb(CHIPS.find((c) => c[0] === n)[1]));
  const wallL = toOk(w)[0];
  return {
    wall: w, awn: a, door: d, trim: t,
    wallDk: tone(w, -0.1, 0.95), wallLt: tone(w, 0.055, 0.95), glass: tone(w, (wallL > 0.5 ? wallL * 0.64 : Math.min(0.72, wallL * 1.4 + 0.1)) - wallL, 0.9),
    awnLt: tone(a, 0.05), awnDk: tone(a, -0.075, 0.96), awnDeep: tone(a, -0.15),
    doorDk: tone(d, -0.085, 0.96), doorLt: tone(d, 0.07), trimLt: tone(t, 0.09), trimDk: tone(t, -0.12),
  };
}
const el = (tag, attrs, parent) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.append(e); return e; };

/** One drawing of the shop. am are the four amounts; the shapes are sized so the painted areas follow them. */
function buildShop(mix, sign) {
  const P = palette(mix); const am = mix[4]; const g = el('g', {});
  const f = rgbHex; const A = 1200;
  const rect = (x, y, w, h, fill, more = {}) => el('rect', { x, y, width: w, height: h, fill: typeof fill === 'string' ? fill : f(fill), ...more }, g);
  const poly = (d, fill, more = {}) => el('path', { d, fill: typeof fill === 'string' ? fill : f(fill), ...more }, g);
  // sizes from the amounts
  const R = 12.5; const N = 12; const scallop = (N * Math.PI * R * R) / 2;
  const band = Math.max(46, (am[1] * A - scallop) / 300); const top = 64; const val = 15; const slope = band - val; const yv = top + band; const low = yv + R;
  const doorW = 94; const doorH = Math.min(172, (am[2] * A) / doorW); const ground = 390; const doorY = ground - doorH; const doorX = 178;
  const letters = sign.w * sign.size * 0.7 * 0.3; const fixed = 300 * 2.2 + 78 + letters + (doorW + 32) * 10;
  const rail = clamp((am[3] * A - fixed) / 300, 2, 10);
  // wall: painted boards, each with a shaded lower edge and a lit upper edge
  rect(0, 0, 300, 400, P.wall);
  for (let y = 15; y < 400; y += 15) { rect(0, y, 300, 1.4, P.wallDk, { opacity: 0.55 }); rect(0, y + 1.4, 300, 1, P.wallLt, { opacity: 0.7 }); }
  // lettering on the wall above the awning
  const ink = contrast(P.trim, P.wall) >= 4.5 ? P.trim : inkFor(P.wall);
  const baseY = 33 + sign.size * 0.35;
  const mk = (x, y, fill, extra = {}) => { const t = el('text', { x, y, 'text-anchor': 'middle', 'font-family': 'Saira, sans-serif', 'font-weight': 800, 'font-size': sign.size.toFixed(2), fill, ...extra }, g); t.style.fontStretch = `${sign.stretch}%`; t.textContent = sign.text; return t; };
  mk(151.8, baseY + 2.2, SHADOW); mk(150, baseY, f(ink));
  // window with the shop's own tins on the shelf
  const winX = 22; const winW = 128; const winT = low + 20; const winB = ground - 46; const winH = winB - winT;
  rect(winX - 7, winT - 7, winW + 14, winH + 14, P.wallLt); rect(winX, winT, winW, winH, P.glass);
  const shelf = winT + winH * 0.6; const shelf2 = winT + winH * 0.24;
  const tins = [[P.door, 17, 21], [P.awn, 17, 19], [P.trim, 15, 17], [P.wall, 17, 22], [P.awn, 16, 18]];
  let tx = winX + 12; tins.forEach(([c, tw, th]) => { rect(tx, winB - 14 - th + (winB - 14 > shelf + 40 ? 0 : 0), tw, th, c); tx += tw + 5; });
  rect(winX, shelf + 14 + (winH * 0.3 > 20 ? winH * 0.0 : 0), winW, 3, P.wallLt, { opacity: 0.85 });
  rect(winX, winB - 14, winW, 3, P.wallLt, { opacity: 0.85 });
  rect(winX, shelf2 + 20, winW, 3, P.wallLt, { opacity: 0.85 });
  [[P.awn, 14, 15], [P.trim, 14, 13], [P.door, 14, 16], [P.wall, 14, 14]].forEach(([c, tw, th], n) => rect(winX + 14 + n * 22, shelf2 + 20 - th, tw, th, c));
  [[P.wall, 15, 17], [P.door, 15, 18]].forEach(([c, tw, th], n) => rect(winX + 92 + n * 20, shelf + 14 - th, tw, th, c));
  poly(`M${winX + 18} ${winT}L${winX + 48} ${winT}L${winX + 4} ${winT + winH}L${winX} ${winT + winH}L${winX} ${winT + winH - 22}Z`, '#fff', { opacity: 0.08 });
  poly(`M${winX + 56} ${winT}L${winX + 66} ${winT}L${winX + 22} ${winT + winH}L${winX + 12} ${winT + winH}Z`, '#fff', { opacity: 0.05 });
  rect(winX, winT, winW, 8, SHADOW); rect(winX, winT, 5, winH, SHADOW);
  rect(winX + winW / 2 - 2, winT, 4, winH, P.wallLt); rect(winX - 7, winB + 7, winW + 14, 6, P.wallLt); rect(winX - 7, winB + 13, winW + 14, 4, SHADOW);
  // stall riser below the window
  rect(winX, winB + 24, winW, ground - winB - 34, P.wallDk, { opacity: 0.35 }); rect(winX, winB + 24, winW, 1.4, P.wallDk); rect(winX, ground - 10, winW, 1.4, P.wallLt);
  // door in its frame
  rect(doorX - 8, doorY - 8, doorW + 16, doorH + 8, P.wallLt); rect(doorX, doorY, doorW, doorH, P.door);
  const ph = (doorH - 36) * 0.44; const pl = doorH - 36 - ph;
  [[doorY + 10, ph], [doorY + 22 + ph, pl]].forEach(([py, pH]) => {
    rect(doorX + 12, py, doorW - 24, pH, P.doorDk, { opacity: 0.4 });
    rect(doorX + 12, py, doorW - 24, 1.6, P.doorDk); rect(doorX + 12, py, 1.6, pH, P.doorDk);
    rect(doorX + 12, py + pH - 1.6, doorW - 24, 1.6, P.doorLt); rect(doorX + doorW - 13.6, py, 1.6, pH, P.doorLt);
  });
  rect(doorX, doorY, 7, doorH, SHADOW); rect(doorX, doorY, doorW, 9, SHADOW);
  el('circle', { cx: doorX + doorW - 15.6, cy: doorY + doorH * 0.55 + 2, r: 5, fill: SHADOW }, g);
  el('circle', { cx: doorX + doorW - 17, cy: doorY + doorH * 0.55, r: 5, fill: f(P.trim) }, g);
  el('circle', { cx: doorX + doorW - 18.4, cy: doorY + doorH * 0.55 - 1.4, r: 2, fill: f(P.trimLt) }, g);
  rect(doorX - 16, ground, doorW + 32, 10, P.trim); rect(doorX - 16, ground, doorW + 32, 2, P.trimLt); rect(doorX + doorW + 16, ground, 300, 10, P.wallDk, { opacity: 0.5 }); rect(0, ground, doorX - 16, 10, P.wallDk, { opacity: 0.5 });
  // the awning throws its shadow first, then the awning itself
  const scal = (x0, y0, dir) => { let s = ''; for (let n = 0; n < N; n++) s += `a${R} ${R} 0 0 ${dir} ${dir ? -2 * R : 2 * R} 0`; return s; };
  poly(`M9 ${top + 12}H309V${yv + 12}${scal(0, 0, 1)}Z`, SHADOW, { transform: `translate(0 ${R * 0})` });
  rect(0, top - rail, 300, rail, P.trim); rect(0, top - rail, 300, 1.2, P.trimLt);
  const cid = `mt-ec-${++clipCount}`; const defs = el('defs', {}, g); const cp = el('clipPath', { id: cid }, defs); el('path', { d: `M0 ${top + slope}H300V${yv}${scal(0, 0, 1)}Z` }, cp);
  rect(0, top, 300, slope, P.awn);
  for (let n = 0; n < N; n++) { if (n % 2) rect(n * 25, top, 25, slope, P.awnLt); rect(n * 25, top + slope, 25, val + R, n % 2 ? P.awn : P.awnDk, { 'clip-path': `url(#${cid})` }); }
  rect(0, top, 300, 3, '#fff', { opacity: 0.12 });
  for (let n = 1; n < N; n++) rect(n * 25 - 0.4, top, 0.8, slope + val, P.awnDk, { opacity: 0.45 });
  rect(0, top + slope, 300, 2.2, P.trim);
  rect(0, top + slope + 2.2, 300, 3, P.awnDeep, { opacity: 0.35 });
  return g;
}
