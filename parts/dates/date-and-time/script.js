import { days, drag, month, parts, run, say, stand, tell, unit } from 'keys';

const NAMES = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'], MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'], two = (n) => String(n).padStart(2, '0'), ROWS = 9;
/** Reads a day the way people write it: 2027-01-12, 12 jan, January 12 2027, 12.1.2027, 1/12/2027, today, tomorrow, friday. → '2027-01-12' or null. */
function readDay(text, now) {
  const s = String(text ?? '').trim().toLowerCase(); if (s === 'today') return now; if (s === 'tomorrow') return days.add(now, 1); if (s === 'yesterday') return days.add(now, -1);
  const full = (y) => (!y ? 0 : +y < 100 ? 2000 + +y : +y), make = (y, m, d) => { const day = (Y) => days.read(`${Y}-${two(m)}-${two(d)}`), Y = full(y); if (Y) return day(Y); const a = day(+now.slice(0, 4)); return a && a < now ? day(+now.slice(0, 4) + 1) : a; }; let m;
  if ((m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s))) return make(m[1], m[2], m[3]); if ((m = /^(\d{1,2})\.\s?(\d{1,2})\.?\s?(\d{2,4})?$/.exec(s))) return make(m[3], m[2], m[1]); if ((m = /^(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?$/.exec(s))) return make(m[3], m[1], m[2]);
  const at = MONTHS.findIndex((x) => new RegExp(`\\b${x}`).test(s)), d = /\b(\d{1,2})(?!\d)/.exec(s); if (at >= 0 && d) return make(/\b(\d{4})\b/.exec(s)?.[1], at + 1, d[1]);
  const w = NAMES.findIndex((x) => s.replace(/^next /, '').startsWith(x)); return w >= 0 ? days.add(now, ((w - days.weekday(now) + 6) % 7) + 1) : null;
}
/** Takes "tomorrow 9:30", "12 jan 2pm" or "Tue 12 January 2027, 14:30" apart: { day, h, m } with null where nothing was written, or false when it cannot be read. */
function readBoth(text, now) {
  let s = String(text ?? '').trim(), h = null, m = 0; const t = /\b(\d{1,2}):(\d{2})\s*(am|pm)?/i.exec(s) ?? /\b(\d{1,2})()\s*(am|pm)\b/i.exec(s);
  if (t) { h = +t[1]; m = +(t[2] || 0); if (t[3]) { const pm = /pm/i.test(t[3]); if (h < 1 || h > 12) return false; h = (h % 12) + (pm ? 12 : 0); } if (h > 23 || m > 59) return false; s = s.replace(t[0], ' '); }
  s = s.replace(/\bat\b|,/gi, ' ').replace(/\s+/g, ' ').trim(); const day = s ? readDay(s, now) : null; return s && !day ? false : { day, h, m };
}

