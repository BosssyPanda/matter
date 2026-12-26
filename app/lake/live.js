// Running pages. One runs at a time (two at most); it lies on its page in the water and follows it.
import { stick, unstick, at, state } from './lake.js';

const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });
const home = document.querySelector('#live');
/** A running page is a computer window of 1440 x 900, made small. */
const SIZE = [1440, 900];

export class Run {
  constructor(title) {
    const f = (this.el = document.createElement('iframe'));
    f.title = title;
    f.width = SIZE[0];
    f.height = SIZE[1];
    home.append(f);
    Object.assign(this, { src: '', job: 0, on: false, ok: true, hold: null, p: null, round: 0, dirty: 0, asleep: false, from: 0 });
  }
  /** Nobody can see this page now: the browser skips it, and its parts notice that and stop drawing. Everything else about it stays. */
  rest(on) {
    const w = this.el.contentWindow, b = this.el.contentDocument?.body;
    if (!b || on === this.asleep) return;
    if (on) this.from = w.scrollY;
    b.style.contentVisibility = on ? 'hidden' : '';
    this.asleep = on;
    if (!on && this.from) w.scrollTo({ top: this.from, behavior: 'instant' });
  }
  /** Opens an address in the frame without a new step in the history: Back stays the way back through the site. */
  open(src) {
    // Two websites differ only behind the #, which alone would load nothing: the number after the ? makes it a new address.
    this.asleep = false;
    const to = src.replace('/wear.html#', `/wear.html?${(this.round = (this.round + 1) % 4)}#`);
    this.el.contentWindow.location.replace(new URL(to, location.href).href);
  }
  /** Loads `src` (or keeps what runs) and lays it on the page `p`. It shows itself when it is ready, unless something else was asked meanwhile. */
  async seat(p, src, { slug = '', first = 260, show = true, full = false } = {}) {
    const job = ++this.job;
    if (this.src !== src) await this.load(src, slug, first);
    else await this.loading;
    if (job !== this.job || this.src !== src) return false;
    this.lay(p, full);
    if (show) this.show();
    return true;
  }
  /** Loads a page out of sight, so that it already runs when it is needed. */
  load(src, slug = '', first = 260) {
    this.src = src;
    this.ok = false;
    this.on = false;
    this.el.style.visibility = 'hidden';
    return (this.loading = (async () => {
      await new Promise((r) => {
        const t = setTimeout(r, 3500);
        this.el.onload = () => {
          clearTimeout(t);
          r();
        };
        this.open(src);
      });
      if (this.src !== src) return;
      this.ok = true;
      tame(this.el);
      bring(this.el, slug);
      foot(this.el);
      await wait(first);
    })());
  }
  /** Lays the frame on the page `p`; full: as large as the window. */
  lay(p, full = false) {
    if (this.hold?.p === p && this.full === full) return;
    this.full = full;
    unstick(this.hold);
    const [w, h] = full ? [innerWidth, innerHeight] : SIZE;
    if (this.el.offsetWidth !== w || this.el.offsetHeight !== h) {
      this.el.style.width = `${w}px`;
      this.el.style.height = `${h}px`;
    }
    this.hold = stick(this.el, p, w, full ? (p.want?.h / p.want?.w) * w || h : h);
    this.p = p;
  }
  show(ms = 300) {
    if (this.on) return;
    this.on = true;
    this.rest(false);
    const s = this.el.style;
    s.transition = 'none';
    s.opacity = 0;
    s.visibility = 'visible';
    this.el.offsetWidth;
    s.transition = `opacity ${ms}ms`;
    s.opacity = 1;
  }
  /** Goes back to the picture, at once or after the page has gone under. */
  hide(ms = 0) {
    const mine = ++this.job, end = () => {
      if (mine !== this.job) return;
      if (this.p) this.p.mir = null;
      this.on = false;
      this.el.style.visibility = 'hidden';
      unstick(this.hold);
      this.hold = null;
      this.p = null;
      this.rest(true);
    };
    if (ms) at(ms, end); else end();
  }
  /** The water mirrors what runs here while it runs: a fresh picture every `every` ms as long as nothing else moves. */
  mirror(M, every = 66) {
    let last = 0, painted = '';
    const step = (t) => {
      requestAnimationFrame(step);
      if (!this.on || !this.p || state.moving || state.covered || !this.ok) return;
      const w = this.el.contentWindow, now = `${this.src} ${this.dirty}`;
      if (painted !== now) {
        painted = now;
        setTimeout(() => this.on && w.requestAnimationFrame(() => {
          if (!this.on || !this.p) return;
          M.paint(this.el);
          this.p.mir = M.live.length ? M.tex : null;
        }), 260);
      } else if (M.live.length && this.p.mir && t - last > every) {
        last = t;
        w.requestAnimationFrame(() => this.on && this.p && M.show(true));
      }
    };
    requestAnimationFrame(step);
  }
  say(m) {
    if (m.type === 'wear:set') this.rest(false);
    this.el.contentWindow?.postMessage(m, location.origin);
  }
  /** Calls `f(data)` for every message that comes out of this frame. */
  hear(f) {
    addEventListener('message', (e) => e.origin === location.origin && e.source === this.el.contentWindow && e.data && f(e.data));
  }
}

