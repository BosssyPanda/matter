import { float, leave, tell, typed, parts, unit } from 'keys';

const CHECK = '{{icon:check}}';
/** "Cherry #a3201f, Vanilla" → [{ name, colour }] */
const read = (raw) => String(raw ?? '').split(',').map((s) => s.trim()).filter(Boolean).slice(0, 60).map((s) => { const m = /^(.*?)\s*(#[0-9a-f]{6}|#[0-9a-f]{3})$/i.exec(s); return m && m[1] ? { name: m[1], colour: m[2] } : { name: s }; });

export function mount(root, options = {}) {
  let o = { choices: '', picked: 1, empty: 'Pick one', state: 'ready', open: false, ...options };
  const key = root.querySelector('.mt-select__key'), value = root.querySelector('.mt-select__value'), list = root.querySelector('.mt-select__list'), field = root.querySelector('.mt-select__name');
  const off = new AbortController(), on = { signal: off.signal }; let all = [], at = -1, active = -1, shut = null;

  const lamp = (c) => { if (!c.colour) return null; const i = parts('i', { class: 'mt-select__lamp', 'aria-hidden': 'true' }); i.style.setProperty('--lamp', c.colour); return i; };
  const rows = () => [...list.children];
  function show() {
    const c = all[at]; value.replaceChildren(...[c && lamp(c), c ? c.name : o.empty].filter(Boolean)); key.toggleAttribute('data-empty', !c); field.value = c?.name ?? '';
    rows().forEach((r, i) => r.setAttribute('aria-selected', String(i === at)));
  }
  function build() {
    all = read(o.choices); at = Math.min(all.length, Math.max(0, Math.round(Number(o.picked) || 0))) - 1;
    list.replaceChildren(...all.map((c, i) => parts('div', { class: 'mt-select__option', role: 'option', id: `${list.id}-${i}`, 'data-n': i }, parts('span', { class: 'mt-select__value' }, lamp(c), c.name), parts('span', { svg: CHECK })))); show();
    const no = o.state === 'off'; key.disabled = no; root.dataset.state = o.state; key.toggleAttribute('aria-invalid', o.state === 'wrong'); if (o.state === 'wrong') key.setAttribute('aria-invalid', 'true');
  }
  function reach(i, near = true) {
    if (!all.length) return; active = Math.max(0, Math.min(i, all.length - 1)); rows().forEach((r, n) => r.toggleAttribute('data-active', n === active)); key.setAttribute('aria-activedescendant', rows()[active].id);
    if (near) { const r = rows()[active], top = r.offsetTop - 8, low = r.offsetTop + r.offsetHeight + 8; if (top < list.scrollTop) list.scrollTop = top; else if (low > list.scrollTop + list.clientHeight) list.scrollTop = low - list.clientHeight; }
  }
  function open(first = at) {
    if (shut || key.disabled || !all.length) return; const f = float(key, list, { gap: 9 * unit(root), match: true, signal: off.signal }); list.dataset.in = ''; key.setAttribute('aria-expanded', 'true'); key.dataset.down = ''; reach(first < 0 ? 0 : first);
    const quit = leave([root, list], () => close()); shut = () => { quit(); f.close(); };
  }
  function close() { if (!shut) return; shut(); shut = null; delete list.dataset.in; delete key.dataset.down; key.setAttribute('aria-expanded', 'false'); key.removeAttribute('aria-activedescendant'); }
  function pick(i) { const was = at; at = i; show(); close(); if (was !== at) tell(root, all[at].name, { index: at }); }

  const jump = typed(() => rows(), (r) => all[Number(r.dataset.n)].name, (r) => { const i = Number(r.dataset.n); if (shut) reach(i); else pick(i); });
  key.addEventListener('click', (e) => { if (e.detail) delete list.dataset.keys; if (shut) close(); else open(); }, on);
  key.addEventListener('keydown', (e) => {
    const k = e.key; list.dataset.keys = '';
    if (!shut) { if (k === 'ArrowDown' || k === 'ArrowUp' || k === 'Enter' || k === ' ') { e.preventDefault(); open(); } else jump(e); return; }
    if (k === 'ArrowDown') { e.preventDefault(); reach(active + 1); } else if (k === 'ArrowUp') { e.preventDefault(); if (e.altKey) pick(active); else reach(active - 1); } else if (k === 'PageDown') { e.preventDefault(); reach(active + 8); } else if (k === 'PageUp') { e.preventDefault(); reach(active - 8); }
    else if (k === 'Home') { e.preventDefault(); reach(0); } else if (k === 'End') { e.preventDefault(); reach(all.length - 1); } else if (k === 'Enter' || k === ' ') { e.preventDefault(); pick(active); } else if (k === 'Tab') pick(active); else jump(e);
  }, on);
  list.addEventListener('pointermove', (e) => { const r = e.target.closest('.mt-select__option'); if (r) { delete list.dataset.keys; reach(Number(r.dataset.n), false); } }, on);
  list.addEventListener('pointerdown', (e) => e.preventDefault(), on); // the key keeps the focus
  list.addEventListener('click', (e) => { const r = e.target.closest('.mt-select__option'); if (r) pick(Number(r.dataset.n)); }, on);

  build(); if (o.open) open();
  return {
    update(next) { const was = shut; o = { ...o, ...next }; if ('choices' in next || 'picked' in next || 'empty' in next || 'state' in next) { close(); build(); if (was || o.open) open(); } if ('open' in next) { if (o.open) open(); else close(); } },
    destroy() { close(); off.abort(); list.replaceChildren(); value.replaceChildren(); },
  };
}
