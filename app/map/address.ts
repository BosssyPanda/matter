/** The address follows the map: /parts#type opens a kind, /parts#type/elbow-room opens it with that part in front. */
export type Where = { kind: string; slug: string | null };

export function parse(hash: string, kinds: { id: string; parts: { slug: string }[] }[]): Where | null {
  const [k, s] = decodeURIComponent(hash.replace(/^#/, '')).split('/');
  const kind = kinds.find((x) => x.id === k);
  if (!kind || kind.parts.length === 0) return null;
  return { kind: kind.id, slug: kind.parts.some((p) => p.slug === s) ? s : null };
}

/** The first part of a kind is its default, so it needs no name in the address. */
export const format = (w: Where | null, first: string | undefined) => (!w ? '' : w.slug && w.slug !== first ? `#${w.kind}/${w.slug}` : `#${w.kind}`);
