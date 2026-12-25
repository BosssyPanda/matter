/** The twelve places. Pure: no React, no DOM. Every rectangle of /parts and /mix is made here, on a board of 1440 x 822.
 *  The bar sits above the board (92 px, never scaled); the board is scaled as one piece to fit what is left (see map.css, --k). */

export const W = 1440;
export const H = 822;
export const BAR = 92;
/** Below this width the board gives way to one simple column. */
export const PHONE = 900;

export type Rect = { x: number; y: number; w: number; h: number };
export type Mode = 'map' | 'open' | 'stone';
export type Place = Rect & { mode: Mode };
/** g is the column (Look 0, Build 1, Life 2), i the row inside it (0 to 3). */
export type Cell = { g: number; i: number };

/** Build the cells from the order of content/libraries.json. */
export function cellsOf(kinds: { id: string; group: string }[], groups: string[]): Record<string, Cell> {
  const rows = new Map<string, number>();
  const out: Record<string, Cell> = {};
  for (const k of kinds) {
    const i = rows.get(k.group) ?? 0;
    rows.set(k.group, i + 1);
    out[k.id] = { g: Math.max(0, groups.indexOf(k.group)), i };
  }
  return out;
}

/** The order the windows wake in, best first: the ones that look most alive and cost most come while nothing else loads. */
export const WAKE = ['backgrounds', 'type', 'materials', 'layout', 'sections', 'imagery', 'effects', 'interaction', 'navigation', 'colour', 'controls', 'motion'];
export const wakeRank = (id: string) => { const r = WAKE.indexOf(id); return r < 0 ? WAKE.length : r; };

// ---- the map: three columns of four plots ----
const COL = [24, 498, 972];
const TOP = 36;
export const PLOT = { w: 444, h: 181, pitch: 193 };
/** The live window in a plot: 262 x 157, 12 px from the top and the right. */
export const WINDOW = { w: 262, h: 157, gap: 12 };

export const mapPlace = (c: Cell): Place => ({ x: COL[c.g] ?? COL[0], y: TOP + c.i * PLOT.pitch, w: PLOT.w, h: PLOT.h, mode: 'map' });

// ---- one kind open: it stands in the middle, the others are stones at the edges ----
export const OPEN: Rect = { x: 156, y: TOP, w: 1128, h: 666 };
/** Look is the left edge, Build the bottom, Life the right edge. */
export function stonePlace(c: Cell): Place {
  if (c.g === 1) return { x: 156 + c.i * 285, y: 718, w: 273, h: 80, mode: 'stone' };
  return { x: c.g === 0 ? 24 : 1296, y: TOP + c.i * 169.5, w: 120, h: 157, mode: 'stone' };
}
export const findPlace = (c: Cell, open: Cell | null, isOpen: boolean): Place => (!open ? mapPlace(c) : isOpen ? { ...OPEN, mode: 'open' } : stonePlace(c));

/** Where a stone is shoved to by the hit: away from the middle. */
export const shoveOf = (c: Cell): { x: number; y: number } => (c.g === 0 ? { x: -1, y: 0 } : c.g === 2 ? { x: 1, y: 0 } : { x: 0, y: 1 });

// ---- inside the open plot (relative to its top left corner) ----
export const INNER = {
  stage: { x: 12, y: 66, w: 800, h: 440 } as Rect,
  caption: { x: 12, y: 514, w: 800, h: 90 } as Rect,
  keys: { x: 12, y: 610, w: 800, h: 44 } as Rect,
  side: { x: 836, y: 66, w: 280, h: 588 } as Rect,
};
const TILE_GAP = 12;
/** How tall the dark panel must be for the words in it and not an inch more: the settings that can be changed on the part's own page. 0 when there are none. */
export function panelHeight(settings: string[]): number {
  if (!settings.length) return 0;
  const chars = settings.join(', ').length + 1;
  return 28 + 26 + Math.ceil(chars / 26) * 21;
}
/** Tiles for the other parts of a kind, in the column beside the large part. Nothing scrolls. They are as tall as the column allows (250 high at most with one or two,
 *  190 with three, down to 64 with many); the panel with the settings stands under them at the height its words need, and what is left is the plot's own finish. */
