import type { Passage, PassageCtx, Box } from './types';

/**
 * The film engine. The page scrolls; one fixed view is cranked by the scroll position, and every picture is a function of it.
 * A step of scroll is a hit: the passage follows the finger up to 0.7, then gravity takes it (fall), and nobody rests in the middle of one (settle):
 * whoever stops there is carried on in the direction they were going, so a single notch of a mouse wheel always leads somewhere.
 * Nothing in here knows what a world looks like: scenes and passages are handed in.
 */

export type SceneSpec = { el: HTMLElement; hold: number; passage?: () => Promise<{ default: Passage }> };
export type Hooks = {
  /** A scene stands still (its passage in is over). fast: it was reached by a jump. */
  arrive(i: number, fast: boolean): void;
  leave(i: number): void;
  /** Which scenes may run a live part right now. */
  wake(awake: Set<number>): void;
  /** Every picture: f is the scene position, 3.4 means 40 % of the way from scene 3 to 4. */
  progress(f: number, p: number): void;
  rack(i: number): Box;
};

export const PASSAGE = 0.75; // screens of scroll between two scenes
const LET_GO = 0.7, FALL_MS: [number, number] = [160, 220], SETTLE_MS: [number, number] = [260, 640], MEANT = 0.07, IDLE_MS = 140, FAST = 3;
const cl = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const sm = (t: number) => { t = cl(t); return t * t * (3 - 2 * t); };
const inOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

type Loc = { i: number; pass: number; t: number };

export class Film {
  private T: number[] = [];
  private hold: number[];
  private n: number;
  private total = 0;
  private dirty = new Map<HTMLElement, Set<string>>();
  private loaded: (Passage | null)[];
  private hosts: HTMLElement[] = [];
  private raf = 0;
  private arrived = -1;
  private prev = { pass: -1, t: 0 };
  private samples: [number, number][] = [];
  private lastY = 0;
  private dir = 1;
  private idle = 0;
  private anim = 0;
  private driving = false;
  private fast = false;
  private awake = new Set<number>();
  private lateWake = 0;
  private kickAmp = 0;
  private kickRaf = 0;
  private grains: { x: number; y: number; vx: number; vy: number; r: number; life: number; max: number }[] = [];
  private dustRaf = 0;
  private sized = 0;
  private dead = false;
  private ctx2d: CanvasRenderingContext2D | null;
  readonly host: HTMLElement;
  /** For the measuring script only: when true every picture's drawing time is kept in stats, and nothing falls or settles by itself. */
  probe = false;
  frozen = false;
  stats: [number, number][] = [];

  constructor(private o: { stage: HTMLElement; view: HTMLElement; spacer: HTMLElement; fx: HTMLElement; dust: HTMLCanvasElement; scenes: SceneSpec[]; hooks: Hooks }) {
    this.n = o.scenes.length;
    this.hold = o.scenes.map((s) => s.hold);
    this.loaded = o.scenes.map(() => null);
    this.host = o.fx;
    this.ctx2d = o.dust.getContext('2d');
    this.measure();
    addEventListener('scroll', this.onScroll, { passive: true });
    addEventListener('resize', this.onResize);
    addEventListener('wheel', this.cancel, { passive: true });
    addEventListener('touchstart', this.cancel, { passive: true });
    addEventListener('keydown', this.onKey);
    this.render();
    // The passages come after the first screen: one small file each, fetched while nobody is looking.
    const idle = (fn: () => void) => ('requestIdleCallback' in window ? requestIdleCallback(fn, { timeout: 2500 }) : setTimeout(fn, 800));
    idle(() => o.scenes.forEach((s, i) => s.passage?.().then(({ default: p }) => { this.loaded[i] = p; if (p.build) this.hostFor(i, p); }).catch(() => {})));
  }

  destroy() {
    this.dead = true;
    removeEventListener('scroll', this.onScroll); removeEventListener('resize', this.onResize); removeEventListener('wheel', this.cancel);
    removeEventListener('touchstart', this.cancel); removeEventListener('keydown', this.onKey);
    cancelAnimationFrame(this.raf); cancelAnimationFrame(this.anim); cancelAnimationFrame(this.kickRaf); cancelAnimationFrame(this.dustRaf);
    clearTimeout(this.idle); clearTimeout(this.lateWake);
    this.reset(); this.o.stage.style.transform = ''; this.o.spacer.style.height = '';
    this.hosts.forEach((h) => h.remove());
  }

  private measure() {
    const a: number[] = []; let x = 0;
    for (let i = 0; i < this.n; i++) { a.push(x); x += this.hold[i] + (i < this.n - 1 ? PASSAGE : 0); }
    this.T = a; this.total = x;
    const h = Math.round((x + 1) * innerHeight);
    if (h !== this.sized) { this.sized = h; this.o.spacer.style.height = `${h}px`; }
  }
  private onResize = () => { this.measure(); this.o.dust.width = innerWidth; this.o.dust.height = innerHeight; this.ask(); };

