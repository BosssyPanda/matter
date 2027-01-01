import { drag, figure, flip, menu, parts, say, tell, typed } from 'keys';

const fsize = (kb) => (kb >= 1000 ? figure(Number((kb / 1000).toFixed(1)), 'MB') : figure(Math.round(kb * 10) / 10, 'KB')), low = (s) => String(s).toLowerCase(), plural = (n, one, many) => `${n} ${n === 1 ? one : many}`, DIR = { Name: 1, Size: -1, Modified: -1 };
const same = (a, b) => low(a) === low(b), ICON = (n) => (n.kind === 'folder' ? '{{icon:folder}}' : /\.(jpe?g|png|webp|gif)$/i.test(n.name) ? '{{icon:image}}' : '{{icon:file}}');
/** "Photos/masks.jpg / 3200 / 3; Scripts/; notes.txt / 2 / 4": a path, its size in KB, the day in January. A path that ends in / is a folder; folders on the way are made by themselves. */
function read(text, name) {
  const nodes = new Map(); let count = 0;
  const make = (n, kind, parent, size = 0, when = 0) => { const x = { id: `n${++count}`, name: n, kind, parent, kids: [], size, day: when }; nodes.set(x.id, x); parent?.kids.push(x); return x; }, top = make(name || 'Files', 'folder', null);
  for (const entry of String(text ?? '').split(';').slice(0, 400)) {
    const [path, size = '', when = ''] = entry.split(' / ').map((s) => s.trim()), dir = path?.endsWith('/'), parts2 = String(path ?? '').split('/').map((s) => s.trim()).filter(Boolean); let at = top;
    parts2.forEach((seg, i) => { const last = i === parts2.length - 1, isDir = !last || dir; at = at.kids.find((k) => (k.kind === 'folder') === isDir && same(k.name, seg)) ?? make(seg, isDir ? 'folder' : 'file', at, last && !isDir ? Math.max(0, parseFloat(size) || 0) : 0, last ? Math.min(31, Math.max(1, parseInt(when, 10) || 1)) : 0); });
  }
  return { nodes, top };
}
const sizeOf = (n) => (n.kind === 'file' ? n.size : n.kids.reduce((t, k) => t + sizeOf(k), 0)), stamp = (n) => (n.kind === 'file' ? n.day : Math.max(n.day, 1, ...n.kids.map(stamp)));
/** mt-change says { action: 'open', name } for a folder or a file opened, { action: 'move', names, to }, { action: 'rename', from, to }, { action: 'new', name }, { action: 'delete', names } and { action: 'undo', what }. The page does whatever has to be done; nothing here changes a file anywhere. */
export function mount(root, options = {}) {
  let o = { root: 'School play', files: '', view: 'List', sort: 'Name', space: 24, open: '', picked: '', ...options };
  const c = 'mt-file-manager__', $ = (s) => root.querySelector(`.${c}${s}`), off = new AbortController(), on = { signal: off.signal }, ul = $('items'), none = $('none'), note = $('note'), win = $('window'), scope = root.getRootNode();
  let top = null, nodes = new Map(), cwd = null, sel = new Set(), cursor = null, anchor = null, edit = null, by = 'Name', way = 1, noteTimer = 0, tap = { id: '', at: 0 }, ghost = null, press = null; const els = new Map(), active = () => scope.activeElement;
  const sorted = (n) => { const cmp = { Name: (a, b) => a.name.localeCompare(b.name, 'en', { numeric: true, sensitivity: 'base' }), Size: (a, b) => sizeOf(a) - sizeOf(b), Modified: (a, b) => stamp(a) - stamp(b) }; return [...n.kids].sort((a, b) => (b.kind === 'folder') - (a.kind === 'folder') || way * cmp[by](a, b) || cmp.Name(a, b)); };
  const chain = (n) => { const out = []; for (let x = n; x; x = x.parent) out.unshift(x); return out; }, inside = (n, of) => chain(n).includes(of), unique = (name, folder, skip) => { let t = name, i = 1; const taken = (s) => folder.kids.some((k) => k !== skip && same(k.name, s)); while (taken(t)) t = `${name} ${++i}`; return t; };
  const used = () => sizeOf(top), cap = () => Math.max(1, Number(o.space) || 1) * 1000;
  /* ---- drawing ---- */
  function row(x) {
    let li = els.get(x.id); if (!li) { li = parts('li', { class: `${c}row`, role: 'option', 'data-id': x.id }, parts('span', { class: `${c}icon`, 'aria-hidden': 'true', svg: ICON(x) }), parts('span', { class: `${c}name` }, parts('span', { class: `${c}label` })), parts('span', { class: `${c}size` }), parts('span', { class: `${c}day` })); els.set(x.id, li); }
    li.dataset.kind = x.kind; const label = li.querySelector(`.${c}label`); if (edit === x.id) { if (!li.querySelector('input')) { const i = parts('input', { class: `${c}edit`, type: 'text', 'aria-label': `New name for ${x.name}`, value: x.name, spellcheck: 'false', autocomplete: 'off' }); label.replaceChildren(i); } } else if (label.querySelector('input') || label.textContent !== x.name) label.replaceChildren(x.name);
    li.querySelector(`.${c}size`).textContent = x.kind === 'folder' ? plural(x.kids.length, 'item', 'items') : fsize(x.size); li.querySelector(`.${c}day`).textContent = `Jan ${stamp(x)}`; return li;
  }
  function draw() {
    const list = sorted(cwd), held = ul.contains(active()) ? active() : null, go = flip([...ul.children], 180); trail(); const want = list.map(row);
    want.forEach((li, i) => { if (ul.children[i] !== li) ul.insertBefore(li, ul.children[i] ?? null); }); while (ul.children.length > want.length) ul.lastChild.remove(); go();
    if (!cursor || !list.some((x) => x.id === cursor)) cursor = list[0]?.id ?? null; for (const li of want) { li.tabIndex = li.dataset.id === cursor ? 0 : -1; li.setAttribute('aria-selected', String(sel.has(li.dataset.id))); }
    none.hidden = list.length > 0; ul.setAttribute('aria-label', `Files in ${cwd.name}`); root.dataset.view = o.view; root.querySelectorAll(`.${c}view`).forEach((b) => b.setAttribute('aria-checked', String(b.dataset.view === o.view)));
    root.querySelectorAll(`.${c}sort`).forEach((b) => { const s = b.dataset.sort === by; b.toggleAttribute('data-on', s); b.dataset.way = s ? (way > 0 ? 'up' : 'down') : ''; b.closest(`.${c}head`).setAttribute('role', 'presentation'); if (s) b.setAttribute('aria-label', `${b.dataset.sort}, sorted ${way > 0 ? 'ascending' : 'descending'}`); else b.removeAttribute('aria-label'); });
    foot(); if (edit) { const i = ul.querySelector('input'); if (i && scope.activeElement !== i) { i.focus(); const dot = i.value.lastIndexOf('.'); i.setSelectionRange(0, dot > 0 && els.get(edit)?.dataset.kind === 'file' ? dot : i.value.length); } } else if (held && cursor) els.get(cursor)?.focus({ preventScroll: true });
  }
  function trail() {
    const all = chain(cwd), list = $('trail'); list.replaceChildren(...all.flatMap((n, i) => { const last = i === all.length - 1, b = parts('button', { class: `${c}crumb`, type: 'button', 'data-crumb': n.id, ...(last ? { 'aria-current': 'page' } : {}) }, n.name); return [parts('li', {}, b, last ? null : parts('span', { class: `${c}sign`, 'aria-hidden': 'true', svg: '{{icon:right}}' }))]; }));
  }
  function foot() {
    const n = sel.size, sum = [...sel].reduce((t, id) => t + sizeOf(nodes.get(id)), 0), free = Math.max(0, cap() - used()), share = Math.min(100, (used() / cap()) * 100);
    $('count').textContent = n ? `${n} selected, ${fsize(sum)}` : plural(cwd.kids.length, 'item', 'items'); $('free').textContent = `${figure(Number((free / 1000).toFixed(2)), 'MB')} free of ${figure(cap() / 1000, 'MB')}`;
    const g = $('groove'); g.style.setProperty('--used', `${share}%`); g.setAttribute('aria-valuemax', String(cap())); g.setAttribute('aria-valuenow', String(Math.min(cap(), Math.round(used())))); g.setAttribute('aria-valuetext', `${figure(Number((used() / 1000).toFixed(2)), 'MB')} used`);
    $('rename').setAttribute('aria-disabled', String(n !== 1)); $('moveto').setAttribute('aria-disabled', String(!n)); $('delete').setAttribute('aria-disabled', String(!n));
  }
  /* ---- choosing ---- */
  const rows = () => [...ul.children], ids = () => rows().map((li) => li.dataset.id);
  function choose(id, how) {
    const list = ids(); cursor = id; if (how === 'only') { sel = new Set([id]); anchor = id; } else if (how === 'toggle') { sel.has(id) ? sel.delete(id) : sel.add(id); anchor = id; } else if (how === 'range' || how === 'add-range') { const a = list.indexOf(anchor ?? id), b = list.indexOf(id), part = list.slice(Math.min(a, b), Math.max(a, b) + 1); sel = how === 'range' ? new Set(part) : new Set([...sel, ...part]); } else if (how === 'focus') { /* only the cursor */ }
    for (const li of rows()) { li.setAttribute('aria-selected', String(sel.has(li.dataset.id))); li.tabIndex = li.dataset.id === cursor ? 0 : -1; } foot(); const li = els.get(id); li?.focus({ preventScroll: true }); li?.scrollIntoView({ block: 'nearest' });
  }
  function go(folder, { focus = true } = {}) { cwd = folder; sel = new Set(); cursor = null; anchor = null; edit = null; draw(); win.scrollTop = 0; if (focus) els.get(cursor)?.focus({ preventScroll: true }); say(root, `${folder.name}, ${plural(folder.kids.length, 'item', 'items')}`); tell(root, { action: 'open', name: chain(folder).map((n) => n.name).join('/') }); }
  function open(x) { if (x.kind === 'folder') go(x); else { say(root, `Opened ${x.name}`); tell(root, { action: 'open', name: x.name }); } }
  /* ---- changes ---- */
  function say2(text, undo) { clearTimeout(noteTimer); note.replaceChildren(parts('span', {}, text), ...(undo ? [parts('button', { type: 'button', onclick: () => { undo(); note.hidden = true; } }, 'Undo')] : [])); note.hidden = false; noteTimer = setTimeout(() => { note.hidden = true; }, 6500); say(root, text); }
  function relocate(list, to) {
    const mine = list.map((id) => nodes.get(id)).filter((x) => x && x !== to && !inside(to, x)); if (!mine.length) { say2('A folder cannot go inside itself.'); return; } const before = mine.map((x) => ({ x, from: x.parent, name: x.name }));
    for (const x of mine) { x.parent.kids.splice(x.parent.kids.indexOf(x), 1); x.name = unique(x.name, to); x.parent = to; to.kids.push(x); } sel = new Set(); draw(); tell(root, { action: 'move', names: mine.map((x) => x.name), to: chain(to).map((n) => n.name).join('/') });
    say2(`Moved ${plural(mine.length, 'item', 'items')} to ${to.name}.`, () => { for (const b of before) { b.x.parent.kids.splice(b.x.parent.kids.indexOf(b.x), 1); b.x.parent = b.from; b.x.name = b.name; b.from.kids.push(b.x); } sel = new Set(before.map((b) => b.x.id)); draw(); tell(root, { action: 'undo', what: 'move' }); });
  }
  function remove() {
    const mine = [...sel].map((id) => nodes.get(id)).filter(Boolean); if (!mine.length) return; const list = sorted(cwd), at = Math.min(...mine.map((x) => list.indexOf(x))), before = mine.map((x) => ({ x, from: x.parent, at: x.parent.kids.indexOf(x) }));
    for (const x of mine) { x.parent.kids.splice(x.parent.kids.indexOf(x), 1); } sel = new Set(); const rest = sorted(cwd); cursor = rest[Math.min(at, rest.length - 1)]?.id ?? null; anchor = cursor; draw(); tell(root, { action: 'delete', names: mine.map((x) => x.name) });
    say2(mine.length === 1 ? `${mine[0].name} deleted.` : `${mine.length} items deleted.`, () => { for (const b of before.reverse()) b.from.kids.splice(b.at, 0, b.x); sel = new Set(before.map((b) => b.x.id)); draw(); tell(root, { action: 'undo', what: 'delete' }); });
  }
  const startEdit = (id) => { const x = nodes.get(id); if (!x) return; edit = id; cursor = id; draw(); };
  function finish(keep) {
    const x = nodes.get(edit), input = ul.querySelector('input'); if (!x || !input) { edit = null; return true; } const v = input.value.trim().replace(/\s+/g, ' ');
    if (keep && v && v !== x.name) { if (/[/\\]/.test(v)) { say2('A name cannot have a slash.'); return false; } if (cwd.kids.some((k) => k !== x && same(k.name, v))) { say2(`There is already a ${v} here.`); return false; } const from = x.name; x.name = v; edit = null; els.get(x.id)?.remove(); els.delete(x.id); draw(); els.get(x.id)?.focus({ preventScroll: true }); tell(root, { action: 'rename', from, to: v }); say(root, `Renamed to ${v}`); return true; }
    edit = null; draw(); els.get(x.id)?.focus({ preventScroll: true }); return true;
  }
  function fresh() { const name = unique('New folder', cwd), n = { id: `n${nodes.size + 1000 + Math.floor(Math.random() * 1e6)}`, name, kind: 'folder', parent: cwd, kids: [], size: 0, day: stamp(top) }; nodes.set(n.id, n); cwd.kids.push(n); sel = new Set([n.id]); anchor = n.id; edit = n.id; cursor = n.id; draw(); tell(root, { action: 'new', name }); }
  /* ---- hands ---- */
  const jump = typed(() => rows(), (q) => nodes.get(q.dataset.id).name, (q) => choose(q.dataset.id, 'only'));
  ul.addEventListener('keydown', (e) => {
    const li = e.target.closest?.('[role="option"]'); if (!li || e.target.closest('input') || (e.altKey && e.key !== 'ArrowUp')) return; const x = nodes.get(li.dataset.id), k = e.key, many = e.ctrlKey || e.metaKey, list = ids(), i = list.indexOf(li.dataset.id);
    const near = (key) => { const r = rows(); if (o.view === 'List') return key === 'ArrowDown' ? r[i + 1] : key === 'ArrowUp' ? r[i - 1] : null; if (key === 'ArrowRight') return r[i + 1]; if (key === 'ArrowLeft') return r[i - 1]; const a = li.getBoundingClientRect(), dn = key === 'ArrowDown'; let best = null, far = 1e9; for (const q of r) { const b = q.getBoundingClientRect(); if (dn ? b.top > a.bottom - 4 : b.bottom < a.top + 4) { const d = Math.abs(b.top - a.top) * 4 + Math.abs(b.left - a.left); if (d < far) { far = d; best = q; } } } return best; };
    const to = ['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight'].includes(k) ? near(k) : k === 'Home' ? rows()[0] : k === 'End' ? rows().at(-1) : null;
    if (k === 'ArrowUp' && e.altKey) { e.preventDefault(); if (cwd.parent) go(cwd.parent); return; }
    if (['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(k)) { e.preventDefault(); if (to) choose(to.dataset.id, e.shiftKey ? (many ? 'add-range' : 'range') : many ? 'focus' : 'only'); return; }
    if (k === ' ') { e.preventDefault(); choose(x.id, 'toggle'); return; } if (k === 'Enter') { e.preventDefault(); open(x); return; } if (k === 'F2') { e.preventDefault(); if (sel.size <= 1) { if (!sel.size) choose(x.id, 'only'); startEdit(x.id); } return; }
    if (k === 'Delete' || (k === 'Backspace' && many)) { e.preventDefault(); if (!sel.size) choose(x.id, 'only'); remove(); return; } if (k === 'Backspace') { e.preventDefault(); if (cwd.parent) go(cwd.parent); return; }
    if (low(k) === 'a' && many) { e.preventDefault(); sel = new Set(list); anchor = list[0]; choose(x.id, 'focus'); return; } if (k === 'Escape' && sel.size) { e.preventDefault(); sel = new Set(); choose(x.id, 'focus'); return; }
    jump(e);
  }, on);
  ul.addEventListener('keydown', (e) => { const i = e.target.closest?.('input'); if (!i) return; if (e.key === 'Enter') { e.preventDefault(); finish(true); } else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); finish(false); } }, on);
  ul.addEventListener('focusout', (e) => { if (e.target.closest?.('input') && edit && !ul.contains(e.relatedTarget)) setTimeout(() => { if (edit && !finish(true)) { ul.querySelector('input')?.focus(); } }, 0); }, on);
  const showGhost = (names) => { ghost = parts('div', { class: `${c}ghost`, 'aria-hidden': 'true' }, names.length > 1 ? `${names[0]} and ${names.length - 1} more` : names[0]); root.append(ghost); }, target = (e) => { const el = scope.elementFromPoint(e.clientX, e.clientY)?.closest?.(`[data-kind="folder"], [data-crumb]`); if (!el) return null; const id = el.dataset.id ?? el.dataset.crumb, x = nodes.get(id); if (!x || sel.has(id) || x === cwd || [...sel].some((s) => inside(x, nodes.get(s)))) return null; return { el, x }; };
  drag(ul, {
    start(e) { const li = e.target.closest('[role="option"]'); if (!li || e.target.closest('input') || edit) return false; press = { id: li.dataset.id, touch: e.pointerType === 'touch', moved: false, shift: e.shiftKey, many: e.metaKey || e.ctrlKey, hit: null }; },
    move(dx, dy, e) {
      if (!press || press.touch) return; if (!press.moved) { if (Math.hypot(dx, dy) < 6) return; press.moved = true; if (!sel.has(press.id)) choose(press.id, 'only'); showGhost([...sel].map((id) => nodes.get(id).name)); root.dataset.carry = ''; }
      const r = root.getBoundingClientRect(), k = root.offsetWidth / r.width || 1; ghost.style.transform = `translate(${(e.clientX - r.left) * k + 14}px, ${(e.clientY - r.top) * k + 14}px)`; const t = target(e); if (press.hit?.el !== t?.el) { press.hit?.el.removeAttribute('data-drop'); t?.el.setAttribute('data-drop', ''); press.hit = t; }
    },
    end(e) {
      const p = press; press = null; if (!p) return; ghost?.remove(); ghost = null; root.removeAttribute('data-carry'); p.hit?.el.removeAttribute('data-drop');
      if (p.moved) { if (e.type === 'pointerup' && p.hit) relocate([...sel], p.hit.x); return; } if (e.type !== 'pointerup') return; const x = nodes.get(p.id), now = performance.now(), twice = tap.id === p.id && now - tap.at < 420 && !p.shift && !p.many; tap = { id: p.id, at: now };
      if (p.touch) { if (x.kind === 'folder') open(x); else choose(p.id, 'toggle'); return; } if (twice) { open(x); return; } choose(p.id, p.shift ? (p.many ? 'add-range' : 'range') : p.many ? 'toggle' : 'only');
    },
  });
  root.addEventListener('click', (e) => { const b = e.target.closest(`.${c}crumb`); if (b) { const x = nodes.get(b.dataset.crumb); if (x && x !== cwd) go(x); } const s = e.target.closest(`.${c}sort`); if (s) { const k = s.dataset.sort; if (by === k) way = -way; else { by = k; way = DIR[k]; } draw(); say(root, `Sorted by ${k.toLowerCase()}`); } const v = e.target.closest(`.${c}view`); if (v) { o.view = v.dataset.view; draw(); } }, on);
  $('views').addEventListener('keydown', (e) => { if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return; e.preventDefault(); o.view = o.view === 'List' ? 'Tiles' : 'List'; draw(); root.querySelector(`.${c}view[aria-checked="true"]`).focus(); }, on);
  root.querySelectorAll(`.${c}view`).forEach((b) => { b.tabIndex = b.dataset.view === o.view ? 0 : -1; });
  const blocked = (b) => b.getAttribute('aria-disabled') === 'true';
  $('new').addEventListener('click', fresh, on); $('rename').addEventListener('click', () => { if (!blocked($('rename'))) startEdit([...sel][0]); }, on); $('delete').addEventListener('click', () => { if (!blocked($('delete'))) remove(); }, on);
  $('moveto').addEventListener('click', (e) => {
    const b = e.currentTarget; if (blocked(b)) return; const list = []; const walk = (n, trail) => { if (sel.has(n.id)) return; if (n !== cwd) list.push({ name: trail.join(' / '), id: n.id, sign: '{{icon:folder}}' }); n.kids.filter((k) => k.kind === 'folder').forEach((k) => walk(k, [...trail, k.name])); }; walk(top, [top.name]);
    if (!list.length) { say2('There is no other folder to move to.'); return; } b.setAttribute('aria-expanded', 'true'); menu(root, list.slice(0, 40), b, { label: 'Move to', side: 'bottom', align: 'start', closed: () => b.setAttribute('aria-expanded', 'false'), pick: (i) => relocate([...sel], nodes.get(i.id)) });
  }, on);
  const narrowNow = () => root.clientWidth < 560 * parseFloat(getComputedStyle(root).fontSize) / 17, eye = new ResizeObserver(() => root.toggleAttribute('data-narrow', narrowNow())); eye.observe(root);
  /* ---- start ---- */
  function build() {
    const made = read(o.files, o.root); top = made.top; nodes = made.nodes; els.clear(); ul.replaceChildren(); sel = new Set(); edit = null; cursor = null; anchor = null; by = SORTS.includes(o.sort) ? o.sort : 'Name'; way = DIR[by]; if (!['List', 'Tiles'].includes(o.view)) o.view = 'List';
    let at = top; for (const seg of String(o.open === 'Top' ? '' : o.open ?? '').split('/').map((s) => s.trim()).filter(Boolean)) { const k = at.kids.find((q) => q.kind === 'folder' && same(q.name, seg)); if (!k) break; at = k; } cwd = at;
    const want = String(o.picked ?? '').split(',').map((s) => s.trim()).filter(Boolean); for (const w of want) { const k = cwd.kids.find((q) => same(q.name, w)); if (k) { sel.add(k.id); cursor ??= k.id; anchor ??= k.id; } }
    root.toggleAttribute('data-narrow', narrowNow()); draw(); root.querySelectorAll(`.${c}view`).forEach((b) => { b.tabIndex = b.dataset.view === o.view ? 0 : -1; });
  }
  const SORTS = Object.keys(DIR); build();
  return { update(next) { const again = ['files', 'root', 'open', 'picked'].some((k) => k in next); o = { ...o, ...next }; if (again) build(); else { if ('sort' in next && SORTS.includes(o.sort)) { by = o.sort; way = DIR[by]; } draw(); root.querySelectorAll(`.${c}view`).forEach((b) => { b.tabIndex = b.dataset.view === o.view ? 0 : -1; }); } }, destroy() { off.abort(); eye.disconnect(); clearTimeout(noteTimer); ghost?.remove(); ul.replaceChildren(); } };
}
