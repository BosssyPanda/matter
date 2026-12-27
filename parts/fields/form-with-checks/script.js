import { names, parts, tell } from 'keys';

/** "What *, Pieces * (1-50), E-mail (mail)" → the fields */
const read = (t) => String(t ?? '').split(',').map((s) => s.trim()).filter(Boolean).slice(0, 12).map((s) => { const rule = /\(([^)]*)\)/.exec(s)?.[1] ?? '', span = /^(-?\d+)\s*-\s*(-?\d+)$/.exec(rule); return { name: s.replace(/\([^)]*\)|\*/g, '').trim(), must: s.includes('*'), mail: rule === 'mail', span: span && [+span[1], +span[2]] }; });
const wrong = (f, v) => { const t = v.trim(); if (!t) return f.must ? `${f.name} is still empty.` : ''; if (f.mail && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(t)) return 'An e-mail address needs an @ and a dot after it.'; if (f.span && !(/^-?\d+([.,]\d+)?$/.test(t) && +t.replace(',', '.') >= f.span[0] && +t.replace(',', '.') <= f.span[1])) return `${f.name}: a number from ${f.span[0]} to ${f.span[1]}.`; return ''; };

export function mount(root, options = {}) {
  let o = { fields: '', action: 'Send', done: 'Order added', show: false, ...options }, all = [], timer = 0; const list = root.querySelector('.mt-form-with-checks__list'), box = root.querySelector('.mt-form-with-checks__fields'), key = root.querySelector('.mt-form-with-checks__key'), off = new AbortController();
  function build() {
    const old = Object.fromEntries(all.map((f) => [f.name, f.el.value])); all = read(o.fields).map((f) => { const id = names('field'); const el = parts('input', { class: 'mt-form-with-checks__in', id, name: f.name, type: f.mail ? 'email' : 'text', inputmode: f.span ? 'numeric' : f.mail ? 'email' : null, autocomplete: f.mail ? 'email' : 'off', 'aria-required': f.must ? 'true' : null }); el.value = old[f.name] ?? ''; const well = parts('div', { class: 'mt-form-with-checks__well' }, el), bad = parts('span', { class: 'mt-form-with-checks__bad', id: `${id}-bad` }); return { ...f, el, well, bad, box: parts('div', { class: 'mt-form-with-checks__field' }, parts('label', { class: 'mt-form-with-checks__label', for: id }, f.must ? f.name : `${f.name}, if you like`), well, bad) }; });
    box.replaceChildren(...all.map((f) => f.box)); key.replaceChildren(o.action); list.hidden = true;
  }
  const mark = (f, text) => { f.bad.textContent = text; f.bad.hidden = !text; f.well.toggleAttribute('data-bad', !!text); if (text) { f.el.setAttribute('aria-invalid', 'true'); f.el.setAttribute('aria-describedby', f.bad.id); } else { f.el.removeAttribute('aria-invalid'); f.el.removeAttribute('aria-describedby'); } };
  function check(own) {
    const bad = all.map((f) => [f, wrong(f, f.el.value)]); for (const [f, t] of bad) mark(f, t); const n = bad.filter(([, t]) => t);
    list.hidden = !n.length; if (n.length) { list.replaceChildren(parts('strong', {}, parts('i', { class: 'mt-form-with-checks__lamp', 'aria-hidden': 'true' }), n.length === 1 ? 'One thing is missing' : `${n.length} things are missing`), ...n.map(([f]) => parts('button', { class: 'mt-form-with-checks__jump', type: 'button', onclick: () => f.el.focus() }, f.name))); if (!own) list.focus({ preventScroll: true }); } return !n.length;
  }
  root.addEventListener('submit', (e) => { e.preventDefault(); clearTimeout(timer); if (!check()) return; key.replaceChildren(parts('i', { 'aria-hidden': 'true' }), o.done); tell(root, Object.fromEntries(all.map((f) => [f.name, f.el.value.trim()]))); timer = setTimeout(() => key.replaceChildren(o.action), 2600); }, { signal: off.signal }); // send the values yourself: they are in the event `mt-change`
  root.addEventListener('input', (e) => { const f = all.find((x) => x.el === e.target); if (f?.bad.textContent && !wrong(f, f.el.value)) { mark(f, ''); if (!all.some((x) => x.bad.textContent)) list.hidden = true; } }, { signal: off.signal });
  build(); if (o.show) check(true);
  return { update(next) { o = { ...o, ...next }; clearTimeout(timer); build(); if (o.show) check(true); }, destroy() { clearTimeout(timer); off.abort(); box.replaceChildren(); list.replaceChildren(); list.hidden = true; key.replaceChildren(); } };
}
