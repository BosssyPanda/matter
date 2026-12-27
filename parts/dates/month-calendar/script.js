import { days, month, parts, tell } from 'keys';

const TINT = { yellow: 'var(--mark)', green: 'var(--good)', red: '#d8412a', white: '#e3e0d8' };
/** "2027-01-12 Glaze day / yellow" */
const read = (t) => String(t ?? '').split(',').map((s) => /^\s*(\d{4}-\d{2}-\d{2})\s+([^/]+?)\s*(?:\/\s*(\w+))?\s*$/.exec(s)).filter(Boolean).map(([, day, name, tint]) => ({ day, name, tint: TINT[tint] ?? TINT.yellow }));

export function mount(root, options = {}) {
  let o = { day: '', marks: '', sunday: false, list: true, ...options }, all = [], cal = null; const box = root.querySelector('.mt-month-calendar__box'), list = root.querySelector('.mt-month-calendar__list');
  const lamp = (e) => { const i = parts('i', { 'aria-hidden': 'true' }); i.style.setProperty('--lamp', e.tint); return i; }, on = (d) => all.filter((e) => e.day === d);
  function look(d, c) { c.setAttribute('aria-selected', String(d === o.day)); const l = on(d); if (!c.querySelector('.mt-month-calendar__lamps') && l.length) { c.append(parts('span', { class: 'mt-month-calendar__lamps' }, l.slice(0, 3).map(lamp))); c.setAttribute('aria-label', `${days.say(d)}, ${l.map((e) => e.name).join(', ')}`); } }
  function below() { list.hidden = !o.list; const l = on(o.day); list.replaceChildren(...(l.length ? l.map((e) => parts('span', { class: 'mt-month-calendar__entry' }, lamp(e), e.name)) : [parts('span', { class: 'mt-month-calendar__none' }, o.day ? 'Nothing on this day.' : 'Pick a day.')])); }
  function start() { all = read(o.marks); o.day = days.read(o.day) ?? ''; cal = month(root, box, { sunday: o.sunday, look, press: (d) => { o.day = d; cal.show(d, { focus: true }); below(); tell(root, d, { day: d }); } }); cal.show(o.day || days.today()); below(); } start();
  return { update(next) { o = { ...o, ...next }; start(); }, destroy() { box.replaceChildren(); list.replaceChildren(); list.hidden = false; } };
}
