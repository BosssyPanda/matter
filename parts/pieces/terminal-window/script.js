import { calm, parts, say, tell } from 'keys';

/** `play: true` lets it play once by itself when it comes into view. `sign` stands in front of a command, `cursor: false` takes the block at the end away. */
export function mount(root, options = {}) {
  let o = { lines: '', tone: 'White', keys: true, sign: '$', cursor: true, play: false, ...options }, all = [], timer = 0, done = 0, eye = null; const c = 'mt-terminal-window__', $ = (s) => root.querySelector(`.${c}${s}`), view = $('view'), play = $('play'), copy = $('copy'), off = new AbortController(), on = { signal: off.signal }, cursor = parts('i', { class: `${c}cursor`, 'aria-hidden': 'true' });
  const read = () => String(o.lines).replaceAll('\\n', '\n').split('\n').map((s) => { const [, k, t] = /^([$+!] )?([\s\S]*)$/.exec(s); return { is: { '$ ': 'do', '+ ': 'good', '! ': 'wrong' }[k] ?? '', text: t }; });
  const line = (l) => parts('p', { class: `${c}line`, 'data-is': l.is || null }, l.is === 'do' && parts('b', { 'aria-hidden': 'true' }, `${o.sign} `), { good: 1, wrong: 1 }[l.is] && parts('span', { 'aria-hidden': 'true', svg: l.is === 'good' ? '{{icon:check}}' : '{{icon:exclaim}}' }), parts('span', { 'data-text-of': '' }, l.text), parts('span', { 'data-rest': '' }));
  const words = (el) => el.querySelector('[data-text-of]'), rest = (el) => el.querySelector('[data-rest]');
  function whole() { clearTimeout(timer); [...view.querySelectorAll('p')].forEach((el, i) => { el.removeAttribute('data-hide'); words(el).textContent = all[i].text; rest(el).textContent = ''; }); if (o.cursor && view.lastElementChild) view.lastElementChild.append(cursor); else cursor.remove(); play.setAttribute('aria-label', 'Play'); play.innerHTML = '{{icon:play}}'; }
  /** The hidden rest keeps its room, so nothing jumps while it plays. */
  function run() {
    const rows = [...view.querySelectorAll('p')]; if (calm() || !rows.length) { whole(); return; } rows.forEach((el) => { el.dataset.hide = ''; }); play.setAttribute('aria-label', 'Stop'); play.innerHTML = '{{icon:stop}}'; view.scrollTo(0, 0); let i = 0, k = 0;
    const step = () => { const el = rows[i], l = all[i]; if (!el) { whole(); tell(root, 'played'); return; } el.removeAttribute('data-hide'); if (l.is !== 'do') { i += 1; timer = setTimeout(step, all[i]?.is === 'do' ? 620 : 170); } else { k += 1; words(el).textContent = l.text.slice(0, k); rest(el).textContent = l.text.slice(k); if (o.cursor) words(el).after(cursor); if (k >= l.text.length) { k = 0; i += 1; timer = setTimeout(step, 420); } else timer = setTimeout(step, 34 + (k * 37) % 41); } }; step();
  }
  play.addEventListener('click', () => { if (play.getAttribute('aria-label') === 'Stop') whole(); else run(); }, on);
  copy.addEventListener('click', async () => { const text = all.filter((l) => l.is === 'do').map((l) => l.text).join('\n'); let good = true; try { await navigator.clipboard.writeText(text); } catch { good = false; } copy.toggleAttribute('data-done', good); copy.innerHTML = good ? '{{icon:check}}' : '{{icon:copy}}'; say(root, good ? 'Commands copied' : 'Your browser does not allow copying here'); tell(root, 'copied'); clearTimeout(done); done = setTimeout(() => { copy.removeAttribute('data-done'); copy.innerHTML = '{{icon:copy}}'; }, 1800); }, on);
  function draw() { clearTimeout(timer); root.dataset.tone = o.tone; play.hidden = copy.hidden = !o.keys; all = read(); view.replaceChildren(...all.map(line)); whole(); }
  draw(); if (o.play) { eye = new IntersectionObserver((l) => { if (l.some((e) => e.isIntersecting)) { eye.disconnect(); run(); } }, { threshold: 0.5 }); eye.observe(root); }
  return { update(next) { o = { ...o, ...next }; draw(); }, destroy() { clearTimeout(timer); clearTimeout(done); eye?.disconnect(); off.abort(); view.replaceChildren(); } };
}
