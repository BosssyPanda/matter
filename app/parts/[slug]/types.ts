// The shapes the part page passes around. A part's code is not here: it is loaded when the visitor asks for it.

export type Control = {
  key: string; label: string; type: 'range' | 'color' | 'select' | 'toggle' | 'text' | 'image'; default: unknown;
  min?: number; max?: number; step?: number; options?: Array<string | number>; unit?: string; target?: string;
};
export type Value = string | number | boolean | { src: string; alt?: string };
export type Values = Record<string, Value>;
export type Picture = { slug: string; file: string; small: string; title: string; alt: string };

export type Source = { kind?: string; observation?: string; site?: string; studio?: string; url?: string; evidence?: string; changed?: string; award?: { name?: string; proof?: string } };

/** What the bench needs of one part: everything of the registry entry except its code. */
export type BenchPart = {
  slug: string; name: string; line: string; library: string; libraryName: string; finish: string;
  controls: Control[]; meantToBe: string[]; source: Source; deps: Record<string, string>;
  stage?: { bg: string; ink: string }; fit: string; interactive: boolean;
  site: { src: string; w: number; h: number }; alone: { src: string; w: number; h: number } | null;
};

/** A part with its code, as public/parts/<slug>.json has it. */
export type FullPart = Record<string, unknown> & { slug: string; name: string; controls: Control[]; deps?: Record<string, string> };

export const srcOf = (v: unknown): string => (v && typeof v === 'object' ? String((v as { src?: unknown }).src ?? '') : String(v ?? ''));
