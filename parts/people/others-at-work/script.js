import { calm, parts, say, tell, unit } from 'keys';

const TONES = ['#6fb488', '#e0694e', '#5ea7ab', '#d29a72', '#b9c27a', '#e3e0d8'], ZOOM = 1.45;
const hash = (n) => [...n].reduce((h, s) => (h * 15 + s.codePointAt(0)) % 9973, 28);
const ARROW = '<svg viewBox="0 0 20 26" width="100%" height="100%" aria-hidden="true"><path d="M2.5 2v19.5l5.2-4.6 3.6 7.6 3.3-1.6-3.6-7.4 7-.4z" fill="currentColor" stroke="#0b0b0c" stroke-width="1.8" stroke-linejoin="round"/></svg>';
const readBlocks = (t) => String(t ?? '').split(';').map((s) => s.trim()).filter(Boolean).slice(0, 12).map((s) => { const [a, ...b] = s.split('/'); return { title: a.trim(), line: b.join('/').trim() }; });
const readPeople = (t) => { const out = []; for (const w of String(t ?? '').split(',')) { const n = w.trim().slice(0, 24); if (n && !out.includes(n)) out.push(n); } return out.slice(0, 6); };
const letters = (n) => n.split(/\s+/).slice(0, 2).map((w) => w.charAt(0).toUpperCase()).join('') || '?';
/** mt-change says the name of the one the page follows ('' for nobody). `pace` (1 to 5, default 3) says how fast they move. `send` is not needed: the pointers here are a stand-in that walk by themselves from a fixed route per name; in an app feed `moves` (name, block number) to part.move(name, index) when a real message arrives, and the part does the gliding, the ring and the following. Escape, the key Stop or a touch on the page ends the following. */
export function mount(root, options = {}) {
  let o = { title: '', people: '', blocks: '', follow: 'Nobody', pace: 3, flags: true, ...options }, people = [], blocks = [], at = new Map(), timers = new Map(), tm = 0, follow = '', still = 0; const c = 'mt-others-at-work__', $ = (s) => root.querySelector(`.${c}${s}`), page = $('page'), cam = $('cam'), sheet = $('sheet'), list = $('blocks'), lay = $('pointers'), off = new AbortController(), on = { signal: off.signal };
  const tone = (n, taken) => { let i = hash(n) % TONES.length; while (taken.has(TONES[i])) i = (i + 1) % TONES.length; return TONES[i]; };
  const spot = (name, b) => { const el = list.children[b]; if (!el) return [0, 0]; const k = Math.max(0, people.findIndex((p) => p.name === name)); return [el.offsetLeft + el.offsetWidth * (.1 + .27 * (k % 3)), el.offsetTop + el.offsetHeight * (.42 + .3 * Math.floor(k / 3))]; };
  const route = (p, k) => { const n = blocks.length, h = hash(p.name); let v = (h * (k + 3) + k * k * 7 + p.i * 5) % n; if (k > 0 && v === route(p, k - 1)) v = (v + 1 + (h % 2)) % n; return v; };
  const dwell = (p, k) => (1500 + ((hash(p.name) >> (k % 4)) % 5) * 380) * (3 / Math.max(1, Math.min(5, +o.pace || 3))) * (calm() ? 1.6 : 1);
  function quiet(f) { cancelAnimationFrame(still); sheet.dataset.still = ''; void sheet.offsetWidth; f(); still = requestAnimationFrame(() => { still = requestAnimationFrame(() => { delete sheet.dataset.still; still = 0; }); }); }
  function place(p) {
    const [x, y] = spot(p.name, p.on); p.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`; p.x = x; p.y = y;
  }
  function rings() {
    const on2 = new Map(); for (const p of people) (on2.get(p.on) ?? on2.set(p.on, []).get(p.on)).push(p);
    [...list.children].forEach((el, i) => { const who = on2.get(i) ?? []; el.style.setProperty('--r1', who[0]?.tone ?? 'transparent'); el.style.setProperty('--r2', who[1]?.tone ?? 'transparent'); el.dataset.on = who.length ? 'yes' : ''; });
    for (const p of people) { const t = blocks[p.on]?.title ?? ''; p.key.querySelector(`.${c}where`).textContent = t.length > 22 ? `${t.slice(0, 21).trimEnd()}…` : t; }
  }
  function camera(glide) {
    const W = page.clientWidth, H = page.clientHeight, p = people.find((q) => q.name === follow);
    const go = () => { if (!p) { cam.style.transform = 'translate(0px, 0px) scale(1)'; return; } const sw = sheet.offsetWidth * ZOOM, sh = sheet.offsetHeight * ZOOM; const x = Math.min(0, Math.max(W - sw, W / 2 - p.x * ZOOM)), y = Math.min(0, Math.max(H - sh, H / 2 - p.y * ZOOM)); cam.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${ZOOM})`; };
    glide ? go() : quiet(go); root.dataset.following = p ? 'yes' : '';
  }
  function step(p, k) {
    p.k = k; p.on = route(p, k); const [x, y] = spot(p.name, p.on); p.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`; p.x = x; p.y = y; rings(); if (follow === p.name) camera(true);
    timers.set(p.name, setTimeout(() => step(p, k + 1), dwell(p, k)));
  }
  function walk() { for (const t of timers.values()) clearTimeout(t); timers.clear(); people.forEach((p, i) => { p.on = route(p, 0); place(p); timers.set(p.name, setTimeout(() => step(p, 1), 1100 + i * 520)); }); rings(); }
  function say2(name) { const p = people.find((q) => q.name === name); say(root, p ? `Following ${name}, on ${blocks[p.on]?.title}` : 'Stopped following'); }
  function setFollow(name, quietly) {
    const next = people.some((p) => p.name === name) ? name : ''; if (next === follow) return; follow = next;
    for (const p of people) { p.key.setAttribute('aria-pressed', String(p.name === follow)); }
    const bar = $('bar'); bar.hidden = !follow; $('following').textContent = follow ? `Following ${follow}` : ''; camera(true);
    if (!quietly) { say2(follow); tell(root, follow, { follow: follow || 'Nobody' }); }
  }
  function build() {
    const taken = new Set(); blocks = readBlocks(o.blocks); if (!blocks.length) blocks = [{ title: '', line: '' }];
    people = readPeople(o.people).map((name, i) => { const t = tone(name, taken); taken.add(t); const p = { name, i, tone: t, on: 0, x: 0, y: 0, k: 0 };
      p.key = parts('button', { class: `${c}who`, type: 'button', 'aria-pressed': 'false', style: `--tone: ${t}` }, parts('span', { class: `${c}face`, 'aria-hidden': 'true' }, letters(name)), parts('span', { class: `${c}text` }, parts('b', { class: `${c}name` }, name), parts('span', { class: `${c}where` }, '')));
      p.key.addEventListener('click', () => setFollow(p.name === follow ? '' : p.name), on);
      p.el = parts('span', { class: `${c}pointer`, style: `--tone: ${t}` }, parts('span', { class: `${c}arrow`, svg: ARROW }), parts('b', { class: `${c}flag` }, name)); return p; });
    $('who-list').replaceChildren(...people.map((p) => parts('li', {}, p.key))); lay.replaceChildren(...people.map((p) => p.el));
    list.replaceChildren(...blocks.map((b, i) => parts('li', { class: `${c}block` }, parts('b', { class: `${c}btitle` }, b.title), parts('span', { class: `${c}bline` }, b.line))));
    $('count').textContent = people.length ? `${people.length} ${people.length === 1 ? 'person is' : 'people are'} on this page` : 'Nobody else is here'; root.dataset.alone = people.length ? '' : 'yes'; root.dataset.flags = o.flags ? 'on' : 'off';
  }
  function fresh() { const f = follow; follow = '~'; build(); quiet(() => { walk(); }); follow = ''; setFollow(o.follow === 'Nobody' ? '' : o.follow, true); if (!f) camera(false); }
  $('stop').addEventListener('click', () => { setFollow(''); people.find(() => false); const k = $('who-list').querySelector('button'); k?.focus(); }, on);
  root.addEventListener('keydown', (e) => { if (e.key === 'Escape' && follow) { const was = people.find((p) => p.name === follow); setFollow(''); was?.key.focus(); } }, on);
  page.addEventListener('scroll', () => { page.scrollTop = 0; page.scrollLeft = 0; }, on);
  page.addEventListener('pointerdown', (e) => { if (follow && !e.target.closest(`.${c}bar`)) setFollow(''); }, on);
  const eye = new ResizeObserver(() => { if (!people.length) return; quiet(() => { people.forEach(place); camera(true); }); }); eye.observe(page);
  fresh();
  return {
    move(name, block) { const p = people.find((q) => q.name === name); if (!p || !blocks[block]) return; clearTimeout(timers.get(name)); p.on = block; place(p); rings(); if (follow === name) camera(true); },
    update(next) {
      const was = o; o = { ...o, ...next };
      if ('people' in next || 'blocks' in next || 'pace' in next) { fresh(); return; }
      if ('flags' in next) root.dataset.flags = o.flags ? 'on' : 'off';
      if ('follow' in next && next.follow !== was.follow) { setFollow(o.follow === 'Nobody' ? '' : o.follow, true); if (!('flags' in next)) return; }
      fresh();
    },
    destroy() { off.abort(); eye.disconnect(); for (const t of timers.values()) clearTimeout(t); timers.clear(); cancelAnimationFrame(still); clearTimeout(tm); },
  };
}
