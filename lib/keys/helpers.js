// Helpers for app parts. `import { float, rove } from 'keys';` at the top of a script.js puts the functions themselves into the part (lib/keys/expand.mjs), so a copied part needs nothing else.
// Each one starts with a line "// == name needs other, names".

// == calm
/** Does this visitor want no movement? Asked at the moment, it can change. */
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
// == tell
/** Says a new value to whoever listens: root.addEventListener('mt-change', (e) => e.detail.value). `set` names the settings that changed with it, so that MATTER's own dials follow: tell(root, 'Cobalt', { picked: 2 }). */
function tell(root, value, set) {
  root.dispatchEvent(new CustomEvent('mt-change', { bubbles: true, detail: { value } }));
  if (set) root.dispatchEvent(new CustomEvent('matter:value', { bubbles: true, detail: { values: set, own: true } }));
}
// == say
/** Speaks a short text to screen readers, without moving the focus. */
function say(root, text) {
  let box = root.querySelector(':scope > [data-say]');
  if (!box) { box = document.createElement('span'); box.dataset.say = ''; box.setAttribute('role', 'status'); box.style.cssText = 'position:absolute;width:1px;height:1px;margin:-1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap'; root.append(box); }
  box.textContent = ''; setTimeout(() => { box.textContent = text; }, 60);
}
// == unit
/** One px of the design at the size the part has now: gap: 10 * unit(root). */
const unit = (el) => parseFloat(getComputedStyle(el).fontSize) / 17;
// == stand
/** How a field stands: 'ready', 'good', 'wrong' or 'off'. Sets it on the root for the look, and on the field for people who cannot see it. */
function stand(root, el, state) { root.dataset.state = state; el.disabled = state === 'off'; if (state === 'wrong') el.setAttribute('aria-invalid', 'true'); else el.removeAttribute('aria-invalid'); }
// == names
let nameCount = 0;
/** A name for an id that no other part on the page has. */
const names = (word) => `mt-${word}-${(nameCount += 1).toString(36)}${Math.random().toString(36).slice(2, 6)}`;
// == float
/** Puts `pop` (an element with popover="manual") beside `anchor`, in the browser's top layer, so nothing can cut it off. Turns to the other side when there is no room.
    `anchor` is an element or a point { x, y }. float(anchor, pop, { side: 'bottom', align: 'start', gap: 8, shift: 0, match: false, signal }) → { place, close } */