  /** Where the passage out of scene i is at t (0 to 1), in px. For the measuring and photographing scripts. */
  passageY(i: number, t: number) { return Math.round((this.T[i] + this.hold[i] + t * PASSAGE) * innerHeight); }
  /** Which scene the scroll position y belongs to. */
  sceneAt(y: number) { const L = this.locate(y / innerHeight); return L.pass >= 0 && L.t >= 0.5 ? L.i + 1 : L.i; }

  /** Where scene i starts to hold, in px. */
  at(i: number, into = 0) { return Math.round((this.T[i] + into) * innerHeight); }
  get count() { return this.n; }
  get maxY() { return Math.round(this.total * innerHeight); }

  /** The scene nearest to the current position. */
  get current() { const L = this.locate(scrollY / innerHeight); return L.pass >= 0 && L.t >= 0.5 ? L.i + 1 : L.i; }

  private locate(p: number): Loc {
    for (let j = 0; j < this.n - 1; j++) {
      const a = this.T[j] + this.hold[j], b = a + PASSAGE;
      if (p < a) return { i: j, pass: -1, t: 0 };
      if (p < b) return { i: j, pass: j, t: (p - a) / PASSAGE };
    }
    return { i: this.n - 1, pass: -1, t: 0 };
  }

  private hostFor(i: number, p: Passage) {
    if (this.hosts[i]) return this.hosts[i];
    const h = document.createElement('div'); h.className = 'fx-host'; h.dataset.passage = String(i); this.o.fx.append(h); this.hosts[i] = h; p.build?.(h); return h;
  }

  // ---- drawing -------------------------------------------------------------------------------------------------------------------------
  private ask = () => { if (!this.raf && !this.dead) this.raf = requestAnimationFrame(() => { this.raf = 0; this.render(); }); };

  private put = (el: HTMLElement, style: Record<string, string | number | undefined>) => {
    let keys = this.dirty.get(el); if (!keys) { keys = new Set(); this.dirty.set(el, keys); el.classList.add('on'); }
    for (const [k, v] of Object.entries(style)) { if (v === undefined) continue; keys.add(k); if (k.startsWith('--')) el.style.setProperty(k, String(v)); else (el.style as unknown as Record<string, string>)[k] = String(v); }
  };
  private reset() {
    for (const [el, keys] of this.dirty) { el.classList.remove('on', 'hold', 'warm'); for (const k of keys) { if (k.startsWith('--')) el.style.removeProperty(k); else (el.style as unknown as Record<string, string>)[k] = ''; } }
    this.dirty.clear();
  }

  private render() {
    const t0 = this.probe ? performance.now() : 0;
    this.draw();
    if (this.probe) this.stats.push([scrollY, performance.now() - t0]);
  }

  private draw() {
    const vh = innerHeight, W = innerWidth, p = scrollY / vh;
    if (Math.round((this.total + 1) * vh) !== this.sized) this.measure();
    this.reset();
    if (this.ptEl) { this.ptEl.style.removeProperty('--pt'); this.ptEl = null; }
    const L = this.locate(p), { scenes, hooks } = this.o;
    const f = L.i + (L.pass >= 0 ? L.t : 0);
    if (L.pass < 0) {
      this.put(scenes[L.i].el, {}); scenes[L.i].el.classList.add('hold');
      if (this.arrived !== L.i) { if (this.arrived >= 0) hooks.leave(this.arrived); this.arrived = L.i; hooks.arrive(L.i, this.fast); this.lateWakeSet(L.i); }
    } else {
      if (this.arrived >= 0) { hooks.leave(this.arrived); this.arrived = -1; clearTimeout(this.lateWake); }
      const ps = this.loaded[L.pass], a = scenes[L.i].el, b = scenes[L.i + 1].el;
      if (L.i + 1 === this.n - 1) { b.style.setProperty('--pt', L.t.toFixed(3)); this.ptEl = b; } // the ending starts to build itself while it is still arriving
      if (ps) {
        const host = this.hostFor(L.pass, ps);
        host.classList.add('on'); this.dirty.set(host, new Set()); // shown only while its passage is under way
        const c: PassageCtx = { from: a, to: b, W, H: vh, rack: hooks.rack, put: this.put as PassageCtx['put'], host };
        ps.draw(L.t, c);
        if (ps.hits && !this.fast && this.dir > 0 && this.prev.pass === L.pass) for (const h of ps.hits) if (this.prev.t < h && L.t >= h) this.kick(8, W / 2, vh);
      } else { this.put(L.t < 0.5 ? a : b, { zIndex: 1 }); } // a passage that has not arrived yet is a hard cut
    }
    this.prev = { pass: L.pass, t: L.t };
    // At most three live parts: this one, the one before, the one ahead (ahead only once this one has arrived).
    const n = this.n, ok = (v: number) => v >= 0 && v < n;
    const want = new Set<number>(L.pass >= 0 ? [L.i - 1, L.i, L.i + 1].filter(ok) : [L.i - 1, L.i, ...(this.lateOn ? [L.i + 1] : [])].filter(ok));
    this.setAwake(want);
    for (const i of want) { const el = scenes[i].el; if (!el.classList.contains('on')) { el.classList.add('warm'); this.dirty.set(el, new Set()); } }
    hooks.progress(f, p);
  }

