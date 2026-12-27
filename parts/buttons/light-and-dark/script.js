import { tell } from 'keys';

/** mt-change says 'Light', 'Dark' or 'As the computer'. It writes data-theme="light" or "dark" and color-scheme on the <html> of the page, so your CSS can answer: html[data-theme="dark"] { … }. `page: false` leaves the page alone. `keep: 'theme'` remembers the choice in the visitor's browser under that name. */
export function mount(root, options = {}) {
  let o = { now: 'Dark', auto: true, words: false, page: true, keep: '', ...options }; const slot = root.querySelector('.mt-light-and-dark__slot'), auto = root.querySelector('.mt-light-and-dark__auto'), word = root.querySelector('.mt-light-and-dark__word'), html = root.ownerDocument.documentElement, was = { theme: html.dataset.theme, scheme: html.style.colorScheme }, night = matchMedia('(prefers-color-scheme: dark)'), off = new AbortController(), on = { signal: off.signal }, AUTO = 'As the computer';
  try { const old = o.keep && localStorage.getItem(o.keep); if (old) o.now = old; } catch { /* a page may not be allowed to remember */ }
  const dark = () => (o.now === AUTO ? night.matches : o.now === 'Dark');
  function show() {
    const d = dark(); root.dataset.look = d ? 'dark' : 'light'; slot.setAttribute('aria-checked', String(d)); auto.hidden = !o.auto; auto.setAttribute('aria-pressed', String(o.now === AUTO)); word.textContent = o.words ? (d ? 'Dark' : 'Light') : '';
    if (o.page) { html.dataset.theme = d ? 'dark' : 'light'; html.style.colorScheme = d ? 'dark' : 'light'; }
  }
  const set = (now) => { o.now = now; show(); try { if (o.keep) localStorage.setItem(o.keep, now); } catch { /* the same */ } tell(root, now, { now }); };
  slot.addEventListener('click', () => set(dark() ? 'Light' : 'Dark'), on); auto.addEventListener('click', () => set(o.now === AUTO ? (dark() ? 'Dark' : 'Light') : AUTO), on); night.addEventListener('change', () => { if (o.now === AUTO) show(); }, on);
  show(); return { update(next) { o = { ...o, ...next }; show(); }, destroy() { off.abort(); word.textContent = ''; if (o.page) { if (was.theme === undefined) delete html.dataset.theme; else html.dataset.theme = was.theme; html.style.colorScheme = was.scheme; } } };
}