/** What every running page needs once it is loaded: a way out by keyboard, and links that stay inside. */
export const tame = (f) => {
  escape(f);
  quiet(f);
};
/** Escape leaves a running page too. A part that uses the key itself gets it first; pressed twice it always leads out. */
const escape = (f) => {
  let last = -9999;
  f.contentWindow?.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    const twice = e.timeStamp - last < 1500;
    last = e.timeStamp;
    if (e.defaultPrevented && !twice) return;
    f.blur();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  });
};
/** The links of a sample website lead to places on it, or nowhere. They never add a step to the history, so Back stays the way back through the site. */
const quiet = (f) => f.contentWindow?.addEventListener('click', (e) => {
  const a = e.target.closest?.('a[href^="#"]');
  if (!a || e.defaultPrevented) return;
  e.preventDefault();
  const id = a.getAttribute('href').slice(1);
  if (id) f.contentDocument.getElementById(id)?.scrollIntoView({ block: 'start' });
});
/** The sample website opens at the part it shows, also when that part sits further down the page. */
const bring = (f, slug, left = 30) => {
  const w = f.contentWindow, d = f.contentDocument;
  if (!d || !slug) return;
  const c = d.querySelector(`.mt-${slug}`);
  let y = 0;
  if (c) {
    const r = c.getBoundingClientRect(), H = w.innerHeight, top = r.top + w.scrollY;
    if (r.height < H * 1.2 && top + Math.min(r.height, 200) > H - 40) y = Math.max(0, top - Math.max(16, (H - r.height) / 2));
  }
  if (Math.abs(w.scrollY - y) > 1 && (c || left === 30)) w.scrollTo({ top: y, behavior: 'instant' });
  if (left > 0) setTimeout(bring, 40, f, slug, c ? Math.min(left - 1, 3) : left - 1);
};
/** The next section of a sample website begins in the last pixels of the window: those pixels get the page's own ground, until somebody scrolls. */
export const foot = (f) => {
  const w = f.contentWindow, d = f.contentDocument;
  if (!d?.body || !w.location.pathname.endsWith('/wear.html')) return;
  d.querySelector('[data-foot]')?.remove();
  const ground = (e) => {
    const c = getComputedStyle(e).backgroundColor;
    return /, 0\)$|transparent/.test(c) ? null : c;
  };
  const e = d.createElement('i');
  let at = -1;
  const paint = () => {
    if (!e.isConnected || (at >= 0 && Math.abs(w.scrollY - at) > 2)) return;
    const H = w.innerHeight, next = Math.min(...[...d.querySelectorAll('[data-cell]')].map((c) => c.getBoundingClientRect().top).filter((t) => t > H - 44 && t < H + 1), H + 1);
    e.style.display = 'none';
    if (next > H) return;
    const top = Math.floor(next) - 3;
    let q = d.elementFromPoint(3, top - 3), c = null;
    while (q && !(c = ground(q))) q = q.parentElement;
    e.style.cssText = `position:fixed;left:-4px;right:-4px;top:${top}px;height:${H - top + 8}px;z-index:2147483647;pointer-events:none;display:block;background:${c || ground(d.documentElement) || '#fff'}`;
    at = w.scrollY;
  };
  e.dataset.foot = '';
  d.body.append(e);
  paint();
  for (const ms of [40, 80, 120, 180, 260, 400, 600, 900, 1400, 2200, 3200]) setTimeout(paint, ms);
  w.addEventListener('scroll', () => { if (at >= 0 && Math.abs(w.scrollY - at) > 2) e.remove(); }, { passive: true });
};
