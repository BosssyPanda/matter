import { calm, rove, tell } from 'keys';

/** In your own code: Object.assign(options, { value: 1234.5, land: 'de-DE' }): a language tag works as well as the names in the list. */
const LANDS = { 'United States': 'en-US', Germany: 'de-DE', France: 'fr-FR', Switzerland: 'de-CH', India: 'en-IN', Japan: 'ja-JP', Brazil: 'pt-BR', Sweden: 'sv-SE' };
export function mount(root, options = {}) {
  let o = { value: 0, kind: 'Money', money: 'USD', land: 'United States', places: 2, lands: true, ...options }, before = ''; const out = root.querySelector('output'), box = root.querySelector('[role="radiogroup"]'), off = new AbortController();
  function write(n) {
    const tag = LANDS[o.land] ?? o.land, d = Math.round(o.places), fix = { minimumFractionDigits: d, maximumFractionDigits: d }, f = (more) => new Intl.NumberFormat(tag, more);
    if (o.kind === 'Money') { const free = f({ style: 'currency', currency: o.money }).resolvedOptions().maximumFractionDigits; return f({ style: 'currency', currency: o.money, minimumFractionDigits: Math.min(d, free), maximumFractionDigits: Math.min(d, free) }).format(n); } if (o.kind === 'Short') return f({ notation: 'compact', maximumFractionDigits: d }).format(n); if (o.kind === 'Share') return f({ style: 'percent', ...fix }).format(n / 100);
    if (o.kind === 'File size') { const units = ['byte', 'kilobyte', 'megabyte', 'gigabyte', 'terabyte'], i = Math.min(4, Math.max(0, Math.floor(Math.log10(Math.max(1, Math.abs(n))) / 3))); return f({ style: 'unit', unit: units[i], maximumFractionDigits: i ? d : 0 }).format(n / 1000 ** i); } if (o.kind === 'Weight') return f({ style: 'unit', unit: 'kilogram', ...fix }).format(n); if (o.kind === 'Length') return f({ style: 'unit', unit: 'meter', ...fix }).format(n); return f(fix).format(n);
  }
  const ring = rove(box, 'button', { way: 'both', moved: (b) => choose(b), signal: off.signal }); function choose(b) { o.land = b.textContent; draw(); tell(root, out.textContent, { land: o.land }); }
  function draw() {
    const text = String(o.value).trim(), n = Number(text.replace(/[\s'_]/g, '')), good = text !== '' && Number.isFinite(n); let words = 'This is not a number'; if (good) try { words = write(n); } catch { words = String(n); }
    out.toggleAttribute('data-wrong', !good); out.textContent = words; out.title = good ? text : ''; out.style.setProperty('--long', String(Math.max(7, words.length))); if (before && before !== words && !calm()) out.animate([{ opacity: 0.25 }, { opacity: 1 }], { duration: 170 }); before = words; box.hidden = !o.lands;
    const names = Object.keys(LANDS).slice(0, 8); if (!box.children.length) box.append(...names.map((l) => Object.assign(document.createElement('button'), { type: 'button', className: 'mt-number-in-the-right-form__land', textContent: l }))); [...box.children].forEach((b) => { b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(b.textContent === o.land)); if (b.textContent === o.land) ring.set(b); });
  }
  box.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) choose(b); }, { signal: off.signal });
  draw(); return { update(next) { o = { ...o, ...next }; draw(); }, destroy() { off.abort(); box.replaceChildren(); } };
}
