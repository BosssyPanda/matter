import { leave, parts, places, tell } from 'keys';

/** Your own page goes into the element with the class "__content". `rows` are only the sample: place → "name, who, how it stands (good, wait, wrong); next row". `to` gives a place its address. */
const ROWS = { Orders: '1036 Vase with two handles, Edda, Firing (wait); 1037 Bowls, set of six, Ada, Packed (good); 1038 Teapot, matt black, Bo, Glazing (wait); 1039 Plates, set of four, Gus, Late (wrong); 1040 Lamp foot, tall, Hana, Packed (good)', Kilns: 'Kiln one, 1060 °C, Firing (wait); Kiln two, 180 °C, Cooling (good)', Glazes: 'Celadon, 14 kg, Enough (good); Matt black, 2 kg, Low (wrong); Butter, 9 kg, Enough (good)' };
export function mount(root, options = {}) {
  let o = { groups: '', now: 'Orders', side: 'Left', find: '', rows: ROWS, to: (p) => `#${p.id}`, ...options }, quit = null; const c = 'mt-app-frame__', $ = (s) => root.querySelector(`.${c}${s}`), grid = $('grid'), side = $('side'), key = $('menu'), box = $('places'), field = $('in'), list = $('rows'), off = new AbortController(), on = { signal: off.signal };
  const shut = (back) => { quit?.(); quit = null; grid.removeAttribute('data-open'); key.setAttribute('aria-expanded', 'false'); if (back) key.focus({ preventScroll: true }); };
  const open = () => { grid.dataset.open = ''; key.setAttribute('aria-expanded', 'true'); (box.querySelector('[aria-current]') ?? box.querySelector('a'))?.focus({ preventScroll: true }); quit = leave([side, key], (why) => shut(why === 'escape')); };
  /** From the end, so that a name may contain commas. */
  const cells = (s) => { const [, text, kind] = /^\s*([\s\S]*?)\s*(?:\((good|wait|wrong)\))?\s*$/.exec(s), t = text.split(',').map((x) => x.trim()), state = t.pop() ?? '', who = t.pop() ?? ''; return { name: t.join(', '), who, state, kind }; };
  function rows() {
    const word = field.value.trim().toLowerCase(), all = String(o.rows[o.now] ?? '').split(';').filter((s) => s.trim() && s.toLowerCase().includes(word)).map(cells);
    list.replaceChildren(...(all.length ? all.map((r) => parts('li', { class: `${c}row` }, parts('b', {}, r.name), parts('span', {}, r.who), parts('span', { class: `${c}state` }, parts('i', { 'aria-hidden': 'true', style: `--lamp: ${{ good: 'var(--good)', wrong: '#d8412a' }[r.kind] ?? 'var(--mark)'}` }), r.state))) : [parts('li', { class: `${c}none` }, word ? `Nothing found for “${field.value.trim()}”` : 'Nothing here yet')]));
  }
  function draw() {
    grid.dataset.side = o.side; $('name').textContent = o.now; field.placeholder = o.find; field.setAttribute('aria-label', o.find || 'Find');
    box.replaceChildren(...places(o.groups).flatMap((g) => [parts('h3', { class: `${c}group` }, g.name), parts('ul', { class: `${c}list`, 'aria-label': g.name || null }, ...g.places.map((p) => parts('li', {}, parts('a', { class: `${c}place`, href: o.to(p), 'data-name': p.name, 'aria-current': p.name === o.now ? 'page' : null, svg: p.sign }, parts('span', {}, p.name), p.count && parts('em', {}, p.count)))))])); rows();
  }
  key.addEventListener('click', () => { if (quit) shut(); else open(); }, on); field.addEventListener('input', rows, on); $('key').addEventListener('click', (e) => tell(root, e.currentTarget.textContent), on); $('bell').addEventListener('click', (e) => { const b = e.currentTarget; b.querySelector('i').hidden = true; b.setAttribute('aria-label', 'Messages'); tell(root, 'Messages'); }, on);
  box.addEventListener('click', (e) => { const a = e.target.closest('a'); if (!a) return; if (a.getAttribute('href').startsWith('#')) e.preventDefault(); o.now = a.dataset.name; field.value = ''; draw(); if (quit) shut(true); else box.querySelector('[aria-current]')?.focus({ preventScroll: true }); tell(root, o.now, { now: o.now }); }, on);
  draw(); return { update(next) { o = { ...o, ...next }; draw(); }, destroy() { quit?.(); off.abort(); box.replaceChildren(); list.replaceChildren(); } };
}
