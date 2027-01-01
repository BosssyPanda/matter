import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export type View = { src: string; w: number; h: number };
export type Part = { slug: string; name: string; library: string; shelf?: string; line: string; interactive: boolean; view: { alone: View; site: View }; stage?: { bg: string; ink: string }; size: { w: number; h: number } };
export type Library = { id: string; name: string; group: string; finish: string; question: string; definition: string };

/** Written by scripts/build-registry.mjs before every build. */
export const registry = JSON.parse(readFileSync(join(process.cwd(), 'generated/registry.json'), 'utf8')) as { parts: Part[]; libraries: Library[] };