function float(anchor, pop, { side = 'bottom', align = 'start', gap = 8, shift = 0, match = false, edge = 8, signal } = {}) {
  const { x: px, y: py } = anchor, box = () => (anchor instanceof Element ? anchor.getBoundingClientRect() : { left: px, right: px, top: py, bottom: py, width: 0, height: 0 });
  if (!pop.matches(':popover-open')) pop.showPopover?.();
  Object.assign(pop.style, { position: 'fixed', inset: 'auto', margin: '0' });
  const place = () => {
    const a = box(), W = document.documentElement.clientWidth, H = document.documentElement.clientHeight; if (match) pop.style.minWidth = `${a.width}px`;
    pop.style.maxHeight = ''; const w = pop.offsetWidth, h = pop.offsetHeight, room = { top: a.top - gap - edge, bottom: H - a.bottom - gap - edge, left: a.left - gap - edge, right: W - a.right - gap - edge };
    const back = { top: 'bottom', bottom: 'top', left: 'right', right: 'left' }, upright = side === 'top' || side === 'bottom', need = upright ? h : w; let tall = h; // what is left of the height when there is little room
    const at = room[side] >= need || room[side] >= room[back[side]] ? side : back[side]; let x, y;
    if (at === 'top' || at === 'bottom') { const high = tall = Math.min(h, Math.max(120, room[at])); if (high < h) pop.style.maxHeight = `${high}px`; y = at === 'bottom' ? a.bottom + gap : a.top - gap - high; x = (align === 'end' ? a.right - w : align === 'centre' ? a.left + (a.width - w) / 2 : a.left) + shift; }
    else { x = at === 'right' ? a.right + gap : a.left - gap - w; y = (align === 'end' ? a.bottom - h : align === 'centre' ? a.top + (a.height - h) / 2 : a.top) + shift; }
    x = Math.max(edge, Math.min(x, W - w - edge)); y = Math.max(edge, Math.min(y, H - Math.min(tall, H - 2 * edge) - edge));
    pop.style.left = `${x}px`; pop.style.top = `${y}px`; pop.dataset.side = at; pop.style.setProperty('--from-x', `${a.left + a.width / 2 - x}px`); pop.style.setProperty('--from-y', `${a.top + a.height / 2 - y}px`);
  };
  place(); const off = new AbortController(), o = { signal: signal ? AbortSignal.any([signal, off.signal]) : off.signal };
  addEventListener('scroll', place, { ...o, capture: true, passive: true }); addEventListener('resize', place, o); const eye = new ResizeObserver(place); if (anchor instanceof Element) eye.observe(anchor); o.signal.addEventListener('abort', () => eye.disconnect(), { once: true });
  return { place, close() { off.abort(); if (pop.isConnected && pop.matches(':popover-open')) pop.hidePopover(); } };
}
// == leave
/** Calls `out(why)` when somebody presses outside of these elements, presses Escape, or the focus goes elsewhere. Returns a function that stops it. */
function leave(inside, out) {
  const off = new AbortController(), o = { signal: off.signal, capture: true }, has = (t) => inside.some((el) => el && t instanceof Node && el.contains(t));
  document.addEventListener('pointerdown', (e) => { if (!has(e.composedPath()[0])) out('outside', e); }, o);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); out('escape', e); } }, o);
  document.addEventListener('focusin', (e) => { if (!has(e.target)) out('focus', e); }, o);
  return () => off.abort();
}
// == rove
/** One Tab stop for a whole group, arrow keys inside it. rove(box, '.item', { way: 'both' | 'down' | 'across', turn: true, moved(el) }) → { set(el), stop() } */
function rove(box, pick, { way = 'both', turn = true, moved, signal } = {}) {
  const all = () => [...box.querySelectorAll(pick)].filter((el) => el.getAttribute('aria-disabled') !== 'true' && !el.disabled && el.offsetParent !== null);
  const set = (el, focus) => { for (const x of box.querySelectorAll(pick)) x.tabIndex = x === el ? 0 : -1; if (focus) el?.focus(); };
  const key = (e) => {
    const list = all(), i = list.indexOf(e.target.closest?.(pick)); if (i < 0 || e.altKey || e.ctrlKey || e.metaKey) return; const back = getComputedStyle(box).direction === 'rtl' ? 1 : -1; let to = -1;
    if (way !== 'across' && e.key === 'ArrowDown') to = i + 1; else if (way !== 'across' && e.key === 'ArrowUp') to = i - 1; else if (way !== 'down' && e.key === 'ArrowRight') to = i - back; else if (way !== 'down' && e.key === 'ArrowLeft') to = i + back; else if (e.key === 'Home') to = 0; else if (e.key === 'End') to = list.length - 1; else return;
    if (turn) to = (to + list.length) % list.length; const el = list[Math.max(0, Math.min(to, list.length - 1))]; e.preventDefault(); set(el, true); moved?.(el);
  };
  box.addEventListener('keydown', key, { signal }); box.addEventListener('focusin', (e) => { const el = e.target.closest?.(pick); if (el && box.contains(el)) set(el); }, { signal });
  return { set, stop() { box.removeEventListener('keydown', key); } };
}
// == typed
/** Typing letters jumps to the item that starts with them. typed(() => items, (el) => text, (el) => …) gives a keydown listener. */
function typed(items, text, go) {
  let word = '', timer = 0;
  return (e) => {
    if (e.key.length !== 1 || e.altKey || e.ctrlKey || e.metaKey || (e.key === ' ' && !word)) return false; clearTimeout(timer); timer = setTimeout(() => { word = ''; }, 700); word += e.key.toLowerCase();
    const list = items(), one = [...word].every((c) => c === word[0]), at = list.indexOf(e.target.closest?.('[role]')), want = one ? word[0] : word, ring = one ? [...list.slice(at + 1), ...list.slice(0, at + 1)] : list;
    const hit = ring.find((el) => text(el).trim().toLowerCase().startsWith(want)); if (hit) go(hit); e.preventDefault(); return true;
  };
}
// == drag
/** One pointer, from down to up. drag(el, { start(e), move(dx, dy, e), end(e) }). Works with mouse, pen and finger; the page does not scroll meanwhile if `touch-action: none` is set. */
function drag(el, { start, move, end, signal } = {}) {
  el.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || start?.(e) === false) return; const x = e.clientX, y = e.clientY, id = e.pointerId; try { el.setPointerCapture(id); } catch { /* the pointer is gone already */ }
    const off = new AbortController(), o = { signal: signal ? AbortSignal.any([signal, off.signal]) : off.signal };
    el.addEventListener('pointermove', (m) => { if (m.pointerId === id) move?.(m.clientX - x, m.clientY - y, m); }, o);
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(t, (u) => { if (u.pointerId !== id) return; off.abort(); end?.(u); }, o);
  }, { signal });
}
// == run needs calm
/** Runs `step(t)` with t from 0 to 1 in `ms`, softly. With less movement wanted it jumps to the end. Returns a function that stops it. */
function run(ms, step, done, curve = (t) => 1 - (1 - t) ** 3) {
  if (calm() || ms <= 0) { step(1); done?.(); return () => {}; }
  const from = performance.now(); let id = requestAnimationFrame(function next(now) { const t = Math.min(1, Math.max(0, (now - from) / ms)); step(curve(t)); if (t < 1) id = requestAnimationFrame(next); else done?.(); });
  return () => cancelAnimationFrame(id);
}
// == flip needs calm
/** Moves things from their old places to their new ones. const go = flip(items); …change the order… ; go(); */
function flip(items, ms = 260) {
  const was = new Map([...items].map((el) => [el, el.getBoundingClientRect()]));
  return () => { if (calm()) return; for (const [el, a] of was) { if (!el.isConnected) continue; const b = el.getBoundingClientRect(), dx = a.left - b.left, dy = a.top - b.top; if (dx || dy) el.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: ms, easing: 'cubic-bezier(.2,.8,.3,1)' }); } };
}
// == days
/** Days without hours: always written '2027-01-12', counted in UTC so that no clock change can shift them. */
const days = {
  of: (y, m, d) => new Date(Date.UTC(y, m, d)).toISOString().slice(0, 10),
  today: () => { const n = new Date(); return days.of(n.getFullYear(), n.getMonth(), n.getDate()); },
  read: (s) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s ?? ''); if (!m) return null; const iso = days.of(+m[1], +m[2] - 1, +m[3]); return iso === s ? s : null; },
  add: (s, n) => new Date(Date.parse(`${s}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10),
  month: (s, n) => { const [y, m, d] = s.split('-').map(Number), last = new Date(Date.UTC(y, m + n, 0)).getUTCDate(); return days.of(y, m - 1 + n, Math.min(d, last)); },
  weekday: (s) => (new Date(`${s}T00:00:00Z`).getUTCDay() + 6) % 7, // Monday is 0
  /** The six weeks that show a month, from a Monday (or a Sunday). */
  grid: (s, sunday = false) => { const first = `${s.slice(0, 8)}01`, off = sunday ? (days.weekday(first) + 1) % 7 : days.weekday(first); return Array.from({ length: 42 }, (_, i) => days.add(first, i - off)); },
  say: (s, how = { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }, tongue = 'en-GB') => new Intl.DateTimeFormat(tongue, { ...how, timeZone: 'UTC' }).format(new Date(`${s}T00:00:00Z`)),
};
// == parts
/** Makes an element: parts('button', { class: 'mt-x__key', type: 'button', onclick: fn }, 'Text', child). Text is always text, never markup; { svg: '…' } takes a drawn sign. */
function parts(tag, set = {}, ...inside) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(set)) { if (v === undefined || v === null || v === false) continue; if (k === 'svg') el.innerHTML = v; else if (k.startsWith('on')) el.addEventListener(k.slice(2), v); else if (k === 'style') el.style.cssText = v; else if (k === 'href' && /^(javascript|data|vbscript):/i.test(String(v).replace(/[\u0000-\u0020]/g, ''))) el.setAttribute(k, '#'); /* a link from your data never runs as a program */ else el.setAttribute(k, v === true ? '' : v); }
  el.append(...inside.flat().filter((x) => x !== null && x !== undefined && x !== false)); return el;
}
// == month needs days, parts, calm
/** One month to look at and pick from: @sheet month; goes with it. It fills `box` with a head and a grid.
    month(root, box, { sunday, outside, back, next, today, off(day), look(day, el), press(day), over(day), move(day), turn(±1), say }) → { first, show(day, { focus, way }), paint(), cell(day) } ; days are written '2027-01-12'.
    `look` may set more attributes on a day; `move` gets the day the arrow keys want when two months stand side by side; `turn` gets the presses on the arrows, if the page wants to deal with them itself. */
function month(root, box, { sunday = false, outside = true, back = true, next = true, today = days.today(), off = () => false, look, press, over, move, turn, tongue = 'en-GB' } = {}) {
  const cls = root.classList[0], title = parts('strong', { class: `${cls}__month`, 'aria-live': 'polite' }), grid = parts('div', { class: `${cls}__grid`, role: 'grid' }); let first = '', held = '';
  const arrow = (n) => parts('button', { class: `${cls}__go`, type: 'button', 'aria-label': n < 0 ? 'The month before' : 'The next month', svg: n < 0 ? '{{icon:left}}' : '{{icon:right}}', onclick: () => (turn ? turn(n) : it.show(days.month(first, n), { way: n })) });
  box.replaceChildren(parts('div', { class: `${cls}__head` }, title, back && arrow(-1), next && arrow(1)), grid);
  const it = {
    grid, get first() { return first; }, cell: (day) => grid.querySelector(`[data-day="${day}"]:not([data-out])`) ?? grid.querySelector(`[data-day="${day}"]`),
    show(day, { focus = false, way = 0 } = {}) {
      held = day; const to = `${day.slice(0, 8)}01`;
      if (to !== first) {
        first = to; title.textContent = days.say(first, { month: 'long', year: 'numeric' }, tongue); grid.setAttribute('aria-label', title.textContent); const all = days.grid(first, sunday), rows = [];
        rows.push(parts('div', { class: `${cls}__row`, role: 'row' }, all.slice(0, 7).map((d) => parts('span', { class: `${cls}__week`, role: 'columnheader', 'aria-label': days.say(d, { weekday: 'long' }, tongue) }, days.say(d, { weekday: 'short' }, tongue).slice(0, 2)))));
        for (let w = 0; w < 42; w += 7) rows.push(parts('div', { class: `${cls}__row`, role: 'row' }, all.slice(w, w + 7).map((d) => { const out = d.slice(0, 7) !== first.slice(0, 7); return out && !outside ? parts('span', { role: 'gridcell' }) : parts('button', { class: `${cls}__day`, type: 'button', role: 'gridcell', tabindex: -1, 'data-day': d, 'data-out': out, 'data-now': d === today, 'aria-label': days.say(d, undefined, tongue) }, parts('span', {}, String(+d.slice(8)))); })));
        grid.replaceChildren(...rows); if (way && !calm()) grid.animate([{ transform: `translateX(${way * 26}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 220, easing: 'cubic-bezier(.2,.8,.3,1)' });
      }
      it.paint(); if (focus) it.cell(held)?.focus({ preventScroll: true });
    },
    paint() { for (const c of grid.querySelectorAll('[data-day]')) { c.tabIndex = -1; if (off(c.dataset.day)) c.setAttribute('aria-disabled', 'true'); else c.removeAttribute('aria-disabled'); look?.(c.dataset.day, c); } const c = it.cell(held); if (c) c.tabIndex = 0; },
  };
  const day = (e) => e.target.closest?.('[data-day]');
  grid.addEventListener('click', (e) => { const c = day(e); if (c && !c.hasAttribute('aria-disabled')) { held = c.dataset.day; press?.(held, e); } }); grid.addEventListener('pointerover', (e) => { const c = day(e); if (c) over?.(c.dataset.day); });
  grid.addEventListener('keydown', (e) => {
    const c = day(e); if (!c) return; const d = c.dataset.day, w = sunday ? (days.weekday(d) + 1) % 7 : days.weekday(d);
    const to = { ArrowLeft: () => days.add(d, -1), ArrowRight: () => days.add(d, 1), ArrowUp: () => days.add(d, -7), ArrowDown: () => days.add(d, 7), Home: () => days.add(d, -w), End: () => days.add(d, 6 - w), PageUp: () => days.month(d, e.shiftKey ? -12 : -1), PageDown: () => days.month(d, e.shiftKey ? 12 : 1) }[e.key]?.();
    if (!to) return; e.preventDefault(); over?.(to); if (move) move(to); else it.show(to, { focus: true, way: to < first ? -1 : to.slice(0, 7) > first.slice(0, 7) ? 1 : 0 });
  });
  return it;
}
// == menu needs float, leave, typed, parts, unit
/** Opens a list of actions, with levels: @sheet menu; goes with it. `items`: { name, keys, sign, off, danger, on, items } or '-' for a line; `sign` is a drawn sign, `on` makes a tick.
    menu(root, items, at, { side, align, label, last, own, pick(item), closed(why), across(±1) }) → { close } ; `at` is the key or a point { x, y }; `own`: opened by the page, not by a person, so the focus stays where it is. */