  private ptEl: HTMLElement | null = null;
  private lateOn = false;
  private lateWakeSet(i: number) { this.lateOn = false; clearTimeout(this.lateWake); this.lateWake = window.setTimeout(() => { this.lateOn = true; if (this.arrived === i) this.ask(); }, 1200); }
  private setAwake(want: Set<number>) {
    if (want.size === this.awake.size && [...want].every((v) => this.awake.has(v))) return;
    this.awake = want; this.o.hooks.wake(new Set(want));
  }

  // ---- scrolling by hand, falling, settling ----------------------------------------------------------------------------------------------
  private onScroll = () => {
    const now = performance.now(), y = scrollY, vh = innerHeight;
    if (this.driving) { this.lastY = y; this.ask(); return; }
    this.samples.push([now, y]); while (this.samples.length > 2 && now - this.samples[0][0] > 160) this.samples.shift();
    const [t0, y0] = this.samples[0], dt = (now - t0) / 1000;
    this.fast = dt > 0.02 && Math.abs(y - y0) / vh / dt > FAST;
    if (y !== this.lastY) this.dir = y > this.lastY ? 1 : -1;
    this.lastY = y;
    this.ask();
    if (this.frozen) return;
    clearTimeout(this.idle); this.idle = window.setTimeout(this.settle, IDLE_MS);
    // past 0.7 of a passage, forward: let go
    const L = this.locate(y / vh);
    if (L.pass >= 0 && this.dir > 0 && L.t > LET_GO && !this.fast && this.passageIsLoaded(L.pass)) this.fall(L);
  };
  private passageIsLoaded(i: number) { return !!this.loaded[i]; }

  private cancel = () => { if (this.driving) { cancelAnimationFrame(this.anim); this.driving = false; } };

  private fall(L: Loc) {
    if (this.driving) return;
    const to = this.at(L.i + 1), rem = (1 - L.t) / (1 - LET_GO), ms = FALL_MS[0] + (FALL_MS[1] - FALL_MS[0]) * rem;
    this.run(to, ms, (t) => t * t, () => this.land(L.i + 1));
  }

  private settle = () => {
    if (this.driving || this.dead) return;
    const vh = innerHeight, L = this.locate(scrollY / vh);
    if (L.pass < 0) return;
    // The direction decides, not the distance: one notch of a mouse wheel is enough to go on, only a nudge falls back.
    const fwd = this.dir > 0 ? L.t >= MEANT : L.t > 1 - MEANT, to = fwd ? this.at(L.i + 1) : this.at(L.i, this.hold[L.i]) - 3; // just inside the scene, so it is awake again
    if (this.fast) { scrollTo(0, to); if (fwd) this.land(L.i + 1, true); return; } // fast: cut hard, never a late animation
    const d = Math.abs(fwd ? 1 - L.t : L.t), ms = SETTLE_MS[0] + (SETTLE_MS[1] - SETTLE_MS[0]) * cl(d);
    this.run(to, ms, fwd ? (t) => t * t : inOut, fwd ? () => this.land(L.i + 1) : undefined);
  };

  private run(to: number, ms: number, ease: (t: number) => number, done?: () => void) {
    cancelAnimationFrame(this.anim); const from = scrollY, t0 = performance.now(); this.driving = true;
    const step = (now: number) => {
      const t = cl((now - t0) / ms); scrollTo(0, Math.round(from + (to - from) * ease(t))); this.render();
      if (t < 1) this.anim = requestAnimationFrame(step); else { this.driving = false; this.lastY = scrollY; this.samples.length = 0; done?.(); }
    };
    this.anim = requestAnimationFrame(step);
  }

  /** A scene has landed. It lands dead: no bounce, the floor kicks once and dust flies. */
  private land(i: number, quiet = false) {
    if (quiet || this.fast) return;
    this.kick(8, innerWidth / 2, innerHeight);
  }

