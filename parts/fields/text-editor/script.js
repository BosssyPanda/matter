import { float, leave, parts, rove, tell, unit } from 'keys';

const TOOLS = { bold: ['Bold', '{{icon:bold}}'], italic: ['Italic', '{{icon:italic}}'], underline: ['Underline', '{{icon:underline}}'], heading: ['Heading', '{{icon:heading}}'], list: ['List', '{{icon:list}}'], numbers: ['Numbered list', '{{icon:list-numbers}}'], quote: ['Quote', '{{icon:quote}}'], link: ['Link', '{{icon:link}}'] };
const COMMAND = { bold: 'bold', italic: 'italic', underline: 'underline', list: 'insertUnorderedList', numbers: 'insertOrderedList' }, BLOCK = { heading: 'h3', quote: 'blockquote' };
const words = (t) => t.split(/\*([^*]+)\*/).map((x, i) => (i % 2 ? parts('b', {}, x) : x));
/** The short text of the setting, or lines of a file, into tidy elements */
function write(text) {
  const out = []; for (const l of String(text ?? '').split(/\s*(?:\/|\n)\s*/).filter(Boolean)) { if (l.startsWith('- ')) { if (out.at(-1)?.tagName !== 'UL') out.push(parts('ul')); out.at(-1).append(parts('li', {}, words(l.slice(2)))); } else if (l.startsWith('# ')) out.push(parts('h3', {}, words(l.slice(2)))); else out.push(parts('p', {}, words(l))); } return out.length ? out : [parts('p', {}, parts('br'))];
}

export function mount(root, options = {}) {
  let o = { text: '', tools: 'bold, italic', rows: 7, ...options }, kept = null, shut = null, timer = 0; const page = root.querySelector('.mt-text-editor__page'), bar = root.querySelector('.mt-text-editor__bar'), form = root.querySelector('.mt-text-editor__link'), field = form.querySelector('input'), off = new AbortController(), on = { signal: off.signal };
  const run = (c, v) => document.execCommand(c, false, v), here = () => { const s = getSelection(); return s.rangeCount && page.contains(s.anchorNode) ? s : null; }, inside = (tag) => { const s = here(); const n = s && (s.anchorNode.nodeType === 1 ? s.anchorNode : s.anchorNode.parentElement); const e = n?.closest(tag); return e && page.contains(e) ? e : null; };
  function lamps() { if (!here()) return; for (const k of bar.querySelectorAll('button')) { const t = k.dataset.tool, on_ = t === 'link' ? !!inside('a') : BLOCK[t] ? !!inside(BLOCK[t]) : document.queryCommandState(COMMAND[t]); k.toggleAttribute('data-lit', on_); k.setAttribute('aria-pressed', String(on_)); } }
  const told = () => { clearTimeout(timer); timer = setTimeout(() => tell(root, page.innerHTML), 250); };
  function use(t, key) {
    if (!here()) page.focus(); if (COMMAND[t]) run(COMMAND[t]); else if (BLOCK[t]) run('formatBlock', inside(BLOCK[t]) ? 'p' : BLOCK[t]); else if (t === 'link') { const a = inside('a'); if (a) { const r = document.createRange(); r.selectNodeContents(a); const s = getSelection(); s.removeAllRanges(); s.addRange(r); run('unlink'); } else ask(key); } lamps(); told();
  }
  function ask(key) { const s = here(); if (!s) return; kept = s.getRangeAt(0).cloneRange(); const f = float(key, form, { gap: 8 * unit(root), signal: off.signal }), quit = leave([form, key], () => close(true)); shut = () => { quit(); f.close(); }; field.value = ''; field.focus(); }
  function close(back) { if (!shut) return; shut(); shut = null; if (back && kept) { page.focus({ preventScroll: true }); const s = getSelection(); s.removeAllRanges(); s.addRange(kept); } }
  form.addEventListener('submit', (e) => { e.preventDefault(); let a = field.value.trim(); if (!a) return; if (!/^(https?:|mailto:|tel:|\/|#)/i.test(a)) a = `https://${a}`; close(true); if (getSelection().isCollapsed) { run('insertText', a.replace(/^https?:\/\//, '')); const s = getSelection(); s.modify?.('extend', 'backward', 'word'); } run('createLink', a); lamps(); told(); }, on);
  function build() {
    const groups = [[]]; for (const t of String(o.tools).split(',').map((x) => x.trim())) { if (t === '-') groups.push([]); else if (TOOLS[t]) groups.at(-1).push(t); } let first = true;
    bar.replaceChildren(...groups.filter((g) => g.length).map((g) => parts('div', { class: 'mt-text-editor__group' }, g.map((t) => { const k = parts('button', { class: 'mt-text-editor__key', type: 'button', 'data-tool': t, 'aria-label': TOOLS[t][0], title: TOOLS[t][0], 'aria-pressed': 'false', tabindex: first ? 0 : -1, svg: TOOLS[t][1], onclick: () => use(t, k) }); first = false; return k; }))));
  }
  bar.addEventListener('pointerdown', (e) => e.preventDefault(), on); // the text keeps its selection
  page.addEventListener('focus', () => run('defaultParagraphSeparator', 'p'), on); page.addEventListener('input', () => { if (!page.firstElementChild) run('formatBlock', 'p'); lamps(); told(); }, on);
  page.addEventListener('paste', (e) => { e.preventDefault(); run('insertText', e.clipboardData?.getData('text/plain') ?? ''); }, on); page.addEventListener('drop', (e) => { if (e.dataTransfer?.types.includes('text/html')) { e.preventDefault(); run('insertText', e.dataTransfer.getData('text/plain')); } }, on);
  page.addEventListener('keydown', (e) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); const k = bar.querySelector('[data-tool="link"]'); if (k) use('link', k); } }, on); document.addEventListener('selectionchange', lamps, on);
  rove(bar, '.mt-text-editor__key', { way: 'across', signal: off.signal }); build(); page.replaceChildren(...write(o.text)); page.style.setProperty('--rows', o.rows);
  return { update(next) { o = { ...o, ...next }; close(); if ('tools' in next) build(); if ('text' in next) page.replaceChildren(...write(o.text)); page.style.setProperty('--rows', o.rows); }, destroy() { clearTimeout(timer); close(); off.abort(); page.replaceChildren(); bar.replaceChildren(); } };
}
