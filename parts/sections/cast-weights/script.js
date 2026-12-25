// Three iron weights on an enamel counter. Pick one up by its ring (drag, tap, or arrow keys), set it down, and the plate tells you what you get.
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const DEFAULTS = [['Pound', 9], ['Stone', 29], ['Ton', 89]];
const SPR = [{ w: 'small', iw: 275 / 170, vh: 1.801 }, { w: 'middle', iw: 391 / 170, vh: 2.748 }, { w: 'large', iw: 543 / 170, vh: 4.048 }];
const YEARLY = 0.8;
const OWN = { wall: '#f2c230', accent: '#1d3fb0' };
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

// "Pound 9, Stone 29, Ton 89": one to three plans. A name without a price takes the price of its place in the default ladder.
// With words of their own: "Small 14: For one person / Four kilos a week / Six fruits | Full 26: For a family / Eight kilos a week". The first is the sentence, the others are the lines.
function parsePlans(str) {
  const out = [];
  const text = String(str ?? '');
  for (const part of text.split(text.includes('|') ? '|' : ',')) {
    const cut = part.search(/:\s/), t = (cut < 0 ? part : part.slice(0, cut)).trim(); if (!t) continue;
    const words = cut < 0 ? [] : part.slice(cut + 1).split(' / ').map((w) => w.trim()).filter(Boolean).slice(0, 5);
    const m = t.match(/^(.*?)[\s:]*\$?(\d+(?:\.\d+)?)$/);
    if (m && m[1].trim()) out.push([m[1].trim().slice(0, 40), clamp(parseFloat(m[2]), 0, 99999), words]);
    else out.push([t.slice(0, 40), DEFAULTS[Math.min(out.length, 2)][1], words]);
    if (out.length === 3) break;
  }
  return out.length ? out : DEFAULTS.map((d) => d.slice());
}
const money = (n) => (Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/0+$/, '').replace(/\.$/, ''));
const lum = (hex) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex).trim()); if (!m) return null;
  const v = [0, 2, 4].map((k) => { const c = parseInt(m[1].slice(k, k + 2), 16) / 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); });
  return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
};
const DARK = '#17110a', LIGHT = '#f8f1e3';
const inkOn = (hex) => { const L = lum(hex); if (L === null) return DARK; return (L + 0.05) / 0.056 >= 0.93 / (L + 0.05) ? DARK : LIGHT; };

