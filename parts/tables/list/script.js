import { parts } from 'keys';

const SIGNS = { vase: '{{icon:vase}}', bowl: '{{icon:bowl}}', tag: '{{icon:tag}}', gift: '{{icon:gift}}', bell: '{{icon:bell}}', cup: '{{icon:cup}}', box: '{{icon:box}}', truck: '{{icon:truck}}', user: '{{icon:user}}', file: '{{icon:file}}', folder: '{{icon:folder}}', mail: '{{icon:mail}}', image: '{{icon:image}}', gift: '{{icon:gift}}', pin: '{{icon:pin}}' };
/** "Two scarves / 1036, found on the 9:40 / $2 / tag; Six umbrellas / …" */
const read = (t) => String(t ?? '').split(';').map((s) => s.split(' / ').map((x) => x.trim())).map(([name, more = '', value = '', sign = '']) => ({ name, more, value, sign })).filter((r) => r.name).slice(0, 60);

export function mount(root, options = {}) {
  let o = { items: '', action: '', ...options }, all = [];
  function draw() { all = read(o.items); root.replaceChildren(...all.map((r) => parts('li', { class: 'mt-list__row' }, parts('span', { class: 'mt-list__picture', 'aria-hidden': 'true', svg: SIGNS[r.sign] ?? '' }, /[./]/.test(r.sign) && parts('img', { src: r.sign, alt: '' })), parts('span', { class: 'mt-list__text' }, parts('strong', { class: 'mt-list__name' }, r.name), r.more && parts('span', { class: 'mt-list__more' }, r.more)), r.value && parts('span', { class: 'mt-list__value' }, r.value), parts('button', { class: 'mt-list__key', type: 'button', 'aria-label': `${o.action || 'Open'} ${r.name}`, svg: o.action ? null : '{{icon:right}}', onclick: () => root.dispatchEvent(new CustomEvent('mt-press', { bubbles: true, detail: { value: r.name } })) }, o.action)))); } draw();
  return { update(next) { o = { ...o, ...next }; draw(); }, destroy() { root.replaceChildren(); } };
}
