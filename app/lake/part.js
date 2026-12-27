// One part, close: the page comes towards you, its settings stand beside it, and its code rises as a sheet of its own.
import data from '../../generated/lines.json';
import { TALL, W0, H0 } from './view.js';
import { CX, LOW, spot, wide } from './lake.js';
import { KINDS, want, large } from './site.js';
import { $, $$, esc, title } from './words.js';
import { go, settle } from './address.js';
import { screen, was, pg, run, kindTabs, PAGE, name } from './scenes.js';
import { full, partFiles, sheet, SHEET } from './sheet.js';
import { defaultsOf, srcOf, fromHash, toHash } from './values.js';
import { roomOf } from '../../lib/text-room.mjs';

/** The sentence about each part, and the photographs that a part can hold: { slug, file, small, title } */
const LINES = data.lines, PICTURES = data.pictures;
const back = (to) => (TALL ? `<a class="hang f" href="${to}">Back</a>` : '');
/** Only the bookmark of its own kind stays: it leads back. */
const own = (p) => (TALL ? [] : kindTabs(p.kind).filter((t) => t.tall));

// ---- the settings somebody has made, for as long as the site is open ----
const kept = new Map();
/** The part with its code, and the settings that are on it. What stands in the address counts more than what was there before. */
const read = async (p) => {
  const f = await full(p.slug), asked = fromHash(f.controls, location.hash, PICTURES);
  if (!kept.has(p.slug) || Object.keys(asked).length) kept.set(p.slug, { ...defaultsOf(f.controls), ...asked });
  return [f, kept.get(p.slug)];
};
/** Tells the running part its settings and writes them into the address. */
let writing = 0;
const tell = (f, v) => {
  run.dirty += 1;
  run.say({ type: 'matter:values', values: v });
  clearTimeout(writing);
  writing = setTimeout(() => {
    const [, slug, view] = location.pathname.split('/').filter(Boolean), hash = toHash(f.controls, v, PICTURES), link = $('[data-code]');
    if (slug !== f.slug || !view) return;
    settle(`/parts/${slug}/${view}${hash}`);
    if (link) link.href = `/parts/${slug}/code${hash}`;
  }, 220);
};

/** The page comes close. */
export const open = (p) => {
  const near = was.part === p && ['part', 'code'].includes(was.name);
  want(large(p.slug), true);
  const S = screen({ name: 'open', part: p, front: `p:${p.slug}`, bare: TALL }, {
    list: [[pg(p), TALL ? spot(CX, 150 + PAGE[1], PAGE[0]) : { x: CX + (540 - 720) * 0.88, z: 240, w: 880, h: 550 }, { delay: near || !was.name ? 0 : 330, ms: near ? 1000 : 800, power: 1.3 }]],
    tabs: own(p), pull: () => go(`/parts/${p.slug}`), late: near ? 520 : 760, rest: near ? 1050 : 1200, keep: near,
    html: `${back(`/parts/${p.slug}`)}<div class="col${p.name.length > 24 ? ' long' : ''}">${title(p.name)}<p class="line f" style="--d:60ms">${esc(LINES[p.slug])}</p><div class="keys f" style="--d:120ms">${KINDS[p.kind].app ? '' : `<a class="key" href="/mix#wear=${p.slug}">Wear it</a>`}<a class="${KINDS[p.kind].app ? 'key' : 'plain'}" data-code href="/parts/${p.slug}/code${location.hash}">Take the code</a></div><form class="set f" style="--d:180ms"></form></div>`,
    then: async () => {
      const seated = await run.seat(pg(p), p.site, { slug: p.slug }), [f, v] = await read(p);
      if (seated && S.alive() && toHash(f.controls, v, PICTURES)) tell(f, v);
    },
  });
  read(p).then(([f, v]) => S.alive() && settings($('.set', S.e), f, KINDS[p.kind].n > 8 ? 4 : 6, v)).catch(() => { $('.set', S.e).textContent = 'The settings could not be loaded. Reload the page.'; });
  name(p.name, `${p.name}, close. ${LINES[p.slug]}`);
};

