import { stand, tell } from 'keys';

const group = (d, ...n) => { const out = []; let i = 0; for (const k of n) { if (i >= d.length) break; out.push(d.slice(i, i + k)); i += k; } return out; };
/** For each shape: how many digits, how they are shown, what is still to come, and its sign. */
const SHAPES = {
  card: { most: 16, show: (d) => group(d, 4, 4, 4, 4).join(' '), whole: '0000 0000 0000 0000', sign: '{{icon:card}}', fill: 'cc-number' },
  phone: { most: 10, show: (d) => { const [a, b, c] = group(d, 3, 3, 4); return !a ? '' : a.length < 3 ? `(${a}` : `(${a}) ${b ?? ''}${b?.length === 3 ? '-' : ''}${c ?? ''}`; }, whole: '(000) 000-0000', sign: '{{icon:phone}}', fill: 'tel-national' },
  date: { most: 8, show: (d) => { const p = group(d, 2, 2, 4); return p.map((x, i) => (i < 2 && x.length === 2 ? `${x} / ` : x)).join(''); }, whole: '00 / 00 / 0000', sign: '{{icon:calendar}}', fill: 'off' },
  money: { most: 11, show: (d) => { if (!d) return ''; const n = d.replace(/^0+(?=\d{3})/, '').padStart(3, '0'); return `$${n.slice(0, -2).replace(/\B(?=(\d{3})+$)/g, ',')}.${n.slice(-2)}`; }, whole: '$0.00', sign: '{{icon:tag}}', fill: 'transaction-amount' },
};

export function mount(root, options = {}) {
  let o = { shape: 'card', value: '', state: 'ready', ...options }, digits = ''; const el = root.querySelector('input'), ghost = root.querySelector('.mt-shaped-field__ghost'), sign = root.querySelector('.mt-shaped-field__sign'), off = new AbortController();
  const S = () => SHAPES[o.shape] ?? SHAPES.card, only = (t) => String(t).replace(/\D/g, '').slice(0, S().most);
  function draw(at) {
    const t = S().show(digits), rest = o.shape === 'money' ? (t ? '' : S().whole) : S().whole.slice(t.length); el.value = t; const seen = document.createElement('b'); seen.textContent = t; ghost.replaceChildren(seen, rest);
    if (at !== undefined && document.activeElement === el) { let i = 0, n = 0; if (o.shape === 'money') { i = t.length; for (n = digits.length; i > 0 && n > at; i -= 1) if (/\d/.test(t[i - 1])) n -= 1; } else { while (i < t.length && n < at) { if (/\d/.test(t[i])) n += 1; i += 1; } while (i < t.length && !/\d/.test(t[i]) && at === digits.length) i += 1; } el.setSelectionRange(i, i); }
  }
  function show() { sign.innerHTML = S().sign; el.setAttribute('autocomplete', S().fill); digits = only(o.value); stand(root, el, o.state); draw(); }
  el.addEventListener('input', (e) => { const caret = only(el.value.slice(0, el.selectionStart)).length; let d = only(el.value), at = caret; if (e.inputType === 'deleteContentBackward' && d === digits && caret > 0) { d = d.slice(0, caret - 1) + d.slice(caret); at = caret - 1; } digits = d; o.value = d; if (root.dataset.state === 'wrong') stand(root, el, 'ready'); draw(at); tell(root, { digits, text: el.value, full: digits.length === S().most }, { value: digits }); }, { signal: off.signal });
  show(); return { update(next) { o = { ...o, ...next }; if (next.value !== undefined && only(next.value) === digits && !('shape' in next) && !('state' in next)) return; show(); }, destroy() { off.abort(); el.value = ''; el.disabled = false; ghost.replaceChildren(); sign.innerHTML = ''; } };
}
