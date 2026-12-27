import { modal, tell } from 'keys';

export function mount(root, options = {}) {
  let o = { word: '', open: false, ...options }, answer = 'no'; const key = root.querySelector('.mt-question-dialog__key'), box = root.querySelector('dialog'), yes = root.querySelector('.mt-question-dialog__yes'), no = root.querySelector('.mt-question-dialog__no'), word = root.querySelector('.mt-question-dialog__word'), field = root.querySelector('input'), off = new AbortController(), on = { signal: off.signal };
  const right = () => !String(o.word).trim() || field.value.trim().toLowerCase() === String(o.word).trim().toLowerCase(), ready = () => yes.setAttribute('aria-disabled', String(!right()));
  const win = modal(box, { signal: off.signal, shut() { field.value = ''; ready(); tell(root, answer, { open: false }); } }), shut = (a) => { answer = a; win.close(); };
  key.addEventListener('click', () => { answer = 'no'; win.open(); (word.hidden ? no : field).focus(); }, on); no.addEventListener('click', () => shut('no'), on); yes.addEventListener('click', () => { if (right()) shut('yes'); else field.focus(); }, on);
  field.addEventListener('input', ready, on); field.addEventListener('keydown', (e) => { if (e.key === 'Enter' && right()) { e.preventDefault(); shut('yes'); } }, on);
  function draw() { word.hidden = !String(o.word).trim(); word.firstElementChild.textContent = `Type "${String(o.word).trim()}" to go on`; ready(); if (o.open) win.open(true); else if (box.hasAttribute('data-quiet')) win.close(); }
  draw(); return { update(next) { o = { ...o, ...next }; draw(); }, destroy() { off.abort(); field.value = ''; word.hidden = true; word.firstElementChild.textContent = ''; yes.removeAttribute('aria-disabled'); } };
}
