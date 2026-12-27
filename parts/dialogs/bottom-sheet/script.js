import { calm, drag, modal, parts, rove, tell } from 'keys';

const SIGNS = { mail: '{{icon:mail}}', truck: '{{icon:truck}}', user: '{{icon:user}}', box: '{{icon:box}}', phone: '{{icon:phone}}', gift: '{{icon:gift}}', pin: '{{icon:pin}}', file: '{{icon:file}}', link: '{{icon:link}}', image: '{{icon:image}}' };

export function mount(root, options = {}) {
  let o = { items: '', picked: '', open: false, ...options }; const box = root.querySelector('dialog'), head = root.querySelector('.mt-bottom-sheet__head'), lines = root.querySelector('.mt-bottom-sheet__lines'), off = new AbortController(), on = { signal: off.signal };
  const move = [{ transform: 'translateY(102%)' }, { transform: 'none' }], win = modal(box, { move, ms: 320, signal: off.signal, shut() { box.style.transform = ''; move[0].transform = 'translateY(102%)'; move[1].transform = 'none'; tell(root, o.picked, { open: false }); } });
  root.querySelector('.mt-bottom-sheet__key').addEventListener('click', () => { win.open(); lines.querySelector('[tabindex="0"]')?.focus({ preventScroll: true }); }, on); root.querySelector('.mt-bottom-sheet__close').addEventListener('click', () => win.close(), on);
  let last = [0, 0], fast = 0; drag(head, { signal: off.signal, start(e) { if (e.target.closest('button')) return false; head.dataset.held = ''; last = [0, e.timeStamp]; fast = 0; }, move(_, dy, e) { fast = (dy - last[0]) / Math.max(1, e.timeStamp - last[1]); last = [dy, e.timeStamp]; box.style.transform = `translateY(${dy > 0 ? dy : dy / (6 - dy / 40)}px)`; }, end(e) {
    head.removeAttribute('data-held'); if (e.timeStamp - last[1] > 45) fast = 0; const dy = last[0], at = box.style.transform; if (dy > box.offsetHeight * .34 || (dy > 20 && fast > .55)) { move[1].transform = at; win.close('pushed'); return; } box.style.transform = ''; if (at && !calm()) box.animate([{ transform: at }, { transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.3,1.35,.5,1)' }); } });
  const pick = (el) => { for (const x of lines.children) x.setAttribute('aria-checked', String(x === el)); o.picked = el.dataset.name; tell(root, o.picked, { picked: o.picked }); }, group = rove(lines, '.mt-bottom-sheet__line', { signal: off.signal, moved: pick });
  function draw() {
    const want = String(o.picked).trim().toLowerCase(), all = String(o.items).split(',').map((s) => s.split(' / ').map((x) => x.trim())).filter(([n]) => n).slice(0, 30); lines.replaceChildren(...all.map(([name, more, sign]) => parts('button', { class: 'mt-bottom-sheet__line', type: 'button', role: 'radio', 'data-name': name, 'aria-checked': String(name.toLowerCase() === want), svg: SIGNS[sign] ?? '', onclick: (e) => { pick(e.currentTarget); if (e.detail) setTimeout(() => win.close('picked'), calm() ? 0 : 170); } }, parts('span', {}, name, more && parts('small', {}, more))))); group.set(lines.querySelector('[aria-checked="true"]') ?? lines.firstElementChild); if (o.open) win.open(true); else if (box.hasAttribute('data-quiet')) win.close();
  } draw();
  return { update(next) { o = { ...o, ...next }; draw(); }, destroy() { off.abort(); group.stop(); box.style.transform = ''; lines.replaceChildren(); } };
}
