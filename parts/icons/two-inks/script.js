/** The set is a filter: each press picks a kind of food or lets it go, and the part says which ones are picked. */
export function mount(root, options = {}) {
  void options;
  const stop = new AbortController(), keys = [...root.querySelectorAll('[data-food]')], first = keys.map((k) => k.getAttribute('aria-pressed'));
  for (const k of keys) k.addEventListener('click', () => { k.setAttribute('aria-pressed', k.getAttribute('aria-pressed') !== 'true'); root.dispatchEvent(new CustomEvent('mt-change', { bubbles: true, detail: { picked: keys.filter((q) => q.getAttribute('aria-pressed') === 'true').map((q) => q.dataset.food) } })); }, { signal: stop.signal });
  return { update() {}, destroy() { stop.abort(); for (const [i, k] of keys.entries()) k.setAttribute('aria-pressed', first[i]); } };
}
