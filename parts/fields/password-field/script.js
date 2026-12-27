import { tell } from 'keys';

/** An honest rough measure, made in the browser: how many guesses the kinds of letters and the length allow. Well-known words are not looked up. */
const power = (t, least) => { if (!t) return 0; const kinds = [/[a-z]/, /[A-Z]/, /\d/, /[^\p{L}\d]/u, /[^\x00-\x7F]/].map((r, i) => (r.test(t) ? [26, 26, 10, 33, 60][i] : 0)).reduce((a, b) => a + b, 0) || 26, own = new Set(t.toLowerCase()).size, bits = Math.min(t.length, own * 1.7) * Math.log2(kinds); return t.length < least ? 1 : bits < 48 ? 2 : bits < 66 ? 3 : 4; };

export function mount(root, options = {}) {
  let o = { value: '', least: 10, open: false, help: '', ...options }; const el = root.querySelector('input'), eye = root.querySelector('.mt-password-field__eye'), word = root.querySelector('.mt-password-field__word'), off = new AbortController(), on = { signal: off.signal };
  function measure() { const t = el.value, p = power(t, o.least), left = o.least - [...t].length; root.dataset.power = p; const say = !t ? o.help : left > 0 ? `${left} more ${left === 1 ? 'letter' : 'letters'}` : ['', '', 'Weak, make it longer', 'Good', 'Strong'][p]; if (word.textContent !== say) word.textContent = say; }
  function look() { el.type = o.open ? 'text' : 'password'; eye.setAttribute('aria-pressed', String(!!o.open)); eye.innerHTML = o.open ? '{{icon:eye}}' : '{{icon:eye-off}}'; }
  function show() { if (el.value !== o.value) el.value = o.value; look(); measure(); }
  el.addEventListener('input', () => { o.value = el.value; measure(); tell(root, Number(root.dataset.power)); }, on); // tells how strong it is, never the word itself
  eye.addEventListener('click', () => { o.open = !o.open; look(); }, on); show();
  return { update(next) { o = { ...o, ...next }; show(); }, destroy() { off.abort(); el.value = ''; el.type = 'password'; eye.innerHTML = ''; word.textContent = ''; delete root.dataset.power; } };
}
