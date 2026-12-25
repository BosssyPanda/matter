// The turn: the steel frame lifts, turns over in the air on its long axis and lands with a hit. About 700 ms, never a fade.
//
// One number, `pos`, says how far over it is: 0 shows the front, 1 the back. A turn is a small tween of `pos` with its own timing:
// it starts gently (the lift), speeds up (the flip) and arrives fast (the slam). Turning the other way halfway starts a
// new tween from where it is and with the speed it had: the frame keeps a little of its swing before it comes back down the same road,
// so it never stops dead in the air, and it lands with a hit on the side it left.
//
// Every frame we set three things: the frame's transform (with real perspective), the shadow it throws on the floor, and nothing else.
// The shadow is worked out from the real height of all eight corners: each corner's footprint, and the same point pushed
// down and right by 1.02 of its height (the sun stands at the top left, 34 degrees high). The shape of everything swept between them is the shadow,
// so it is exactly the shadow of a block of that height when the frame rests, and it flies away from the frame as it goes up.

const THICK = 60;          // the frame is 60 px thick
const FULL = 720;          // ms for a whole turn
const AIR = 70;            // how far it lifts beyond what turning needs, px
const CAMERA = 3000;       // distance of the eye, px
const SUN = 1.02;          // shadow length per px of height
const OFFSET = 60;         // the shadow box starts this far above and left of the stage (bench.css, .cast)

export type Side = 0 | 1;
type Point = [number, number];

