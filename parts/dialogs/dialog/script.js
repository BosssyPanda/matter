import { modal, parts } from 'keys';

/** mt-change says 'yes' (e.detail.fields: what stands in the fields, by name), 'no' or 'close'. `fill: (middle) => { middle.append(…) }` puts your own things into the middle, instead of the three samples. A field with `required` is asked for before it shuts. */
const TEXT = ['Clay remembers. A cup that was pushed out of round while it was wet will find its way back there in the fire, however straight you made it afterwards.', 'So every piece rests for two days under cloth before anybody touches it again. The rim dries first and the foot last, and a piece that dries too quickly cracks where the two meet.', 'Then it is turned over and trimmed. This is the moment to look at the foot: it carries the weight, and it is the only place that stays without glaze.', 'The first firing takes ten hours and makes the clay hard but thirsty. The glaze goes on in one dip, and whatever touches the shelf is wiped clean by hand.', 'The second firing is the hot one. Nobody opens the kiln before it has cooled down to eighty degrees, not even to look.'];
export function mount(root, options = {}) {
  let o = { content: 'a form', open: false, fill: null, ...options }, answer = 'close', fields = null, shown = ''; const c = 'mt-dialog__', $ = (s) => root.querySelector(`.${c}${s}`), middle = $('middle'), form = $('form'), off = new AbortController(), on = { signal: off.signal };
  const win = modal($('box'), { signal: off.signal, shut() { root.dispatchEvent(new CustomEvent('mt-change', { bubbles: true, detail: { value: answer, ...(answer === 'yes' ? { fields } : {}) } })); root.dispatchEvent(new CustomEvent('matter:value', { bubbles: true, detail: { values: { open: false }, own: true } })); } }), shut = (a) => { answer = a; win.close(); };
  const field = (label, name, set = {}, full = false, tag = 'input') => parts('label', { class: `${c}field`, ...(full ? { 'data-full': '' } : {}) }, parts('span', {}, label), parts(tag, { class: `${c}in`, name, autocomplete: 'off', ...set }));
  function fill() {
    const now = o.fill ? 'own' : o.content; if (now === shown) return; shown = now; middle.replaceChildren(); if (o.fill) { o.fill(middle); return; }
    if (o.content === 'a long text') middle.append(...TEXT.map((t) => parts('p', {}, t)));
    else if (o.content === 'a picture') middle.append(parts('img', { src: '/assets/pictures/enamel-pots.webp', alt: 'Three enamel pots on blue linen' }));
    else { const note = field('Note', 'note', { rows: 2 }, true, 'textarea'); note.lastElementChild.value = 'The handles a little wider than last time.'; middle.append(parts('div', { class: `${c}fields` }, field('Piece', 'piece', { type: 'text', value: 'Vase with two handles', required: true }, true), field('How many', 'many', { type: 'number', min: 1, max: 99, value: 2 }), field('For whom', 'who', { type: 'text', value: 'Edda' }), note)); }
  }
  const reach = () => { if (middle.scrollHeight > middle.clientHeight + 1) middle.tabIndex = 0; else middle.removeAttribute('tabindex'); }, eye = new ResizeObserver(reach); eye.observe(middle);
  $('key').addEventListener('click', () => { answer = 'close'; win.open(); reach(); (middle.querySelector('input, textarea, select') ?? $('yes')).focus(); }, on); $('close').addEventListener('click', () => shut('close'), on); $('no').addEventListener('click', () => shut('no'), on);
  form.addEventListener('submit', (e) => { e.preventDefault(); fields = Object.fromEntries(new FormData(form)); shut('yes'); }, on);
  function draw() { fill(); if (o.open) win.open(true); else if ($('box').hasAttribute('data-quiet')) win.close(); reach(); }
  draw(); return { update(next) { o = { ...o, ...next }; draw(); }, destroy() { off.abort(); eye.disconnect(); middle.replaceChildren(); middle.removeAttribute('tabindex'); } };
}