function menu(root, items, at, { side = 'bottom', align = 'start', label = 'Actions', last = false, own = false, pick, closed, across } = {}) {
  const cls = root.classList[0], px = unit(root), lists = [], of = new Map(), key = at instanceof Element ? at : null; let timer = 0, was = null;
  const rows = (el) => [...el.children].filter((x) => of.has(x));
  const cut = (n) => { clearTimeout(timer); while (lists.length > n) { const l = lists.pop(); l.float.close(); l.el.remove(); l.from?.setAttribute('aria-expanded', 'false'); } };
  const end = (why) => { if (!lists.length) return; const held = lists.some((l) => l.el.contains(document.activeElement)); cut(0); stop(); if (held && why !== 'focus' && why !== 'tab') (key ?? root.querySelector('[tabindex="0"]') ?? root).focus({ preventScroll: true }); closed?.(why); };
  const deeper = (r, go) => { const n = lists.findIndex((l) => l.el.contains(r)), open = lists[n + 1]; if (open?.from !== r) { cut(n + 1); show(of.get(r).items, r, { side: 'right', gap: 6 * px, shift: -8 * px }, r); } if (go) rows(lists[n + 1].el)[0]?.focus(); };
  const use = (r) => { const i = of.get(r); if (i.off) return; if (i.items) { deeper(r, true); return; } if ('on' in i) i.on = !i.on; end('pick'); pick?.(i); };
  function show(list, anchor, how, from) {
    const lead = list.some((i) => i !== '-' && (i.sign || 'on' in i)), el = parts('div', { class: `${cls}__menu`, role: 'menu', popover: 'manual', 'aria-label': from ? of.get(from).name : label, tabindex: -1 });
    for (const i of list) {
      if (i === '-') { el.append(parts('div', { class: `${cls}__cut`, role: 'separator' })); continue; }
      const r = parts('div', { class: `${cls}__item`, role: 'on' in i ? 'menuitemcheckbox' : 'menuitem', tabindex: -1, 'aria-checked': 'on' in i ? String(!!i.on) : null, 'aria-disabled': i.off ? 'true' : null, 'aria-haspopup': i.items ? 'menu' : null, 'aria-expanded': i.items ? 'false' : null, 'data-danger': !!i.danger },
        lead && parts('b', { svg: 'on' in i ? (i.on ? '{{icon:check}}' : '') : i.sign ?? '', 'aria-hidden': 'true' }), parts('span', {}, i.name), i.keys && parts('kbd', {}, i.keys), i.items && parts('b', { svg: '{{icon:right}}', 'aria-hidden': 'true' }));
      of.set(r, i); el.append(r);
    }
    root.append(el); const f = float(anchor, el, { edge: 10, ...how }); el.dataset.in = ''; from?.setAttribute('aria-expanded', 'true'); lists.push({ el, from, float: f });
    const jump = typed(() => rows(el), (r) => of.get(r).name, (r) => r.focus());
    el.addEventListener('pointermove', (e) => {
      const r = e.target.closest('[role^="menuitem"]'); if (!r || e.pointerType === 'touch') return; const n = lists.findIndex((l) => l.el === el), open = lists[n + 1];
      const to = open && was && open.from !== r && (open.el.offsetLeft > el.offsetLeft ? e.clientX > was.x : e.clientX < was.x); was = { x: e.clientX }; if (open?.from === r || (document.activeElement === r && !open)) { if (!of.get(r).items) return; } // on the way to the open level: wait a little
      clearTimeout(timer); const act = () => { if (!r.isConnected) return; if (document.activeElement !== r) r.focus({ preventScroll: true }); if (of.get(r).items && !of.get(r).off) deeper(r); else cut(n + 1); }; if (to) timer = setTimeout(act, 240); else if (of.get(r).items && open?.from !== r) { if (document.activeElement !== r) r.focus({ preventScroll: true }); timer = setTimeout(act, 90); } else act();
    });
    el.addEventListener('click', (e) => { const r = e.target.closest('[role^="menuitem"]'); if (r) use(r); }); el.addEventListener('contextmenu', (e) => e.preventDefault());
    el.addEventListener('keydown', (e) => {
      const all = rows(el), r = e.target.closest('[role^="menuitem"]'), i = all.indexOf(r), k = e.key, n = lists.findIndex((l) => l.el === el), go = (j) => all[(j + all.length) % all.length]?.focus();
      if (k === 'ArrowDown') go(i + 1); else if (k === 'ArrowUp') go(i < 0 ? -1 : i - 1); else if (k === 'Home') go(0); else if (k === 'End') go(-1);
      else if (k === 'ArrowRight') { if (r && of.get(r).items && !of.get(r).off) deeper(r, true); else across?.(1); } else if (k === 'ArrowLeft') { if (n) { const from = lists[n].from; cut(n); from.focus(); } else across?.(-1); }
      else if (k === 'Enter' || k === ' ') { if (r) use(r); } else if (k === 'Tab') { end('tab'); key?.focus(); return; } else if (!jump(e)) return;
      e.preventDefault(); e.stopPropagation();
    });
    return el;
  }
  const first = show(items, at, { side, align, gap: (key ? 9 : 2) * px }); if (!own) (last ? rows(first).at(-1) : rows(first)[0])?.focus({ preventScroll: true });
  const stop = leave([key, { contains: (t) => lists.some((l) => l.el.contains(t)) }], (why, e) => { if (why === 'outside' || why === 'focus') { if (key && e.composedPath?.().includes(key)) return; end(why); } else if (lists.length > 1) { const from = lists.at(-1).from; cut(lists.length - 1); from.focus(); } else end('escape'); });
  return { close: () => end('closed'), get open() { return lists.length > 0; } };
}
// == readMenu
/** A menu as one line of text: "Rename =F2, Move to: Kiln one / Kiln two, -, Show prices (on), Delete!" ("=" a shortcut, ":" a level with "/" between its lines, "-" a line, "(on)" "(-)" a tick, "(off)" switched off, "!" red). */
const readMenu = (text) => String(text ?? '').split(',').map((s) => s.trim()).filter(Boolean).slice(0, 40).map((s) => {
  if (s === '-') return s; const level = /^([^:=]+):\s*(.+)$/s.exec(s); if (level) return { name: level[1].trim(), items: readMenu(level[2].replaceAll('/', ',')) };
  const i = { name: s }; i.name = i.name.replace(/\s*=\s*(\S.*)$/, (_, k) => { i.keys = k; return ''; }).replace(/\s*\((on|-|off)\)/, (_, w) => { if (w === 'off') i.off = true; else i.on = w === 'on'; return ''; }).replace(/\s*!$/, () => { i.danger = true; return ''; }).trim(); return i;
});
// == pickList needs float, leave, unit
/** A list to pick from while the focus stays in its field or key: @sheet options; goes with it. Rows are elements with role="option"; `list` is the listbox with popover="manual".
    pickList(root, owner, list, { pick(row, how), opened, closed, side, anchor, first }) → { open(), close(), isOpen, reach(i), rows, key(e) → true when it used the key } */
