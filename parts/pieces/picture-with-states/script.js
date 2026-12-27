import { calm, modal, parts, tell } from 'keys';

/** `state` is only for looking at it; without it the part finds out by itself: { state: '' }. The event mt-change says 'here', 'missing' or 'large'. */
export function mount(root, options = {}) {
  let o = { words: '', state: '', shape: '3:2', caption: true, ...options }, tries = 0; const c = 'mt-picture-with-states__', $ = (s) => root.querySelector(`.${c}${s}`), img = $('img'), box = $('large'), off = new AbortController(), on = { signal: off.signal }, win = modal(box, { move: [{ opacity: 0 }, { opacity: 1 }], signal: off.signal, shut: () => box.querySelector('img')?.remove() }), src = () => img.getAttribute('src');
  function stand(s, own) { root.dataset.state = s; img.alt = s === 'here' ? o.words : ''; $('frame').setAttribute('aria-busy', String(s === 'wait')); if (own) tell(root, s === 'gone' ? 'missing' : s); }
  const look = (own) => { const set = { Here: 'here', 'On its way': 'wait', Missing: 'gone' }[o.state]; if (set && set !== 'here') { stand(set); return; } if (img.complete) stand(img.naturalWidth ? 'here' : 'gone', own); else stand('wait'); };
  function draw() { root.dataset.shape = o.shape; $('words').textContent = o.caption ? o.words : ''; $('sorry').textContent = o.words ? `The picture is missing. It shows: ${o.words}` : 'The picture is missing.'; $('open').setAttribute('aria-label', `Show large${o.words ? `: ${o.words}` : ''}`); look(); }
  for (const t of ['load', 'error']) img.addEventListener(t, () => look(true), on);
  $('again').addEventListener('click', () => { o.state = ''; tries += 1; const at = src(); stand('wait'); img.removeAttribute('src'); setTimeout(() => { if (off.signal.aborted) return; img.src = /^(data|blob):/.test(at) ? at : `${at.split('#')[0]}#${tries}`; if (img.complete) look(true); }, calm() ? 0 : 420); tell(root, 'again', { state: 'Here' }); }, on);
  $('open').addEventListener('click', () => { const big = parts('img', { alt: o.words, src: src() }); box.prepend(big); win.open(); tell(root, 'large'); }, on); $('close').addEventListener('click', () => win.close('close'), on); box.addEventListener('click', (e) => { if (e.target.tagName === 'IMG') win.close('picture'); }, on);
  draw(); return { update(next) { o = { ...o, ...next }; draw(); }, destroy() { off.abort(); } };
}