  // ---- the floor kick and the dust -----------------------------------------------------------------------------------------------------
  /** amp px, once. Never adds up past 10 px. */
  kick(amp: number, x = innerWidth / 2, y = innerHeight, dust = 36) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    this.kickAmp = Math.min(9, amp); this.kickStart = performance.now();
    if (!this.kickRaf) {
      const step = (now: number) => {
        const t = (now - this.kickStart) / 1000, a = this.kickAmp, s = t < 0.04 ? t / 0.04 : (1 - (t - 0.04) / 0.2) ** 2;
        if (t >= 0.24) { this.o.stage.style.transform = ''; this.kickRaf = 0; return; }
        this.o.stage.style.transform = `translate3d(0,${(a * Math.max(0, s)).toFixed(2)}px,0)`; this.kickRaf = requestAnimationFrame(step);
      };
      this.kickRaf = requestAnimationFrame(step);
    }
    this.puff(x, y, dust);
  }
  private kickStart = 0;

  private puff(x: number, y: number, n: number) {
    const c = this.o.dust; if (c.width !== innerWidth) { c.width = innerWidth; c.height = innerHeight; }
    for (let i = 0; i < n && this.grains.length < 160; i++) {
      const a = Math.random() * Math.PI, v = 140 + Math.random() * 520, life = 0.25 + Math.random() * 0.25;
      const side = Math.random();
      // along the line where the thing lands, thrown outward and up
      this.grains.push({ x: x + (Math.random() - 0.5) * innerWidth * 0.9 * (side < 0.5 ? 1 : 0.35), y: y - 4 - Math.random() * 14, vx: Math.cos(a) * v * 0.45 * (Math.random() < 0.5 ? -1 : 1), vy: -Math.sin(a) * v, r: 2 + Math.random() * 4 + (Math.random() < 0.2 ? Math.random() * 8 : 0), life, max: life });
    }
    if (!this.dustRaf) { let last = performance.now(); const step = (now: number) => {
      const dt = Math.min(0.034, (now - last) / 1000); last = now; const g2 = this.ctx2d; if (!g2) return;
      g2.clearRect(0, 0, c.width, c.height);
      for (let k = this.grains.length - 1; k >= 0; k--) { const g = this.grains[k]; g.life -= dt; if (g.life <= 0) { this.grains.splice(k, 1); continue; } const drag = Math.exp(-6 * dt); g.vx *= drag; g.vy = g.vy * drag + 420 * dt; g.x += g.vx * dt; g.y += g.vy * dt; g.r += 12 * dt; const u = g.life / g.max; g2.globalAlpha = Math.min(1, (1 - u) * 8) * u * 0.55; g2.fillStyle = '#d9dad6'; g2.beginPath(); g2.arc(g.x, g.y, g.r, 0, 6.2832); g2.fill(); }
      if (this.grains.length) this.dustRaf = requestAnimationFrame(step); else { this.dustRaf = 0; g2.clearRect(0, 0, c.width, c.height); }
    }; this.dustRaf = requestAnimationFrame(step); }
  }

  // ---- keys and jumps ---------------------------------------------------------------------------------------------------------------------
  private onKey = (e: KeyboardEvent) => {
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
    const t = e.target as HTMLElement | null, tag = t?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || t?.isContentEditable) return;
    const k = e.key, onButton = tag === 'BUTTON' || tag === 'A' || tag === 'SUMMARY';
    let go: number | 'top' | 'end' | null = null;
    if (k === 'PageDown' || k === 'ArrowDown' || (k === ' ' && !e.shiftKey && !onButton)) go = this.current + 1;
    else if (k === 'PageUp' || k === 'ArrowUp' || (k === ' ' && e.shiftKey && !onButton)) go = this.current - 1;
    else if (k === 'Home') go = 'top'; else if (k === 'End') go = 'end';
    if (go === null) return;
    e.preventDefault();
    if (go === 'top') this.to(0); else if (go === 'end') this.toY(this.maxY); else this.to(cl(go, 0, this.n - 1));
  };

  /** Goes to a scene with a hand's weight; far jumps cut hard. instant: no travel at all (the address, the first visit). */
  to(i: number, o: { instant?: boolean } = {}) { this.toY(this.at(i, i === this.n - 1 ? 0.02 : 0.02), o.instant); }
  toY(y: number, instant = false) {
    clearTimeout(this.idle); cancelAnimationFrame(this.anim); this.driving = false;
    const d = Math.abs(y - scrollY) / innerHeight, still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (instant || still || d < 0.01) { this.fast = true; scrollTo(0, y); this.render(); this.fast = false; this.samples.length = 0; this.lastY = scrollY; return; }
    this.fast = d > 3;
    const ms = Math.min(1100, 560 + d * 90);
    this.dir = y > scrollY ? 1 : -1;
    this.run(y, ms, inOut, () => { this.fast = false; if (this.dir > 0) this.kick(7); });
  }
}
