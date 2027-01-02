import { drag, figure, parts, run, tell } from 'keys';

/** From your own page: { goals: [{ name: 'Books', done: 2, goal: 3, unit: '' }, …] }. Every row ends at the same place: the largest of goal and done. */
export function mount(root, options = {}) {
  let o = { goals: '', time: 50, now: '', set: true, ...options }, l = [], rows = [], stop = () => {}, grow = 0; const c = 'mt-goal-bars__', list = root.querySelector(`.${c}list`), off = new AbortController(), line = parts('div', { class: `${c}now`, 'aria-hidden': 'true' }, parts('span'));
  const read = () => (Array.isArray(o.goals) ? o.goals.map((g) => ({ name: String(g.name ?? ''), done: Math.max(0, Number(g.done) || 0), goal: Math.max(0, Number(g.goal) || 0), unit: String(g.unit ?? '') })) : String(o.goals).split(',').map((t) => /^\s*(.+?)\s+([\d.]+)\s*\/\s*([\d.]+)\s*(.*?)\s*$/.exec(t)).filter(Boolean).map((m) => ({ name: m[1], done: parseFloat(m[2]), goal: parseFloat(m[3]), unit: m[4] }))).filter((g) => g.goal > 0);
  /** All goals stand under each other at four fifths of the width; what is done is measured against that. */
  const AT = 0.8, step = (g) => (g.goal >= 100 ? 5 : g.goal >= 20 || !Number.isInteger(g.goal) ? 1 : 1), share = (g) => Math.min(1, (g.done / g.goal) * AT);
  function row(g, i, moved) {
    const { el, say, done, mark } = rows[i], rest = g.goal - g.done, late = g.done / g.goal < o.time / 100 && rest > 0; el.toggleAttribute('data-late', late); done.style.transform = ''; done.style.width = `${share(g) * 100 * grow}%`; mark.style.left = `${(moved ?? AT) * 100}%`; mark.setAttribute('aria-valuenow', String(g.goal)); mark.setAttribute('aria-valuetext', `${figure(g.goal, g.unit)}, ${figure(g.done, g.unit)} done`);
    say.replaceChildren(parts('b', {}, figure(g.done)), ` of ${figure(g.goal, g.unit)}, ${rest > 0 ? `${figure(Math.round(rest * 100) / 100)} to go` : rest < 0 ? `${figure(Math.round(-rest * 100) / 100)} more` : 'done'}`); el.title = late ? 'Behind' : rest > 0 ? 'On time' : 'Reached';
  }
  const send = (i) => { o.goals = l.map((g) => `${g.name} ${g.done}/${g.goal}${g.unit ? ` ${g.unit}` : ''}`).join(', '); tell(root, `${l[i].name} ${l[i].goal}`, { goals: o.goals }); }, put = (i, goal, moved) => { const g = l[i], s = step(g); g.goal = Math.max(s, Math.round(goal / s) * s); row(g, i, moved); };
  function draw() {
    l = read().slice(0, 12); rows = l.map((g, i) => {
      const say = parts('span', { class: `${c}say` }), done = parts('i', { class: `${c}done` }), mark = parts('span', { class: `${c}mark`, role: 'slider', tabindex: o.set ? '0' : '-1', 'aria-label': `Goal for ${g.name}`, 'aria-valuemin': '1', 'aria-valuemax': String(Math.ceil(g.goal * 4)), 'aria-disabled': o.set ? null : 'true' }), track = parts('div', { class: `${c}track` }, done, mark), el = parts('div', { class: `${c}row` }, parts('span', { class: `${c}name` }, g.name), say, track); let from = 0, wide = 1;
      if (o.set) { drag(mark, { signal: off.signal, start() { stop(); grow = 1; from = g.goal; wide = track.clientWidth || 1; mark.setAttribute('data-held', ''); mark.focus({ preventScroll: true }); }, move(dx) { const at = Math.max(0.08, Math.min(0.98, AT + dx / wide)); put(i, from * (at / AT), at); done.style.width = `${Math.min(1, (g.done / from) * AT) * 100}%`; }, end() { mark.removeAttribute('data-held'); const a = parseFloat(mark.style.left) / 100, w = parseFloat(done.style.width); run(260, (t) => { row(g, i, a + (AT - a) * t); done.style.width = `${w + (share(g) * 100 - w) * t}%`; }); send(i); } });
        mark.addEventListener('keydown', (e) => { const n = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 10, PageDown: -10 }[e.key]; if (!n) return; e.preventDefault(); stop(); grow = 1; put(i, g.goal + n * step(g)); send(i); }, { signal: off.signal }); }
      return { el, say, done, mark };
    });
    line.firstChild.textContent = o.now; const t = AT * Math.min(100, Math.max(0, o.time)); list.style.setProperty('--now', String(t)); line.style.left = `${t}%`; line.toggleAttribute('data-end', o.time > 62); line.hidden = !l.length; list.replaceChildren(...rows.map((r) => r.el), line); stop(); stop = run(700, (t) => { grow = t; l.forEach((g, i) => row(g, i)); });
  }
  draw(); return { update(next) { const own = Object.keys(next).every((k) => String(next[k]) === String(o[k])); o = { ...o, ...next }; if (!own) draw(); }, destroy() { stop(); off.abort(); list.replaceChildren(); } };
}
