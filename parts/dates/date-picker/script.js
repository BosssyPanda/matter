import { days, float, leave, month, parts, stand, tell, unit } from 'keys';

const NAMES = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'], MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
/** Reads what people write: 2027-01-12, 12 jan, January 12 2027, 12.1.2027, 1/12/2027, today, tomorrow, friday. Gives '2027-01-12', '' for nothing, or null. */
function read(text, now) {
  const s = String(text ?? '').trim().toLowerCase(); if (!s) return ''; if (s === 'today') return now; if (s === 'tomorrow') return days.add(now, 1); if (s === 'yesterday') return days.add(now, -1);
  const full = (y) => (!y ? 0 : +y < 100 ? 2000 + +y : +y), make = (y, m, d) => { const day = (Y) => days.read(`${Y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`), Y = full(y); if (Y) return day(Y); const a = day(+now.slice(0, 4)); return a && a < now ? day(+now.slice(0, 4) + 1) : a; }; let m;
  if ((m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s))) return make(m[1], m[2], m[3]); if ((m = /^(\d{1,2})\.\s?(\d{1,2})\.?\s?(\d{2,4})?$/.exec(s))) return make(m[3], m[2], m[1]); if ((m = /^(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?$/.exec(s))) return make(m[3], m[1], m[2]);
  const at = MONTHS.findIndex((x) => new RegExp(`\\b${x}`).test(s)), day = /\b(\d{1,2})(?!\d)/.exec(s); if (at >= 0 && day) return make(/\b(\d{4})\b/.exec(s)?.[1], at + 1, day[1]);
  const w = NAMES.findIndex((x) => s.replace(/^next /, '').startsWith(x)); return w >= 0 ? days.add(now, ((w - days.weekday(now) + 6) % 7) + 1) : null;
}

export function mount(root, options = {}) {
  let o = { value: '', closed: '', sunday: false, open: false, ...options }, day = '', shut = null, cal = null; const now = days.today(), el = root.querySelector('input'), key = root.querySelector('.mt-date-picker__key'), pop = root.querySelector('.mt-date-picker__pop'), box = root.querySelector('.mt-date-picker__box'), quick = root.querySelector('.mt-date-picker__quick'), off = new AbortController(), on = { signal: off.signal };
  const closed = (d) => String(o.closed).toLowerCase().split(',').map((s) => s.trim()).some((s) => s && (s === d || NAMES[days.weekday(d)] === s.slice(0, 3) && !/\d/.test(s))), show = () => { el.value = day ? days.say(day, { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' }) : ''; };
  function build() { cal = month(root, box, { sunday: o.sunday, off: closed, look: (d, c) => c.setAttribute('aria-selected', String(d === day)), press: (d) => { set(d); close(true); } }); quick.replaceChildren(...[['Today', 0], ['Tomorrow', 1], ['In a week', 7]].map(([name, n]) => parts('button', { class: 'mt-date-picker__one', type: 'button', disabled: closed(days.add(now, n)), onclick: () => { set(days.add(now, n)); close(true); } }, name))); }
  function set(d) { const was = day; day = d; stand(root, el, 'ready'); show(); cal.show(day || now); if (day !== was) { o.value = day; tell(root, day, { value: day }); } }
  function open(own) { if (shut) return; cal.show(day || now); const f = float(root.querySelector('.mt-date-picker__well'), pop, { gap: 9 * unit(root), signal: off.signal }), quit = leave([pop, key, el], (why) => close(why === 'escape')); pop.dataset.in = ''; key.dataset.down = ''; key.setAttribute('aria-expanded', 'true'); shut = () => { quit(); f.close(); }; if (!own) cal.show(day || now, { focus: true }); }
  function close(back) { if (!shut) return; shut(); shut = null; delete pop.dataset.in; delete key.dataset.down; key.setAttribute('aria-expanded', 'false'); if (back) key.focus({ preventScroll: true }); }
  function take() { const d = read(el.value, now), was = el.value; if (d === '') { set(''); return; } if (d === null || closed(d)) { stand(root, el, 'wrong'); el.value = was; root.dataset.why = d ? 'closed' : 'unread'; } else set(d); }
  key.addEventListener('click', () => (shut ? close(true) : open()), on); el.addEventListener('change', take, on); el.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); take(); } else if (e.key === 'ArrowDown') { e.preventDefault(); open(); } }, on); el.addEventListener('focus', () => el.select(), on);
  function start() { day = days.read(o.value) ?? read(o.value, now) ?? ''; build(); stand(root, el, 'ready'); show(); cal.show(day || now); } start(); if (o.open) open(true);
  return { update(next) { o = { ...o, ...next }; close(); start(); if (o.open) open(true); }, destroy() { close(); off.abort(); box.replaceChildren(); quick.replaceChildren(); el.value = ''; } };
}
