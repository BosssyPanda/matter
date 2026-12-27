import { paint, parts, tell } from 'keys';

/** The longest common run of two lists: → for each entry of both 'same', 'gone' or 'new', in order. */
function compare(a, b) {
  const n = a.length, m = b.length, t = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1)); for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) t[i][j] = a[i] === b[j] ? t[i + 1][j + 1] + 1 : Math.max(t[i + 1][j], t[i][j + 1]);
  const out = []; let i = 0, j = 0; while (i < n || j < m) if (i < n && j < m && a[i] === b[j]) out.push({ is: 'same', i: i++, j: j++ }); else if (i < n && (j >= m || t[i + 1][j] >= t[i][j + 1])) out.push({ is: 'gone', i: i++ }); else out.push({ is: 'new', j: j++ }); return out;
}
export function mount(root, options = {}) {
  let o = { before: '', after: '', view: 'Below each other', around: 2, ...options }, open = new Set(); const c = 'mt-before-and-after-in-code__', box = root.querySelector(`.${c}view`), [plus, minus] = root.querySelectorAll(`.${c}count`), off = new AbortController(), lines = (t) => String(t).replaceAll('\\n', '\n').split('\n');
  /** Two lines that took each other's place: the words that differ get a mark. */
  function words(x, y) { const cut = (s) => s.match(/\w+|\s+|[^\w\s]/g) ?? [], a = cut(x), b = cut(y), all = compare(a, b), same = all.filter((e) => e.is === 'same' && a[e.i].trim()).length; if (same < 2 || same < Math.max(a.length, b.length) * 0.25) return null; const side = (kind, l, k) => { const out = []; for (const e of all) if (e.is === 'same' || e.is === kind) { const last = out.at(-1), hot = e.is === kind; if (last && last.hot === hot) last.t += l[e[k]]; else out.push({ hot, t: l[e[k]] }); } return out.map((e) => (e.hot ? parts('mark', {}, e.t) : e.t)); }; return [side('gone', a, 'i'), side('new', b, 'j')]; }
  function draw() {
    root.dataset.view = o.view; const a = lines(o.before), b = lines(o.after), all = compare(a, b), pa = paint(a.join('\n')), pb = paint(b.join('\n')), two = o.view === 'Side by side', around = Math.round(o.around); plus.textContent = `+${all.filter((e) => e.is === 'new').length}`; minus.textContent = `−${all.filter((e) => e.is === 'gone').length}`; plus.setAttribute('aria-label', `${plus.textContent.slice(1)} new lines`); minus.setAttribute('aria-label', `${minus.textContent.slice(1)} lines gone`);
    const row = (is, n, content) => parts('div', { class: `${c}row`, 'data-is': is === 'same' ? null : is, 'data-n': n ?? '', 'data-sign': { gone: '−', new: '+' }[is] ?? '' }, { gone: 1, new: 1 }[is] && parts('span', { class: `${c}spoken` }, is === 'new' ? 'New: ' : 'Gone: '), ...content), copy = (l) => l.map((x) => (typeof x === 'string' ? x : x.cloneNode(true)));
    const out = []; let k = 0, fold = 0; while (k < all.length) {
      if (all[k].is === 'same') { let e = k; while (e < all.length && all[e].is === 'same') e++; const from = k === 0 ? k : k + around, to = e === all.length ? e : e - around, id = fold++, hide = to - from > 1 && !open.has(id); for (let q = k; q < e; q++) { if (hide && q >= from && q < to) { if (q === from) out.push(parts('button', { class: `${c}fold`, type: 'button', 'data-fold': id }, `${to - from} lines are the same`)); continue; } const s = all[q]; out.push(two ? parts('div', { class: `${c}pair` }, row('same', s.i + 1, copy(pa[s.i])), row('same', s.j + 1, copy(pb[s.j]))) : row('same', s.j + 1, copy(pb[s.j]))); } k = e; continue; }
      let e = k; while (e < all.length && all[e].is !== 'same') e++; const gone = all.slice(k, e).filter((x) => x.is === 'gone'), fresh = all.slice(k, e).filter((x) => x.is === 'new'), hot = gone.map((g, q) => (fresh[q] ? words(a[g.i], b[fresh[q].j]) : null)), ga = gone.map((g, q) => row('gone', g.i + 1, hot[q]?.[0] ?? copy(pa[g.i]))), fa = fresh.map((f, q) => row('new', f.j + 1, hot[q]?.[1] ?? copy(pb[f.j])));
      if (two) for (let q = 0; q < Math.max(ga.length, fa.length); q++) out.push(parts('div', { class: `${c}pair` }, ga[q] ?? row('none', null, []), fa[q] ?? row('none', null, []))); else out.push(...ga, ...fa); k = e;
    }
    box.replaceChildren(...out);
  }
  box.addEventListener('click', (e) => { const f = e.target.closest(`.${c}fold`); if (!f) return; const next = f.previousElementSibling; open.add(Number(f.dataset.fold)); draw(); if (next) box.focus({ preventScroll: true }); tell(root, 'opened'); }, { signal: off.signal });
  draw(); return { update(next) { o = { ...o, ...next }; open = new Set(); draw(); }, destroy() { off.abort(); box.replaceChildren(); } };
}
