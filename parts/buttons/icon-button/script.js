const SIGNS = { close: ['Close', '{{icon:close}}'], bell: ['Notifications', '{{icon:bell}}'], search: ['Search', '{{icon:search}}'], plus: ['Add', '{{icon:plus}}'], settings: ['Settings', '{{icon:settings}}'], heart: ['Keep', '{{icon:heart}}'], more: ['More', '{{icon:more}}'], menu: ['Menu', '{{icon:menu}}'], mic: ['Speak', '{{icon:mic}}'] };

export function mount(root, options = {}) {
  let o = { sign: 'bell', count: 0, state: 'ready', label: '', ...options }; const sign = root.querySelector('.mt-icon-button__sign'), count = root.querySelector('.mt-icon-button__count'), was = root.getAttribute('aria-label');
  function show() {
    const [name, drawn] = SIGNS[o.sign] ?? SIGNS.close, n = Math.max(0, Math.round(Number(o.count) || 0)); sign.innerHTML = drawn; count.textContent = n ? (n > 99 ? '99+' : n) : '';
    root.setAttribute('aria-label', (o.label || name) + (n ? `, ${n} new` : '')); root.disabled = o.state === 'off';
  }
  show(); return { update(next) { o = { ...o, ...next }; show(); }, destroy() { sign.innerHTML = ''; count.textContent = ''; root.setAttribute('aria-label', was); root.disabled = false; } };
}
