import { calm, names, parts, tell } from 'keys';

/** "Question?: a / b, How many?: #, Anything else?: ..." */
const read = (t) => String(t ?? '').split(/,(?=[^,]*:)/).map((s) => { const [ask, ...rest] = s.split(':'), how = rest.join(':').trim(); return { ask: ask.trim(), kind: how === '#' ? 'number' : how === '...' || !how ? 'text' : 'one', list: how.split('/').map((x) => x.trim()).filter(Boolean) }; }).filter((q) => q.ask).slice(0, 12);

export function mount(root, options = {}) {
  let o = { steps: '', at: 1, next: 'Next', end: 'Send order', ...options }, all = read(o.steps), at = 0, answers = [], timer = 0, sent = false; const stage = root.querySelector('.mt-step-by-step-form__stage'), bar = root.querySelector('.mt-step-by-step-form__bar'), count = root.querySelector('.mt-step-by-step-form__count'), [back, next] = root.querySelectorAll('.mt-step-by-step-form__key'), off = new AbortController(), on = { signal: off.signal };
  function draw(way = 0, own) {
    clearTimeout(timer); const n = all.length, end = at >= n, q = all[at], id = names('step'); let step;
    if (end) step = parts('div', { class: 'mt-step-by-step-form__step' }, parts('h3', { class: 'mt-step-by-step-form__question', tabindex: -1, style: 'outline:0' }, sent ? 'Thank you, it is on its way.' : 'Is this right?'), parts('div', { class: 'mt-step-by-step-form__facts' }, all.map((x, i) => parts('div', { class: 'mt-step-by-step-form__fact' }, parts('span', {}, x.ask), parts('button', { type: 'button', disabled: sent, 'aria-label': `${x.ask} ${answers[i] || 'nothing'}, change it`, onclick: () => { at = i; draw(-1); } }, answers[i] || 'Nothing')))));
    else { const field = q.kind === 'one' ? parts('div', { class: 'mt-step-by-step-form__answers' }, q.list.map((a) => { const r = parts('input', { class: 'mt-step-by-step-form__radio', type: 'radio', name: id, value: a }); r.checked = answers[at] === a; return parts('label', { class: 'mt-step-by-step-form__answer' }, r, a); })) : parts('label', { class: 'mt-step-by-step-form__well' }, (() => { const el = parts('input', { class: 'mt-step-by-step-form__in', type: 'text', inputmode: q.kind === 'number' ? 'numeric' : null, 'aria-label': q.ask, autocomplete: 'off' }); el.value = answers[at] ?? ''; return el; })()); step = parts('fieldset', { class: 'mt-step-by-step-form__step' }, parts('legend', { class: 'mt-step-by-step-form__question' }, q.ask), field, parts('span', { class: 'mt-step-by-step-form__bad', role: 'alert' })); }
    stage.replaceChildren(step); const u = parseFloat(getComputedStyle(root).fontSize) / 17; if (way && !calm()) step.animate([{ transform: `translateX(${way * 46 * u}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 260, easing: 'cubic-bezier(.2,.8,.3,1)' });
    bar.firstElementChild.style.transform = `scaleX(${Math.max(.03, Math.min(at, n) / Math.max(1, n))})`; bar.setAttribute('aria-valuemin', 0); bar.setAttribute('aria-valuemax', n); bar.setAttribute('aria-valuenow', Math.min(at, n)); count.textContent = end ? `${n} of ${n}` : `${at + 1} of ${n}`; back.hidden = !at || sent; next.hidden = sent; next.textContent = at >= n ? o.end : o.next;
    if (!own) (stage.querySelector('input:checked, input') ?? stage.querySelector('h3'))?.focus({ preventScroll: true });
  }
  function go() {
    if (at >= all.length) { sent = true; draw(1); tell(root, Object.fromEntries(all.map((q, i) => [q.ask, answers[i] ?? '']))); return; }
    const q = all[at], el = stage.querySelector('.mt-step-by-step-form__in'), v = q.kind === 'one' ? stage.querySelector('input:checked')?.value : el.value.trim(), bad = stage.querySelector('.mt-step-by-step-form__bad');
    if (q.kind === 'one' && !v) { bad.textContent = 'Pick one of them.'; return; } if (q.kind === 'number' && !/^\d+$/.test(v)) { bad.textContent = v ? 'Only a number, please.' : 'How many?'; el.focus(); return; } answers[at] = v; at += 1; draw(1);
  }
  root.addEventListener('submit', (e) => { e.preventDefault(); go(); }, on); back.addEventListener('click', () => { at = Math.max(0, at - 1); draw(-1); }, on);
  stage.addEventListener('click', (e) => { const r = e.target.closest('input[type="radio"]'); if (r && e.detail) { clearTimeout(timer); timer = setTimeout(go, 240); } }, on); // with the pointer a press goes on by itself, with the arrow keys it does not
  const start = () => { at = Math.min(Math.max(0, o.at - 1), all.length); answers = all.slice(0, at).map((q) => (q.kind === 'one' ? q.list[0] : q.kind === 'number' ? '6' : '')); sent = false; draw(0, true); }; start();
  return { update(next_) { o = { ...o, ...next_ }; if ('steps' in next_) all = read(o.steps); start(); }, destroy() { clearTimeout(timer); off.abort(); stage.replaceChildren(); count.textContent = ''; next.textContent = ''; back.hidden = next.hidden = false; } };
}
