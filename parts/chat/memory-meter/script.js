import { float, leave, parts, say, tell } from 'keys';

/** From your own page: { parts: [{ name: 'This talk', share: 38 }] }, shares in percent of what the assistant can hold. mt-change says 'shorter' when somebody presses the key. */
export function mount(root, options = {}) {
  let o = { parts: '', kind: 'Lies open', warn: 80, action: '', ...options }, stop = null, was = null; const c = 'mt-memory-meter__', $ = (s) => root.querySelector(`.${c}${s}`), key = $('key'), box = $('box'), lamps = $('lamps'), off = new AbortController(), on = { signal: off.signal };
  const read = () => (Array.isArray(o.parts) ? o.parts.map((p) => ({ name: String(p.name ?? ''), share: Math.max(0, Number(p.share) || 0) })) : String(o.parts).split(',').map((s) => /^\s*(.+?)\s+([\d.]+)\s*%?\s*$/.exec(s)).filter(Boolean).map((m) => ({ name: m[1], share: parseFloat(m[2]) })));
  function shut(back) { if (!stop) return; stop(); stop = null; key.setAttribute('aria-expanded', 'false'); if (back) key.focus(); }
  function open() { const f = float(key, box, { gap: 10, signal: off.signal }), quit = leave([root, box], (why) => shut(why === 'escape')); stop = () => { quit(); f.close(); if (box.matches(':popover-open')) box.hidePopover(); }; key.setAttribute('aria-expanded', 'true'); }
  function light(i) { lamps.toggleAttribute('data-of', i >= 0); [...lamps.children].forEach((el) => el.toggleAttribute('data-on', el.dataset.c === String(i))); }
  function draw() {
    const all = read(), sum = all.reduce((t, p) => t + p.share, 0), full = sum >= o.warn, cells = []; root.dataset.kind = o.kind; root.toggleAttribute('data-full', full); if (o.kind === 'One key') { box.setAttribute('popover', 'manual'); box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'What fills the chat'); } else { shut(); for (const a of ['popover', 'role', 'aria-label']) box.removeAttribute(a); }
    let done = 0; all.forEach((p, i) => { done += p.share; while (cells.length < Math.min(40, Math.round(done / 2.5))) cells.push(i); }); lamps.replaceChildren(...Array.from({ length: 40 }, (_, n) => parts('i', n < cells.length ? { 'data-c': cells[n], style: `--c: var(--c${Math.min(7, cells[n] + 1)})` } : {})));
    const words = `${Math.round(sum)} %`; $('full').textContent = `${words} full`; $('word').textContent = full ? (sum >= 100 ? 'It forgets the beginning' : 'Soon it forgets the beginning') : 'Enough room'; $('short').textContent = words; $('few').replaceChildren(...Array.from({ length: 8 }, (_, n) => parts('i', n < Math.round(Math.min(100, sum) / 12.5) ? { 'data-on': '' } : {}))); key.setAttribute('aria-label', `The chat is ${words} full`);
    $('parts').replaceChildren(...all.map((p, i) => parts('li', { class: `${c}part`, style: `--c: var(--c${Math.min(7, i + 1)})`, onpointerenter: () => light(i), onpointerleave: () => light(-1) }, parts('i', { 'aria-hidden': 'true' }), parts('span', {}, p.name), parts('b', {}, `${p.share} %`)))); $('act').textContent = o.action; if (was === false && full) say(root, `${words} full. ${$('word').textContent}.`); was = full;
  }
  key.addEventListener('click', () => { if (stop) shut(true); else open(); }, on); $('act').addEventListener('click', () => { shut(true); tell(root, 'shorter'); }, on); draw();
  return { update(next) { o = { ...o, ...next }; draw(); }, destroy() { shut(); off.abort(); lamps.replaceChildren(); $('parts').replaceChildren(); } };
}
