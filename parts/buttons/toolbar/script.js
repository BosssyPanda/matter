import { parts, rove, tell } from 'keys';

// name: [what it is called, its sign, how it behaves: '' acts once, 'stays' stays down, 'side' only one of its group]
const TOOLS = { undo: ['Undo', '{{icon:undo}}'], redo: ['Redo', '{{icon:redo}}'], bold: ['Bold', '{{icon:bold}}', 'stays'], italic: ['Italic', '{{icon:italic}}', 'stays'], underline: ['Underline', '{{icon:underline}}', 'stays'], strike: ['Strike through', '{{icon:strike}}', 'stays'], heading: ['Heading', '{{icon:heading}}', 'stays'], quote: ['Quote', '{{icon:quote}}', 'stays'], code: ['Code', '{{icon:code}}', 'stays'], list: ['List', '{{icon:list}}', 'stays'], numbers: ['Numbered list', '{{icon:list-numbers}}', 'stays'], left: ['Left', '{{icon:align-left}}', 'side'], centre: ['Centre', '{{icon:align-centre}}', 'side'], right: ['Right', '{{icon:align-right}}', 'side'], link: ['Link', '{{icon:link}}'], picture: ['Picture', '{{icon:image}}'], copy: ['Copy', '{{icon:copy}}'], trash: ['Delete', '{{icon:trash}}'] };
const list = (t) => String(t ?? '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);

export function mount(root, options = {}) {
  let o = { tools: '', on: '', ...options }; const off = new AbortController();
  const lit = (k, on) => { k.toggleAttribute('data-lit', on); k.setAttribute(k.dataset.stays === 'side' ? 'aria-checked' : 'aria-pressed', String(on)); };
  function build() {
    const down = list(o.on), groups = [[]]; for (const t of list(o.tools).slice(0, 40)) { if (t === '-') groups.push([]); else if (TOOLS[t]) groups.at(-1).push(t); } let first = true;
    root.replaceChildren(...groups.filter((g) => g.length).map((g) => { const one = g.every((t) => TOOLS[t][2] === 'side'); return parts('div', { class: 'mt-toolbar__group', role: one ? 'radiogroup' : 'group', 'aria-label': one ? 'Side' : null }, g.map((t) => { const [name, svg, how] = TOOLS[t], k = parts('button', { class: 'mt-toolbar__key', type: 'button', role: how === 'side' ? 'radio' : null, 'aria-label': name, title: name, tabindex: first ? 0 : -1, 'data-tool': t, 'data-stays': how || null, svg }); first = false; if (how) lit(k, down.includes(t)); return k; })); }));
  }
  root.addEventListener('click', (e) => {
    const k = e.target.closest('.mt-toolbar__key'); if (!k) return; const how = k.dataset.stays; if (how === 'stays') lit(k, !k.hasAttribute('data-lit')); if (how === 'side') for (const x of k.parentElement.children) lit(x, x === k);
    const on = [...root.querySelectorAll('[data-lit]')].map((x) => x.dataset.tool); tell(root, how ? on : k.dataset.tool, how ? { on: on.join(', ') } : null);
  }, { signal: off.signal });
  rove(root, '.mt-toolbar__key', { way: 'across', signal: off.signal }); build();
  return { update(next) { o = { ...o, ...next }; if ('tools' in next || 'on' in next) build(); }, destroy() { off.abort(); root.replaceChildren(); } };
}
