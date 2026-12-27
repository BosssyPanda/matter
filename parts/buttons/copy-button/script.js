import { parts, say, tell } from 'keys';

export function mount(root, options = {}) {
  let o = { text: '', label: 'Copy', done: 'Copied', state: 'ready', ...options }, timer = 0; const field = root.querySelector('input'), key = root.querySelector('button'), [ready, done] = root.querySelectorAll('.mt-copy-button__face'), off = new AbortController(), on = { signal: off.signal };
  const face = (el, svg, word) => { el.replaceChildren(parts('span', { svg, 'aria-hidden': 'true' }), word); };
  const state = (s) => { root.dataset.state = s; ready.ariaHidden = String(s === 'done'); done.ariaHidden = String(s !== 'done'); };
  function show() { field.value = o.text; face(ready, '{{icon:copy}}', o.label); face(done, '{{icon:check}}', o.done); key.disabled = o.state === 'off'; state(o.state); }
  async function copy() {
    let ok = false; try { await navigator.clipboard.writeText(o.text); ok = true; } catch { field.select(); try { ok = document.execCommand('copy'); } catch { /* the text stays marked, so Cmd C or Ctrl C works */ } }
    if (off.signal.aborted) return; clearTimeout(timer); if (!ok) { say(root, 'Not copied. The text is marked, copy it with the keyboard.'); field.focus(); field.select(); return; }
    state('done'); say(root, o.done); tell(root, o.text); timer = setTimeout(() => state('ready'), 2000);
  }
  key.addEventListener('click', copy, on); field.addEventListener('focus', () => field.select(), on); show();
  return { update(next) { o = { ...o, ...next }; clearTimeout(timer); show(); }, destroy() { clearTimeout(timer); off.abort(); field.value = ''; ready.replaceChildren(); done.replaceChildren(); root.querySelector('[data-say]')?.remove(); } };
}
