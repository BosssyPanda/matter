const SIGNS = { fire: '{{icon:fire}}', plus: '{{icon:plus}}', check: '{{icon:check}}', 'arrow-right': '{{icon:arrow-right}}', download: '{{icon:download}}', send: '{{icon:send}}', trash: '{{icon:trash}}' };

export function mount(root, options = {}) {
  let o = { sign: 'none', state: 'ready', ...options }; const sign = root.querySelector('.mt-button__sign'), off = new AbortController();
  function show() {
    const busy = o.state === 'busy'; sign.innerHTML = SIGNS[o.sign] ?? ''; root.disabled = o.state === 'off'; root.toggleAttribute('data-down', busy);
    if (busy) root.setAttribute('aria-busy', 'true'); else root.removeAttribute('aria-busy');
  }
  root.addEventListener('click', (e) => { if (o.state === 'busy') { e.preventDefault(); e.stopImmediatePropagation(); } }, { capture: true, signal: off.signal }); // no second order while the first is on its way
  show();
  return { update(next) { o = { ...o, ...next }; show(); }, destroy() { off.abort(); sign.innerHTML = ''; root.disabled = false; root.removeAttribute('aria-busy'); root.removeAttribute('data-down'); } };
}
