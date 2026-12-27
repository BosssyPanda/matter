import { parts, tell } from 'keys';

/** `back: false` when nobody may go back: then the done steps cannot be pressed. */
export function mount(root, options = {}) {
  let o = { steps: '', now: 1, way: 'Side by side', back: true, ...options }; const list = root.querySelector('.mt-steps__list'), off = new AbortController(), c = 'mt-steps__', SAY = { done: 'done', now: 'now', later: 'still to come' };
  function draw() {
    const all = String(o.steps).split(';').map((s) => s.split(/:(.*)/s).map((t) => (t ?? '').trim())).filter(([n]) => n), now = Math.max(1, Math.min(Math.round(o.now), all.length + 1)); root.dataset.way = o.way;
    list.replaceChildren(...all.map(([name, small = ''], i) => {
      const is = i + 1 < now ? 'done' : i + 1 === now ? 'now' : 'later', press = is === 'done' && o.back;
      return parts('li', { class: `${c}step`, 'data-is': is, 'aria-current': is === 'now' ? 'step' : null }, parts('span', { class: `${c}rail`, 'aria-hidden': 'true' }), parts(press ? 'button' : 'div', { class: `${c}press`, type: press ? 'button' : null, 'data-step': i + 1, 'aria-label': press ? `Back to ${name}, done` : null },
        parts('span', { class: `${c}disc`, 'aria-hidden': 'true', 'data-state': is === 'done' ? 'good' : is === 'now' ? 'wait' : null, svg: is === 'done' ? '{{icon:check}}' : null }, is === 'done' ? null : String(i + 1)), parts('span', { class: `${c}words` }, parts('span', { class: `${c}name` }, name), parts('span', { class: `${c}small`, 'aria-label': `${small}, ${SAY[is]}`, role: 'note' }, small))));
    }));
  }
  list.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; o.now = Number(b.dataset.step); draw(); list.children[o.now - 1].querySelector(`.${c}press`)?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); tell(root, o.now, { now: o.now }); }, { signal: off.signal });
  draw(); return { update(next) { o = { ...o, ...next }; draw(); }, destroy() { off.abort(); list.replaceChildren(); } };
}