const hull = (points: Point[]): Point[] => {
  const p = points.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o: Point, a: Point, b: Point) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo: Point[] = [];
  for (const q of p) { while (lo.length > 1 && cross(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  const up: Point[] = [];
  for (const q of p.slice().reverse()) { while (up.length > 1 && cross(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
  return lo.slice(0, -1).concat(up.slice(0, -1));
};
const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export type TurnParts = {
  around: HTMLElement;  // the whole page area: everything in it marked data-jolt gets a small jolt when the frame lands
  stage: HTMLElement;   // the box that holds the frame, its shadow and its dust
  rig: HTMLElement;     // the frame's place in the layout: it carries the perspective
  slab: HTMLElement;    // the frame itself, with its faces and edges
  cast: HTMLElement;    // the shadow on the floor
  dust: HTMLElement;    // where the dust is made
};

export class Turn {
  pos = 0;
  target: Side = 0;
  private from = 0; private began = -1; private span = FULL; private raf = 0;
  private lead = 0;      // how fast the tween starts, as a share of the average speed of the whole turn (0 from rest)
  private speed = 0;     // how fast `pos` is changing right now, per millisecond
  private w = 0; private h = 0; private x = 0; private y = 0;
  constructor(private p: TurnParts, private hooks: { moving(on: boolean): void; landed(side: Side): void; flat(): boolean }) {}

  /** Starts a turn to `side`, or finishes at once when `instant` (reduced motion, small screens). */
  go(side: Side, instant = false) {
    this.target = side;
    if (instant) { cancelAnimationFrame(this.raf); this.raf = 0; this.speed = 0; this.pos = side; this.rest(); this.hooks.landed(side); return; }
    if (this.pos === side && !this.raf) return;
    this.measure();
    const flying = this.raf !== 0;
    this.from = this.pos;
    this.began = -1;
    this.span = FULL * (0.4 + 0.6 * Math.abs(side - this.pos));
    // turned round in mid-air: start with the speed the frame has, which points the wrong way, so it first swings on a little and then comes back.
    // The carry is capped, so a turn round near the end never swings far past the edge.
    this.lead = flying ? Math.max(-0.9, Math.min(0.9, (this.speed * this.span) / (side - this.pos))) : 0;
    if (!this.raf) { this.frame(this.pos); this.hooks.moving(true); this.raf = requestAnimationFrame(this.tick); }
  }

  destroy() { cancelAnimationFrame(this.raf); this.raf = 0; }

  private measure() {
    const { rig } = this.p;
    this.w = rig.offsetWidth; this.h = rig.offsetHeight; this.x = rig.offsetLeft; this.y = rig.offsetTop;
  }

  private tick = (now: number) => {
    if (this.began < 0) this.began = now;
    const u = Math.min(1, (now - this.began) / this.span);
    // a cubic with the slope `lead` at the start and 1.6 times the average slope at the end (from rest: -0.4u^3 + 1.4u^2)
    const a = this.lead - 0.4, b = 1.4 - 2 * this.lead;
    const eased = a * u ** 3 + b * u ** 2 + this.lead * u;
    const slope = 3 * a * u ** 2 + 2 * b * u + this.lead;
    this.speed = ((this.target - this.from) * slope) / this.span;
    this.pos = this.from + (this.target - this.from) * eased;
    if (u >= 1) { this.raf = 0; this.speed = 0; this.pos = this.target; this.rest(); this.hit(); this.hooks.landed(this.target); return; }
    this.frame(this.pos);
    this.raf = requestAnimationFrame(this.tick);
  };

  /** One picture of the frame at `pos`. */
  private frame(pos: number) {
    const { w, h } = this, T = THICK;
    const angle = -Math.PI * pos;                        // the top edge comes up and over, towards the eye
    const s = Math.sin(Math.PI * pos);
    const shrink = 1 - 0.18 * s;                         // keeps it on the page at its biggest
    const air = AIR * smooth(0.03, 0.2, pos) * (1 - smooth(0.62, 1, pos));
    const ca = Math.cos(angle), sa = Math.sin(angle);
    const corners: Array<[number, number, number]> = [];
    let low = Infinity;
    for (const y of [-h / 2, h / 2]) for (const x of [-w / 2, w / 2]) for (const z of [-T / 2, T / 2]) {
      const yy = y * ca - z * sa, zz = (y * sa + z * ca) * shrink;
      corners.push([x * shrink, yy * shrink, zz]);
      low = Math.min(low, zz);
    }
    const lift = Math.max(0, -T / 2 - low) + air;        // never below the floor
    this.p.slab.style.transform = `translateZ(${lift.toFixed(2)}px) scale(${shrink.toFixed(4)}) rotateX(${angle.toFixed(4)}rad)`;
    // the eye is far away when the frame is at rest and comes closer as it flies, so nothing jumps at the start or the end
    const near = Math.sqrt(s);
    this.p.rig.style.perspective = near < 0.002 ? 'none' : `${(CAMERA / near).toFixed(0)}px`;
    // the shadow
    const cx = this.x + w / 2 + OFFSET, cy = this.y + h / 2 + OFFSET;
    const pts: Point[] = [];
    for (const [x, y, z] of corners) {
      const height = Math.max(0, z + lift + T / 2) ;
      pts.push([cx + x, cy + y], [cx + x + SUN * height, cy + y + SUN * height]);
    }
    this.p.cast.style.clipPath = `polygon(${hull(pts).map(([x, y]) => `${x.toFixed(1)}px ${y.toFixed(1)}px`).join(',')})`;
  }

  /** The frame at rest: flat, no perspective, the shadow handed back to the plain block shadow. */
  private rest() {
    this.p.slab.style.transform = this.pos >= 1 && !this.hooks.flat() ? 'rotateX(-180deg)' : '';
    this.p.rig.style.perspective = '';
    this.p.cast.style.clipPath = '';
    this.hooks.moving(false);
  }

  /** The landing: the frame jumps a hair, dust runs out from its edges and everything standing near it gets a small jolt. */
  private hit() {
    const { around, stage, rig, dust } = this.p;
    rig.animate([{ transform: 'translateY(0)' }, { transform: 'translateY(3px)', offset: 0.35 }, { transform: 'translateY(0)' }], { duration: 170, easing: 'ease-out' });
    const box = stage.getBoundingClientRect(), r = rig.getBoundingClientRect();
    const mid: Point = [r.left + r.width / 2, r.top + r.height / 2];
    for (const el of around.querySelectorAll<HTMLElement>('[data-jolt]')) {
      const e = el.getBoundingClientRect();
      const dx = e.left + e.width / 2 - mid[0], dy = e.top + e.height / 2 - mid[1], d = Math.hypot(dx, dy) || 1;
      const push = 7 / (1 + d / 700);
      const to = (k: number) => `translate(${((dx / d) * push * k).toFixed(2)}px, ${((dy / d) * push * k + push * 0.35 * k).toFixed(2)}px)`;
      el.animate([{ transform: 'translate(0,0)' }, { transform: to(1), offset: 0.16 }, { transform: to(-0.4), offset: 0.42 }, { transform: to(0.12), offset: 0.7 }, { transform: 'translate(0,0)' }], { duration: 420, easing: 'ease-out' });
    }
    // dust: pale grit from the foot of the frame, most of it on the side the sun's shadow falls
    const left = r.left - box.left, top = r.top - box.top;
    for (let i = 0; i < 26; i++) {
      const edge = Math.random();
      const at: Point = edge < 0.42 ? [left + Math.random() * r.width, top + r.height] : edge < 0.74 ? [left + r.width, top + Math.random() * r.height] : edge < 0.88 ? [left, top + Math.random() * r.height] : [left + Math.random() * r.width, top];
      const away = Math.atan2(at[1] - (top + r.height / 2), at[0] - (left + r.width / 2)) + (Math.random() - 0.5) * 0.7;
      const far = 36 + Math.random() * 90, size = 6 + Math.random() * 16;
      const grit = document.createElement('i');
      grit.style.cssText = `left:${at[0] - size / 2}px;top:${at[1] - size / 2}px;width:${size}px;height:${size}px`;
      dust.append(grit);
      const dx = Math.cos(away) * far, dy = Math.sin(away) * far * 0.8;
      const go = grit.animate([{ transform: 'translate(0,0) scale(.5)', opacity: 0.95 }, { transform: `translate(${dx * 0.7}px,${dy * 0.7}px) scale(1.1)`, opacity: 0.7, offset: 0.4 }, { transform: `translate(${dx}px,${dy}px) scale(1.7)`, opacity: 0 }], { duration: 420 + Math.random() * 260, delay: Math.random() * 50, easing: 'cubic-bezier(.1,.7,.3,1)', fill: 'backwards' });
      go.onfinish = () => grit.remove();
    }
  }
}