// ---- settings: they stand in groups, one group at a time ----
const GROUPS = [['Colour', ['color']], ['Shape', ['range', 'select', 'toggle']], ['Words', ['text']], ['Picture', ['image']]];
/** Never more than `most` rows at once: the bookmark under this column needs its room. */
const grouped = (controls, most) => {
  const more = [], l = GROUPS.map(([n, types]) => {
    const c = controls.filter((q) => types.includes(q.type));
    more.push(...c.splice(most));
    return { name: n, c };
  });
  return [...l, { name: 'More', c: more }].filter((g) => g.c.length);
};
/** Short names; two settings that would then be called the same keep what tells them apart. */
const shortNames = (controls) => {
  const l = controls.map((c) => c.label.replace(/\s*[(:,].*$/, ''));
  return new Map(controls.map((c, i) => [c.key, l.indexOf(l[i]) === l.lastIndexOf(l[i]) ? l[i] : c.label.replace(/\s*\(([^)]*)\)/, ', $1')]));
};
/** What a label says about the way a list is written; it shows while somebody writes. */
const howTo = (l) => l.replace(/^[^(:,]*[(:,]?\s*/, '').replace(/^([^(]*)\)$/, '$1');
/** A long text rests on two lines and opens over the rows below while somebody writes in it. */
const grow = (t) => {
  t.style.height = '0';
  t.style.height = `${Math.min(222, t.scrollHeight + 2)}px`;
  t.parentNode.style.setProperty('--h', t.style.height);
};
const rowOf = (c, x, n) => {
  const label = esc(n), k = `data-k="${c.key}"`, unit = c.unit ? ` ${esc(c.unit)}` : '';
  if (c.type === 'range') return `<label class="rng"><span>${label}</span><output>${x}${unit}</output><input type="range" ${k} min="${c.min}" max="${c.max}" step="${c.step || 1}" value="${x}" style="--t:${(x - c.min) / (c.max - c.min)}"></label>`;
  if (c.type === 'text') {
    const long = String(c.default).length > 38, how = howTo(c.label), has = `${k} maxlength="${roomOf(c)}" autocomplete="off" spellcheck="false"${how ? ` aria-describedby="h-${c.key}"` : ''}`, more = how ? `<small id="h-${c.key}">${esc(how)}</small>` : '';
    return `<label class="txt${long ? ' long' : ''}">${label}${long ? `<textarea ${has}>${esc(x)}</textarea>` : `<input type="text" ${has} value="${esc(x)}">`}${more}</label>`;
  }
  if (c.type === 'toggle') return `<div class="tog"><span id="t-${c.key}">${label}</span><button type="button" role="switch" aria-labelledby="t-${c.key}" aria-checked="${!!x}" ${k}><b>Off</b><b>On</b></button></div>`;
  if (c.type !== 'select') return '';
  if (c.options.length > 5 || c.options.join('').length + c.options.length * 3 > 40) return `<label class="sel">${label}<select ${k}>${c.options.map((o) => `<option${String(o) === String(x) ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select></label>`;
  return `<div class="sel" role="group" aria-label="${label}">${label}<div>${c.options.map((o) => `<button type="button" ${k} data-v="${esc(o)}" aria-pressed="${String(o) === String(x)}">${esc(o)}</button>`).join('')}</div></div>`;
};
const chip = (c, x, n) => `<label><input type="color" data-k="${c.key}" value="${x}"><i style="--c:${x}"></i>${esc(n)}</label>`;
/** Pictures: the places at the top (when there is more than one), under them everything that can go there. */
const shelf = (places, v, now, names) => {
  const pressed = (on) => `aria-pressed="${on}"`, seen = (f) => PICTURES.find((q) => q.file === f)?.small ?? f;
  const top = places.length < 2 ? '' : `<div class="slots" role="group" aria-label="Which picture">${places.map((c) => `<button type="button" data-slot="${c.key}" ${pressed(c === now)}><img src="${seen(srcOf(v[c.key]))}" alt=""><span>${esc(names.get(c.key).replace(/ picture$/i, ''))}</span></button>`).join('')}</div>`;
  return `${top}<div class="pics" role="group" aria-label="${esc(names.get(now.key))}">${PICTURES.map((q) => `<button type="button" data-k="${now.key}" data-v="${q.file}" aria-label="${esc(q.title)}" ${pressed(srcOf(v[now.key]) === q.file)}><img src="${q.small}" alt=""></button>`).join('')}</div>`;
};
let heard = null;
run.hear((d) => heard?.(d));
/** Fills the form with the settings of the part `f`. v: their values, changed in place. */
const settings = (form, f, most, v) => {
  const controls = f.controls, groups = grouped(controls, most), names = shortNames(controls), by = new Map(controls.map((c) => [c.key, c]));
  if (!groups.length) return;
  let open = groups.find((g) => g.c.includes(controls[0])) ?? groups[0], slot = null;
  form.innerHTML = `<div class="tools"${groups.length > 1 ? ' role="group" aria-label="Settings"' : ''}>${groups.length > 1 ? groups.map((g) => `<button type="button" class="plain" data-g="${g.name}">${g.name}</button>`).join('') : ''}<button type="button" class="plain reset" data-reset hidden>As it came</button></div><div class="rows"></div>`;
  const rows = $('.rows', form), reset = $('[data-reset]', form);
  const changed = () => { reset.hidden = !toHash(controls, v, PICTURES); };
  const set = (key, x) => {
    v[key] = x;
    changed();
    tell(f, v);
  };
  const show = (g) => {
    const pics = g.c.filter((c) => c.type === 'image'), colours = g.c.filter((c) => c.type === 'color'), rest = g.c.filter((c) => !['color', 'image'].includes(c.type));
    open = g;
    if (!pics.includes(slot)) slot = pics[0];
    for (const b of $$('[data-g]', form)) b.setAttribute('aria-pressed', b.dataset.g === g.name);
    rows.innerHTML = `${colours.length ? `<div class="chips">${colours.map((c) => chip(c, v[c.key], names.get(c.key))).join('')}</div>` : ''}${rest.map((c) => rowOf(c, v[c.key], names.get(c.key))).join('')}${pics.length ? shelf(pics, v, slot, names) : ''}`;
    [...rows.children].forEach((e, n) => e.style.setProperty('--n', n));
  };
  show(open);
  changed();
  form.onsubmit = (e) => e.preventDefault();
  form.addEventListener('focusin', ({ target: t }) => { if (t.matches('textarea')) grow(t); });
  form.addEventListener('focusout', ({ target: t }) => { if (t.matches('textarea')) { t.style.height = ''; t.scrollTop = 0; } });
  form.onkeydown = (e) => { if (e.key === 'Enter' && e.target.matches('textarea')) e.preventDefault(); };
  form.oninput = ({ target: t }) => {
    const c = by.get(t.dataset.k);
    if (!c) return;
    if (c.type === 'range') {
      t.style.setProperty('--t', (t.value - c.min) / (c.max - c.min));
      t.previousElementSibling.textContent = `${t.value}${c.unit ? ` ${c.unit}` : ''}`;
    } else if (c.type === 'color') t.nextElementSibling.style.setProperty('--c', t.value);
    if (t.matches('textarea')) grow(t);
    set(c.key, c.type === 'range' ? Number(t.value) : t.value);
  };
  form.onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const { g, k, slot: place } = b.dataset;
    if (b === reset) {
      Object.assign(v, defaultsOf(controls));
      changed();
      tell(f, v);
      show(open);
      $('[data-g], input, button', form)?.focus({ preventScroll: true });
    } else if (g) {
      if (g !== open.name) show(groups.find((x) => x.name === g));
    } else if (place) {
      slot = by.get(place);
      show(open);
      $(`[data-slot="${place}"]`, form).focus({ preventScroll: true });
    } else if (b.getAttribute('role') === 'switch') {
      const on = b.getAttribute('aria-checked') !== 'true';
      b.setAttribute('aria-checked', on);
      set(k, on);
    } else {
      for (const o of $$(`button[data-k="${k}"]`, form)) o.setAttribute('aria-pressed', o === b);
      const seen = $(`[data-slot="${k}"] img`, form);
      if (seen) seen.src = $('img', b).src;
      set(k, b.dataset.v);
    }
  };
  // Somebody turns a setting on the part itself: the setting here follows.
  heard = (d) => {
    if (!form.isConnected || run.src !== `/parts/${f.slug}-site.html`) return;
    if (d.type === 'matter:ready' && !reset.hidden) run.say({ type: 'matter:values', values: v });
    if (d.type !== 'matter:value' || !d.values) return;
    let news = false;
    for (const c of controls) if (['number', 'string'].includes(typeof d.values[c.key]) && d.values[c.key] !== v[c.key]) {
      v[c.key] = d.values[c.key];
      news = true;
    }
    if (!news) return;
    changed();
    if (!form.contains(document.activeElement)) show(open);
  };
};

// ---- the code ----
const web = (u) => {
  try {
    const x = new URL(String(u));
    return /^https?:$/.test(x.protocol) ? x.href : '';
  } catch {
    return '';
  }
};
const origin = (s = {}) => {
  const seen = s.kind === 'observed', u = seen && web(s.url), who = esc(s.site || u);
  return `<p><b>${seen ? 'Seen in the wild.' : 'Original.'}</b> ${seen ? "Seen on a real website. This is MATTER's own version of it." : 'Made for MATTER, not copied from a website.'}</p>${seen && who ? `<p>${u ? `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${who}</a>` : who}${s.studio ? `, ${esc(s.studio)}` : ''}</p>` : ''}${s.observation ? `<p>${esc(s.observation)}</p>` : ''}`;
};
/** Where the page stands while its code is read, and where the sheet stands. */
export const behind = () => ({ x: wide(290, -1520), z: -1520, w: 880, h: 550 });
export const inFront = () => (TALL ? spot(CX, H0 - 60, SHEET.w, LOW, SHEET.h / SHEET.w) : { x: CX + (1000 - 720) * 0.88, z: 240, w: SHEET.w * 0.88, h: SHEET.h * 0.88 });
/** The part steps back, its code rises beside it. */
export const code = (p) => {
  const near = was.part === p && ['part', 'open'].includes(was.name);
  want(large(p.slug), true);
  const paper = sheet([
    { id: 'plain', name: 'Plain', make: async () => partFiles(p.slug, (await read(p))[1], 'plain') },
    { id: 'react', name: 'React', make: async () => partFiles(p.slug, (await read(p))[1], 'react') },
    { id: 'about', name: 'About', make: async () => { const f = await full(p.slug); return { html: `<h2>What it promises</h2><ul>${(f.meantToBe || []).map((t) => `<li>${esc(t)}</li>`).join('')}</ul><h2>Where it comes from</h2>${origin(f.source)}` }; } },
  ]);
  const S = screen({ name: 'code', part: p, front: `p:${p.slug}`, sheet: paper, bare: TALL }, {
    list: [...(TALL ? [] : [[pg(p), behind(), { delay: near ? 0 : 200, ms: near ? 1000 : 700 }]]), [paper.p, inFront(), { delay: near ? 260 : 420, ms: 820, power: 1.3, fresh: true }]],
    tabs: own(p), pull: () => go(`/parts/${p.slug}`), late: 480, rest: 1150, keep: near,
    html: `${back(`/parts/${p.slug}/open${location.hash}`)}<div class="left">${title(p.name)}<p class="how f" style="--d:80ms"></p></div>`,
    then: () => TALL || run.seat(pg(p), p.site, { slug: p.slug }),
  });
  paper.how = (r) => {
    $('.how', S.e).innerHTML = r.html ? '' : r.name ? `Two files for your components folder. Then write <code>&lt;${esc(r.name)} /&gt;</code> where it should stand.${r.needs.length ? ` First: <code>npm install ${esc(r.needs.join(' '))}</code>` : ''}` : 'One file. Paste it into a new one, double-click it, and it runs.';
  };
  name(`The code of ${p.name}`);
};
/** Fetches settings and code ahead of time. */
export const ahead = (p) => full(p.slug).catch(() => {});
