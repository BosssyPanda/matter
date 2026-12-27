import { parts, say, tints } from 'keys';

/** `copy: false` leaves the copy keys out. */
export function mount(root, options = {}) {
  let o = { facts: '', lamps: '', copy: true, ...options }, timers = new Set(); const box = root.querySelector('dl');
  async function copy(b, name, text) { try { await navigator.clipboard.writeText(text); } catch { const t = parts('textarea', { style: 'position:fixed;opacity:0' }); t.value = text; root.append(t); t.select(); document.execCommand('copy'); t.remove(); b.focus(); } b.innerHTML = '{{icon:check}}'; b.dataset.done = ''; say(root, `${name} copied`); const id = setTimeout(() => { timers.delete(id); b.innerHTML = '{{icon:copy}}'; b.removeAttribute('data-done'); }, 1400); timers.add(id); }
  function draw() {
    const lamps = tints(o.lamps), all = String(o.facts).split(';').map((s) => /^\s*([^:]+):\s*(.*?)\s*$/s.exec(s)).filter(Boolean).slice(0, 40);
    box.replaceChildren(...all.map(([, name, value]) => { const l = lamps[value.toLowerCase()], i = l && parts('i', { 'aria-hidden': 'true' }); i?.style.setProperty('--lamp', l); return parts('div', { class: 'mt-facts-list__line' }, parts('dt', {}, name), parts('dd', {}, i, value), o.copy && value && parts('dd', { style: 'display:contents' }, parts('button', { class: 'mt-facts-list__copy', type: 'button', 'aria-label': `Copy ${name}`, svg: '{{icon:copy}}', onclick: (e) => copy(e.currentTarget, name, value) }))); }));
  } draw();
  return { update(next) { o = { ...o, ...next }; draw(); }, destroy() { timers.forEach(clearTimeout); box.replaceChildren(); root.querySelector(':scope > [data-say]')?.remove(); } };
}
