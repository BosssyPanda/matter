import finished from '@/content/websites.json';
import hints from '@/content/hints.json';
import { registry } from './data';
import { Ending, type EndingData } from './intro/ending/Ending';
import { First } from './intro/first/first';
import { What } from './intro/first/what';
import { Intro } from './intro/Intro';
import type { Kind, Other, PartInfo, WorldDef } from './intro/types';
import { VIEWS } from './intro/views';
import { WORLDS } from './intro/worlds';

/** The part a world shows: the one worlds.ts names, else the first part of the kind. Null when the kind has no part yet (its world is left out). */
function partFor(def: WorldDef): PartInfo | null {
  const of = registry.parts.filter((p) => p.library === def.kind);
  const p = of.find((q) => q.slug === def.part) ?? of[0]; if (!p) return null;
  const v = p.view[def.view];
  return { slug: p.slug, name: p.name, src: v.src, w: v.w, h: v.h, bg: p.stage?.bg ?? '#1b1d1f', ink: p.stage?.ink ?? '#f4f5f2' };
}

/** The home page: the approved first screen, then a scroll-through intro (docs/INTRO-SCORE.md). */
export function Home() {
  const libs = registry.libraries;
  const worlds = WORLDS.map((def, index) => ({ def, index, part: partFor(def), lib: libs.find((l) => l.id === def.kind) })).filter((w) => w.part && w.lib);
  const best = Object.fromEntries(libs.map((l) => [l.id, registry.parts.find((p) => p.library === l.id)]));
  const alts: EndingData['alts'] = Object.fromEntries(libs.map((l) => [l.id, registry.parts.filter((p) => p.library === l.id).map((p) => ({ slug: p.slug, name: p.name }))]));
  const parts = Object.fromEntries(worlds.map((w) => [w.def.kind, w.part!.slug])) as EndingData['parts'];
  // Under the ribbed glass a word cut out of a board is hard to read; a photograph is not.
  if (registry.parts.some((p) => p.slug === 'depth-photograph')) parts.imagery = 'depth-photograph';
  const data: EndingData = { parts, alts, finished: (finished as { kind: string; choices: Record<string, unknown> }[]).map((f) => ({ kind: f.kind, choices: f.choices })) };
  const kinds = worlds.map((w) => w.def.kind as Kind);
  // every part of a kind can stand in its world: the strip above the rack names them all
  const others = Object.fromEntries(worlds.map((w) => [w.def.kind, registry.parts.filter((p) => p.library === w.def.kind).map((p): Other => {
    const shown = p.slug === w.part!.slug, v = p.view[shown ? w.def.view : p.interactive ? 'alone' : 'site'];
    return { slug: p.slug, name: p.name, src: v.src, w: v.w, h: v.h, bg: p.stage?.bg ?? '#1b1d1f', hint: shown ? w.def.hint : (hints as Record<string, string>)[p.slug] ?? '', shown };
  })])) as Record<Kind, Other[]>;
  return (
    <Intro
      kinds={kinds}
      others={others}
      libs={libs.map((l) => ({ id: l.id, name: l.name, finish: l.finish, question: l.question }))}
      first={<First libraries={libs} best={best} />}
      what={<What />}
      worlds={worlds.map((w) => { const View = VIEWS[w.def.kind]; return <View key={w.def.kind} def={w.def} lib={w.lib!} part={w.part!} index={w.index} />; })}
      ending={<Ending data={data} libs={libs.map((l) => ({ id: l.id, name: l.name, finish: l.finish }))} />}
    />
  );
}