export function tilesOf(n: number, panelH = 0): { tiles: Rect[]; panel: Rect | null } {
  const s = INNER.side;
  const reserve = panelH ? panelH + TILE_GAP : 0;
  const h = n ? Math.max(64, Math.min(n <= 2 ? 250 : 190, Math.floor((s.h - TILE_GAP * (n - 1) - reserve) / n))) : 0;
  const tiles = Array.from({ length: n }, (_, i) => ({ x: 0, y: i * (h + TILE_GAP), w: s.w, h }));
  const used = n ? n * (h + TILE_GAP) : 0;
  return { tiles, panel: panelH ? { x: 0, y: used, w: s.w, h: Math.min(panelH, Math.max(0, s.h - used)) } : null };
}

// ---- the fitting room (/mix): the website in the middle, the same twelve places around it ----
/** The website's frame: 932 x 608, its screen inside it is 904 wide. No group names here, so it starts right under the bar. The wardrobe around it is narrower and quieter. */
const MIX_TOP = 10;
export const MIX_STAGE: Rect = { x: 254, y: MIX_TOP, w: 932, h: 608 };
export const MIX_SIDE = 216;
const MIX_ROW = { y: 634, h: 164 }, MIX_COLUMN = { y: MIX_TOP, h: 788 };
const STONE_MIN = 44, STONE_W = 112, MIX_GAP = 12;
/** The place of a kind in the fitting room. `open` is the kind whose plot is open (or null). Only the kinds of its own group make room. */
export function mixPlace(c: Cell, open: Cell | null): Place {
  const sameGroup = !!open && open.g === c.g;
  const o = sameGroup ? open!.i : -1;
  if (c.g === 1) {
    const total = MIX_STAGE.w, closed = (total - 3 * MIX_GAP) / 4, wide = total - 3 * STONE_W - 3 * MIX_GAP;
    let x = MIX_STAGE.x;
    for (let j = 0; j < c.i; j++) x += (o < 0 ? closed : j === o ? wide : STONE_W) + MIX_GAP;
    const w = o < 0 ? closed : c.i === o ? wide : STONE_W;
    return { x, y: MIX_ROW.y, w, h: MIX_ROW.h, mode: o < 0 ? 'map' : c.i === o ? 'open' : 'stone' };
  }
  const closed = (MIX_COLUMN.h - 3 * MIX_GAP) / 4, openH = MIX_COLUMN.h - 3 * STONE_MIN - 3 * MIX_GAP;
  let y = MIX_COLUMN.y;
  for (let j = 0; j < c.i; j++) y += (o < 0 ? closed : j === o ? openH : STONE_MIN) + MIX_GAP;
  const h = o < 0 ? closed : c.i === o ? openH : STONE_MIN;
  return { x: c.g === 0 ? 24 : W - 24 - MIX_SIDE, y, w: MIX_SIDE, h, mode: o < 0 ? 'map' : c.i === o ? 'open' : 'stone' };
}
/** Tiles inside an open plot of the fitting room (relative to the plot): stacked in a column, side by side in the bottom row. 44 px for the name above, 8 px around. */
export function mixTiles(plot: { w: number; h: number }, n: number): Rect[] {
  const head = 44, pad = 8, gap = 8, w = plot.w - 2 * pad, h = plot.h - head - pad;
  if (!n) return [];
  if (plot.h > plot.w) { const th = Math.min(190, Math.floor((h - gap * (n - 1)) / n)); return Array.from({ length: n }, (_, i) => ({ x: pad, y: head + i * (th + gap), w, h: th })); }
  const tw = Math.min(220, Math.floor((w - gap * (n - 1)) / n));
  return Array.from({ length: n }, (_, i) => ({ x: pad + i * (tw + gap), y: head, w: tw, h }));
}

/** How big a part is shown in a box: as large as fits, never larger than real size. */
export const fitIn = (part: { w: number; h: number }, box: { w: number; h: number }) => Math.min(1, box.w / part.w, box.h / part.h);

/** Scale of the whole board for a window (the same rule map.css uses, so JS and CSS agree). */
export const scaleFor = (vw: number, vh: number) => Math.min(vw / W, (vh - BAR) / H);
