import { calm, names, parts, say, typed, unit } from 'keys';

const TONES = ['#e3e0d8', '#6fb488', '#e0694e', '#5ea7ab', '#d29a72', '#b9c27a'], tone = (n) => TONES[[...n].reduce((h, s) => (h * 15 + s.codePointAt(0)) % 9973, 28) % TONES.length], vacant = (n) => /^open seat$/i.test(n.name);
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
/** "Edda / Workshop lead; > Cleo / Kiln master; >> Dan / Firing". A > in front for every step down. "Open seat" is an empty place. */
function read(text) {
  const top = []; const stack = [];
  for (const s of String(text ?? '').split(';').slice(0, 600)) {
    const m = /^\s*(>*)\s*([\s\S]*)$/.exec(s), [name, role = ''] = m[2].split(' / ').map((x) => x.trim()); if (!name) continue;
    const depth = Math.min(m[1].length, stack.length), n = { name, role, kids: [], open: null }; stack.length = depth; (depth ? stack[depth - 1].kids : top).push(n); stack.push(n);
  }
  return top.length > 1 ? [{ name: top[0].name, role: top[0].role, kids: [...top[0].kids, ...top.slice(1)], open: null }] : top;
}
/** mt-change says the name of the person picked, with e.detail.role and e.detail.boss; or 'open' / 'close' with e.detail.name. The chart can be moved by pointer and zoomed with the keys, a pinch, or the wheel with Ctrl or Cmd. Walk the tree with the arrow keys as in any tree. */
export function mount(root, options = {}) {
  let o = { people: '', levels: 3, picked: '', view: 'Fit', keys: true, ...options }, top = [], now = null, x = 0, y = 0, z = 1, swallow = false, ready = false, touched = false, late = 0; const c = 'mt-who-reports-to-whom__', $ = (s) => root.querySelector(`.${c}${s}`), view = $('view'), stage = $('stage'), tree = $('tree'), off = new AbortController(), on = { signal: off.signal }, of = new Map(), ptr = new Map(), base = names('org');
  const items = () => [...tree.querySelectorAll('[role="treeitem"]')].filter((el) => !el.parentElement.closest('[role="group"][hidden]'));
  const put = (glide) => { stage.toggleAttribute('data-glide', !!glide && !calm()); stage.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${z.toFixed(4)})`; $('level').textContent = `${Math.round(z * 100)}%`; };
  const zoomTo = (nz, cx, cy, glide) => { touched = true; nz = Math.max(.3, Math.min(2, nz)); x = cx - (cx - x) * nz / z; y = cy - (cy - y) * nz / z; z = nz; put(glide); }, mid = () => ({ x: view.clientWidth / 2, y: view.clientHeight / 2 });
  function fit(glide) { touched = false; const vw = view.clientWidth, vh = view.clientHeight, sw = stage.offsetWidth, sh = stage.offsetHeight, pad = 26 * unit(root); if (!vw || !sw) return; z = o.view === 'Full size' ? 1 : Math.max(.55, Math.min(1.2, (vw - 2 * pad) / sw, (vh - 2 * pad) / sh)); x = (vw - sw * z) / 2; y = Math.max(pad, (vh - sh * z) / 2); put(glide); }
  const local = (el) => { const a = el.getBoundingClientRect(), s = stage.getBoundingClientRect(), k = s.width / stage.offsetWidth || 1; return { l: (a.left - s.left) / k, t: (a.top - s.top) / k, w: a.width / k, h: a.height / k }; };
  function reveal(card) { const p = local(card), m = 24 * unit(root), vw = view.clientWidth, vh = view.clientHeight, l = x + p.l * z, t = y + p.t * z, r = l + p.w * z, b = t + p.h * z; let dx = 0, dy = 0; if (l < m) dx = m - l; else if (r > vw - m) dx = vw - m - r; if (t < m) dy = m - t; else if (b > vh - m) dy = vh - m - b; if (dx || dy) { x += dx; y += dy; put(true); } }
  function build() {
    top = read(o.people); of.clear(); now = null; const want = String(o.picked ?? '').trim().toLowerCase(), people = []; let seats = 0;
    const draw = (n, depth, boss) => {
      n.open = depth < o.levels - 1; n.boss = boss; const id = `${base}-${of.size}`, dir = n.kids.length > 0, empty = vacant(n); if (empty) seats += 1; else people.push(n);
      const li = parts('li', { class: `${c}node`, role: 'treeitem', tabindex: '-1', 'aria-level': String(depth + 1), 'aria-labelledby': `${id}-n ${id}-r`, 'aria-expanded': dir ? String(n.open) : null, 'aria-selected': 'false', 'data-vacant': empty || null });
      const branch = dir && parts('button', { class: `${c}branch`, type: 'button', tabindex: '-1', 'aria-hidden': 'true', title: 'Show or hide the people below' }, parts('b', {}, String(n.kids.length)), parts('span', { class: `${c}chev`, svg: '{{icon:down}}' }));
      li.append(parts('div', { class: `${c}card`, style: `--tone: ${tone(n.name)}` }, parts('span', { class: `${c}face`, 'aria-hidden': 'true', svg: empty ? '{{icon:plus}}' : null }, !empty && n.name.split(/\s+/).slice(0, 2).map((w) => w.charAt(0).toUpperCase()).join('')), parts('span', { class: `${c}who` }, parts('b', { class: `${c}name`, id: `${id}-n` }, n.name), parts('span', { class: `${c}role`, id: `${id}-r` }, n.role)), branch || null));
      if (dir) li.append(parts('ul', { class: `${c}group`, role: 'group', hidden: !n.open }, n.kids.map((k) => draw(k, depth + 1, n))));
      of.set(li, n); if (want && n.name.toLowerCase() === want && !now) now = li; return li;
    };
    tree.replaceChildren(...top.map((n) => draw(n, 0, null))); if (now) now.setAttribute('aria-selected', 'true'); (now ?? items()[0])?.setAttribute('tabindex', '0');
    $('sum').textContent = people.length || seats ? `${plural(people.length, 'person', 'people')}${seats ? `, ${plural(seats, 'open seat', 'open seats')}` : ''}` : ''; $('sum').hidden = !$('sum').textContent; root.dataset.keys = String(!!o.keys);
  }
  const card = (el) => el.firstElementChild, go = (el) => { if (!el) return; for (const t of tree.querySelectorAll('[tabindex="0"]')) t.tabIndex = -1; el.tabIndex = 0; el.focus({ preventScroll: true }); reveal(card(el)); };
  function fold(el, to = !of.get(el).open, user = true) {
    const n = of.get(el); if (!n.kids.length || n.open === to) return; touched = true; const before = local(card(el)); n.open = to; el.setAttribute('aria-expanded', String(to)); const g = el.querySelector(':scope > [role="group"]'); g.hidden = !to;
    const after = local(card(el)); x += (before.l - after.l) * z; y += (before.t - after.t) * z; put(); if (to && !calm()) g.animate([{ opacity: 0, transform: 'translateY(-10px)' }, { opacity: 1, transform: 'none' }], { duration: 200, easing: 'cubic-bezier(.2,.8,.3,1)' });
    if (!to && el !== document.activeElement && el.contains(document.activeElement)) go(el); if (user) { say(root, `${n.name}: ${to ? 'shows' : 'hides'} ${plural(n.kids.length, 'person', 'people')}`); root.dispatchEvent(new CustomEvent('mt-change', { bubbles: true, detail: { value: to ? 'open' : 'close', name: n.name } })); }
  }
  function pick(el) { now?.setAttribute('aria-selected', 'false'); now = el; el.setAttribute('aria-selected', 'true'); const n = of.get(el); o.picked = n.name; root.dispatchEvent(new CustomEvent('mt-change', { bubbles: true, detail: { value: n.name, role: n.role, boss: n.boss?.name ?? null } })); root.dispatchEvent(new CustomEvent('matter:value', { bubbles: true, detail: { values: { picked: n.name }, own: true } })); say(root, `${n.name}${n.role ? `, ${n.role}` : ''}${n.boss ? `, reports to ${n.boss.name}` : ''}`); }
  tree.addEventListener('click', (e) => { const el = e.target.closest('[role="treeitem"]'); if (!el) return; go(el); if (e.target.closest(`.${c}branch`)) fold(el); else pick(el); }, on);
  const jump = typed(items, (el) => of.get(el).name, go);
  tree.addEventListener('keydown', (e) => {
    const el = e.target.closest('[role="treeitem"]'), all = items(), i = all.indexOf(el), n = of.get(el), k = e.key; if (!n || e.altKey || e.ctrlKey || e.metaKey) return; const dir = n.kids.length > 0;
    if (k === 'ArrowDown') go(all[i + 1]); else if (k === 'ArrowUp') go(all[i - 1]); else if (k === 'Home') go(all[0]); else if (k === 'End') go(all.at(-1)); else if (k === 'ArrowRight') { if (dir && !n.open) fold(el, true); else if (dir) go(all[i + 1]); } else if (k === 'ArrowLeft') { if (dir && n.open) fold(el, false); else go(el.parentElement.closest('[role="treeitem"]')); }
    else if (k === 'Enter' || k === ' ') pick(el); else if (k === '*') { for (const s of el.parentElement.children) fold(s, true); } else if (k === '+' || k === '=') zoomTo(z * 1.25, mid().x, mid().y, true); else if (k === '-') zoomTo(z / 1.25, mid().x, mid().y, true); else if (k === '0') fit(true); else if (!jump(e)) return; e.preventDefault();
  }, on);
  /* move and zoom */
  const dist = () => { const [a, b] = [...ptr.values()]; return Math.hypot(a.x - b.x, a.y - b.y); }; let pinch = 0, moved = 0;
  view.addEventListener('pointerdown', (e) => { if (e.button !== 0 || e.target.closest(`.${c}branch`)) return; ptr.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (ptr.size === 1) moved = 0; pinch = ptr.size === 2 ? dist() : 0; }, on);
  view.addEventListener('pointermove', (e) => { const p = ptr.get(e.pointerId); if (!p) return; const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; moved += Math.abs(dx) + Math.abs(dy); if (ptr.size === 2) { const d = dist(), r = view.getBoundingClientRect(), [a, b] = [...ptr.values()]; if (pinch) zoomTo(z * d / pinch, (a.x + b.x) / 2 - r.left, (a.y + b.y) / 2 - r.top); pinch = d; } else if (moved > 6) { if (!view.hasPointerCapture(e.pointerId)) { view.setPointerCapture(e.pointerId); view.dataset.pan = ''; } touched = true; x += dx; y += dy; put(); } }, on);
  for (const t of ['pointerup', 'pointercancel']) view.addEventListener(t, (e) => { if (!ptr.delete(e.pointerId)) return; pinch = 0; if (!ptr.size) { delete view.dataset.pan; if (moved > 6) { swallow = true; setTimeout(() => { swallow = false; }, 0); } } }, on);
  view.addEventListener('click', (e) => { if (swallow) { e.stopPropagation(); e.preventDefault(); } }, { ...on, capture: true });
  view.addEventListener('wheel', (e) => { if (!e.ctrlKey && !e.metaKey) return; e.preventDefault(); const r = view.getBoundingClientRect(); zoomTo(z * Math.exp(-e.deltaY * .01), e.clientX - r.left, e.clientY - r.top); }, { ...on, passive: false });
  $('in').addEventListener('click', () => zoomTo(z * 1.25, mid().x, mid().y, true), on); $('out').addEventListener('click', () => zoomTo(z / 1.25, mid().x, mid().y, true), on); $('fit').addEventListener('click', () => fit(true), on);
  const eye = new ResizeObserver(() => { if (ready && !touched) fit(false); }); eye.observe(view);
  build(); fit(false); late = requestAnimationFrame(() => { ready = true; if (!touched) fit(false); });
  return { update(next) { const again = 'people' in next || 'levels' in next; o = { ...o, ...next }; if (again) { build(); fit(false); } else if ('picked' in next) { const want = String(o.picked ?? '').trim().toLowerCase(); now?.setAttribute('aria-selected', 'false'); now = [...of].find(([, n]) => n.name.toLowerCase() === want)?.[0] ?? null; now?.setAttribute('aria-selected', 'true'); } else if ('view' in next) fit(false); root.dataset.keys = String(!!o.keys); }, destroy() { off.abort(); cancelAnimationFrame(late); eye.disconnect(); tree.replaceChildren(); stage.style.transform = ''; } };
}
