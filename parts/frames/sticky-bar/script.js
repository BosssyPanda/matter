import { parts, tell } from 'keys';

/** `leave: true`: it leaves on the way down and comes back at the first move up. `rows` is only the sample: "name: what; next row". Your own page goes in place of the list. */
const ROWS = 'Trip: Oslo to Narvik; For: Inés; Seats: Two, by the window; Coach: 14, quiet; Beds: Upper and lower; Platform: Two; Change: In Boden, 40 minutes; Leaves: 12 January 2027; Price: $180; Paid: By card, on the train; Note: One dog, medium';
export function mount(root, options = {}) {
  let o = { edge: 'On top', leave: false, rows: ROWS, ...options }, last = 0, frame = 0; const view = root.querySelector('.mt-sticky-bar__view'), bar = root.querySelector('.mt-sticky-bar__bar'), list = root.querySelector('dl'), off = new AbortController(), on = { signal: off.signal };
  function show() { frame = 0; const y = view.scrollTop, rest = view.scrollHeight - view.clientHeight - y, low = o.edge === 'At the bottom'; root.toggleAttribute('data-under', low ? rest > 3 : y > 3); if (Math.abs(y - last) > 4 || y < 4) { root.toggleAttribute('data-gone', !!o.leave && y > last && y > 40 && !bar.contains(document.activeElement)); last = y; } }
  const soon = () => { if (!frame) frame = requestAnimationFrame(show); };
  const draw = () => { root.dataset.edge = o.edge; list.replaceChildren(...String(o.rows).split(';').map((s) => s.split(/:([\s\S]*)/).map((t) => (t ?? '').trim())).filter(([n]) => n).map(([n, t = '']) => parts('div', {}, parts('dt', {}, n), parts('dd', {}, t)))); if (!o.leave) root.removeAttribute('data-gone'); show(); };
  view.addEventListener('scroll', soon, { ...on, passive: true }); bar.addEventListener('focusin', () => root.removeAttribute('data-gone'), on); root.querySelector('button').addEventListener('click', (e) => tell(root, e.currentTarget.textContent), on); const eye = new ResizeObserver(soon); eye.observe(view);
  draw(); return { update(next) { o = { ...o, ...next }; draw(); }, destroy() { cancelAnimationFrame(frame); eye.disconnect(); off.abort(); list.replaceChildren(); } };
}
