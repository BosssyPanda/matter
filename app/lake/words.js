// The words on the lake, and everything a hand can press.
import { CALM, TALL, SC } from './view.js';
import { box, tabs, each, at, FEET } from './lake.js';

export const $ = (s, o = document) => o.querySelector(s), $$ = (s, o = document) => [...o.querySelectorAll(s)];
export const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export const title = (t) => `<h1><span><span>${esc(t)}</span></span></h1>`;

const home = $('#words');
let now = null, typed = false;
addEventListener('keydown', () => { typed = true; }, true);
addEventListener('pointerdown', () => { typed = false; }, true);
/** A name that is too long for its place gets smaller letters. */
const trim = (e) => {
  const h = $('.tt h1', e);
  if (!h) return;
  const room = TALL ? innerWidth / SC - 40 : e.classList.contains('far') ? 310 : 760 - ($('.kk', e)?.offsetWidth ?? 0);
  if (h.scrollWidth > room) h.style.fontSize = `${Math.floor((parseFloat(getComputedStyle(h).fontSize) * room) / h.scrollWidth)}px`;
};
/** New words come up when the page has nearly come up; the old ones go down at once. Who walks by keyboard is taken along to the new title. */
export const words = (html, delay = 520, kind = '') => {
  const lost = typed && document.activeElement !== document.body && !!document.activeElement?.closest?.('.w, #hits');
  if (now) {
    const old = now;
    old.classList.remove('on');
    old.classList.add('off');
    old.inert = true;
    setTimeout(() => old.remove(), CALM ? 0 : 260);
  }
  const e = (now = document.createElement('div'));
  e.className = `w ${kind}`.trim();
  e.innerHTML = html;
  home.append(e);
  trim(e);
  const h = $('h1', e);
  if (lost && h) {
    h.tabIndex = -1;
    h.focus({ preventScroll: true });
  }
  at(delay, () => now === e && e.classList.add('on'));
  return e;
};
/** Says something to people who listen to the page. */
export const said = (t) => { $('#said').textContent = t; };
/** The title changes without a new screen: the old word goes down, the new one comes up. */
export const retitle = (t) => {
  const h = $('h1 > span', now);
  if (!h || h.dataset.t === t) return;
  h.dataset.t = t;
  const olds = [...h.children], e = document.createElement('span');
  e.textContent = t;
  e.className = 'next';
  h.append(e);
  e.offsetWidth;
  e.classList.add('up');
  for (const o of olds) o.classList.add('down');
  setTimeout(() => {
    for (const o of olds) o.remove();
    if (h.lastElementChild === e) e.className = 'here';
  }, CALM ? 0 : 170);
};
/** The way back from a full window: after a moment only its tip hangs there; it comes down when the hand goes up to it. */
export const hang = (S, frame) => {
  const h = $('.hang', S.e);
  if (!h || matchMedia('(hover: none)').matches) return;
  const up = (y) => S.alive() && h.classList.toggle('up', y > 130);
  frame.contentWindow.addEventListener('pointermove', (e) => up(e.clientY), { passive: true });
  setTimeout(up, 2600, 999);
};
/** Copies `text` and says so on the button for a moment. */
export const copy = async (button, text) => {
  let ok = true;
  try {
    await navigator.clipboard.writeText(text);
  } catch { // no permission: the old way
    const a = Object.assign(document.createElement('textarea'), { value: text });
    document.body.append(a);
    a.select();
    ok = document.execCommand('copy');
    a.remove();
  }
  button.textContent = ok ? 'Copied' : 'Press Cmd C';
  said(ok ? 'Copied.' : 'Copying is blocked here. Press Command and C.');
  clearTimeout(button.back);
  button.back = setTimeout(() => { button.textContent = 'Copy'; }, 1800);
};

// ---- pages you can press ----
const hits = new Set(), hitHome = $('#hits');
/** Lays an invisible button on a page of the lake. near and far: the hand or the keyboard comes to it and leaves it. */
export const press = (p, label, go, { near, far } = {}) => {
  const b = document.createElement('button'), h = { b, p, s: '' };
  const come = () => {
    if (!b.isConnected) return;
    p.hot = true;
    near?.();
  }, leave = () => {
    if (!b.isConnected) return;
    p.hot = false;
    far?.();
  };
  b.type = 'button';
  b.className = 'hit';
  b.setAttribute('aria-label', label);
  b.onclick = go;
  b.onpointerenter = come;
  b.onpointerleave = leave;
  b.onfocus = () => b.matches(':focus-visible') && come();
  b.onblur = leave;
  hits.add(h);
  hitHome.append(b);
  return b;
};
export const free = (b) => {
  for (const h of hits) if (h.b === b) {
    h.p.hot = false;
    hits.delete(h);
    b.remove();
  }
};
export const unpress = () => {
  for (const h of hits) h.p.hot = false;
  const old = [...hits];
  hits.clear();
  for (const h of old) h.b.remove();
};
each(() => {
  for (const h of hits) {
    const b = box(h.p), s = h.p.up > 0.5 ? `translate(${b.l.toFixed(1)}px,${b.t.toFixed(1)}px)` : 'translate(-9999px,0)';
    if (s === h.s) continue;
    h.s = h.b.style.transform = s;
    h.b.style.width = `${(b.r - b.l).toFixed(1)}px`;
    h.b.style.height = `${(b.b - b.t).toFixed(1)}px`;
  }
});

// ---- bookmarks you can press ----
const marks = $('#marks'), keys = new Map();
/** One button for every bookmark on the water. `label` says what they are, `pull(id)` what happens. By keyboard they are one stop: the arrow keys walk along them. */
export const marksFor = (list, label, pull) => {
  marks.setAttribute('aria-label', label);
  const ids = new Set(list.map((t) => t.id));
  for (const [id, b] of keys) if (!ids.has(id)) {
    b.remove();
    keys.delete(id);
  }
  list.forEach((n, i) => {
    let b = keys.get(n.id);
    if (!b) {
      b = document.createElement('button');
      b.type = 'button';
      b.className = 'mk';
      const near = (v) => () => { const t = tabs.get(n.id); if (t) t.near = v; };
      b.onpointerenter = near(true);
      b.onpointerleave = near(false);
      keys.set(n.id, b);
    }
    if (marks.children[i] !== b) marks.insertBefore(b, marks.children[i] ?? null);
    b.setAttribute('aria-label', n.say ?? n.name);
    b.setAttribute('aria-pressed', n.tall ? 'true' : 'false');
    b.onclick = () => pull(n.id);
    const more = n.tall ? 16 : 0;
    b.style.cssText = `left:${n.x - n.w / 2 - 4}px;top:${(n.y ?? FEET) - 62 - more}px;width:${n.w + 8}px;height:${70 + more}px`;
  });
  const l = [...marks.children];
  stop(l.find((b) => b === document.activeElement) ?? l[Math.max(0, list.findIndex((t) => t.tall))]);
};
const stop = (b) => { for (const x of marks.children) x.tabIndex = x === b ? 0 : -1; };
marks.addEventListener('keydown', (e) => {
  const l = [...marks.children], i = l.indexOf(e.target), j = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: l.length - 1 }[e.key];
  if (i < 0 || j === undefined) return;
  e.preventDefault();
  e.stopPropagation();
  const to = l[(j + l.length) % l.length];
  stop(to);
  to.focus({ preventScroll: true });
});
each(() => {
  for (const t of tabs.values()) t.lift += ((t.near && !t.tall ? 0.16 : 0) - t.lift) * 0.22;
});