function pickList(root, owner, list, { pick, opened, closed, side = 'bottom', anchor = owner, first = 0 } = {}) {
  let shut = null, at = -1; const rows = () => [...list.querySelectorAll('[role="option"]:not([aria-disabled="true"])')];
  const it = {
    rows, get isOpen() { return !!shut; }, get at() { return at; },
    reach(i, near = true) {
      const all = rows(); at = all.length ? Math.max(-1, Math.min(i, all.length - 1)) : -1; list.querySelectorAll('[data-active]').forEach((r) => r.removeAttribute('data-active')); const r = all[at]; if (!r) { owner.removeAttribute('aria-activedescendant'); return; }
      r.dataset.active = ''; owner.setAttribute('aria-activedescendant', (r.id ||= `${list.id}-${[...list.querySelectorAll('[role="option"]')].indexOf(r)}`)); if (near) { const top = r.offsetTop - 8, low = r.offsetTop + r.offsetHeight + 8; if (top < list.scrollTop) list.scrollTop = top; else if (low > list.scrollTop + list.clientHeight) list.scrollTop = low - list.clientHeight; }
    },
    open(i = first) { if (shut) { it.place(); return; } const f = float(typeof anchor === 'function' ? anchor() : anchor, list, { side, gap: 9 * unit(root), match: true }); it.place = f.place; list.dataset.in = ''; owner.setAttribute('aria-expanded', 'true'); it.reach(i); const quit = leave([root], (why) => it.close(why)); shut = () => { quit(); f.close(); }; opened?.(); },
    place() {}, close(why) { if (!shut) return; shut(); shut = null; at = -1; delete list.dataset.in; owner.setAttribute('aria-expanded', 'false'); owner.removeAttribute('aria-activedescendant'); closed?.(why); },
    key(e) {
      const k = e.key, n = rows().length; list.dataset.keys = ''; if (!shut) { if ((k === 'ArrowDown' || k === 'ArrowUp') && !e.shiftKey) { e.preventDefault(); it.open(k === 'ArrowUp' ? n - 1 : first); return true; } return false; }
      if (k === 'ArrowDown') it.reach(at + 1 >= n ? 0 : at + 1); else if (k === 'ArrowUp') it.reach(at <= 0 ? n - 1 : at - 1); else if (k === 'PageDown') it.reach(Math.min(n - 1, at + 8)); else if (k === 'PageUp') it.reach(Math.max(0, at - 8)); else if (k === 'Enter' && at >= 0) pick?.(rows()[at], 'key'); else if (k === 'Tab') { it.close('tab'); return false; } else return false; e.preventDefault(); return true;
    },
  };
  list.addEventListener('pointermove', (e) => { const r = e.target.closest('[role="option"]'), i = rows().indexOf(r); delete list.dataset.keys; if (i >= 0 && i !== at) it.reach(i, false); }); list.addEventListener('pointerdown', (e) => { if (!e.target.closest('input, button')) e.preventDefault(); });
  list.addEventListener('click', (e) => { const r = e.target.closest('[role="option"]'); if (r && rows().includes(r)) pick?.(r, 'press'); }); return it;
}
// == readTable
/** A table as two lines of text. Columns: "Order, Piece, Pieces #, Price $, State *" ("#" a number, "$" money, "*" a lamp and a word). Rows: cells by commas, rows by semicolons.
    Gives { columns: [{ name, kind }], rows: [[…]] }, numbers as numbers. */
