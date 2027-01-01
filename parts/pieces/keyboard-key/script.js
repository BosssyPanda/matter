import { parts, tell } from 'keys';

/** The event mt-change comes when the whole shortcut is held down. `live: false` when the caps should not follow the keyboard. */
export function mount(root, options = {}) {
  let o = { keys: '', tone: 'Ivory', last: true, live: true, ...options }, caps = []; const box = root.querySelector('.mt-keyboard-key__keys'), off = new AbortController(), on = { signal: off.signal }, mac = /Mac|iP(hone|ad)/.test(navigator.platform);
  const KEYS = { mod: mac ? ['⌘', 'Command', 'Meta'] : ['Ctrl', 'Control', 'Control'], cmd: ['⌘', 'Command', 'Meta'], ctrl: [mac ? '⌃' : 'Ctrl', 'Control', 'Control'], alt: [mac ? '⌥' : 'Alt', mac ? 'Option' : 'Alt', 'Alt'], shift: ['Shift', 'Shift', 'Shift'], enter: ['Enter', 'Enter', 'Enter'], esc: ['Esc', 'Escape', 'Escape'], tab: ['Tab', 'Tab', 'Tab'], space: ['Space', 'Space', ' '], delete: ['Delete', 'Delete', 'Backspace'], up: ['{{icon:arrow-up}}', 'Arrow up', 'ArrowUp'], down: ['{{icon:arrow-down}}', 'Arrow down', 'ArrowDown'], left: ['{{icon:arrow-left}}', 'Arrow left', 'ArrowLeft'], right: ['{{icon:arrow-right}}', 'Arrow right', 'ArrowRight'] };
  function draw() {
    root.dataset.tone = o.tone; root.toggleAttribute('data-last', !!o.last); caps = []; const steps = String(o.keys).split(/,(?!\s*$)/).map((s) => s.split(/\+(?!\s*$)/).map((k) => k.trim()).filter(Boolean)).filter((s) => s.length);
    box.replaceChildren(...steps.flatMap((step, i) => [i > 0 && parts('span', { class: 'mt-keyboard-key__then' }, 'then'), ...step.map((k, j) => { const known = Object.hasOwn(KEYS, k.toLowerCase()) && KEYS[k.toLowerCase()], [show, say, real] = known || [k.length === 1 ? k.toUpperCase() : k, k, k], pic = !!known && show.startsWith('<'), cap = parts('kbd', { 'aria-label': say, 'data-last': i === steps.length - 1 && j === step.length - 1, svg: pic ? show : null }, pic ? null : show); caps.push({ cap, real: real.toLowerCase(), step: i }); return cap; })]).filter(Boolean));
  }
  const hold = (e, down) => { if (!o.live) return; const k = e.key?.toLowerCase(); let any = false; for (const x of caps) if (x.real === k || (x.real.length === 1 && e.code === `Key${x.real.toUpperCase()}`)) { x.cap.toggleAttribute('data-down', down); any = true; } if (down && any && !e.repeat) { const first = caps.filter((x) => x.step === 0); if (first.every((x) => x.cap.hasAttribute('data-down'))) tell(root, 'pressed'); } if (!down && k === 'meta') up(); }, up = () => { for (const x of caps) x.cap.removeAttribute('data-down'); };
  addEventListener('keydown', (e) => hold(e, true), on); addEventListener('keyup', (e) => hold(e, false), on); addEventListener('blur', up, on);
  draw(); return { update(next) { o = { ...o, ...next }; draw(); }, destroy() { off.abort(); box.replaceChildren(); } };
}
