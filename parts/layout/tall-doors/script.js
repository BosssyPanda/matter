const NAMES = ['Plaster', 'Enamel', 'Stack', 'Petal', 'Chrome'];
const MOST_LETTERS = 40;
/** How much the block around it is being stretched right now (1 at rest). Measured widths of words are divided by it. */
const stretchOf = (el) => el.getBoundingClientRect().width / (el.offsetWidth || 1) || 1;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
// The doors are one spring each. Every spring has the same stiffness and starts at rest, so the five values
// always add up to 1: what one door gains in width, the others lose.
const STIFF = 118;
const DAMP = 17;

export function mount(root, options = {}) {
  let o = { names: NAMES.join(', '), spine: 7, slit: 46, frame: 30, shadow: 60, ...options };
  const snapshot = [...root.childNodes].map((n) => n.cloneNode(true));
  const casts = [...root.querySelectorAll('.mt-tall-doors__cast')];
  const doors = [...root.querySelectorAll('.mt-tall-doors__door')].map((el) => ({
    el,
    win: el.querySelector('.mt-tall-doors__window'),
    pic: el.querySelector('.mt-tall-doors__picture'),
    hit: el.querySelector('.mt-tall-doors__hit'),
    pull: el.querySelector('.mt-tall-doors__pull'),
    no: el.querySelector('.mt-tall-doors__no'),
    of: el.querySelector('.mt-tall-doors__of'),
    word: el.querySelector('.mt-tall-doors__word'),
    text: el.querySelector('.mt-tall-doors__text'),
    line: el.querySelector('.mt-tall-doors__caption'),
    first: el.querySelector('.mt-tall-doors__caption')?.textContent ?? '',
    name: '', len: 1, g: {},
  }));
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const off = new AbortController();
  const { signal } = off;
  const N = doors.length;
  let at = 0;
  // The doors start level, five of the same width, and the first one swings open.
  const a = doors.map((_, i) => (calm.matches ? (i === at ? 1 : 0) : 1 / doors.length));
  const v = doors.map(() => 0);
  // A closed door under the pointer opens its slit a little before it opens.
  const p = doors.map(() => 0);
  const pv = doors.map(() => 0);
  let over = -1; let geo = {};
  let W = 0; let H = 0; let cap = 0.72; let capTop = 0.14; let lead = 0.2;
  let frame = 0; let last = 0; let hover = 0; let seen = true; let gone = false;
  let probe = null;

  // "Plaster, Enamel" are names. "Plaster: a tower at noon | Enamel: three pots" gives every door its sentence too.
  const said = () => { const t = String(o.names ?? ''); return t.split(t.includes('|') ? '|' : ',').map((s) => s.trim().replace(/\s+/g, ' ')); };
  const names = () => {
    const given = said().map((s) => s.split(':')[0].trim());
    const some = given.some((s) => s);
    return doors.map((_, i) => (some && i < given.length ? [...given[i]].slice(0, MOST_LETTERS).join('') : NAMES[i]));
  };

  // How long each name is at 100px, and where the capitals sit inside the line, read from the real typeface.
  function measure() {
    const title = names();
    probe = probe || document.createElement('span');
    probe.className = 'mt-tall-doors__word';
    probe.setAttribute('aria-hidden', 'true');
    probe.style.cssText = 'position:absolute;left:0;top:0;visibility:hidden;pointer-events:none;transform:none;';
    root.append(probe);
    doors.forEach((d, i) => {
      d.name = title[i];
      d.word.textContent = d.name;
      // the sentence of a door: the one given, else its own, but not when another picture hangs behind it
      if (d.line) { const text = said()[i]?.split(':').slice(1).join(':').trim(); const own = i > 0 || /staircase/.test(d.pic?.getAttribute('src') || ''); d.line.textContent = text || (own ? d.first : ''); d.line.hidden = !d.line.textContent; }
      d.word.hidden = !d.name;
      d.hit.removeAttribute('aria-label');
      if (d.name) d.hit.setAttribute('aria-labelledby', d.word.id); else { d.hit.removeAttribute('aria-labelledby'); d.hit.setAttribute('aria-label', `Door ${i + 1}`); }
      probe.textContent = d.name || 'H';
      d.len = Math.max(1, probe.getBoundingClientRect().width / stretchOf(root));
    });
    const cs = getComputedStyle(probe);
    const pen = document.createElement('canvas').getContext('2d');
    pen.font = `${cs.fontWeight} 100px ${cs.fontFamily}`;
    const box = pen.measureText('H');
    cap = (box.actualBoundingBoxAscent || 72) / 100;
    const total = (box.fontBoundingBoxAscent || 90) + (box.fontBoundingBoxDescent || 24);
    capTop = (box.fontBoundingBoxAscent || 90) / 100 + (1 - total / 100) / 2 - cap;
    lead = (box.fontBoundingBoxAscent || 90) / 100 - cap;
    probe.remove();
  }

  // Everything that depends on the size of the box, worked out once per size, not once per frame.
  function layout() {
    W = Math.round(root.clientWidth); H = Math.round(root.clientHeight);
    if (W < 40 || H < 40) return false;
    const S = Math.round(clamp(W * o.spine / 100, 36, Math.max(36, (W - 150) / 4)));
    const Wo = W - 4 * S;
    const Ps = Math.round(clamp(S * 0.17, 9, 22));
    const P = Math.round(clamp(o.frame, 6, Math.max(6, Wo * 0.07)));
    const three = Wo >= 700 && H >= 380;
    const textW = three ? clamp(Math.round(Wo * 0.2), 170, 230) : 0;
    const capS = clamp(S * 0.44, 15, 60);
    const slotW = Math.max(8, Math.round(S * o.slit / 100));
    const slotY = Ps + 26;
    const nameBottom = H - Ps;
    const slotMin = 80;
    doors.forEach((d) => {
      // Closed: a spine. The name takes the height it needs, the slit gets what is left.
      let fs = capS / cap;
      const room = nameBottom - 18 - (slotY + Math.round(H * 0.46));
      fs = Math.min(fs, room / d.len * 100);
      fs = Math.max(fs, 26);
      let slotH = Math.round(H * 0.46);
      const need = d.len * fs / 100;
      if (need > room) slotH = Math.max(slotMin, Math.round(nameBottom - 18 - need - slotY));
      if (slotY + slotH + 18 + d.len * fs / 100 > nameBottom) fs = Math.max(9, (nameBottom - 18 - slotY - slotH) / d.len * 100);
      // Open: a tall name in the margin, the picture, a few words.
      const lenMax = H - 2 * P - (three ? 0 : 30);
      const capMax = clamp(Wo * 0.3, 36, 360);
      const fo = Math.max(fs, Math.min(lenMax / d.len * 100, capMax / cap));
      const capO = cap * fo;
      // The text box is taller than its capitals: keep the whole box inside the part, not just the capitals.
      const colO = Math.max(P, Math.ceil(lead * fo) - 2);
      const winX = colO + capO + P;
      const winR = three ? Wo - P - textW - P : Wo - P;
      d.g = {
        fsS: fs, fsO: fo, capS: cap * fs, capO, colO,
        slot: { x: Math.round((S - slotW) / 2), y: slotY, w: slotW, h: slotH },
        win: { x: Math.round(winX), y: P, w: Math.max(60, Math.round(winR - winX)), h: H - 2 * P },
        textW,
      };
      d.pic.style.width = `${d.g.win.w}px`;
      d.pic.style.height = `${d.g.win.h}px`;
      d.text.style.width = `${textW}px`;
      d.g.textH = three ? d.text.offsetHeight : 0;
    });
    geo = { S, Wo, Ps, P, three };
    return true;
  }

  const measured = () => W >= 40 && H >= 40 && geo.S > 0;
  function draw() {
    if (!measured()) return; // no size yet: the block is hidden at the moment, the next measure starts it
    const { S, Wo, Ps, P, three } = geo;
    let x = 0;
    const cut = [0];
    for (let i = 0; i < N; i++) cut.push(Math.round(i < N - 1 ? x += S + a[i] * (Wo - S) : W));
    const shade = clamp(o.shadow / 100, 0, 1);
    doors.forEach((d, i) => {
      const left = cut[i]; const width = cut[i + 1] - left; const t = a[i]; const k = clamp(t, 0, 1); const g = d.g;
      d.el.style.width = `${width}px`;
      d.el.style.transform = `translate3d(${left}px,0,0)`;
      d.el.style.zIndex = String(N - i);
      const w = d.win.style;
      const ajar = clamp(p[i], 0, 1.1) * Math.max(0, Math.min(S - 12, g.slot.w * 1.6) - g.slot.w);
      const sw = g.slot.w + ajar; const sx = (S - sw) / 2;
      const ww = lerp(sw, g.win.w, k); const wh = lerp(g.slot.h, g.win.h, k);
      w.width = `${ww}px`; w.height = `${wh}px`;
      // The picture steps clear of the name first, then grows into the room that leaves.
      w.transform = `translate3d(${lerp(sx, g.win.x, smooth(0, .36, k))}px,${lerp(g.slot.y, g.win.y, k)}px,0)`;
      // The name grows out of its place on the spine into the tall margin.
      const fs = lerp(g.fsS, g.fsO, t); const sc = fs / 100;
      const colX = lerp(S / 2 - g.capS / 2, g.colO, k);
      const bottom = lerp(H - Ps, H - P, k);
      d.word.style.transform = `translate3d(${(colX - capTop * fs).toFixed(2)}px,${bottom.toFixed(2)}px,0) rotate(-90deg) scale(${sc.toFixed(4)})`;
      d.pull.style.transform = `translate3d(${width - 17}px,${Math.round(H * .56 - 28)}px,0)`;
      // The number slides from the top of the spine to the top of the words.
      // Words hang from the right edge of the door, so they travel with it and are never cut by it.
      const textX = width - P - g.textW;
      const nx = three ? textX : P;
      d.no.style.transform = `translate3d(${lerp(S / 2 - 8.6, nx, k).toFixed(2)}px,${lerp(Ps, P, k).toFixed(2)}px,0)`;
      d.of.style.opacity = three ? String(smooth(.8, 1, k)) : '0';
      const show = three ? smooth(.8, 1, k) : 0;
      d.text.style.opacity = show.toFixed(3);
      d.text.style.visibility = show < 0.01 ? 'hidden' : 'visible';
      d.text.style.transform = `translate3d(${textX}px,${(H - P - g.textH + (1 - show) * 14).toFixed(2)}px,0)`;
      if (i < N - 1) {
        const c = casts[i].style;
        c.transform = `translate3d(${cut[i + 1]}px,0,0) scaleX(${lerp(.55, 1.15, k).toFixed(3)})`;
        c.opacity = (shade * lerp(.8, 1, k)).toFixed(3);
      }
    });
  }

  function step(now) {
    frame = 0;
    if (gone) return;
    let dt = Math.min(0.1, Math.max(0, now - last) / 1000 || 0.016); last = now;
    const n = Math.ceil(dt / 0.004); dt /= n;
    for (let s = 0; s < n; s++) for (let i = 0; i < N; i++) {
      v[i] += (STIFF * ((i === at ? 1 : 0) - a[i]) - DAMP * v[i]) * dt;
      a[i] += v[i] * dt;
      pv[i] += (STIFF * ((i === over && i !== at ? 1 : 0) - p[i]) - DAMP * pv[i]) * dt;
      p[i] += pv[i] * dt;
    }
    const resting = doors.every((_, i) => Math.abs(a[i] - (i === at ? 1 : 0)) < 0.0006 && Math.abs(v[i]) < 0.01 && Math.abs(p[i] - (i === over && i !== at ? 1 : 0)) < 0.002 && Math.abs(pv[i]) < 0.02);
    if (resting) doors.forEach((_, i) => { a[i] = i === at ? 1 : 0; v[i] = 0; p[i] = i === over && i !== at ? 1 : 0; pv[i] = 0; });
    draw();
    if (!resting && seen) frame = requestAnimationFrame(step);
  }
  function run() {
    if (calm.matches) { doors.forEach((_, i) => { a[i] = i === at ? 1 : 0; v[i] = 0; p[i] = 0; pv[i] = 0; }); draw(); return; }
    if (!frame && seen) { last = performance.now(); frame = requestAnimationFrame(step); }
  }

  function choose(i, focus, force) {
    const was = at;
    at = (i + N) % N;
    doors.forEach((d, j) => {
      const on = j === at;
      d.el.classList.toggle('is-open', on);
      d.hit.setAttribute('aria-expanded', String(on));
      d.text.inert = !on;
    });
    if (focus) doors[at].hit.focus();
    if (was !== at || force) run();
  }

  doors.forEach((d, i) => {
    d.hit.addEventListener('click', () => { clearTimeout(hover); over = -1; choose(i); }, { signal });
    d.hit.addEventListener('keydown', (e) => {
      const to = { ArrowRight: i + 1, ArrowDown: i + 1, ArrowLeft: i - 1, ArrowUp: i - 1, Home: 0, End: N - 1 }[e.key];
      if (to === undefined || e.altKey || e.ctrlKey || e.metaKey) return;
      e.preventDefault(); choose(to, true);
    }, { signal });
    // Resting the pointer on a closed door for a moment opens it. Passing over one does not.
    d.el.addEventListener('pointerenter', (e) => {
      if (e.pointerType === 'touch' || i === at) return;
      clearTimeout(hover);
      over = i; run();
      hover = setTimeout(() => choose(i), 140);
    }, { signal });
    d.el.addEventListener('pointerleave', () => { clearTimeout(hover); if (over === i) over = -1; run(); }, { signal });
  });

  function refresh() { if (layout()) { draw(); } }
  const watcher = new ResizeObserver(() => { refresh(); });
  watcher.observe(root);
  const sight = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) run(); }, { threshold: 0 });
  sight.observe(root);
  const later = () => { measure(); refresh(); };
  document.fonts?.addEventListener('loadingdone', later, { signal });
  calm.addEventListener('change', run, { signal });

  measure();
  root.classList.add('is-live');
  choose(0);
  refresh();
  run();
  document.fonts?.ready.then(() => { if (!gone) later(); });

  return {
    update(next) {
      o = { ...o, ...next };
      measure(); refresh();
    },
    destroy() {
      gone = true;
      cancelAnimationFrame(frame); clearTimeout(hover);
      off.abort(); watcher.disconnect(); sight.disconnect();
      probe?.remove();
      root.replaceChildren(...snapshot);
      root.classList.remove('is-live');
    },
    replay() { a.fill(1 / N); v.fill(0); p.fill(0); pv.fill(0); draw(); choose(0, false, true); },
  };
}