export function mount(root, options = {}) {
  let o = { value: '', step: 5, twelve: false, closed: '', sunday: false, ...options }, day = '', h = 14, m = 30, cal = null, typing = '', timer = 0; const now = days.today(), c = 'mt-date-and-time__', $ = (s) => root.querySelector(`.${c}${s}`), el = $('in'), help = $('help'), half = $('half'), am = $('am'), pm = $('pm'), boxes = [...root.querySelectorAll(`.${c}drum`)], off = new AbortController(), on = { signal: off.signal };
  const step = () => Math.max(1, Number(o.step) || 1), late = () => h >= 12, hint = 'Type it, press a day, or roll the drums.', snap = (n) => Math.min(Math.round(n / step()) * step(), (Math.ceil(60 / step()) - 1) * step());
  const closed = (d) => String(o.closed).toLowerCase().split(',').map((s) => s.trim()).some((s) => s && (s === d || (NAMES[days.weekday(d)] === s.slice(0, 3) && !/\d/.test(s)))), clock = () => (o.twelve ? `${h % 12 || 12}:${two(m)} ${late() ? 'pm' : 'am'}` : `${two(h)}:${two(m)}`);
  const words = () => `${days.say(day, { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' })}, ${clock()}`;
  /** One drum. `pos` is where it stands, counted in numbers; a number away from the front turns away round the drum. */
  function drum(box, i) {
    const strip = parts('div', { class: `${c}strip`, 'aria-hidden': 'true' }), band = parts('div', { class: `${c}band`, 'aria-hidden': 'true' }), a = Array.from({ length: ROWS }, () => parts('span', { class: `${c}num` })), b = a.map(() => parts('span', { class: `${c}num` }));
    strip.append(...a); band.append(...b); box.replaceChildren(strip, band); let pos = 0, aim = 0, stop = () => {}, from = 0, speed = 0, last = 0, wheel = 0;
    const count = () => (i ? Math.ceil(60 / step()) : o.twelve ? 12 : 24), text = (n) => { const k = count(), v = ((n % k) + k) % k; return two(i ? v * step() : o.twelve ? v || 12 : v); };
    const draw = () => {
      const near = Math.round(pos), high = 54 * unit(root), R = high * 2.35;
      for (let k = 0; k < ROWS; k++) { const n = near + k - 4, d = n - pos, q = Math.min(1.5, Math.abs(d) * .43), t = text(n), tf = `translateY(${(Math.sin(q) * Math.sign(d) * R).toFixed(2)}px) scale(${Math.max(.05, Math.cos(q)).toFixed(3)})`, op = Math.max(0, Math.cos(q) ** 1.7).toFixed(3); for (const x of [a[k], b[k]]) { if (x.textContent !== t) x.textContent = t; x.style.transform = tf; x.style.opacity = op; } }
    };
    const go = (to, ms = 260) => { stop(); aim = to; const was = pos; stop = run(ms, (t) => { pos = was + (to - was) * t; draw(); }, () => { const k = count(); pos = aim = ((to % k) + k) % k; draw(); }); set(i, to); };
    drag(box, { signal: off.signal, start(e) { stop(); from = pos; speed = 0; last = e.timeStamp; e.preventDefault(); }, move(_x, dy, e) { const v = from - dy / (54 * unit(root) * .7), dt = Math.max(1, e.timeStamp - last); speed = speed * .6 + (v - pos) / dt * .4; pos = v; last = e.timeStamp; draw(); }, end(e) { if (Math.abs(pos - from) > .08) { go(Math.round(pos + (e.timeStamp - last < 60 ? speed * 180 : 0)), 380); return; } const r = box.getBoundingClientRect(), d = (e.clientY - r.top) / r.height; go(Math.round(pos) + (d < .36 ? -1 : d > .64 ? 1 : 0)); } });
    box.addEventListener('wheel', (e) => { e.preventDefault(); wheel += e.deltaY; if (Math.abs(wheel) < 30) return; const n = Math.sign(wheel); wheel = 0; go(Math.round(pos) + n, 140); }, { ...on, passive: false });
    return { draw, go, get at() { return aim; }, put(n) { stop(); pos = aim = n; draw(); }, count, stop: () => stop() };
  }
  const drums = boxes.map(drum);
  function show() {
    boxes[0].setAttribute('aria-valuemin', o.twelve ? 1 : 0); boxes[0].setAttribute('aria-valuemax', o.twelve ? 12 : 23); boxes[0].setAttribute('aria-valuenow', o.twelve ? h % 12 || 12 : h); boxes[0].setAttribute('aria-valuetext', o.twelve ? `${h % 12 || 12} ${late() ? 'pm' : 'am'}` : String(h)); boxes[1].setAttribute('aria-valuemin', 0); boxes[1].setAttribute('aria-valuemax', 59); boxes[1].setAttribute('aria-valuenow', m); boxes[1].setAttribute('aria-valuetext', `${m} minutes`);
    half.hidden = !o.twelve; am.setAttribute('aria-pressed', String(!late())); pm.setAttribute('aria-pressed', String(late())); if (document.activeElement !== el) el.value = day ? words() : '';
  }
  const value = () => `${day} ${two(h)}:${two(m)}`, told = (why) => { stand(root, el, 'ready'); help.textContent = hint; show(); const v = value(); if (v !== o.value) { o.value = v; tell(root, v, { value: v }); } if (why) say(root, words()); };
  function set(i, n) { const k = drums[i].count(), v = ((n % k) + k) % k; if (i) m = v * step(); else h = o.twelve ? v + (late() ? 12 : 0) : v; told(); }
  const put = () => { drums[0].put(o.twelve ? h % 12 : h); drums[1].put(Math.round(m / step())); };
  function pick(d) { if (closed(d)) return; day = d; cal.show(d); told(true); }
  function build() { cal = month(root, $('cal'), { sunday: o.sunday, off: closed, today: now, look: (d, x) => { x.setAttribute('aria-selected', String(d === day)); if (closed(d)) x.title = 'Closed'; else x.removeAttribute('title'); }, press: (d) => pick(d) }); }
  function take() {
    if (!el.value.trim()) { show(); return; } const r = readBoth(el.value, now);
    if (!r) { stand(root, el, 'wrong'); help.textContent = 'That does not read as a day and time. Try "tomorrow 9:30" or "12 Jan 2pm".'; return; } const d = r.day ?? day; if (closed(d)) { stand(root, el, 'wrong'); help.textContent = `The workshop is closed on ${days.say(d, { weekday: 'long', day: 'numeric', month: 'long' })}. Pick another day.`; return; }
    day = d; if (r.h !== null) { h = r.h; m = snap(r.m); } cal.show(day); put(); told(true); el.value = words(); el.select();
  }
  boxes.forEach((box, i) => box.addEventListener('keydown', (e) => {
    const at = drums[i].at, to = { ArrowUp: at - 1, ArrowDown: at + 1, PageUp: at - (i ? Math.round(15 / step()) || 1 : 3), PageDown: at + (i ? Math.round(15 / step()) || 1 : 3), Home: 0, End: drums[i].count() - 1 }[e.key]; if (to !== undefined) { e.preventDefault(); drums[i].go(to, 160); return; }
    if (e.key === 'ArrowRight' && !i) { e.preventDefault(); boxes[1].focus(); return; } if (e.key === 'ArrowLeft' && i) { e.preventDefault(); boxes[0].focus(); return; } if (o.twelve && /^[ap]$/i.test(e.key)) { (e.key.toLowerCase() === 'a' ? am : pm).click(); return; } if (!/^\d$/.test(e.key) || e.metaKey || e.ctrlKey) return;
    e.preventDefault(); clearTimeout(timer); typing += e.key; const v = Number(typing), done = typing.length === 2 || v > (i ? 5 : o.twelve ? 1 : 2), top = i ? 59 : o.twelve ? 12 : 23; if (v <= top) { if (i) drums[1].go(Math.round(v / step())); else drums[0].go(o.twelve ? v % 12 : v); } if (done) { typing = ''; if (!i) boxes[1].focus(); } else timer = setTimeout(() => { typing = ''; }, 1200);
  }, on));
  am.addEventListener('click', () => { h %= 12; put(); told(true); }, on); pm.addEventListener('click', () => { h = (h % 12) + 12; put(); told(true); }, on);
  $('now').addEventListener('click', () => { const t = new Date(); let d = days.today(); h = t.getHours(); m = snap(t.getMinutes()); for (let n = 0; closed(d) && n < 14; n++) { d = days.add(d, 1); h = 9; m = 0; } day = d; cal.show(day); put(); told(true); }, on);
  $('set').addEventListener('click', () => { stand(root, el, 'good'); help.textContent = `Set for ${words()}.`; say(root, help.textContent); tell(root, value()); }, on);
  el.addEventListener('change', take, on); el.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); take(); } }, on); el.addEventListener('focus', () => el.select(), on); el.addEventListener('blur', () => { if (root.dataset.state !== 'wrong') show(); }, on);
  function start() {
    const v = /^(\d{4}-\d{2}-\d{2})[ T](\d{1,2}):(\d{2})$/.exec(String(o.value).trim()); day = v ? days.read(v[1]) ?? now : days.read(String(o.value).trim().slice(0, 10)) ?? now; h = v ? +v[2] % 24 : 14; m = snap(v ? +v[3] % 60 : 30);
    for (let n = 0; closed(day) && n < 14; n++) day = days.add(day, 1); build(); cal.show(day); put(); stand(root, el, 'ready'); help.textContent = hint; o.value = value(); show();
  } start(); const eye = new ResizeObserver(() => drums.forEach((d) => d.draw())); eye.observe(root);
  return { update(next) { o = { ...o, ...next }; clearTimeout(timer); start(); }, destroy() { clearTimeout(timer); eye.disconnect(); drums.forEach((d) => d.stop()); off.abort(); boxes.forEach((b) => b.replaceChildren()); $('cal').replaceChildren(); el.value = ''; help.textContent = ''; root.querySelector(':scope > [data-say]')?.remove(); } };
}
