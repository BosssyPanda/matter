const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const RIG = 'mt-heavy-tilt__rig';

export function mount(root, options = {}) {
  let o = { lean: 13, mass: 5, thick: 26, ...options };
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const off = new AbortController();
  const on = (type, fn) => root.addEventListener(type, fn, { signal: off.signal });
  const now = { x: 0, y: 0, z: 0 }; const speed = { x: 0, y: 0, z: 0 }; const aim = { x: 0, y: 0, z: 0 };
  const rigs = new Map(); // plate -> { ground, soft, tight, slab, n }
  let frame = 0; let last = 0; let seen = true;

  const make = (tag, cls) => { const d = document.createElement(tag); if (cls) d.className = cls; return d; };

  // The slab is real depth: slices, one every 2px, each pushed back along z. Corners stay round at any thickness.
  function slice(rig) {
    // The slab is a little deeper than the label says: it is drawn to be seen, and a lean of a few degrees shows only the sine of its depth.
    const n = Math.round(clamp(+o.thick || 0, 0, 40) * 1.8 / 2);
    if (rig.n === n) return;
    rig.n = n; rig.slab.textContent = '';
    for (let i = 1; i <= n; i++) {
      const s = make('i'); s.style.setProperty('--i', i); s.style.setProperty('--t', (n > 1 ? (i - 1) / (n - 1) : 0).toFixed(3)); rig.slab.append(s);
    }
  }
  // Both helpers sit on the plate's own box, taken from layout and never from where the plate is drawn.
  function fit(plate, rig) {
    const cs = getComputedStyle(plate);
    for (const el of [rig.ground, rig.slab]) {
      el.style.setProperty('--x', `${plate.offsetLeft}px`); el.style.setProperty('--y', `${plate.offsetTop}px`);
      el.style.setProperty('--w', `${plate.offsetWidth}px`); el.style.setProperty('--h', `${plate.offsetHeight}px`);
      el.style.setProperty('--r', `${cs.borderTopLeftRadius} ${cs.borderTopRightRadius} ${cs.borderBottomRightRadius} ${cs.borderBottomLeftRadius}`);
    }
  }
  function sync() {
    const list = [...root.children].filter((c) => !c.classList.contains(RIG));
    for (const [plate, rig] of rigs) if (!list.includes(plate)) { rig.ground.remove(); rig.slab.remove(); sizes.unobserve(plate); strip(plate); rigs.delete(plate); }
    for (const plate of list) {
      let rig = rigs.get(plate);
      if (!rig) {
        const ground = make('div', `${RIG} mt-heavy-tilt__ground`); const slab = make('div', `${RIG} mt-heavy-tilt__slab`);
        const soft = make('i'); const tight = make('i'); ground.append(soft, tight);
        ground.setAttribute('aria-hidden', 'true'); slab.setAttribute('aria-hidden', 'true');
        root.insertBefore(ground, plate); root.insertBefore(slab, plate);
        rig = { ground, soft, tight, slab, n: -1 }; rigs.set(plate, rig); sizes.observe(plate);
      }
      fit(plate, rig); slice(rig);
    }
    paint();
  }
  function strip(plate) {
    for (const k of ['--nx', '--lit']) plate.style.removeProperty(k);
    plate.style.removeProperty('transform');
    if (!plate.getAttribute('style')) plate.removeAttribute('style');
  }

  // One set of numbers drives the plate, its slab, its shadow and the sheen, so they always agree.
  function paint() {
    const press = clamp(now.z, -0.25, 1);
    const turn = `translate3d(0,0,${(-now.z * 60).toFixed(2)}px) rotateX(${(-now.y * o.lean).toFixed(3)}deg) rotateY(${(now.x * o.lean).toFixed(3)}deg)`;
    // The lamp is top left: a face that leans up or left catches more of it.
    const lit = clamp(-0.6 * now.x - 0.8 * now.y, -1, 1);
    // Pressed down, the plate is nearer the ground: its sides show less and its shadow draws in. At rest the slab shows its lower right; once the plate leans, real depth takes over and the raised side shows.
    const seat = 1 - 0.55 * press; const sc = 1 - 0.052 * Math.max(0, press);
    const reach = 1 - 0.8 * Math.min(1, Math.hypot(now.x, now.y));
    const sx = (0.26 * seat * reach).toFixed(3); const sy = (0.4 * seat * reach).toFixed(3);
    // The shadow lies flat but is as wide as the leaning plate looks.
    const wx = Math.cos((now.x * o.lean * Math.PI) / 180); const wy = Math.cos((now.y * o.lean * Math.PI) / 180);
    for (const [plate, rig] of rigs) {
      plate.style.transform = turn; rig.slab.style.transform = turn;
      rig.slab.style.setProperty('--shx', `${sx}px`); rig.slab.style.setProperty('--shy', `${sy}px`);
      // The raised side throws its shadow further; the side that is down sits on it.
      rig.soft.style.transform = `translate3d(${((12 - now.x * 9) * seat).toFixed(2)}px, ${((26 - now.y * 9) * seat).toFixed(2)}px, 0) scale(${(sc * 0.98 * wx).toFixed(4)}, ${(sc * 0.98 * wy).toFixed(4)})`;
      rig.soft.style.opacity = (0.46 - 0.12 * press).toFixed(3);
      rig.tight.style.transform = `translate3d(${((2 - now.x * 1.5) * seat).toFixed(2)}px, ${((4 - now.y * 2) * seat).toFixed(2)}px, 0) scale(${(sc * wx).toFixed(4)}, ${(sc * wy).toFixed(4)})`;
      rig.tight.style.opacity = (0.55 + 0.3 * press).toFixed(3);
      if (plate.classList.contains('mt-heavy-tilt__demo')) { plate.style.setProperty('--nx', now.x.toFixed(3)); plate.style.setProperty('--lit', lit.toFixed(3)); }
    }
  }
  function tick(t) {
    const dt = Math.min(0.032, (t - last) / 1000 || 0.016); last = t;
    const pull = 260 / (0.4 + o.mass * 0.22); const drag = 2 * Math.sqrt(pull) * 0.52;
    let busy = false;
    for (const k of ['x', 'y', 'z']) {
      speed[k] += ((aim[k] - now[k]) * pull - speed[k] * drag) * dt; now[k] += speed[k] * dt;
      if (Math.abs(aim[k] - now[k]) > 0.0008 || Math.abs(speed[k]) > 0.004) busy = true; else { now[k] = aim[k]; speed[k] = 0; }
    }
    paint(); frame = busy && seen ? requestAnimationFrame(tick) : 0;
  }
  const run = () => {
    if (calm.matches) { Object.assign(now, aim); paint(); return; }
    if (!frame && seen) { for (const [plate, rig] of rigs) fit(plate, rig); last = performance.now(); frame = requestAnimationFrame(tick); }
  };
  const to = (x, y, z) => { aim.x = x; aim.y = y; aim.z = z ?? aim.z; run(); };
  const spot = (e) => { const r = root.getBoundingClientRect(); return [clamp(((e.clientX - r.x) / r.width) * 2 - 1, -1, 1), clamp(((e.clientY - r.y) / r.height) * 2 - 1, -1, 1)]; };
  on('pointermove', (e) => { if (!calm.matches) to(...spot(e)); });
  on('pointerdown', (e) => to(...(calm.matches ? [0, 0] : spot(e)), 1));
  on('pointerup', () => to(aim.x, aim.y, 0));
  on('pointercancel', () => to(0, 0, 0));
  on('pointerleave', () => to(0, 0, 0));
  on('focusin', (e) => { if (!e.target.matches(':focus-visible') || calm.matches) return; const r = root.getBoundingClientRect(); const b = e.target.getBoundingClientRect(); to(clamp(((b.x + b.width / 2 - r.x) / r.width) * 2 - 1, -1, 1), clamp(((b.y + b.height / 2 - r.y) / r.height) * 2 - 1, -1, 1)); });
  on('focusout', () => to(0, 0, 0));
  const sight = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) run(); }); sight.observe(root);
  const sizes = new ResizeObserver(() => { for (const [plate, rig] of rigs) fit(plate, rig); });
  sizes.observe(root);
  const swaps = new MutationObserver(sync); swaps.observe(root, { childList: true });
  sync();
  return {
    update(next) { o = { ...o, ...next }; for (const [plate, rig] of rigs) { fit(plate, rig); slice(rig); } paint(); },
    destroy() {
      off.abort(); sight.disconnect(); sizes.disconnect(); swaps.disconnect(); cancelAnimationFrame(frame);
      for (const [plate, rig] of rigs) { rig.ground.remove(); rig.slab.remove(); strip(plate); }
      rigs.clear();
    },
  };
}
