import { calm, flip, menu, parts, rove, say, tell } from 'keys';

const VIEWS = { Inbox: 'inbox', Snoozed: 'snoozed', Done: 'done' }, LATER = [['Later today', '17:00'], ['Tomorrow', '9:00'], ['Next Monday', '9:00'], ['In two weeks', '9:00']];
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`, low = (s) => String(s).toLowerCase();
/** "Ada / Subject / 9:12 / new / first message | Me: answer | message; …". The fourth field is new, done, snoozed or a dash. A message that starts "Me:" is ours. */
function read(text) {
  return String(text ?? '').split(';').slice(0, 300).map((r, i) => {
    const [who, subject = '', when = '', flag = '', ...rest] = r.split(' / ').map((x) => x.trim()); if (!who) return null;
    const msgs = rest.join(' / ').split('|').map((m) => m.trim()).filter(Boolean).map((m) => ({ mine: /^me:/i.test(m), text: m.replace(/^me:\s*/i, '') }));
    const status = /^done$/i.test(flag) ? 'done' : /^snoozed/i.test(flag) ? 'snoozed' : 'inbox';
    return { id: `c${i}`, who, subject, when, unread: /^new$/i.test(flag), status, later: status === 'snoozed' ? 'Tomorrow, 9:00' : '', msgs: msgs.length ? msgs : [{ mine: false, text: subject }] };
  }).filter(Boolean);
}
/** mt-change says { action: 'open', who }, { action: 'done', who }, { action: 'snooze', who, until }, { action: 'back', who } (out of done or snoozed), { action: 'unread', who } or { action: 'reply', who, text }. The page does whatever has to be done; nothing is sent from here. */
export function mount(root, options = {}) {
  let o = { items: '', view: 'Inbox', open: 'Automatic', reply: true, draft: '', ...options };
  const c = 'mt-conversations__', $ = (s) => root.querySelector(`.${c}${s}`), off = new AbortController(), on = { signal: off.signal };
  const ul = $('items'), none = $('none'), search = $('search'), clear = $('clear'), talk = $('talk'), blank = $('blank'), thread = $('thread'), scroll = $('scroll'), text = $('text'), send = $('send'), note = $('note'), form = $('reply');
  let all = [], view = 'Inbox', q = '', now = null, timer = 0, noteTimer = 0, gate = 0; const els = new Map();
  const list = () => all.filter((x) => x.status === VIEWS[view] && (!q || low(`${x.who} ${x.subject} ${x.msgs.map((m) => m.text).join(' ')}`).includes(low(q))));
  const narrow = () => root.hasAttribute('data-narrow');
  const mark = (s) => { if (!q) return s; const i = low(s).indexOf(low(q)); return i < 0 ? s : [s.slice(0, i), parts('mark', {}, s.slice(i, i + q.length)), s.slice(i + q.length)]; };
  /* ---- the list ---- */
  function drawList(keepFocus) {
    const rows = list(), held = ul.contains(document.activeElement) ? document.activeElement.dataset.id : null, go = flip([...ul.children]);
    const nodes = rows.map((x) => {
      let li = els.get(x.id); if (!li) { li = parts('li', { class: `${c}row`, role: 'option', tabindex: '-1', 'data-id': x.id }, parts('i', { class: `${c}lamp`, 'aria-hidden': 'true' }), parts('div', { class: `${c}lines` }, parts('div', { class: `${c}line1` }, parts('span', { class: `${c}who` }), parts('span', { class: `${c}when` })), parts('div', { class: `${c}subj` }), parts('div', { class: `${c}snip` }))); els.set(x.id, li); }
      const [l1, subj, snip] = li.querySelector(`.${c}lines`).children, last = x.msgs.at(-1);
      l1.firstChild.replaceChildren(...[mark(x.who)].flat()); l1.lastChild.textContent = x.status === 'snoozed' ? x.later : x.when; subj.replaceChildren(...[mark(x.subject)].flat()); snip.replaceChildren(...[mark(`${last.mine ? 'You: ' : ''}${last.text}`)].flat());
      li.toggleAttribute('data-unread', x.unread); li.setAttribute('aria-selected', String(now === x)); li.setAttribute('aria-label', `${x.unread ? 'Unread. ' : ''}${x.who}, ${x.subject}, ${x.status === 'snoozed' ? x.later : x.when}`); return li;
    });
    for (const [id, li] of els) if (!rows.some((x) => x.id === id)) { li.remove(); if (!all.some((x) => x.id === id)) els.delete(id); }
    nodes.forEach((n, i) => { if (ul.children[i] !== n) ul.insertBefore(n, ul.children[i] ?? null); });
    const tab = nodes.find((n) => n.getAttribute('aria-selected') === 'true') ?? nodes[0]; for (const n of nodes) n.tabIndex = n === tab ? 0 : -1; go();
    none.hidden = nodes.length > 0; none.textContent = q ? `Nothing here has "${q}" in it.` : view === 'Inbox' ? 'Nothing is left in the inbox.' : view === 'Snoozed' ? 'Nothing is snoozed.' : 'Nothing is done yet.';
    const n = (s) => all.filter((x) => x.status === s).length, un = all.filter((x) => x.status === 'inbox' && x.unread).length;
    root.querySelectorAll(`.${c}view`).forEach((b) => { const k = n(VIEWS[b.dataset.view]); b.lastElementChild.textContent = k ? String(k) : ''; });
    $('sum').textContent = un ? `${un} unread` : all.some((x) => x.status === 'inbox') ? 'All read' : ''; if (held && keepFocus !== false) els.get(held)?.focus({ preventScroll: true });
  }
  /* ---- the open one ---- */
  function show(x, way) {
    const was = now; now = x; for (const [id, li] of els) li.setAttribute('aria-selected', String(x?.id === id)); clearTimeout(timer); talk.hidden = !x; blank.hidden = !!x; form.hidden = !o.reply;
    if (!x) { root.dataset.pane = 'list'; return; } if (was !== x) { const t = els.get(x.id); t?.scrollIntoView({ block: 'nearest' }); }
    $('subject').textContent = x.subject; $('from').textContent = `${x.who}${x.status === 'snoozed' ? `, back ${x.later.toLowerCase()}` : x.status === 'done' ? ', done' : ''}`;
    const inbox = x.status === 'inbox', s = $('snooze'), d = $('done'); s.hidden = !inbox; d.lastChild.textContent = inbox ? 'Done' : x.status === 'snoozed' ? 'Bring back' : 'Reopen'; d.firstChild.outerHTML = inbox ? '{{icon:check}}' : '{{icon:undo}}'; $('unread').hidden = !inbox;
    $('unread').setAttribute('aria-pressed', String(x.unread));
    thread.replaceChildren(...x.msgs.map((m) => parts('li', { class: `${c}msg`, 'data-mine': m.mine || null }, parts('span', { class: `${c}by` }, m.mine ? 'You' : x.who), parts('p', { class: `${c}bubble` }, m.text)))); scroll.scrollTop = scroll.scrollHeight;
    if (way === 'press' || (way === 'key' && !narrow())) root.dataset.pane = narrow() && way === 'press' ? 'open' : root.dataset.pane;
    if (x.unread && inbox) timer = setTimeout(() => { x.unread = false; drawList(); if (now === x) $('unread').setAttribute('aria-pressed', 'false'); }, calm() ? 0 : 500);
    tell(root, { action: 'open', who: x.who });
  }
  function change(x, status, later, word) {
    const rows = list(), at = rows.indexOf(x), before = { status: x.status, later: x.later }, heldList = ul.contains(document.activeElement), heldTalk = talk.contains(document.activeElement);
    x.status = status; x.later = later ?? ''; const rest = list(), pick = rest[Math.min(at, rest.length - 1)] ?? null; drawList(false);
    if (now === x) show(narrow() ? null : pick, 'key'); if (narrow()) root.dataset.pane = 'list';
    const li = pick && els.get(pick.id); if ((heldList || heldTalk || narrow()) && li) li.focus({ preventScroll: true }); else if (heldTalk || heldList) search.focus({ preventScroll: true });
    drawList(); tellNote(word, () => { x.status = before.status; x.later = before.later; drawList(); if (VIEWS[view] === x.status) els.get(x.id)?.focus({ preventScroll: true }); else { view = Object.keys(VIEWS).find((k) => VIEWS[k] === x.status); setView(view); } tell(root, { action: 'back', who: x.who }); });
    say(root, word); tell(root, status === 'done' ? { action: 'done', who: x.who } : status === 'snoozed' ? { action: 'snooze', who: x.who, until: later } : { action: 'back', who: x.who });
  }
  function tellNote(textual, undo) { clearTimeout(noteTimer); note.replaceChildren(parts('span', {}, textual), parts('button', { type: 'button', onclick: () => { undo(); note.hidden = true; } }, 'Undo')); note.hidden = false; noteTimer = setTimeout(() => { note.hidden = true; }, 6000); }
  function later(x, anchor) { menu(root, LATER.map(([name, keys]) => ({ name, keys })), anchor, { label: 'Snooze until', side: 'bottom', align: 'end', closed: () => $('snooze').setAttribute('aria-expanded', 'false'), pick: (i) => change(x, 'snoozed', `${i.name}, ${i.keys}`, `Snoozed until ${i.name.toLowerCase()}, ${i.keys}.`) }); $('snooze').setAttribute('aria-expanded', 'true'); }
  function setView(v) { view = v; root.querySelectorAll(`.${c}view`).forEach((b) => { b.setAttribute('aria-checked', String(b.dataset.view === v)); b.tabIndex = b.dataset.view === v ? 0 : -1; }); drawList(false); const r = list(); if (!now || !r.includes(now)) show(narrow() ? null : r[0] ?? null, 'auto'); }
  /* ---- hands ---- */
  ul.addEventListener('click', (e) => { const li = e.target.closest('[role="option"]'); if (!li) return; const x = all.find((y) => y.id === li.dataset.id); li.focus({ preventScroll: true }); for (const n of ul.children) n.tabIndex = n === li ? 0 : -1; show(x, 'press'); if (narrow()) $('subject').focus({ preventScroll: true }); }, on);
  ul.addEventListener('keydown', (e) => {
    const li = e.target.closest('[role="option"]'); if (!li || e.altKey || e.ctrlKey || e.metaKey) return; const x = all.find((y) => y.id === li.dataset.id), rows = [...ul.children], i = rows.indexOf(li), k = e.key; let to = -1;
    if (k === 'ArrowDown') to = Math.min(i + 1, rows.length - 1); else if (k === 'ArrowUp') to = Math.max(i - 1, 0); else if (k === 'Home') to = 0; else if (k === 'End') to = rows.length - 1;
    else if (k === 'Enter' || k === ' ') { e.preventDefault(); show(x, 'press'); if (narrow()) $('subject').focus({ preventScroll: true }); return; }
    else if (low(k) === 'e' && x.status === 'inbox') { e.preventDefault(); change(x, 'done', '', 'Marked as done.'); return; } else if (low(k) === 's' && x.status === 'inbox') { e.preventDefault(); later(x, li); return; }
    else if (low(k) === 'u' && x.status === 'inbox') { e.preventDefault(); x.unread = !x.unread; clearTimeout(timer); drawList(); if (now === x) $('unread').setAttribute('aria-pressed', String(x.unread)); say(root, x.unread ? 'Marked as unread' : 'Marked as read'); tell(root, { action: x.unread ? 'unread' : 'read', who: x.who }); return; } else return;
    e.preventDefault(); const t = rows[to]; for (const n of rows) n.tabIndex = n === t ? 0 : -1; t.focus({ preventScroll: true }); t.scrollIntoView({ block: 'nearest' }); if (!narrow()) show(all.find((y) => y.id === t.dataset.id), 'key');
  }, on);
  root.querySelectorAll(`.${c}view`).forEach((b) => b.addEventListener('click', () => setView(b.dataset.view), on)); rove($('views'), `.${c}view`, { way: 'across', moved: (el) => setView(el.dataset.view), signal: off.signal });
  search.addEventListener('input', () => { q = search.value.trim(); clear.hidden = !q; drawList(); const r = list(); say(root, q ? `${plural(r.length, 'conversation', 'conversations')} found` : ''); }, on);
  clear.addEventListener('click', () => { search.value = ''; q = ''; clear.hidden = true; drawList(); search.focus(); }, on);
  search.addEventListener('keydown', (e) => { if (e.key === 'Escape' && search.value) { e.preventDefault(); clear.click(); } else if (e.key === 'ArrowDown') { const first = ul.querySelector('[tabindex="0"]'); if (first) { e.preventDefault(); first.focus(); } } }, on);
  $('back').addEventListener('click', () => { root.dataset.pane = 'list'; els.get(now?.id)?.focus({ preventScroll: true }); }, on);
  $('done').addEventListener('click', () => { const x = now; if (!x) return; if (x.status === 'inbox') change(x, 'done', '', 'Marked as done.'); else change(x, 'inbox', '', 'Back in the inbox.'); }, on);
  $('snooze').addEventListener('click', (e) => { if (now) later(now, e.currentTarget); }, on);
  $('unread').addEventListener('click', () => { const x = now; if (!x) return; x.unread = !x.unread; clearTimeout(timer); drawList(); $('unread').setAttribute('aria-pressed', String(x.unread)); say(root, x.unread ? 'Marked as unread' : 'Marked as read'); tell(root, { action: x.unread ? 'unread' : 'read', who: x.who }); }, on);
  const ready = () => { const t = text.value.trim(); send.setAttribute('aria-disabled', String(!t)); return t; };
  text.addEventListener('input', ready, on);
  text.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); form.requestSubmit(); } }, on);
  form.addEventListener('submit', (e) => { e.preventDefault(); const t = ready(), x = now; if (!t || !x) return; x.msgs.push({ mine: true, text: t }); text.value = ''; ready(); const li = parts('li', { class: `${c}msg`, 'data-mine': true, 'data-fresh': true }, parts('span', { class: `${c}by` }, 'You'), parts('p', { class: `${c}bubble` }, t)); thread.append(li); scroll.scrollTop = scroll.scrollHeight; drawList(); tell(root, { action: 'reply', who: x.who, text: t }); say(root, 'Reply sent'); text.focus(); }, on);
  const eye = new ResizeObserver(() => { const n = root.clientWidth < 700 * parseFloat(getComputedStyle(root).fontSize) / 17; if (n !== narrow()) { root.toggleAttribute('data-narrow', n); if (!n) root.dataset.pane = 'list'; else root.dataset.pane = 'list'; } }); eye.observe(root);
  function build() {
    all = read(o.items); els.clear(); ul.replaceChildren(); root.toggleAttribute('data-narrow', root.clientWidth < 700 * parseFloat(getComputedStyle(root).fontSize) / 17); root.dataset.pane = 'list'; now = null; q = ''; search.value = ''; clear.hidden = true;
    view = VIEWS[o.view] ? o.view : 'Inbox'; const want = all.find((x) => low(x.who) === low(o.open)); if (want) view = Object.keys(VIEWS).find((k) => VIEWS[k] === want.status);
    setView(view); const none = o.open === 'Nothing open'; if (none) show(null, 'auto'); else if (want) { show(want, 'auto'); drawList(false); } if (o.open === 'First one open' && !want && list()[0]) show(list()[0], 'auto'); if (o.open === 'First one open' && narrow() && now) root.dataset.pane = 'open'; form.hidden = !o.reply || !now; text.value = o.draft ?? ''; ready();
  }
  build();
  return { update(next) { const again = 'items' in next; o = { ...o, ...next }; if (again) build(); else if ('view' in next && VIEWS[o.view]) setView(o.view); else if ('open' in next) build(); else if ('draft' in next) { text.value = o.draft ?? ''; ready(); } form.hidden = !o.reply || !now; }, destroy() { off.abort(); eye.disconnect(); clearTimeout(timer); clearTimeout(noteTimer); ul.replaceChildren(); thread.replaceChildren(); } };
}
