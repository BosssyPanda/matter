import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { MapData } from './types';

type Raw = { parts: { slug: string; name: string; library: string; line: string; view: { alone: { src: string; w: number; h: number } }; stage?: { bg: string; ink: string }; controls?: { label: string }[] }[]; libraries: { id: string; name: string; group: string; finish: string; question: string }[] };
const read = <T,>(file: string) => JSON.parse(readFileSync(join(/*turbopackIgnore: true*/ process.cwd(), file), 'utf8')) as T;

/** The map reads the registry and the order itself, each time it is asked, so a part that arrives while the site runs shows up at once.
 *  Order inside a kind: the registry's own, best first (scripts/build-registry.mjs). */
export function mapData(): MapData {
  const reg = read<Raw>('generated/registry.json');
  const lib = read<{ groups: { id: string; name: string; line: string }[] }>('content/libraries.json');
  return {
    groups: lib.groups,
    kinds: reg.libraries.map((l) => ({
      id: l.id, name: l.name, group: l.group, finish: l.finish, question: l.question,
      parts: reg.parts.filter((p) => p.library === l.id)
        .map((p) => ({ slug: p.slug, name: p.name, line: p.line, src: p.view.alone.src, w: p.view.alone.w, h: p.view.alone.h, bg: p.stage?.bg ?? '#1c1f21', ink: p.stage?.ink ?? '#f4f5f2', settings: (p.controls ?? []).map((c) => c.label.replace(/\s*\(.*\)$/, '')).slice(0, 5) })),
    })),
  };
}
