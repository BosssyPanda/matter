import { parts, say } from 'keys';

/** Put your own content into the element with the class "__real" and set `loading` to false when it is there. */
const ROWS = [['Ada', 'Night train, two beds', '$148'], ['Bo', 'Window seat, one way', '$72'], ['Inés', 'Two bikes, one dog', '$96'], ['Gus', 'Group of four, return', '$110'], ['Hana', 'Ferry, car and cabin', '$84'], ['Cleo', 'School trip, morning', '$126'], ['Finn', 'Bus, ten rides', '$38'], ['Dan', 'Lost ticket, fee', '$64']];
export function mount(root, options = {}) {
  let o = { shape: 'Rows', loading: true, count: 4, image: '/assets/pictures/raw-stack-800.webp', title: 'Order 1036', text: 'Night train to Oslo, two beds. Leaves on 12 January.', ...options }, was = null; const real = root.querySelector('.mt-placeholder__real'), bones = root.querySelector('.mt-placeholder__bones'), c = 'mt-placeholder__';
  const bone = (width, as) => parts('span', { class: `${c}bone`, 'data-as': as, style: width ? `width: ${width}%` : null }), line = (width, tall) => parts('span', { class: `${c}line`, 'data-tall': tall }, bone(width)), words = (...x) => parts('div', { class: `${c}words` }, ...x);
  function draw() {
    const n = Math.max(1, Math.min(8, Math.round(o.count))); root.dataset.shape = o.shape; root.setAttribute('aria-busy', String(!!o.loading));
    if (o.shape === 'Rows') { real.replaceChildren(...ROWS.slice(0, n).map(([a, b, d]) => parts('div', { class: `${c}row` }, parts('span', { class: `${c}letter`, 'aria-hidden': 'true' }, a[0]), words(parts('strong', { class: `${c}name` }, a), parts('span', { class: `${c}text` }, b)), parts('span', { class: `${c}price` }, d)))); bones.replaceChildren(...ROWS.slice(0, n).map((_, i) => parts('div', { class: `${c}row` }, bone(0, 'round'), words(line([34, 26, 40, 30][i % 4]), line([72, 84, 66, 78][i % 4])), bone(0)))); }
    else if (o.shape === 'Text') { real.replaceChildren(words(parts('strong', { class: `${c}title` }, o.title), parts('p', { class: `${c}text` }, o.text))); bones.replaceChildren(words(line(46, true), ...Array.from({ length: n }, (_, i) => line(i === n - 1 ? 58 : [96, 100, 92, 98][i % 4])))); }
    else { real.replaceChildren(parts('img', { class: `${c}picture`, src: o.image, alt: '' }), words(parts('strong', { class: `${c}title` }, o.title), parts('p', { class: `${c}text` }, o.text))); bones.replaceChildren(bone(0, 'picture'), words(line(44, true), line(96), line(62))); }
    if (was !== null && was !== !!o.loading) say(root, o.loading ? 'Loading' : 'Loaded'); was = !!o.loading;
  }
  draw(); return { update(next) { o = { ...o, ...next }; draw(); }, destroy() { real.replaceChildren(); bones.replaceChildren(); } };
}
