import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { mapData } from '../map/data';
import type { MapData } from '../map/types';
import { slugOf, type Award, type SiteIn } from './model';

export type WebsitesData = MapData & { roles: Record<string, { library: string; role?: string }>; sites: SiteIn[]; awards: Award[] };
const read = <T,>(file: string) => JSON.parse(readFileSync(join(/*turbopackIgnore: true*/ process.cwd(), file), 'utf8')) as T;

/** The photograph of a website that sleeps on the wall (scripts/faces.mjs), with its time so that a new one is never taken from the cache. */
const faceOf = (slug: string) => { const f = join(process.cwd(), 'public', 'assets', 'websites', `${slug}.webp`); return existsSync(f) ? `/assets/websites/${slug}.webp?v=${Math.round(statSync(f).mtimeMs)}` : undefined; };

/** Everything /websites needs, read on every call: the websites and the winners come from their files, the parts from the registry. */
export function websitesData(): WebsitesData {
  const map = mapData();
  const reg = read<{ parts: { slug: string; library: string; role?: string }[] }>('generated/registry.json');
  const raw = read<Record<string, unknown>[]>('content/websites.json');
  const sites: SiteIn[] = raw.filter((w) => typeof w.slug === 'string' && w.choices).map((w) => ({
    slug: String(w.slug), name: String(w.name ?? w.slug), kind: String(w.kind ?? 'launch'), line: String(w.line ?? ''), draft: w.draft === true, outfit: w, face: faceOf(String(w.slug)),
  }));
  const awards = read<Omit<Award, 'slug'>[]>('content/awards.json').map((a) => ({ ...a, slug: slugOf(a.name) }));
  return { ...map, roles: Object.fromEntries(reg.parts.map((p) => [p.slug, { library: p.library, role: p.role }])), sites, awards };
}