export function mount(root, options = {}) {
  let o = { plans: 'Pound 9, Stone 29, Ton 89', bill: 'Monthly', wall: OWN.wall, accent: OWN.accent, ...options };
  const q = (s, r = root) => r.querySelector(s);
  const qa = (s, r = root) => [...r.querySelectorAll(s)];
  const slots = qa('.mt-cast-weights__slot');
  const sheets = qa('.mt-cast-weights__sheet');
  const bench = q('.mt-cast-weights__bench');
  const ripple = q('.mt-cast-weights__ripple');
  const dust = q('.mt-cast-weights__dust');
  const unit = q('.mt-cast-weights__unit');
  const plansEl = q('.mt-cast-weights__plans');
  const title = q('.mt-cast-weights__title');
  const head = q('.mt-cast-weights__head');
  const foot = q('[data-foot]');
  const billInputs = qa('.mt-cast-weights__bill input');
  const planInputs = qa('.mt-cast-weights__plans input');
  const imgs = slots.map((s) => q('img', s));
  const srcs = SPR.map((_, k) => imgs[k].getAttribute('src'));
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const listeners = [];
  const on = (t, e, f, opt) => { t.addEventListener(e, f, opt); listeners.push(() => t.removeEventListener(e, f, opt)); };
  const original = { foot: foot.textContent, w: slots.map((s) => s.dataset.w), says: sheets.map((s) => [q('.mt-cast-weights__s-name p', s).textContent, ...qa('.mt-cast-weights__s-list li', s).map((l) => l.textContent)]) };

  let plans = parsePlans(o.plans);
  let yearly = /year/i.test(o.bill);
  let selected = planInputs.findIndex((i) => i.checked); if (selected < 0) selected = 1;
  let shown = selected;                                   // plan printed on the plate
  let busy = 0;
  let u = 90, raf = 0, last = 0, alive = true, onscreen = true;
  const shake = { a: 0, t: 9 };
  const W = slots.map((slot, i) => ({ slot, i, k: i, ly: 0, vy: 0, x: 0, rot: 0, phase: 'rest', t: 0, from: 0, hover: 0, dz: i === selected ? 1 : 0, dzT: i === selected ? 1 : 0, s: 1, sT: 1, base: 1, bounced: false, soft: 1, pending: false, dragging: false, off: false }));
  const dustLive = new Set();

  /* ---------- the visitor's own wall and button colours win over the page's palette until the palette changes ---------- */
  const probe = () => { const cs = getComputedStyle(root); return [cs.getPropertyValue('--mt-surface').trim(), cs.getPropertyValue('--mt-accent').trim()]; };
  let seen = probe();
  const own = { wall: null, accent: null };
  function paintOwn() {
    const st = root.style;
    if (own.wall) { st.setProperty('--own-wall', own.wall); const ink = inkOn(own.wall); st.setProperty('--own-ink', ink); st.setProperty('--own-ink-2', `color-mix(in oklab, ${ink} 74%, ${own.wall})`); st.setProperty('--own-rule', `color-mix(in oklab, ${ink} 30%, ${own.wall})`); }
    else ['--own-wall', '--own-ink', '--own-ink-2', '--own-rule'].forEach((p) => st.removeProperty(p));
    if (own.accent) { st.setProperty('--own-accent', own.accent); st.setProperty('--own-on-accent', inkOn(own.accent)); }
    else ['--own-accent', '--own-on-accent'].forEach((p) => st.removeProperty(p));
  }
  function takeColours(prev, next) {
    const now = probe();
    if (now[0] !== seen[0]) own.wall = null;                // the page changed its palette: it wins again
    if (now[1] !== seen[1]) own.accent = null;
    seen = now;
    for (const k of ['wall', 'accent']) {
      if (!(k in next) || String(next[k]).toLowerCase() === String(prev[k] ?? OWN[k]).toLowerCase()) continue;
      own[k] = String(next[k]).toLowerCase() === OWN[k] && !seen[k === 'wall' ? 0 : 1] ? null : String(next[k]);
    }
    paintOwn();
  }
  if (o.wall && String(o.wall).toLowerCase() !== OWN.wall) own.wall = o.wall;
  if (o.accent && String(o.accent).toLowerCase() !== OWN.accent) own.accent = o.accent;
  paintOwn();

  const ratios = () => {
    // size is measured against the dearest monthly plan, so the yearly bill really does shrink every weight
    const mx = Math.max(...plans.map(([, p]) => p));
    return plans.map(([, p]) => (mx > 0 ? clamp(Math.cbrt((yearly ? p * YEARLY : p) / mx), 0.3, 1) : 1));
  };
  const priceText = (p) => money(yearly ? Math.round(p * YEARLY) : p);

  function measure() {
    u = unit.offsetWidth || 90;
    layout();
    fitAll();
  }

  // size follows price: the ratio picks the sprite nearest in size, then a scale; the row is shrunk if it would not fit
  function layout() {
    const r = ratios(), n = plans.length;
    let need = 0;
    W.forEach((w, i) => {
      w.off = i >= n;
      if (w.off) return;
      const k = r[i] < 0.58 ? 0 : r[i] < 0.82 ? 1 : 2;
      if (k !== w.k) { w.k = k; w.s = 0; }
      w.base = (r[i] * SPR[2].vh) / SPR[k].vh;
      need += SPR[k].iw * w.base * u;
    });
    const room = plansEl.clientWidth * 0.97 - Math.max(0, n - 1) * root.clientWidth * 0.012;
    const f = need > 0 ? Math.min(1, room / need) : 1;
    W.forEach((w) => {
      const slot = w.slot;
      if (w.off) { slot.hidden = true; planInputs[w.i].disabled = true; return; }
      slot.hidden = false; planInputs[w.i].disabled = false;
      w.sT = w.base * f;
      if (slot.dataset.w !== SPR[w.k].w) { slot.dataset.w = SPR[w.k].w; imgs[w.i].setAttribute('src', srcs[w.k]); }
      if (!w.s || reduce.matches) w.s = w.sT;
    });
    plansEl.dataset.n = String(n);
    sheets.forEach((s, k) => { if (k >= n) s.dataset.on = ''; });
    if (selected >= n) { selected = n - 1; planInputs[selected].checked = true; commit(selected); W.forEach((x) => { x.dzT = x.i === selected ? 1 : 0; }); }
    kick();
  }

  function paintWeight(w) {
    const st = w.slot.style;
    st.setProperty('--ly', w.ly.toFixed(2));
    st.setProperty('--k', clamp(w.ly / (0.6 * u), 0, 1).toFixed(3));
    st.setProperty('--dz', w.dz.toFixed(3));
    st.setProperty('--x', w.x.toFixed(2));
    st.setProperty('--rot', w.rot.toFixed(2));
    st.setProperty('--s', w.s.toFixed(4));
  }
  function paintBench() {
    const t = shake.t;
    const e = shake.a * Math.exp(-t * 9.5);
    const y = e * Math.sin(t * 62);
    bench.style.transform = shake.a && e > 0.02 ? `translate3d(${(e * 0.22 * Math.sin(t * 47)).toFixed(2)}px, ${y.toFixed(2)}px, 0)` : '';
  }

  function fitAll() {
    slots.forEach((slot, i) => {
      if (W[i].off) return;
      const body = q('.mt-cast-weights__body', slot);
      const bw = body.offsetWidth, bh = body.offsetHeight;
      const cs = getComputedStyle(slot);
      const pw = bw * parseFloat(cs.getPropertyValue('--pw')), ph = bh * parseFloat(cs.getPropertyValue('--ph'));
      const digits = q('.mt-cast-weights__num', slot).textContent.length;
      const fs = Math.max(8, Math.min(ph * 0.74, pw / (digits * 0.6 + 0.46)));
      slot.style.setProperty('--fs', fs.toFixed(1) + 'px');
      const nw = bw * parseFloat(cs.getPropertyValue('--nw')), nh = bh * parseFloat(cs.getPropertyValue('--nh'));
      const nm = q('.mt-cast-weights__nm', slot).textContent.length;
      slot.style.setProperty('--nfs', Math.max(6, Math.min(nh * 0.62, nw / (nm * 0.74))).toFixed(1) + 'px');
    });
    fitTitle();
  }
  function fitTitle() {
    title.style.setProperty('--fit', '1');
    const narrow = root.clientWidth <= 760;
    const others = head.offsetHeight - title.offsetHeight;
    const limit = narrow ? root.clientHeight * 0.36 : root.clientHeight * 0.54 - head.offsetTop - 18;
    const room = Math.max(60, limit - others);
    let f = 1;
    for (let n = 0; n < 16 && title.scrollHeight > room && f > 0.3; n++) { f *= 0.92; title.style.setProperty('--fit', f.toFixed(3)); }
  }

  function say(sheet, words) {
    q('.mt-cast-weights__s-name p', sheet).textContent = words[0];
    q('.mt-cast-weights__s-list', sheet).replaceChildren(...words.slice(1).map((w) => Object.assign(document.createElement('li'), { textContent: w })));
  }
  function writePlans() {
    plans.forEach(([name, price, words], i) => {
      const w = W[i], slot = w.slot;
      q('.mt-cast-weights__num', slot).textContent = priceText(price);
      q('.mt-cast-weights__nm', slot).textContent = name;
      q('[data-label]', slot).textContent = `${name}, ${priceText(price)} dollars a month${yearly ? ', billed yearly' : ''}`;
      const sh = sheets[i];
      q('[data-name]', sh).textContent = name; say(sh, words?.length ? words : original.says[i]);
      q('[data-price]', sh).textContent = priceText(price);
      q('[data-fine]', sh).textContent = yearly ? `Billed $${money(Math.round(price * YEARLY) * 12)} a year` : 'Billed monthly';
    });
    root.dataset.bill = yearly ? 'yearly' : 'monthly';
    billInputs.forEach((b) => { b.checked = (b.value === 'yearly') === yearly; });
    measure();
  }

  /* ---------- the physics: heave it up, hang for a blink, drop like iron ---------- */
  const G = () => 120 * u;                                  // px per second squared
  const lift = (w) => u * (1 - 0.34 * (ratios()[w.i] ?? 1));       // the heavier, the lower it goes
  function puff(w, power, mass) {
    if (reduce.matches) return;
    const sl = w.slot.getBoundingClientRect(), br = bench.getBoundingClientRect();
    const n = Math.round(8 + 18 * mass * power);
    const baseY = sl.bottom - br.top - 0.1 * u, half = sl.width * 0.42, cx = sl.left + sl.width / 2 - br.left;
    for (let k = 0; k < n && dustLive.size < 40; k++) {
      const side = k % 2 ? 1 : -1, d = 2.4 + Math.random() * 4.2;
      const el = document.createElement('i'); el.style.cssText = `left:${(cx + side * half * (0.7 + Math.random() * 0.4)).toFixed(1)}px;top:${baseY.toFixed(1)}px;width:${d.toFixed(1)}px;height:${d.toFixed(1)}px`;
      dust.appendChild(el); dustLive.add(el);
      const dx = side * (0.3 + Math.random() * 1.25) * u * (0.5 + power * 0.5), up = (0.14 + Math.random() * 0.5) * u * (0.5 + power * 0.7);
      const a = el.animate([{ transform: 'translate(0,0)', opacity: 0.0 }, { transform: `translate(${(dx * 0.55).toFixed(1)}px,${(-up).toFixed(1)}px)`, opacity: 0.95, offset: 0.2 }, { transform: `translate(${dx.toFixed(1)}px,${(-up * 0.35).toFixed(1)}px)`, opacity: 0 }], { duration: 520 + Math.random() * 380, easing: 'cubic-bezier(.2,.7,.3,1)' });
      a.onfinish = () => { el.remove(); dustLive.delete(el); };
    }
  }
  function impact(w, v) {
    const r = ratios()[w.i] ?? 1;
    const mass = 0.14 + 0.86 * r * r * r;
    const power = clamp(v / Math.sqrt(1.4 * G() * u), 0.15, 1.3) * w.soft;   // 1 is a drop from the usual height
    if (!reduce.matches) {
      shake.a = Math.max(shake.a * Math.exp(-shake.t * 9.5), (1.2 + 8.6 * mass) * power); shake.t = 0;
      const sl = w.slot.getBoundingClientRect(), rr = root.getBoundingClientRect();
      ripple.style.setProperty('--rx', ((sl.left + sl.width / 2 - rr.left) / rr.width * 100).toFixed(1) + '%');
      ripple.animate([{ transform: 'scaleX(.15)', opacity: 0.0 }, { transform: 'scaleX(.35)', opacity: 0.55 * power, offset: 0.12 }, { transform: 'scaleX(1.6)', opacity: 0 }], { duration: 820, easing: 'cubic-bezier(.2,.7,.2,1)' });
      if (w.soft > 0.5) {
        puff(w, power, mass);
        for (const x of W) {                                // the blow runs through the counter: whatever stands on it jumps
          if (x === w || x.off || (x.phase !== 'rest' && x.phase !== 'hover')) continue;
          const own = ratios()[x.i] ?? 1;
          Object.assign(x, { phase: 'hop', t: -0.012 * Math.abs(x.i - w.i), from: x.ly, top: u * (0.05 + 0.2 * mass) * power * (1.25 - 0.6 * own), soft: 0.22, bounced: true, rot: (x.i < w.i ? -1 : 1) * 1.7 * mass * power });
        }
      }
    }
    if (w.pending) { w.pending = false; busy = Math.max(0, busy - 1); commit(w.i); }
    root.dataset.busy = busy ? '1' : '';
  }
  function commit(i) {
    shown = i; root.dataset.plan = String(i);
    sheets.forEach((s, k) => { s.dataset.on = k === i ? '1' : ''; });
    if (!reduce.matches) printSheet(sheets[i]);
    foot.textContent = original.foot;
  }
  function printSheet(sh) {
    const parts = [q('.mt-cast-weights__s-name', sh), ...qa('li', sh), q('.mt-cast-weights__s-buy', sh)];
    parts.forEach((p, k) => p.animate([{ opacity: 0, transform: 'translateY(-14px)' }, { opacity: 1, transform: 'translateY(3px)', offset: 0.42 }, { opacity: 1, transform: 'none' }], { duration: 230, delay: k * 24, easing: 'cubic-bezier(.3,.7,.3,1)', fill: 'backwards' }));
  }

  function choose(i, fromDrag) {
    const w = W[i], prev = selected;
    if (w.off) return;
    selected = i;
    planInputs[i].checked = true;
    if (reduce.matches) {
      W.forEach((x) => { x.dz = x.dzT = x.i === i ? 1 : 0; x.ly = 0; x.phase = 'rest'; });
      commit(i); paintAll(); return;
    }
    if (!w.pending) { w.pending = true; busy += 1; }
    root.dataset.busy = '1';
    w.dzT = 1; w.soft = 1; w.bounced = false;
    if (fromDrag) { w.phase = 'fall'; w.vy = 0; }
    else { w.phase = 'lift'; w.t = 0; w.from = w.ly; w.top = lift(w); }
    if (prev !== i) { const p = W[prev]; p.dzT = 0; if (p.phase === 'rest' || p.phase === 'hover') { p.phase = 'hop'; p.t = 0; p.from = p.ly; p.top = 0.12 * u; p.soft = 0.3; p.bounced = true; } }
    kick();
  }

  function step(now) {
    raf = 0;
    const dt = Math.min(0.033, Math.max(0.001, (now - last) / 1000)); last = now;
    let moving = false;
    for (const w of W) {
      if (w.off) continue;
      switch (w.phase) {
        case 'lift': {
          w.t += dt; const d = 0.24 + 0.24 * (ratios()[w.i] ?? 1), k = clamp(w.t / d, 0, 1);
          w.top = w.top ?? lift(w); w.ly = w.from + (w.top - w.from) * ease(k);
          if (k >= 1) { w.phase = 'hold'; w.t = 0; }
          moving = true; break;
        }
        case 'hold': w.t += dt; w.ly = w.top + Math.sin(w.t * 9) * 0.6; if (w.t > 0.09) { w.phase = 'fall'; w.vy = 0; } moving = true; break;
        case 'hop': {
          w.t += dt; const k = clamp(w.t / 0.075, 0, 1); w.ly = w.from + ((w.top ?? 0.12 * u) - w.from) * (1 - Math.pow(1 - k, 2));
          if (k >= 1) { w.phase = 'fall'; w.vy = 0; } moving = true; break;
        }
        case 'fall': {
          w.vy += G() * dt; w.ly -= w.vy * dt;
          if (w.ly <= 0) {
            const v = w.vy; w.ly = 0;
            impact(w, v);
            w.phase = 'rest'; w.vy = 0; w.soft = 1;
          }
          moving = true; break;
        }
        case 'drag': moving = true; break;
        default: {
          const target = w.hover ? 0.07 * u : 0;
          if (Math.abs(target - w.ly) > 0.05) { w.ly += (target - w.ly) * (1 - Math.exp(-dt * 7)); moving = true; } else w.ly = target;
        }
      }
      if (w.phase !== 'drag') { w.x += (0 - w.x) * (1 - Math.exp(-dt * 16)); w.rot += (0 - w.rot) * (1 - Math.exp(-dt * 10)); if (Math.abs(w.x) > 0.05 || Math.abs(w.rot) > 0.02) moving = true; }
      if (Math.abs(w.dzT - w.dz) > 0.001) { w.dz += (w.dzT - w.dz) * (1 - Math.exp(-dt * (w.dzT > w.dz ? 5.5 : 9))); moving = true; } else w.dz = w.dzT;
      if (Math.abs(w.sT - w.s) > 0.0008) { w.s += (w.sT - w.s) * (1 - Math.exp(-dt * 7)); moving = true; if (Math.abs(w.sT - w.s) <= 0.0008) w.s = w.sT; }
      paintWeight(w);
      w.slot.dataset.air = w.ly > 2 || w.phase === 'drag' ? '1' : '';
      w.slot.dataset.front = w.dz > 0.5 ? '1' : '';
    }
    shake.t += dt; paintBench();
    if (shake.a * Math.exp(-shake.t * 9.5) > 0.02) moving = true;
    if (moving && alive && onscreen) kickFrame();
    else if (!moving) { shake.a = 0; paintBench(); root.dataset.busy = busy ? '1' : ''; }
  }
  function kickFrame() { if (!raf) raf = requestAnimationFrame(step); }
  function kick() { last = performance.now(); kickFrame(); }
  function paintAll() { W.forEach(paintWeight); }

  /* ---------- pointer: pick up by the ring ---------- */
  const drag = { w: null, id: -1, x0: 0, y0: 0, moved: false };
  slots.forEach((slot, i) => {
    const w = W[i], label = q('.mt-cast-weights__weight', slot);
    on(label, 'pointerenter', (e) => { if (e.pointerType === 'mouse') { w.hover = 1; kick(); } });
    on(label, 'pointerleave', () => { w.hover = 0; kick(); });
    on(label, 'pointerdown', (e) => {
      if (e.button !== 0 || e.pointerType === 'touch' || reduce.matches) return;
      drag.w = w; drag.id = e.pointerId; drag.x0 = e.clientX; drag.y0 = e.clientY; drag.moved = false;
      label.setPointerCapture?.(e.pointerId);
    });
    on(label, 'pointermove', (e) => {
      if (drag.w !== w || e.pointerId !== drag.id) return;
      const dx = e.clientX - drag.x0, dy = drag.y0 - e.clientY;
      if (!drag.moved && Math.hypot(dx, dy) < 6) return;
      if (!drag.moved) { drag.moved = true; w.phase = 'drag'; w.pending = false; if (busy) busy = 0; w.slot.dataset.air = '1'; w.dragging = true; }
      const up = clamp(dy, 0, 2.2 * u);
      w.ly = up < 0.9 * u ? up : 0.9 * u + (up - 0.9 * u) * 0.25;
      w.x = clamp(dx * 0.4, -0.5 * u, 0.5 * u);
      w.rot = clamp(w.x * 0.045, -4, 4);
      w.dzT = 1; kick();
    });
    const release = (e) => {
      if (drag.w !== w || e.pointerId !== drag.id) return;
      label.releasePointerCapture?.(e.pointerId);
      const moved = drag.moved; drag.w = null; w.dragging = false;
      if (moved) { w.hover = 0; label.dataset.swallow = '1'; choose(i, true); }
    };
    on(label, 'pointerup', release);
    on(label, 'pointercancel', release);
    on(label, 'click', (e) => {
      if (label.dataset.swallow) { delete label.dataset.swallow; e.preventDefault(); return; }
      if (planInputs[i].checked && selected === i && !w.pending) choose(i);   // pick the chosen one up again
    });
    on(planInputs[i], 'change', () => { if (planInputs[i].checked && (selected !== i || !w.pending && shown !== i)) choose(i); });
  });

  /* ---------- billing ---------- */
  billInputs.forEach((b) => on(b, 'change', () => {
    if (!b.checked) return;
    yearly = b.value === 'yearly'; writePlans();
    if (!reduce.matches) { shake.a = Math.max(shake.a * Math.exp(-shake.t * 9.5), 1.1); shake.t = 0; kick(); }
  }));

  /* ---------- the action ---------- */
  sheets.forEach((sh) => {
    const btn = q('.mt-cast-weights__act', sh);
    on(btn, 'click', () => {
      foot.textContent = 'Noted. This is a sample, so nothing was ordered.';
      if (!reduce.matches) { shake.a = Math.max(shake.a * Math.exp(-shake.t * 9.5), 0.9); shake.t = 0; kick(); }
    });
  });

  /* ---------- size and visibility ---------- */
  const ro = new ResizeObserver(() => { measure(); });
  ro.observe(root);
  const io = new IntersectionObserver((es) => { onscreen = es[0].isIntersecting; if (onscreen) kick(); });
  io.observe(root);
  const tit = new MutationObserver(() => fitTitle());
  tit.observe(title, { childList: true, characterData: true, subtree: true });

  // opening state
  sheets.forEach((s, k) => { s.dataset.on = k === shown ? '1' : ''; });
  root.dataset.plan = String(shown);
  W.forEach((w) => { w.slot.style.setProperty('--s', '1'); });
  writePlans();
  W.forEach((w) => { if (!w.off) w.s = w.sT; }); paintAll();
  if (document.fonts?.ready) document.fonts.ready.then(() => alive && measure());

  return {
    update(next) {
      const prev = o;
      o = { ...o, ...next };
      takeColours(prev, next);
      if ('plans' in next) plans = parsePlans(o.plans);
      if ('bill' in next) yearly = /year/i.test(o.bill);
      writePlans(); fitAll();
    },
    replay() {
      choose(selected);
    },
    destroy() {
      alive = false; cancelAnimationFrame(raf); raf = 0;
      listeners.forEach((f) => f()); ro.disconnect(); io.disconnect(); tit.disconnect();
      ripple.getAnimations().forEach((a) => a.cancel());
      bench.style.transform = '';
      qa('*', root).forEach((el) => el.getAnimations?.().forEach((a) => a.cancel()));
      dust.replaceChildren(); dustLive.clear();
      slots.forEach((s, i) => {
        ['--ly', '--k', '--dz', '--x', '--rot', '--s', '--fs', '--nfs'].forEach((p) => s.style.removeProperty(p));
        delete s.dataset.air; delete s.dataset.front; s.hidden = false; planInputs[i].disabled = false;
        s.dataset.w = original.w[i]; imgs[i].setAttribute('src', srcs[i]);
      });
      delete plansEl.dataset.n;
      own.wall = own.accent = null; paintOwn();
      title.style.removeProperty('--fit');
      delete root.dataset.busy;
      foot.textContent = original.foot; sheets.forEach((s, i) => say(s, original.says[i]));
    },
  };
}
