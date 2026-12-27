import { drag, parts, tell } from 'keys';

const hex = (r, g, b) => `#${[r, g, b].map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('')}`;
/** Hue 0 to 360, strength and light 0 to 1 */
const paint = (h, s, v) => { const f = (n) => { const k = (n + h / 60) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); }; return hex(f(5), f(3), f(1)); };
function read(t) { let m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(t ?? '').trim())?.[1]; if (!m) return null; if (m.length === 3) m = [...m].map((c) => c + c).join(''); const [r, g, b] = [0, 2, 4].map((i) => parseInt(m.slice(i, i + 2), 16) / 255), v = Math.max(r, g, b), d = v - Math.min(r, g, b); let h = 0; if (d) h = v === r ? ((g - b) / d + 6) % 6 : v === g ? (b - r) / d + 2 : (r - g) / d + 4; return { h: h * 60, s: v ? d / v : 0, v }; }

export function mount(root, options = {}) {
  let o = { value: '#2f7f73', saved: '', tall: 190, ...options }, c = { h: 170, s: .6, v: .5 }; const field = root.querySelector('.mt-colour-picker__field'), ring = root.querySelector('.mt-colour-picker__ring'), hue = root.querySelector('.mt-colour-picker__hue'), grip = root.querySelector('.mt-colour-picker__grip'), el = root.querySelector('input'), saved = root.querySelector('.mt-colour-picker__saved'), pipe = root.querySelector('.mt-colour-picker__key'), off = new AbortController(), on = { signal: off.signal };
  const now = () => paint(c.h, c.s, c.v), clamp = (v, hi = 1) => Math.max(0, Math.min(hi, v));
  function show(typed) {
    const code = now(); root.style.setProperty('--now', code); root.style.setProperty('--h', c.h.toFixed(1)); ring.style.setProperty('--x', c.s); ring.style.setProperty('--y', 1 - c.v); grip.style.setProperty('--at', c.h / 360); if (!typed) { el.value = code.toUpperCase(); el.removeAttribute('aria-invalid'); }
    ring.setAttribute('aria-valuenow', Math.round(c.s * 100)); ring.setAttribute('aria-valuetext', `Strength ${Math.round(c.s * 100)} %, light ${Math.round(c.v * 100)} %`); grip.setAttribute('aria-valuenow', Math.round(c.h)); for (const k of saved.children) k.setAttribute('aria-pressed', String(k.dataset.code === code));
  }
  const told = () => { o.value = now(); tell(root, o.value, { value: o.value }); }, set = (next, typed) => { c = { ...c, ...next }; show(typed); told(); };
  const at = (box, e) => { const b = box.getBoundingClientRect(); return [clamp((e.clientX - b.left) / b.width), clamp((e.clientY - b.top) / b.height)]; };
  const go = (e) => { const [x, y] = at(field, e); set({ s: x, v: 1 - y }); }; drag(field, { signal: off.signal, start(e) { ring.focus({ preventScroll: true }); e.preventDefault(); go(e); }, move: (_x, _y, e) => go(e) });
  const turn = (e) => { const b = hue.getBoundingClientRect(), g = grip.offsetWidth / hue.offsetWidth * b.width; set({ h: clamp((e.clientX - b.left - g / 2) / (b.width - g)) * 360 }); }; drag(hue, { signal: off.signal, start(e) { grip.focus({ preventScroll: true }); e.preventDefault(); turn(e); }, move: (_x, _y, e) => turn(e) });
  ring.addEventListener('keydown', (e) => { const n = e.shiftKey ? .1 : .01, d = { ArrowLeft: { s: c.s - n }, ArrowRight: { s: c.s + n }, ArrowUp: { v: c.v + n }, ArrowDown: { v: c.v - n } }[e.key]; if (!d) return; e.preventDefault(); set(Object.fromEntries(Object.entries(d).map(([k, v]) => [k, clamp(v)]))); }, on);
  grip.addEventListener('keydown', (e) => { const n = e.shiftKey ? 10 : 1, to = { ArrowLeft: c.h - n, ArrowDown: c.h - n, ArrowRight: c.h + n, ArrowUp: c.h + n, Home: 0, End: 360 }[e.key]; if (to === undefined) return; e.preventDefault(); set({ h: clamp(to, 360) }); }, on);
  el.addEventListener('input', () => { const n = read(el.value); if (n) { el.removeAttribute('aria-invalid'); set(n.s ? n : { s: n.s, v: n.v }, true); } else el.setAttribute('aria-invalid', 'true'); }, on); el.addEventListener('blur', () => show(), on); el.addEventListener('keydown', (e) => { if (e.key === 'Enter') show(); }, on);
  if ('EyeDropper' in window) { pipe.hidden = false; pipe.addEventListener('click', async () => { try { const got = read((await new window.EyeDropper().open()).sRGBHex); if (got) set(got); } catch { /* nothing was picked */ } }, on); }
  function start() { root.style.setProperty('--tall', o.tall); c = read(o.value) ?? c; saved.replaceChildren(...String(o.saved).split(',').map(read).filter(Boolean).slice(0, 24).map((n) => { const code = paint(n.h, n.s, n.v), k = parts('button', { class: 'mt-colour-picker__one', type: 'button', 'data-code': code, 'aria-label': code, svg: '{{icon:check}}', onclick: () => set(n) }); k.style.cssText = `--face:${code};--on:${n.v * (1 - n.s * .4) > .62 ? '#1b1c1e' : '#fff'}`; return k; })); show(); } start();
  return { update(next) { o = { ...o, ...next }; start(); }, destroy() { off.abort(); saved.replaceChildren(); pipe.hidden = true; el.value = ''; for (const e of [root, ring, grip]) e.removeAttribute('style'); } };
}
