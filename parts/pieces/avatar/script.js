import { float, leave, parts, tell, unit } from 'keys';

const TONES = ['#e3e0d8', '#e6c230', '#6fb488', '#e0694e', '#8a8b90', '#5ea7ab', '#d29a72', '#b9c27a'], LAMPS = { here: 'var(--good)', busy: '#d8412a', away: '#6a6b70' };
export function mount(root, options = {}) {
  let o = { people: '', most: 5, shape: 'Round', apart: 'Overlapping', open: false, ...options }, quit = null, tie = null; const list = root.querySelector('.mt-avatar__list'), more = root.querySelector('.mt-avatar__more'), all = root.querySelector('.mt-avatar__all'), off = new AbortController(), c = 'mt-avatar__';
  const read = () => String(o.people).split(',').map((s) => /^\s*([^=(]+?)\s*(?:=\s*(here|busy|away))?\s*(?:\(\s*([^)]*?)\s*\))?\s*$/.exec(s)).filter(Boolean).map((m) => ({ name: m[1], is: m[2], picture: m[3] })), tone = (n) => TONES[[...n].reduce((h, s) => (h * 15 + s.codePointAt(0)) % 9973, 28) % TONES.length];
  const badge = (p) => { const el = parts('span', { class: `${c}one`, 'aria-hidden': 'true', style: `--tone: ${tone(p.name)}` }, p.name.split(/\s+/).slice(0, 2).map((w) => w.charAt(0).toUpperCase()).join('')); if (p.picture) { const img = parts('img', { alt: '', src: p.picture }); img.addEventListener('error', () => img.remove()); el.append(img); } if (p.is) el.append(parts('i', { style: `--lamp: ${LAMPS[p.is]}` })); return el; };
  const close = (back) => { quit?.(); quit = null; tie?.close(); tie = null; more.setAttribute('aria-expanded', 'false'); if (back) more.focus({ preventScroll: true }); };
  const open = (own) => { if (more.hidden) return; more.setAttribute('aria-expanded', 'true'); tie = float(more, all, { side: 'bottom', align: 'end', gap: 12 * unit(root), signal: off.signal }); if (!own) { all.tabIndex = -1; all.focus({ preventScroll: true }); quit = leave([all, more], (why) => close(why === 'escape')); } };
  function draw() {
    close(); root.dataset.shape = o.shape; root.dataset.apart = o.apart; const people = read(), most = Math.max(1, Math.round(o.most)), some = people.length > most ? people.slice(0, most) : people;
    list.replaceChildren(...some.map((p, i) => parts('li', { style: `z-index: ${some.length - i}` }, badge(p), parts('span', { class: `${c}name` }, p.is ? `${p.name}, ${p.is}` : p.name)))); more.hidden = people.length <= most; more.textContent = `+${people.length - some.length}`; more.setAttribute('aria-label', `${people.length - some.length} more, show everybody`);
    all.querySelector('ul').replaceChildren(...people.map((p) => parts('li', {}, badge(p), parts('b', {}, p.name), p.is && parts('small', {}, p.is)))); if (o.open) queueMicrotask(() => { if (root.isConnected && !tie) open(true); });
  }
  more.addEventListener('click', () => { if (tie) close(); else { open(); tell(root, 'open'); } }, { signal: off.signal });
  draw(); return { update(next) { o = { ...o, ...next }; draw(); }, destroy() { close(); off.abort(); list.replaceChildren(); } };
}
