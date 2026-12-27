import { names, paint, parts, rove, say, tell } from 'keys';

/** From your own page: { files: [{ name: 'a.js', code }] }, then the code may hold anything. `wrap: true` breaks long lines instead of scrolling them. */
export function mount(root, options = {}) {
  let o = { files: '', marked: '', numbers: true, wrap: false, tall: 14, ...options }, at = 0, files = [], timer = 0; const c = 'mt-code-block__', tabs = root.querySelector(`.${c}files`), view = root.querySelector('pre'), code = view.firstElementChild, copy = root.querySelector(`.${c}copy`), sign = root.querySelector(`.${c}sign`), word = root.querySelector(`.${c}say`), off = new AbortController(), on = { signal: off.signal }, id = names('file');
  const read = () => (Array.isArray(o.files) ? o.files : String(o.files).split(';;').map((s) => /^\s*(?:([\w./@ -]+?)\s*:\s?)?([\s\S]*?)\s*$/.exec(s)).filter((m) => m[2]).map((m) => ({ name: m[1] ?? 'code', code: m[2].replaceAll('\\n', '\n') })));
  const marks = () => new Set(String(o.marked).split(',').flatMap((s) => { const [, a, b] = /^\s*(\d+)\s*(?:-\s*(\d+))?\s*$/.exec(s) ?? []; return a ? Array.from({ length: Math.min(500, Math.max(1, (b ?? a) - a + 1)) }, (_, i) => Number(a) + i) : []; }));
  const plain = () => { clearTimeout(timer); copy.removeAttribute('data-done'); sign.innerHTML = '{{icon:copy}}'; word.textContent = 'Copy'; };
  function show(i, own) {
    at = Math.max(0, Math.min(i, files.length - 1)); const f = files[at], hot = at === 0 ? marks() : new Set(); [...tabs.children].forEach((t, k) => t.setAttribute('aria-selected', String(k === at))); if (!f) { code.replaceChildren(); return; }
    view.setAttribute('aria-labelledby', `${id}-${at}`); code.replaceChildren(...paint(f.code).map((l, k) => parts('span', { class: `${c}line`, 'data-marked': hot.has(k + 1) }, ...l, '\n'))); view.scrollTo(0, 0); plain(); if (own) tell(root, f.name);
  }
  const ring = rove(tabs, `.${c}file`, { way: 'across', moved: (t) => show([...tabs.children].indexOf(t), true), signal: off.signal });
  tabs.addEventListener('click', (e) => { const t = e.target.closest('button'); if (t) { show([...tabs.children].indexOf(t), true); ring.set(t); } }, on);
  copy.addEventListener('click', async () => {
    const f = files[at]; if (!f) return; let done = true; try { await navigator.clipboard.writeText(f.code); } catch { done = false; getSelection().selectAllChildren(code); }
    copy.toggleAttribute('data-done', done); sign.innerHTML = done ? '{{icon:check}}' : '{{icon:copy}}'; word.textContent = done ? 'Copied' : 'Marked'; say(root, done ? 'Copied' : 'The code is marked, copy it with your keyboard'); tell(root, 'copied'); clearTimeout(timer); timer = setTimeout(plain, 1800);
  }, on);
  function draw() {
    files = read(); for (const k of ['numbers', 'wrap']) root.toggleAttribute(`data-${k}`, !!o[k]); root.style.setProperty('--tall', Math.round(o.tall));
    tabs.replaceChildren(...files.map((f, i) => parts('button', { class: `${c}file`, type: 'button', role: 'tab', id: `${id}-${i}`, 'aria-controls': view.id }, f.name))); show(at); if (tabs.children[at]) ring.set(tabs.children[at]);
  }
  draw(); return { update(next) { o = { ...o, ...next }; draw(); }, destroy() { clearTimeout(timer); off.abort(); code.replaceChildren(); tabs.replaceChildren(); } };
}
