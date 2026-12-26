// The first seconds: from the far end of the lake to your feet, page after page comes out of the water. They go under together, and the first part comes up.
import { CALM, TALL, W0 } from './view.js';
import { cam, page, put, drop, at, tw, io, D, F, CX, LOW } from './lake.js';
import { FIRST, sheet, want, has, small, partTex } from './site.js';
import { $ } from './words.js';

const even = (n, a, b, k) => Array.from({ length: n }, (_, i) => a + ((b - a) * (i + 0.5)) / n + (((i * 37 + k * 13) % 17) - 8) * 1.6);
/** Eight rows, the nearest first: how deep they lie, where their pages show, when they rise, how long that takes to spread, and how hard they break the water. */
const rows = () => [
  { z: 0, x: [TALL ? 930 : 1128], t: 2380, spread: 80, power: 1.6 }, { z: -720, x: [276, 1330], t: 2120, spread: 180, power: 1.3 }, { z: -1700, x: [-14, 600, 948], t: 1880, spread: 260, power: 1.1 },
  { z: -3000, x: [178, 430, 742, 1098, 1392], t: 1600, spread: 340, power: 0.9 }, { z: -4800, x: even(6, -40, 1480, 1), t: 1280, spread: 400, power: 0.7 }, { z: -7200, x: even(9, -30, 1470, 2), t: 940, spread: 420, power: 0 },
  { z: -10800, x: even(11, -30, 1470, 3), t: 600, spread: 420, power: 0 }, { z: -16000, x: even(14, -20, 1460, 4), t: 250, spread: 420, power: 0 },
];
/** The large line shrinks into its place beside the name and stays there. */
let settled = false;
export const settle = () => {
  const big = $('#shout'), body = document.body.classList;
  if (settled) return;
  settled = true;
  if (!body.contains('shout') || CALM || TALL) {
    body.remove('shout');
    return body.add('open');
  }
  const b = big.getBoundingClientRect(), c = $('#count').getBoundingClientRect(), k = b.width / big.offsetWidth;
  setTimeout(() => body.add('open'), 420);
  big.animate([{ transform: 'none' }, { transform: `translate(${(c.left - b.left) / k}px,${(c.top - b.top) / k}px) scale(${c.height / b.height})` }], { duration: 760, easing: 'cubic-bezier(.65,0,.2,1)', fill: 'forwards' }).onfinish = () => {
    body.remove('shout');
    big.style.visibility = 'hidden';
  };
};
/** Plays it and calls `done` when the first part may come. A tap or a key skips the rest. */
export const entrance = async (done) => {
  const w = TALL ? 230 : 620, h = w * 0.626, body = document.body.classList;
  let n = 0, running = true;
  for (const p of FIRST.slice(0, 11)) want(small(p.slug)); // only the nearest pages need more than the sheet
  await sheet('first');
  const stand = rows().map((r) => ({ ...r, pages: r.x.map((x) => {
    const p = FIRST[n++ % FIRST.length];
    return { p: page(`p:${p.slug}`, { tex: partTex(p.slug) }), slug: p.slug, x: CX + (x - 720) * (W0 / 1440) * ((D - r.z) / D) };
  }) }));
  const end = () => {
    if (!running) return;
    running = false;
    removeEventListener('pointerdown', skip);
    removeEventListener('keydown', skip);
    done();
  };
  const skip = () => {
    tw(cam, 'push', 0, 500);
    settle();
    for (const r of stand) for (const { p } of r.pages) if (p.up > 0) drop(p, { ms: 380 }); else p.turn++;
    at(400, end);
  };
  addEventListener('pointerdown', skip, { once: true });
  addEventListener('keydown', skip, { once: true });
  cam.push = -900;
  cam.y = F - 150;
  tw(cam, 'push', 0, 3900, (u) => 1 - (1 - u) ** 1.8);
  tw(cam, 'y', TALL ? LOW - 180 : 104, 2500, io, 420);
  stand.forEach((r, k) => r.pages.forEach(({ p, slug, x }, i) => {
    let tries = 0;
    put(p, { x, z: r.z, w, h }, { delay: r.t + (((i * 7) % r.pages.length) / r.pages.length) * r.spread, ms: 620 + 50 * k, power: r.power, when: () => k > 3 || has(small(slug)) || tries++ > 12 });
    at(4120 + (7 - k) * 24 + ((i * 5) % 7) * 20, () => running && drop(p, { ms: 470, power: r.power * 0.85 }));
  }));
  at(1900, () => running && body.add('shout')); // with the last wave: the nearest pages rise around it
  at(4060, settle);
  at(4700, end);
};
