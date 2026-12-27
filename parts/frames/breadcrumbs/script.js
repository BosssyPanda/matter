import { menu, parts, tell } from 'keys';

const BETWEEN = { Arrow: '{{icon:right}}', Slash: '/', Dot: '·' };
/** `to` gives a place its address: { to: (names) => `/${names.join('/')}` } gets the names from the start up to that place. */
export function mount(root, options = {}) {
  let o = { path: '', most: 4, sign: 'Arrow', home: true, open: false, to: (way) => `#${way.at(-1).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-')}`, ...options }, open = null; const list = root.querySelector('.mt-breadcrumbs__list'), off = new AbortController(), c = 'mt-breadcrumbs__';
  function draw() {
    open?.close(); open = null; const all = String(o.path).split('/').map((s) => s.trim()).filter(Boolean), most = Math.max(2, Math.round(o.most)), hide = all.length > most ? all.length - most : 0, tail = all.length - Math.max(1, most - 1);
    const between = () => { const s = BETWEEN[o.sign] ?? BETWEEN.Arrow; return parts('span', { class: `${c}sign`, 'aria-hidden': 'true', svg: s.startsWith('<') ? s : null }, s.startsWith('<') ? null : s); };
    const place = (n, i) => { const last = i === all.length - 1, house = i === 0 && o.home; return parts('li', {}, i > 0 && between(), parts(last ? 'span' : 'a', { class: `${c}place`, href: last ? null : o.to(all.slice(0, i + 1)), 'aria-current': last ? 'page' : null, 'data-name': n, svg: house ? '{{icon:home}}' : null }, n)); };
    const rows = all.map(place); if (hide) { const gone = all.slice(1, tail), more = parts('button', { class: `${c}more`, type: 'button', 'aria-haspopup': 'menu', 'aria-expanded': 'false', 'aria-label': `${gone.length} more: ${gone.join(', ')}`, svg: '{{icon:more}}' }); const show = (own) => { open = menu(root, gone.map((name) => ({ name })), more, { own, label: 'More places', pick: (i) => tell(root, i.name), closed: () => { open = null; } }); }; more.addEventListener('click', () => { if (open) open.close(); else show(); }); if (o.open) queueMicrotask(() => { if (more.isConnected && !open) show(true); }); rows.splice(1, tail - 1, parts('li', {}, between(), more)); }
    list.replaceChildren(...rows);
  }
  root.addEventListener('click', (e) => { const a = e.target.closest('a'); if (!a) return; if (a.getAttribute('href').startsWith('#')) e.preventDefault(); tell(root, a.dataset.name); }, { signal: off.signal });
  draw(); return { update(next) { o = { ...o, ...next }; draw(); }, destroy() { open?.close(); off.abort(); list.replaceChildren(); } };
}
