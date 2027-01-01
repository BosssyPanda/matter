import { carry, flip, parts, rove, say, tell } from 'keys';

const low = (s) => String(s).toLowerCase();
/** "Pack the kitchen; - Wrap the plates (done); - Label the boxes; Book the van (done)": a line that starts with "- " is a step of the task above; "(done)" at the end ticks it. */
function read(text) {
  const out = []; let n = 0; for (const raw of String(text ?? '').split(/;|\n/).slice(0, 200)) {
    const step = /^\s*-\s+/.test(raw), line = raw.replace(/^\s*-\s+/, '').trim(), done = /\(done\)\s*$/i.test(line), t = line.replace(/\s*\(done\)\s*$/i, '').trim(); if (!t) continue;
    const item = { id: `i${++n}`, text: t, done, steps: [] }; if (step && out.length) out.at(-1).steps.push(item); else out.push(item);
  }
  return { tasks: out, next: n };
}
const fin = (t) => (t.steps.length ? t.steps.every((s) => s.done) : t.done), leaves = (tasks) => tasks.flatMap((t) => (t.steps.length ? t.steps : [t]));
/** mt-change says { action: 'done' | 'undone', text }, { action: 'add', text, under }, { action: 'delete', text }, { action: 'move', text } and { action: 'undo' }. The page keeps the real list; nothing here is saved. */
export function mount(root, options = {}) {
  let o = { tasks: '', done: 'Sink to the bottom', add: true, groove: true, ...options };
  const c = 'mt-checklist__', $ = (s) => root.querySelector(`.${c}${s}`), off = new AbortController(), on = { signal: off.signal }, list = $('tasks'), none = $('none'), form = $('add'), input = $('new'), undo = $('undo');
  let tasks = [], next = 0, history = [], last = '', open = null; const els = new Map();
  const snap = () => JSON.stringify({ tasks, next }), find = (id) => { for (const t of tasks) { if (t.id === id) return [t, null, tasks]; const s = t.steps.find((x) => x.id === id); if (s) return [s, t, t.steps]; } return [null, null, null]; };
  const ordered = (arr) => (o.done === 'Sink to the bottom' ? [...arr.filter((x) => !fin(x)), ...arr.filter(fin)] : o.done === 'Hide' ? arr.filter((x) => !fin(x)) : arr);
  const id = () => `i${++next}`;
  function commit() { history.push(last || snap()); if (history.length > 60) history.shift(); }
  /* ---- drawing ---- */
  function line(x, isTask) {
    let li = els.get(x.id); if (!li) {
      const t = parts('span', { class: `${c}text`, id: `${root.id || 'cl'}-${x.id}` }), count = parts('span', { class: `${c}count` }), add = parts('button', { class: `${c}addstep`, type: 'button', tabindex: -1, 'data-act': 'add', svg: '{{icon:plus}}' }), del = parts('button', { class: `${c}del`, type: 'button', tabindex: -1, 'data-act': 'del', svg: '{{icon:trash}}' });
      const check = parts('button', { class: `${c}check`, type: 'button', role: 'checkbox', tabindex: -1, 'data-act': 'check', svg: '{{icon:check}}' }), grip = parts('button', { class: `${c}grip`, type: 'button', tabindex: -1, 'aria-hidden': 'true', svg: '{{icon:grip}}' });
      li = parts('li', { class: `${c}${isTask ? 'task' : 'step'}`, 'data-id': x.id }, parts('div', { class: `${c}line` }, grip, check, t, count, ...(isTask ? [add] : []), del));
      if (isTask) li.append(parts('ol', { class: `${c}steps` }), parts('form', { class: `${c}stepform`, hidden: true }, parts('input', { class: `${c}stepin`, type: 'text', placeholder: 'Add a step', 'aria-label': 'New step', autocomplete: 'off', spellcheck: 'false' }))); els.set(x.id, li);
    }
    const text = li.querySelector(`.${c}text`), done = fin(x), mixed = isTask && x.steps.length > 0 && !done && x.steps.some((s) => s.done), check = li.querySelector(`.${c}check`);
    if (text.textContent !== x.text) text.textContent = x.text; li.dataset.done = done ? '' : null; li.toggleAttribute('data-done', done); check.setAttribute('aria-checked', mixed ? 'mixed' : String(done)); check.setAttribute('aria-labelledby', text.id); check.toggleAttribute('data-down', done || mixed);
    check.querySelector('svg')?.remove(); check.insertAdjacentHTML('beforeend', mixed ? '{{icon:minus}}' : '{{icon:check}}');
    li.querySelector(`.${c}grip`).setAttribute('aria-hidden', 'true'); li.querySelector(`[data-act="del"]`).setAttribute('aria-label', `Delete ${x.text}`); const ad = li.querySelector(`[data-act="add"]`); ad?.setAttribute('aria-label', `Add a step to ${x.text}`);
    const count = li.querySelector(`.${c}count`); count.textContent = isTask && x.steps.length ? `${x.steps.filter((s) => s.done).length} of ${x.steps.length}` : ''; return li;
  }
  function sync(ul, want) { want.forEach((li, i) => { if (ul.children[i] !== li) ul.insertBefore(li, ul.children[i] ?? null); }); while (ul.children.length > want.length) ul.lastChild.remove(); }
  function draw() {
    const held = root.getRootNode().activeElement?.closest?.('[data-id]')?.dataset.id, inCheck = root.getRootNode().activeElement?.matches?.(`.${c}check`), go = flip([...root.querySelectorAll(`.${c}task, .${c}step`)], 240), shown = ordered(tasks);
    sync(list, shown.map((t) => { const li = line(t, true); sync(li.querySelector(`.${c}steps`), ordered(t.steps).map((s) => line(s, false))); li.querySelector(`.${c}steps`).hidden = !t.steps.length; const f = li.querySelector(`.${c}stepform`); f.hidden = open !== t.id; return li; }));
    for (const [k, li] of els) if (!tasks.some((t) => t.id === k || t.steps.some((s) => s.id === k))) els.delete(k); go();
    none.hidden = shown.length > 0 || tasks.length > 0 && o.done !== 'Hide'; if (!tasks.length) none.hidden = false; form.hidden = !o.add; $('meter').hidden = false;
    const all = leaves(tasks), n = all.filter((x) => x.done).length, share = all.length ? n / all.length : 0, g = $('groove'); $('sum').textContent = !all.length ? 'No tasks' : n === all.length ? 'All done' : `${n} of ${all.length} done`; g.style.setProperty('--p', String(share)); g.setAttribute('aria-valuenow', String(Math.round(share * 100))); g.setAttribute('aria-valuetext', $('sum').textContent); g.hidden = !o.groove;
    undo.setAttribute('aria-disabled', String(!history.length)); const checks = [...list.querySelectorAll(`.${c}check`)].filter((b) => b.offsetParent !== null), want = held && checks.find((b) => b.closest('[data-id]').dataset.id === held) ? held : null; checks.forEach((b) => { b.tabIndex = (want ? b.closest('[data-id]').dataset.id === want : b === checks[0]) ? 0 : -1; });
    if (held && inCheck) checks.find((b) => b.closest('[data-id]').dataset.id === held)?.focus({ preventScroll: true }); last = snap();
  }
  /* ---- changes ---- */
  function toggle(x, isTask) {
    commit(); if (isTask && x.steps.length) { const to = !fin(x); x.steps.forEach((s) => { s.done = to; }); x.done = to; } else x.done = !x.done; draw(); const d = fin(x); say(root, `${x.text} ${d ? 'done' : 'not done'}, ${$('sum').textContent}`); tell(root, { action: d ? 'done' : 'undone', text: x.text });
  }
  function remove(x, parent, arr) { commit(); const at = arr.indexOf(x); arr.splice(at, 1); if (!parent && open === x.id) open = null; draw(); const rest = [...list.querySelectorAll(`.${c}check`)].filter((b) => b.offsetParent !== null), near = rest.find((b) => b.closest('[data-id]').dataset.id === (ordered(arr)[Math.min(at, arr.length - 1)]?.id)) ?? rest[0]; if (near) { near.tabIndex = 0; near.focus({ preventScroll: true }); } else input.focus(); say(root, `${x.text} deleted`); tell(root, { action: 'delete', text: x.text }); }
  function addTask(text) { const t = { id: id(), text, done: false, steps: [] }; commit(); tasks.push(t); draw(); say(root, `${text} added`); tell(root, { action: 'add', text }); }
  function addStep(t, text) { commit(); const s = { id: id(), text, done: false, steps: [] }; t.steps.push(s); t.done = false; draw(); say(root, `${text} added to ${t.text}`); tell(root, { action: 'add', text, under: t.text }); }
  function back() { if (!history.length) return; const s = JSON.parse(history.pop()); tasks = s.tasks; next = Math.max(next, s.next); draw(); say(root, 'Undone'); tell(root, { action: 'undo' }); }
  /** A drop changes the order: read it from the page and keep it. */
  function dropped(el) {
    history.push(last || snap()); const map = new Map(leaves(tasks).map((x) => [x.id, x])); const top = [...list.children].map((li) => tasks.find((t) => t.id === li.dataset.id)).filter(Boolean), hidden = tasks.filter((t) => !top.includes(t));
    for (const li of list.children) { const t = tasks.find((q) => q.id === li.dataset.id); if (t) t.steps = [...li.querySelectorAll(`:scope > .${c}steps > .${c}step`)].map((s) => map.get(s.dataset.id)).filter(Boolean); } tasks = [...top, ...hidden]; draw(); say(root, 'Moved'); tell(root, { action: 'move', text: find(el.dataset.id)[0]?.text ?? '' });
  }
  const steps = () => [...list.querySelectorAll(`.${c}steps`)], moverT = carry(root, { item: `.${c}task`, grip: `.${c}task > .${c}line .${c}grip`, lists: () => [list], name: (el) => find(el.dataset.id)[0]?.text ?? '', done: dropped, signal: off.signal }), moverS = carry(root, { item: `.${c}step`, grip: `.${c}step .${c}grip`, lists: steps, name: (el) => find(el.dataset.id)[0]?.text ?? '', done: dropped, signal: off.signal });
  /* ---- hands ---- */
  list.addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]'); if (!b) return; const li = b.closest('[data-id]'), [x, parent, arr] = find(li.dataset.id); if (!x) return; const isTask = !parent;
    if (b.dataset.act === 'check') toggle(x, isTask); else if (b.dataset.act === 'del') remove(x, parent, arr); else if (b.dataset.act === 'add') { open = x.id; draw(); li.querySelector(`.${c}stepin`).focus(); }
  }, on);
  list.addEventListener('keydown', (e) => {
    const i = e.target.closest?.(`.${c}stepin`); if (i) { const li = i.closest(`.${c}task`), t = find(li.dataset.id)[0]; if (e.key === 'Escape') { e.preventDefault(); open = null; draw(); li.querySelector(`.${c}check`).focus(); } return; }
    const b = e.target.closest?.(`.${c}check`); if (!b) return; const li = b.closest('[data-id]'), [x, parent, arr] = find(li.dataset.id), k = e.key;
    if (k === 'Enter') { e.preventDefault(); return; } if (k === 'Delete' || k === 'Backspace') { e.preventDefault(); remove(x, parent, arr); return; } if (low(k) === 'n' && !parent && !e.metaKey && !e.ctrlKey) { e.preventDefault(); open = x.id; draw(); li.querySelector(`.${c}stepin`).focus(); return; }
    if (e.altKey && (k === 'ArrowUp' || k === 'ArrowDown')) { e.preventDefault(); const moved = (parent ? moverS : moverT).move(li, k === 'ArrowDown' ? 1 : -1); if (moved) { const again = els.get(x.id)?.querySelector(`.${c}check`); again?.focus({ preventScroll: true }); } }
  }, on);
  list.addEventListener('submit', (e) => { e.preventDefault(); const f = e.target.closest(`.${c}stepform`), inp = f?.querySelector('input'), t = find(f.closest('[data-id]').dataset.id)[0], v = inp?.value.trim(); if (!v || !t) return; addStep(t, v); const again = els.get(t.id)?.querySelector(`.${c}stepin`); again.value = ''; again.focus(); }, on);
  list.addEventListener('focusout', (e) => { const i = e.target.closest?.(`.${c}stepin`); if (i && !i.value.trim() && !i.closest('li').contains(e.relatedTarget)) setTimeout(() => { if (open) { open = null; draw(); } }, 0); }, on);
  form.addEventListener('submit', (e) => { e.preventDefault(); const v = input.value.trim(); if (!v) return; addTask(v); input.value = ''; input.focus(); list.closest(`.${c}scroll`).scrollTop = 1e6; }, on);
  undo.addEventListener('click', () => { if (undo.getAttribute('aria-disabled') !== 'true') back(); }, on);
  root.addEventListener('keydown', (e) => { if (low(e.key) === 'z' && (e.metaKey || e.ctrlKey) && !e.shiftKey && !e.target.closest?.('input')) { e.preventDefault(); back(); } }, on);
  rove(list, `.${c}check`, { way: 'down', turn: false, signal: off.signal });
  function build() { const made = read(o.tasks); tasks = made.tasks; next = made.next; history = []; open = null; els.clear(); list.replaceChildren(); last = ''; draw(); }
  const eye = new ResizeObserver(() => root.toggleAttribute('data-narrow', root.clientWidth < 560 * parseFloat(getComputedStyle(root).fontSize) / 17)); eye.observe(root);
  build();
  return { update(next2) { const again = 'tasks' in next2; o = { ...o, ...next2 }; if (again) build(); else draw(); }, destroy() { off.abort(); eye.disconnect(); list.replaceChildren(); } };
}
