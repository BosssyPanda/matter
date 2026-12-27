import { parts, say, tell } from 'keys';

/** From your own page: { steps: [{ name: 'Read the question', time: 2 }], now: 1 }; `now` one more than there are steps means done, `done` are the words for that. It closes by itself when it is done, unless somebody opened it. */
export function mount(root, options = {}) {
  let o = { steps: '', now: 1, open: false, done: 'Thought for', time: true, ...options }, own = false, was = null, ended = false; const c = 'mt-thinking-steps__', $ = (s) => root.querySelector(`.${c}${s}`), head = $('head'), fold = $('fold'), off = new AbortController(), long = (n) => (n < 60 ? `${Math.round(n * 10) / 10} s` : `${Math.floor(n / 60)} min ${Math.round(n % 60)} s`);
  const read = () => (Array.isArray(o.steps) ? o.steps.map((s) => ({ name: String(s.name ?? ''), time: Number(s.time) || 0 })) : String(o.steps).split(',').map((s) => /^\s*(.+?)(?:\s+([\d.]+))?\s*$/.exec(s)).filter(Boolean).map((m) => ({ name: m[1], time: parseFloat(m[2]) || 0 })));
  function turn(open) { head.setAttribute('aria-expanded', String(open)); fold.toggleAttribute('data-shut', !open); }
  function draw() {
    const all = read(), n = all.length, at = Math.max(1, Math.min(Math.round(o.now), n + 1)), done = at > n, sum = all.slice(0, done ? n : at - 1).reduce((t, s) => t + s.time, 0), words = done ? `${o.done} ${o.time && sum ? long(sum) : `${n} steps`}`.trim() : all[at - 1]?.name ?? ''; root.toggleAttribute('data-done', done); $('now').textContent = words; $('sum').textContent = done || !o.time || !sum ? '' : long(sum);
    $('list').replaceChildren(...all.map((s, i) => { const is = i + 1 < at ? 'done' : i + 1 === at ? 'now' : 'later'; return parts('li', { class: `${c}step`, 'data-is': is, ...(is === 'now' ? { 'aria-current': 'step' } : {}) }, parts('i', { 'aria-hidden': 'true', svg: is === 'done' ? '{{icon:check}}' : '' }), parts('span', {}, s.name, parts('span', { class: `${c}is` }, `, ${is}`)), o.time && s.time && is === 'done' ? parts('b', {}, long(s.time)) : null); })); if (was !== null && was !== words) say(root, words); if (was !== null && done !== ended && !own) turn(!done && !!o.open); was = words; ended = done;
  }
  head.addEventListener('click', () => { own = true; const open = o.open = head.getAttribute('aria-expanded') !== 'true'; turn(open); tell(root, open ? 'open' : 'shut', { open }); }, { signal: off.signal });
  turn(!!o.open); draw(); return { update(next) { const turned = 'open' in next && next.open !== o.open; o = { ...o, ...next }; draw(); if (turned) turn(!!o.open); }, destroy() { off.abort(); $('list').replaceChildren(); } };
}