function readTable(columns, rows) {
  const cols = String(columns ?? '').split(',').map((s) => s.trim()).filter(Boolean).map((s) => { const m = /^(.*?)\s*([#$*])?$/.exec(s); return { name: m[1], kind: { '#': 'number', $: 'money', '*': 'state' }[m[2]] ?? 'text' }; });
  return { columns: cols, rows: String(rows ?? '').split(';').map((r) => r.trim()).filter(Boolean).slice(0, 2000).map((r) => { const c = r.split(',').map((x) => x.trim()); return cols.map((k, i) => (k.kind === 'number' || k.kind === 'money' ? (c[i] === undefined || c[i] === '' ? null : Number(c[i].replace(/[^\d.-]/g, '')) || 0) : c[i] ?? '')); }) };
}
// == cellText
/** How a value stands in a cell: 1200 as "1,200", money as "$1,200" or "$12.50". */
const cellText = (v, kind) => (v === null || v === undefined ? '' : kind === 'money' ? `$${Number(v).toLocaleString('en-US', { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 })}` : kind === 'number' ? Number(v).toLocaleString('en-US') : String(v));
// == tints
/** "Firing yellow, Packed green, Late red" → { firing: 'var(--mark)', … }: which lamp stands beside a word */
const tints = (text) => Object.fromEntries(String(text ?? '').split(',').map((s) => /^\s*(.+?)\s+(\S+)\s*$/.exec(s)).filter(Boolean).map(([, w, c]) => [w.toLowerCase(), { yellow: 'var(--mark)', green: 'var(--good)', red: '#d8412a', grey: '#6a6b70', white: '#e3e0d8' }[c.toLowerCase()] ?? c]));
// == carry needs flip, calm, say
/** Moves things by hand, in one list or between several. carry(root, { item: '.card', grip: '.card', lists: () => [lists], name(el), done(el, list, at), signal })
    The thing itself takes its new place at once and looks like an empty slot (data-held); a copy of it (data-lift) follows the pointer. The lists need position: relative. With the keyboard: Space takes it, arrow keys move it, Space puts it down, Escape puts it back. Returns { move(el, step) }. */
function carry(root, { item, grip = item, lists, name = (el) => el.textContent.trim(), done, signal } = {}) {
  const inList = (l) => [...l.querySelectorAll(item)].filter((x) => !x.hasAttribute('data-lift')), all = () => lists().flatMap(inList); let held = null, home = null;
  const put = (el, list, before) => { if (el.parentElement === list && (el.nextElementSibling === before || (!before && el === inList(list).at(-1)))) return false; const go = flip(all().filter((x) => x !== el), 200); list.insertBefore(el, before ?? null); go(); return true; };
  const end = (el) => done?.(el, el.parentElement, inList(el.parentElement).indexOf(el));
  root.addEventListener('pointerdown', (e) => {
    const g = e.target.closest(grip), el = g?.closest(item), key = e.target.closest('button'); if (!el || e.button || e.target.closest('input, textarea, select, a, [data-still]') || (key && !key.matches(`${grip}, ${item}`))) return;
    const x0 = e.clientX, y0 = e.clientY, id = e.pointerId, off = new AbortController(), o = { signal: signal ? AbortSignal.any([signal, off.signal]) : off.signal }; let copy = null, k = 1, from = null;
    const lift = () => {
      const R = root.getBoundingClientRect(), r = el.getBoundingClientRect(); k = root.offsetWidth / R.width || 1; from = { list: el.parentElement, next: el.nextElementSibling }; copy = el.cloneNode(true); copy.dataset.lift = ''; copy.removeAttribute('id'); copy.setAttribute('aria-hidden', 'true');
      Object.assign(copy.style, { position: 'absolute', left: `${(r.left - R.left) * k}px`, top: `${(r.top - R.top) * k}px`, width: `${el.offsetWidth}px`, height: `${el.offsetHeight}px`, margin: 0, zIndex: 30, pointerEvents: 'none' }); root.append(copy); el.dataset.held = ''; root.dataset.carry = ''; getSelection()?.removeAllRanges();
    };
    addEventListener('pointermove', (m) => {
      if (m.pointerId !== id) return; const dx = m.clientX - x0, dy = m.clientY - y0; if (!copy) { if (Math.hypot(dx, dy) < 5) return; lift(); } m.preventDefault(); copy.style.transform = `translate(${dx * k}px, ${dy * k}px)`;
      const near = lists().map((l) => { const b = l.getBoundingClientRect(); return [Math.max(0, b.left - m.clientX, m.clientX - b.right) * 3 + Math.max(0, b.top - m.clientY, m.clientY - b.bottom), l, b]; }).sort((p, q) => p[0] - q[0])[0]; if (!near) return; const [, list, b] = near;
      put(el, list, inList(list).filter((x) => x !== el).find((x) => m.clientY < b.top + (x.offsetTop - list.scrollTop + x.offsetHeight / 2) / k) ?? null);
    }, { ...o, passive: false });
    const drop = (u) => {
      if (u.pointerId !== id) return; off.abort(); if (!copy) return; if (u.type === 'pointercancel') from.list.insertBefore(el, from.next);
      const c = copy, a = c.getBoundingClientRect(), r = el.getBoundingClientRect(), t = new DOMMatrix(getComputedStyle(c).transform), fin = () => { c.remove(); el.removeAttribute('data-held'); root.removeAttribute('data-carry'); };
      if (calm()) fin(); else c.animate([{ transform: `translate(${t.e}px, ${t.f}px)` }, { transform: `translate(${t.e + (r.left - a.left) * k}px, ${t.f + (r.top - a.top) * k}px)` }], { duration: 190, easing: 'cubic-bezier(.2,.8,.3,1)', fill: 'forwards' }).finished.then(fin, fin);
      addEventListener('click', (x) => { x.stopPropagation(); x.preventDefault(); }, { capture: true, once: true, signal: AbortSignal.timeout(60) }); if (el.parentElement !== from.list || el.nextElementSibling !== from.next) end(el); // the click after a move is not a press
    };
    for (const t of ['pointerup', 'pointercancel']) addEventListener(t, drop, o);
  }, { signal });
  const where = (el) => { const l = inList(el.parentElement); return `${l.indexOf(el) + 1} of ${l.length}`; };
  const move = (el, step, across = 0) => { const ls = lists(), n = ls.indexOf(el.parentElement), l = inList(el.parentElement), i = l.indexOf(el); if (across) { const to = ls[n + across]; if (!to) return false; put(el, to, inList(to)[i] ?? null); return true; } const j = i + step; if (j < 0 || j >= l.length) return false; put(el, el.parentElement, step > 0 ? l[j].nextElementSibling : l[j]); return true; };
  root.addEventListener('keydown', (e) => {
    const g = e.target.closest?.(grip), el = g?.closest(item); if (!el || e.target !== g) return; const k = e.key;
    if (!held) { if (k !== ' ') return; e.preventDefault(); held = el; home = { list: el.parentElement, next: el.nextElementSibling }; el.dataset.taken = ''; say(root, `${name(el)} taken, ${where(el)}. Arrow keys move it, Space puts it down.`); return; } if (held !== el) return;
    const s = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[k]; if (s) { e.preventDefault(); if (move(el, ...s)) { g.focus({ preventScroll: true }); el.scrollIntoView({ block: 'nearest' }); say(root, where(el)); } return; }
    if (k !== ' ' && k !== 'Enter' && k !== 'Escape' && k !== 'Tab') return; if (k !== 'Tab') e.preventDefault(); held = null; el.removeAttribute('data-taken');
    if (k === 'Escape') { home.list.insertBefore(el, home.next); g.focus({ preventScroll: true }); say(root, 'Put back'); } else { say(root, `Put down, ${where(el)}`); if (home.list !== el.parentElement || home.next !== el.nextElementSibling) end(el); }
  }, { signal });
  return { move: (el, step) => { if (!move(el, step)) return false; end(el); return true; } };
}
// == modal needs calm, leave
/** A window in front of the page (a <dialog>): @sheet modal; goes with it. Nothing behind it can be pressed, Escape or a press beside it shuts it, the focus goes back to where it was.
    modal(el, { move, ms, beside, shut(why) }) → { open(quiet), close(why) }. `move` is how it comes in; `quiet` shows it without taking the focus, for a page that starts with it open. */
function modal(el, { move = [{ opacity: 0, transform: 'translateY(-14px) scale(.97)' }, { opacity: 1, transform: 'none' }], ms = 210, beside = true, shut, signal } = {}) {
  let going = null, stop = () => {};
  const open = (quiet = false) => {
    if (going) { going.cancel(); going = null; el.removeAttribute('data-out'); if (el.open && !quiet) return; } if (el.open) return;
    if (quiet) { el.setAttribute('open', ''); el.dataset.quiet = ''; stop = leave([el], (why) => { if (why !== 'focus' && (why !== 'outside' || beside)) close(why); }); return; }
    el.showModal(); if (!calm()) el.animate(move, { duration: ms, easing: 'cubic-bezier(.2,.8,.3,1)' });
  };
  const close = (why = 'close') => {
    if (!el.open || going) return; const end = () => { going = null; stop(); el.removeAttribute('data-out'); if (el.hasAttribute('data-quiet')) { el.removeAttribute('open'); el.removeAttribute('data-quiet'); } else el.close(); shut?.(why); };
    if (calm()) { end(); return; } el.dataset.out = ''; const go = going = el.animate([...move].reverse(), { duration: ms * .75, easing: 'cubic-bezier(.4,0,.8,.5)', fill: 'forwards' }); go.finished.then(() => { end(); go.cancel(); }, () => {});
  };
  el.addEventListener('cancel', (e) => { if (e.target !== el) return; e.preventDefault(); close('escape'); }, { signal });
  el.addEventListener('pointerdown', (e) => { if (e.target !== el || !beside || el.hasAttribute('data-quiet')) return; const r = el.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) close('outside'); }, { signal });
  el.addEventListener('wheel', (e) => { for (let n = e.target; n && n !== el.parentElement; n = n.parentElement) if (n.scrollHeight > n.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(n).overflowY)) return; e.preventDefault(); }, { passive: false, signal }); // the page behind stays where it is
  signal?.addEventListener('abort', () => { going?.cancel(); stop(); if (el.hasAttribute('data-quiet')) { el.removeAttribute('open'); el.removeAttribute('data-quiet'); } else if (el.open) el.close(); }, { once: true });
  return { open, close };
}
// == signs
/** The signs that a setting can name in brackets: "Orders (cart)". */
const signs = { plus: '{{icon:plus}}', search: '{{icon:search}}', home: '{{icon:home}}', cart: '{{icon:cart}}', fire: '{{icon:fire}}', drop: '{{icon:drop}}', bowl: '{{icon:bowl}}', vase: '{{icon:vase}}', grid: '{{icon:grid}}', list: '{{icon:list}}', box: '{{icon:box}}', truck: '{{icon:truck}}', tag: '{{icon:tag}}', calendar: '{{icon:calendar}}', clock: '{{icon:clock}}', chart: '{{icon:chart}}', file: '{{icon:file}}', image: '{{icon:image}}', chat: '{{icon:chat}}', bell: '{{icon:bell}}', star: '{{icon:star}}', heart: '{{icon:heart}}', user: '{{icon:user}}', users: '{{icon:users}}', settings: '{{icon:settings}}' };
// == places needs signs
/** Places to go as one line of text: "Workshop: Orders =12 (cart), Kilns (fire); People: Customers (users)". Semicolons part the groups, "=" gives a number, brackets a sign. → [{ name, places: [{ name, count, sign, mark (the sign's name), id }] }] */
const places = (text) => String(text).split(';').map((g) => {
  const [, name = '', list] = /^(?:([^:,(]*):)?([\s\S]*)$/.exec(g); return { name: name.trim(), places: list.split(',').map((s) => /^\s*([\s\S]*?)(?:\s*=\s*([^()]*?))?\s*(?:\(([\w-]+)\))?\s*$/.exec(s)).filter((m) => m[1]).map((m) => ({ name: m[1], count: m[2] ?? '', sign: signs[m[3]] ?? '', mark: m[3] ?? '', id: m[1].toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-') })) };
}).filter((g) => g.places.length);
// == paint needs parts
const WORDS = new Set('import from export default const let var function return if else for while of in new class extends await async try catch finally throw switch case break continue typeof instanceof null true false undefined this super yield def elif pass None True False lambda and or not with as is select where insert update type interface public private static void struct enum fn use impl match'.split(' '));
const CODE = /((?<!:)\/\/[^\n]*|\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->|(?<=^|\s)#[ !][^\n]*)|("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`)|(<\/?[A-Za-z][\w.-]*|\/>)|(#[\da-fA-F]{3,8}\b|\b\d[\d_]*(?:\.\d+)?(?:px|%|r?em|m?s|deg|fr)?(?![\w.]))|([A-Za-z_$@][\w$]*(?:-[A-Za-z][\w$-]*)?)(?=(\s*\()?)/gm;
/** Colours code, line by line: → [[node, …], …]. It knows the shape of code (words, texts in quotes, numbers, remarks, tags), not each language. */
const paint = (code) => {
  const lines = [[]]; let from = 0; const put = (t, c) => t.split('\n').forEach((s, i) => { if (i) lines.push([]); if (s) lines.at(-1).push(c ? parts('span', { 'data-c': c }, s) : s); });
  for (const m of code.matchAll(CODE)) {
    const end = m.index + m[0].length, word = m[5] && WORDS.has(m[5]) && code[m.index - 1] !== '.' && (!/^\s*:/.test(code.slice(end, end + 3)) || /^(else|try|finally|default)$/.test(m[5]));
    put(code.slice(from, m.index)); put(m[0], m[1] ? 'remark' : m[2] ? 'text' : m[3] ? 'tag' : m[4] ? 'number' : word ? 'word' : m[6] ? 'call' : ''); from = end;
  }
  put(code.slice(from)); return lines;
};
// == readRows
/** "Mon, Tue, Wed; Orders: 31, 34, 29; Returns: 2, 1, -" → { names: ['Mon', …], lines: [{ name: 'Orders', values: [31, 34, 29] }, …] }. The first group is the names below the axis, a dash is a gap. An object of that shape is taken as it is. */
function readRows(text) {
  if (text && typeof text === 'object') return { names: (text.names ?? []).map(String), lines: (text.lines ?? []).map((l) => ({ name: String(l.name ?? ''), values: [...(l.values ?? [])].map((v) => (v === null || v === '' ? NaN : Number(v))) })) };
  const lines = []; let names = [];
  String(text ?? '').split(';').forEach((group, i) => { const s = group.trim(), m = /^([^:]*?)\s*:\s*((?:(?:-?[\d.]+|[-–])\s*(?:,\s*|$))+)$/.exec(s); if (!s) return; if (m && (i || /\p{L}/u.test(m[1]))) lines.push({ name: m[1], values: m[2].split(',').filter((v) => v.trim()).map((v) => parseFloat(v)) }); else if (!i) names = s.split(',').map((v) => v.trim()); });
  return { names, lines };
}
// == scale
/** Round steps for an axis: scale(0, 1187) → { low: 0, high: 1250, ticks: [0, 250, 500, 750, 1000, 1250] } */
function scale(low, high, many = 5) {
  if (!(high > low)) high = low + (Math.abs(low) || 1); const raw = (high - low) / many, p = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].find((m) => m * p >= raw * 0.999) * p, ticks = [];
  for (let i = Math.floor(low / step + 1e-9); i <= Math.ceil(high / step - 1e-9); i++) ticks.push(Number((i * step).toPrecision(12))); return { low: ticks[0], high: ticks.at(-1), ticks };
}
// == figure
/** A number with its unit: figure(1240, '°C') → 1,240 °C, figure(99.5, '$') → $99.50. `short` writes 12,400 as 12.4K. */
function figure(n, unit = '', short = false) {
  if (!Number.isFinite(n)) return '–'; const money = /^[$€£¥₹]$/.test(unit), text = new Intl.NumberFormat('en-US', short && Math.abs(n) >= 1e4 ? { notation: 'compact', maximumFractionDigits: 1 } : { maximumFractionDigits: 2, minimumFractionDigits: money && n % 1 ? 2 : 0 }).format(Math.abs(n)), sign = n < 0 ? '−' : '';
  return money ? `${sign}${unit}${text}` : `${sign}${text}${unit ? (unit === '°' ? unit : `\u2009${unit}`) : ''}`;
}
// == chart needs calm, parts, run, unit, tell
/** The frame of a chart; @sheet chart; goes with it. It makes the display, a lamp key for each line, the small window with the numbers of one place, the arrow keys and the same numbers as a table. chart(root, 'mt-bars__', it) → { show, light, gone(i), view }, call show() after every change. `it` holds:
    numbers() everything that is drawn as one row of numbers, so that it moves from old to new · rest(numbers) where it comes from the first time · draw({ w, h, u, v, pen, wide }) with v = those numbers now
    count() how many places · near(x, y) which place is meant, -1 none · spot(i) where the small window points · words(i) { title, rows: [[colour, value, name]] } · table() { head, rows } · lines() [{ name, colour }] for the lamps · press(i), step(key, i), lit(i) if wanted.
    A shape with data-i="3" gets data-on while place 3 is meant. */
function chart(root, c, it) {
  const off = new AbortController(), on = { signal: off.signal }, NS = 'http://www.w3.org/2000/svg', gone = new Set(), ruler = document.createElement('canvas').getContext('2d'); let at = 0, lit = false, now = [], stop = () => {}, seen = false, was = null;
  const legend = parts('div', { class: `${c}lines`, role: 'group', 'aria-label': 'Shown' }), flip = parts('button', { class: `${c}flip`, type: 'button', 'aria-pressed': 'false', 'aria-label': 'The numbers as a table', svg: '{{icon:rows}}' }), tip = parts('div', { class: `${c}tip`, hidden: true }), table = parts('div', { class: `${c}table`, hidden: true, tabindex: '0', role: 'region', 'aria-label': 'The numbers' }), view = parts('div', { class: `${c}view`, tabindex: '0', role: 'slider', 'aria-valuemin': '1' }, tip), svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('class', `${c}svg`); svg.setAttribute('aria-hidden', 'true'); view.prepend(svg); root.querySelector(`.${c}top`).append(legend, flip); root.append(view, table);
  const pen = (tag, set = {}, text) => { const el = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(set)) if (v !== undefined && v !== false) el.setAttribute(k, v); if (text !== undefined) el.textContent = text; svg.append(el); return el; };
  const mark = () => svg.querySelectorAll('[data-i]').forEach((el) => el.toggleAttribute('data-on', lit && el.dataset.i === String(at)));
  const paint = () => { const w = view.clientWidth, h = view.clientHeight, u = unit(root), face = getComputedStyle(root).fontFamily; if (!w || !h || !now.length) return; svg.setAttribute('viewBox', `0 0 ${w} ${h}`); svg.replaceChildren(); it.draw({ w, h, u, v: now, pen, wide: (text, weight = 500, size = 15) => { ruler.font = `${weight} ${size * u}px ${face}`; return ruler.measureText(text).width; } }); mark(); };
  const speak = () => { const { title, rows } = it.words(at); view.setAttribute('aria-valuenow', String(at + 1)); view.setAttribute('aria-valuetext', [title, rows.map(([, v, n]) => [v, n].filter(Boolean).join(' ')).join(', ')].filter(Boolean).join(': ')); return { title, rows }; };
  const dark = () => { if (!lit) return; lit = false; tip.hidden = true; mark(); it.lit?.(-1); };
  function light(i) {
    const n = it.count(); if (!n || i < 0) { dark(); return; } at = Math.min(i, n - 1); lit = true; const { title, rows } = speak(); tip.replaceChildren(parts('strong', {}, title), ...rows.map(([colour, value, name]) => parts('span', {}, parts('i', { style: colour ? `--c:${colour}` : 'visibility:hidden' }), parts('b', {}, value), parts('em', {}, name ?? '')))); tip.hidden = false;
    const [x, y] = it.spot(at), w = tip.offsetWidth, h = tip.offsetHeight, W = view.clientWidth, H = view.clientHeight, gap = 16 * unit(root), left = x + gap + w < W - 6 ? x + gap : x - gap - w; tip.style.transform = `translate(${Math.max(6, Math.min(left, W - w - 6))}px, ${Math.max(6, Math.min(y - h / 2, H - h - 6))}px)`; mark(); it.lit?.(at);
  }
  function show() {
    const list = it.lines?.() ?? [], names = JSON.stringify(list), { head, rows } = it.table(), n = it.count(); if (names !== was) { was = names; gone.clear(); legend.replaceChildren(...list.map((l, i) => parts('button', { class: `${c}line`, type: 'button', 'aria-pressed': 'true', onclick: (e) => { if (gone.has(i)) gone.delete(i); else if (gone.size < list.length - 1) gone.add(i); else return; e.currentTarget.setAttribute('aria-pressed', String(!gone.has(i))); show(); tell(root, `${l.name} ${gone.has(i) ? 'off' : 'on'}`); } }, parts('i', { style: `--lamp:${l.colour}` }), l.name))); } legend.hidden = list.length < 2;
    at = Math.max(0, Math.min(at, n - 1)); view.setAttribute('aria-label', `${root.querySelector(`.${c}title`)?.textContent.trim() || 'Chart'}. Arrow keys read the values`); view.setAttribute('aria-valuemax', String(Math.max(1, n))); if (n) speak(); else { dark(); view.setAttribute('aria-valuenow', '1'); view.setAttribute('aria-valuetext', 'Nothing to show'); }
    table.replaceChildren(parts('table', {}, parts('thead', {}, parts('tr', {}, head.map((t) => parts('th', { scope: 'col' }, t)))), parts('tbody', {}, rows.map((r) => parts('tr', {}, r.map((t, i) => parts(i ? 'td' : 'th', i ? {} : { scope: 'row' }, t)))))));
    const aim = it.numbers(), from = seen && now.length === aim.length ? now : it.rest(aim); stop(); if (!seen) { const r = view.getBoundingClientRect(); if (r.top >= innerHeight || r.bottom <= 0) { now = aim; paint(); return; } } stop = run(seen ? 420 : 760, (t) => { now = aim.map((a, i) => (Number.isFinite(from[i]) ? from[i] + (a - from[i]) * t : a)); paint(); if (lit) light(at); }); seen = true;
  }
  const place = (e) => { const r = view.getBoundingClientRect(), k = view.clientWidth / (r.width || 1); return it.near((e.clientX - r.left) * k, (e.clientY - r.top) * k); };
  for (const t of ['pointermove', 'pointerdown']) view.addEventListener(t, (e) => { const i = place(e); if (i < 0) dark(); else if (!lit || i !== at) light(i); }, on); view.addEventListener('pointerleave', () => { if (!view.matches(':focus-visible')) dark(); }, on); view.addEventListener('blur', dark, on); view.addEventListener('focus', () => { if (view.matches(':focus-visible')) light(at); }, on);
  view.addEventListener('click', (e) => { const i = place(e); if (i >= 0) it.press?.(i); }, on);
  view.addEventListener('keydown', (e) => { if (e.key === 'Escape') { dark(); return; } if ((e.key === 'Enter' || e.key === ' ') && it.press) { e.preventDefault(); it.press(at); return; } const n = it.count(), to = it.step?.(e.key, at) ?? { ArrowRight: at + 1, ArrowUp: at + 1, ArrowLeft: at - 1, ArrowDown: at - 1, Home: 0, End: n - 1 }[e.key]; if (to === undefined) return; e.preventDefault(); light(lit ? Math.max(0, Math.min(to, n - 1)) : at); }, on);
  flip.addEventListener('click', () => { const as = flip.getAttribute('aria-pressed') !== 'true'; flip.setAttribute('aria-pressed', String(as)); view.hidden = as; table.hidden = !as; if (!as) paint(); }, on);
  const size = new ResizeObserver(() => { paint(); if (lit) light(at); }), eye = new IntersectionObserver((l) => { if (!seen && l.at(-1).isIntersecting) { now = []; show(); if (!seen) { seen = true; paint(); } } }, { threshold: 0.25 }); size.observe(view); eye.observe(view); document.fonts?.ready.then(() => { if (!off.signal.aborted) paint(); });
  return { show, light, dark, gone: (i) => gone.has(i), view, stop() { stop(); off.abort(); size.disconnect(); eye.disconnect(); for (const el of [legend, flip, view, table]) el.remove(); } };
}
// == rich needs parts
/** A little writing with marks → real elements, never markup: **fat**, *slanted*, `code`, [words](address), lines that start with "- " or "1. ", "# " for a heading, ``` around code, an empty line between paragraphs. `mark(piece)` may turn plain pieces into elements of your own. @sheet rich; goes with it. */
function rich(text, mark = (t) => t) {
  const soft = (s) => s.split(/(`[^`]+`|\*\*[^*]+\*\*|\*[^*\s][^*]*\*|\[[^\]]+\]\([^)\s]+\))/).filter(Boolean).flatMap((t) => { let m = /^`([^`]+)`$/.exec(t); if (m) return parts('code', {}, m[1]); m = /^\*\*([^*]+)\*\*$/.exec(t); if (m) return parts('strong', {}, m[1]); m = /^\*([^*]+)\*$/.exec(t); if (m) return parts('em', {}, m[1]); m = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(t); return m && !/^\s*(javascript|data|vbscript):/i.test(m[2]) ? parts('a', { href: m[2] }, m[1]) : mark(t); });
  const out = []; let list = null, code = null, para = null;
  for (const line of String(text ?? '').replaceAll('\\n', '\n').split('\n')) {
    if (/^\s*```/.test(line)) { list = para = null; if (code) code = null; else { code = parts('code'); out.push(parts('pre', { tabindex: '0' }, code)); } continue; } if (code) { code.append(code.textContent ? `\n${line}` : line); continue; }
    const row = /^\s*(?:[-•]|(\d+)[.)])\s+(.*)$/.exec(line), head = /^\s*#{1,4}\s+(.*)$/.exec(line); if (row) { const tag = row[1] ? 'ol' : 'ul'; if (list?.localName !== tag) { list = parts(tag, row[1] && row[1] !== '1' ? { start: row[1] } : {}); out.push(list); } list.append(parts('li', {}, soft(row[2]))); para = null; continue; }
    if (head) { list = para = null; out.push(parts('p', { 'data-head': '' }, soft(head[1]))); continue; } if (!line.trim()) { list = para = null; continue; } list = null; if (para) para.append(parts('br'), ...soft(line)); else { para = parts('p', {}, soft(line)); out.push(para); }
  }
  return out;
}
