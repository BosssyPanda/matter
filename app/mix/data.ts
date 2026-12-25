import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { mapData } from '../map/data';
import type { MapData } from '../map/types';

/** What the fitting room needs from the server: the map's kinds and parts, the role of every part (sections stand in a fixed order) and the three finished starter websites. */
export type MixData = MapData & { roles: Record<string, { library: string; role?: string; own?: boolean }>; starters: Record<string, Record<string, unknown>> };

const read = <T,>(file: string) => JSON.parse(readFileSync(join(/*turbopackIgnore: true*/ process.cwd(), file), 'utf8')) as T;

export function mixData(): MixData {
  const map = mapData();
  const reg = read<{ parts: { slug: string; library: string; role?: string; slot?: boolean }[] }>('generated/registry.json');
  const sites = read<Record<string, unknown>[]>('content/websites.json');
  const starters: MixData['starters'] = {};
  for (const w of sites) { const kind = String(w.kind); if (!starters[kind]) starters[kind] = w; }
  return { ...map, roles: Object.fromEntries(reg.parts.map((p) => [p.slug, { library: p.library, role: p.role, own: (p.library === 'interaction' || p.library === 'motion') && !p.slot }])), starters };
}
