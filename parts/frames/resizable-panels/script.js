import { drag, names, parts, tell } from 'keys';

/** Your own content: put it into the panels (class "__in"). `least` is the smallest share in percent; pulled below half of it, a panel folds away. */
export function mount(root, options = {}) {
  let o = { panels: '', shares: '', way: 'Side by side', least: 14, ...options }, now = [], old = [], from = null; const c = 'mt-resizable-panels__', off = new AbortController(), on = { signal: off.signal }, id = names('panel');
  const tall = () => o.way === 'One above the other', panels = () => [...root.querySelectorAll(`.${c}panel`)], grips = () => [...root.querySelectorAll(`.${c}grip`)], round = (n) => Math.round(n * 10) / 10;
  function show() {
    panels().forEach((p, i) => { p.style.setProperty('--share', now[i]); p.toggleAttribute('data-shut', now[i] < 0.05); p.inert = now[i] < 0.05; });
    grips().forEach((g, i) => { const room = now[i] + now[i + 1]; g.setAttribute('aria-valuemin', '0'); g.setAttribute('aria-valuemax', String(Math.round(room))); g.setAttribute('aria-valuenow', String(Math.round(now[i]))); g.setAttribute('aria-valuetext', now[i] < 0.05 ? 'folded away' : `${Math.round(now[i])} percent`); });
  }
  /** Border i goes to a new share of the panel before it; the panel behind it gives or takes the rest. */
  function move(i, want, own) { const room = now[i] + now[i + 1], least = Math.min(o.least, room / 2), fit = (v) => (v < least ? (v < least / 2 ? 0 : least) : v); let a = fit(Math.max(0, Math.min(want, room))); const b = fit(room - a); a = round(room - b); if (a === now[i]) return; now[i] = a; now[i + 1] = round(b); show(); if (own) tell(root, now.map(Math.round).join(', '), { shares: now.map(round).join(', ') }); }
  function draw() {
    root.dataset.way = o.way; const all = String(o.panels).split(';').map((s) => s.split(/:([\s\S]*)/).map((t) => (t ?? '').trim())).filter(([n]) => n).slice(0, 4), given = String(o.shares).split(',').map(Number); const raw = all.map((_, i) => (Number.isFinite(given[i]) && given[i] >= 0 ? given[i] : 100 / all.length)), sum = raw.reduce((x, y) => x + y, 0) || 1; now = raw.map((x) => round((x / sum) * 100)); old = [...now];
    root.replaceChildren(...all.flatMap(([n, t = ''], i) => [i > 0 && parts('div', { class: `${c}grip`, role: 'separator', tabindex: '0', 'aria-orientation': tall() ? 'horizontal' : 'vertical', 'aria-label': `Border between ${all[i - 1][0]} and ${n}`, 'aria-controls': `${id}-${i - 1}` }, parts('span', { class: `${c}knob`, 'aria-hidden': 'true' })), parts('section', { class: `${c}panel`, id: `${id}-${i}`, 'aria-label': n }, parts('div', { class: `${c}in` }, parts('strong', { class: `${c}name` }, n), ...t.split(' / ').map((l) => parts('p', { class: `${c}text` }, l))))]).filter(Boolean)); show();
    for (const [i, g] of grips().entries()) {
      drag(g, { signal: off.signal, start: () => { from = now[i]; g.dataset.held = ''; }, move: (dx, dy) => { const box = root.getBoundingClientRect(); move(i, from + ((tall() ? dy / box.height : dx / box.width) * 100)); }, end: () => { g.removeAttribute('data-held'); if (now[i] !== from) tell(root, now.map(Math.round).join(', '), { shares: now.map(round).join(', ') }); } });
      g.addEventListener('dblclick', () => { now = [...old]; show(); tell(root, 'set back', { shares: now.join(', ') }); }, on);
      g.addEventListener('keydown', (e) => { const step = e.shiftKey ? 10 : 2, room = now[i] + now[i + 1], least = Math.min(o.least, room / 2), to = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.key]; let want = null; if (to) want = now[i] + to * step; else if (e.key === 'Home') want = 0; else if (e.key === 'End') want = room; else if (e.key === 'Enter') want = now[i] < 0.05 ? old[i] || least : 0; if (want === null) return; e.preventDefault(); if (to && now[i] < 0.05 && to > 0) want = least; if (to && now[i + 1] < 0.05 && to < 0) want = room - least; if (to && now[i] <= least && to < 0) want = 0; if (to && now[i + 1] <= least && to > 0) want = room; move(i, want, true); }, on);
    }
  }
  draw(); return { update(next) { o = { ...o, ...next }; draw(); }, destroy() { off.abort(); root.replaceChildren(); } };
}
