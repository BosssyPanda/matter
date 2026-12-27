import { names, parts, tell } from 'keys';

/** mt-change says the name of the picked colour; the event mt-colour brings { name, colour } as well. `name`: its name in a form. */
const read = (t) => String(t ?? '').split(',').map((s) => s.trim()).filter(Boolean).slice(0, 40).map((s) => { const out = /\(out\)/.test(s), m = /^(.*?)\s*(#[\da-f]{3,8}|(?:rgb|hsl|oklch|oklab)\([^)]*\))?\s*$/i.exec(s.replace(/\s*\(out\)/g, '')); return { name: m?.[1] || m?.[2] || s, colour: m?.[2] || '#8a8b90', out }; });

export function mount(root, options = {}) {
  let o = { items: '', picked: 0, name: '', ...options }, items = []; const box = root.querySelector('.mt-colour-chips__all'), now = root.querySelector('.mt-colour-chips__now'), own = names('chip'), off = new AbortController();
  const boxes = () => [...box.querySelectorAll('input')], word = () => { now.textContent = items[o.picked - 1]?.name ?? ''; };
  function build() {
    items = read(o.items); box.replaceChildren(...items.map((i) => { const face = parts('span', { class: 'mt-colour-chips__face', 'aria-hidden': 'true', svg: '{{icon:check}}' }); face.style.setProperty('--face', i.colour); return parts('label', { class: 'mt-colour-chips__chip', title: i.out ? `${i.name}, sold out` : i.name }, parts('input', { class: 'mt-colour-chips__in', type: 'radio', name: o.name || own, value: i.name, disabled: i.out }), face, parts('span', { class: 'mt-colour-chips__name' }, i.name, i.out && ', sold out')); }));
    boxes().forEach((b, i) => { b.checked = i === o.picked - 1 && !b.disabled; }); if (items[o.picked - 1]?.out) o.picked = 0; word();
  }
  box.addEventListener('change', () => { const i = boxes().findIndex((b) => b.checked); if (i < 0) return; o.picked = i + 1; word(); root.dispatchEvent(new CustomEvent('mt-colour', { bubbles: true, detail: items[i] })); tell(root, items[i].name, { picked: i + 1 }); }, { signal: off.signal });
  build(); return { update(next) { o = { ...o, ...next }; build(); }, destroy() { off.abort(); box.replaceChildren(); now.textContent = ''; } };
}
