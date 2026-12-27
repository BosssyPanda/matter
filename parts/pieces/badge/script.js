import { calm, tell } from 'keys';

/** `keep: true`: a press does not take the badge away. */
const SIGNS = { Bell: '{{icon:bell}}', Cart: '{{icon:cart}}', Chat: '{{icon:chat}}', Mail: '{{icon:mail}}', None: '' };
export function mount(root, options = {}) {
  let o = { count: '', most: 99, tone: 'Red', corner: 'Top right', sign: 'Bell', keep: false, ...options }, before = null, going = null; const key = root.querySelector('button'), mark = root.querySelector('.mt-badge__mark'), sign = root.querySelector('.mt-badge__sign'), word = root.querySelector('.mt-badge__word'), off = new AbortController();
  function draw() {
    going?.cancel(); going = null; const text = String(o.count).trim(), n = /^\d+$/.test(text) ? Number(text) : null, most = Math.round(o.most / 10) * 10 - 1 || 9, dot = text === '.', show = n !== null && n > most ? `${most}+` : text; root.dataset.corner = o.corner; sign.innerHTML = SIGNS[o.sign] ?? '';
    mark.hidden = !text || n === 0; mark.toggleAttribute('data-dot', dot); mark.dataset.tone = o.tone; mark.textContent = dot ? '' : show.length > 14 ? `${show.slice(0, 13).trim()}…` : show; key.setAttribute('aria-label', [word.textContent, mark.hidden ? '' : dot ? 'something new' : n === null ? text : `${show} new`].filter(Boolean).join(', '));
    if (before !== null && before !== text && !mark.hidden && !calm()) mark.animate([{ scale: 1 }, { scale: 1.32, offset: 0.35 }, { scale: 0.94, offset: 0.7 }, { scale: 1 }], { duration: 320, easing: 'ease-out' }); before = text;
  }
  key.addEventListener('click', () => { tell(root, word.textContent || 'pressed'); if (o.keep || mark.hidden) return; const end = () => { o.count = ''; draw(); tell(root, 'read', { count: '' }); }; if (calm()) { end(); return; } going = mark.animate([{ scale: 1, opacity: 1 }, { scale: 0.3, opacity: 0 }], { duration: 150, easing: 'ease-in', fill: 'forwards' }); going.onfinish = end; }, { signal: off.signal });
  draw(); return { update(next) { o = { ...o, ...next }; draw(); }, destroy() { going?.cancel(); off.abort(); } };
}
