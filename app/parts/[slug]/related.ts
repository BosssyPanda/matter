// Which parts to show under a part: three that go well with it, taken from other kinds, and the next and the previous of its own kind.
import { registry } from '../../data';
import type { Part } from '../../data';

type Linked = Part & { links?: string[] };

/**
 * A part's `links` name the kinds that go with it. A candidate scores for being in a kind this part links to, and a little for linking back.
 * The three are picked best first, but never two from the same kind while another kind is left, so the row has three different things in it.
 * Parts with the same score come in an order that depends on the part, so every page does not suggest the same three.
 */
export function goesWith(part: Linked, count = 3): Part[] {
  const all = registry.parts as Linked[];
  const turn = all.findIndex((p) => p.slug === part.slug);
  const rank = all
    .map((p, i) => ({ p, s: p.library === part.library ? -9 : (part.links?.includes(p.library) ? 2 : 0) + (p.links?.includes(part.library) ? 1 : 0), o: (i - turn + all.length) % all.length }))
    .filter((x) => x.p.slug !== part.slug && x.s > -9)
    .sort((a, b) => b.s - a.s || a.o - b.o);
  const picked: Part[] = [];
  for (const { p } of rank) { if (picked.length < count && !picked.some((q) => q.library === p.library)) picked.push(p); }
  for (const { p } of rank) { if (picked.length < count && !picked.includes(p)) picked.push(p); }
  return picked;
}

/** The parts before and after this one among the parts of the same kind, in the order of the gallery. */
export function neighbours(part: Part): { prev: Part | null; next: Part | null } {
  const same = registry.parts.filter((p) => p.library === part.library);
  const i = same.findIndex((p) => p.slug === part.slug);
  return { prev: same[i - 1] ?? null, next: same[i + 1] ?? null };
}
