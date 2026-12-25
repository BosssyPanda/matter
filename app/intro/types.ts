import type { ReactNode } from 'react';

export type Kind = 'type' | 'colour' | 'materials' | 'backgrounds' | 'layout' | 'sections' | 'navigation' | 'controls' | 'imagery' | 'effects' | 'motion' | 'interaction';

/** A part as a world needs it (from generated/registry.json). */
export type PartInfo = { slug: string; name: string; src: string; w: number; h: number; bg: string; ink: string };

/** One key in the strip above the rack: another part of the same kind that can stand in the world's live window. */
export type Other = { slug: string; name: string; src: string; w: number; h: number; bg: string; hint: string; shown: boolean };

/** One line of worlds.ts. */
export type WorldDef = {
  kind: Kind;
  /** The part this world shows. If it is missing from the registry the first part of the kind is used. */
  part: string;
  /** 'alone' runs the part by itself, 'site' runs it inside a sample website. */
  view: 'alone' | 'site';
  /** Fixed scale of the part. Leave out to fit the box (never larger than the part's own size). */
  scale?: number;
  /** One sentence for somebody who never built a website. */
  what: string;
  /** What to do: the text after "Try it:". */
  hint: string;
};

export type Lib = { id: string; name: string; group: string; finish: string; question: string };

/** What every world component receives. */
export type WorldProps = { def: WorldDef; lib: Lib; part: PartInfo; index: number; children?: ReactNode };

/** A rectangle in the part's own pixels (the size of its iframe's window). */
export type Box = { x: number; y: number; w: number; h: number };

/** The live part of a world, as an act sees it. All coordinates are in the part's own pixels unless it says "fraction". */
export type PartHandle = {
  /** True when the part's page is loaded and reachable. */
  readonly ready: boolean;
  /** Size of the part's window. */
  readonly size: { w: number; h: number };
  find(selector: string): HTMLElement | null;
  all(selector: string): HTMLElement[];
  box(el: Element): Box;
  center(el: Element): { x: number; y: number };
  /** A fraction of the window to pixels. */
  at(fx: number, fy: number): { x: number; y: number };
  move(x: number, y: number): void;
  down(x: number, y: number): void;
  up(x: number, y: number): void;
  click(x: number, y: number): void;
  /** Presses an element in the part as if a hand did (down, up, click at its centre). */
  press(el: Element | null): boolean;
  send(message: Record<string, unknown>): void;
  replay(): void;
  /** Waits until the part has loaded, at most ms. Resolves false when it did not. */
  loaded(ms?: number): Promise<boolean>;
};

export type ActCtx = {
  /** The whole scene of the world. */
  root: HTMLElement;
  part: PartHandle;
  /** Reduced motion or flow mode: acts are not run, this is for code that is shared. */
  still: boolean;
  /** The world was reached by a jump (key, rack, address): do not play, stand finished. */
  fast: boolean;
  /** Aborted when the world is left or the act is over by time. Every await in an act must respect it (wait and frames do). */
  signal: AbortSignal;
  /** Size of the screen. */
  size: { w: number; h: number };
  /** Latest pointer position in screen pixels, null if it has not moved. */
  pointer: { x: number; y: number } | null;
  wait(ms: number): Promise<void>;
  /** Calls fn(t) every picture for ms, t from 0 to 1. Resolves when done. */
  frames(ms: number, fn: (t: number) => void): Promise<void>;
  /** The floor kicks and dust flies. x and y in screen pixels (the middle by default), amp in px (6 to 9 is a full hit). */
  hit(o?: { x?: number; y?: number; amp?: number; dust?: number }): void;
  /** Forwards the real pointer into the part even when it is outside the part's box. Call once, when the act is over. */
  forwardPointer(): void;
  /** Registers something to undo when the world is left. */
  cleanup(fn: () => void): void;
  /** Goes to an address. */
  go(href: string): void;
};

/** The act: the part shows itself once, without being touched, within 2.5 s. */
export type Act = (c: ActCtx) => void | Promise<void>;

export type PassageCtx = {
  /** The scene that leaves and the scene that arrives. */
  from: HTMLElement;
  to: HTMLElement;
  W: number;
  H: number;
  /** The place of the rack block of a kind on screen (twelve blocks along the bottom). */
  rack(index: number): Box;
  /** Sets styles on an element for this picture only: the engine clears them before the next one. */
  put(el: HTMLElement, style: Record<string, string | number | undefined>): void;
  /** Everything the passage builds goes in here (one host per passage, made once). */
  host: HTMLElement;
};

export type Passage = {
  /** Builds the pieces the passage needs, once, into ctx.host. */
  build?(host: HTMLElement): void;
  /** One picture of the passage. t from 0 to 1. Must be a pure function of t. */
  draw(t: number, c: PassageCtx): void;
  /** Moments (t) at which something hits the floor, when scrolling forward. */
  hits?: number[];
};
