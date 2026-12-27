import { parts, tell } from 'keys';

const KINDS = { text: () => parts('input', { type: 'text', value: 'Friday evening' }), list: () => parts('select', {}, ...['Tuesday, 12 January', 'Friday, 15 January', 'Tuesday, 19 January'].map((t) => parts('option', {}, t))), date: () => parts('input', { type: 'date', value: '2027-01-12' }), lines: () => parts('textarea', { rows: 3 }, 'Any day before the wedding on the 24th.') };

/** Put your own field in instead: mount(root, { field: element }). */
export function mount(root, options = {}) {
  let o = { inside: 'list', wrong: '', state: 'ready', field: null, ...options }, el = null; const well = root.querySelector('.mt-field-frame__well'), bad = root.querySelector('.mt-field-frame__bad'), off = new AbortController(), eye = new ResizeObserver(() => fold());
  const fold = () => { const small = root.offsetWidth < 480; if (small) { root.style.gridTemplateColumns = 'minmax(0, 1fr)'; } else root.style.removeProperty('grid-template-columns'); };
  function build() { el = o.field ?? (KINDS[o.inside] ?? KINDS.text)(); el.id = well.dataset.id; el.classList.add('mt-field-frame__in'); el.setAttribute('aria-describedby', well.dataset.by); well.replaceChildren(el); if (el.tagName === 'SELECT') well.append(parts('span', { svg: '{{icon:down}}', 'aria-hidden': 'true' })); }
  function show() { bad.textContent = o.wrong; const s = o.state === 'off' ? 'off' : o.wrong ? 'wrong' : 'ready'; root.dataset.state = s; el.disabled = s === 'off'; if (s === 'wrong') el.setAttribute('aria-invalid', 'true'); else el.removeAttribute('aria-invalid'); }
  well.addEventListener('change', () => tell(root, el.value), { signal: off.signal }); build(); show(); eye.observe(root);
  return { update(next) { o = { ...o, ...next }; if ('inside' in next || 'field' in next) build(); show(); }, destroy() { off.abort(); eye.disconnect(); well.replaceChildren(); bad.textContent = ''; root.style.removeProperty('grid-template-columns'); } };
}
