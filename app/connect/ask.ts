/** The five sentences a visitor can say to an AI tool, and what each one asks of the connector. The names of the tools are the connector's own (mcp/README.md). */
export type Ask = { id: string; say: string; tool: string; args: Record<string, unknown>; shows: 'part' | 'website' };
export type Named = { slug: string; name: string };

export function asks(sites: Named[], copper: boolean): Ask[] {
  const [a, b] = sites;
  const out: Ask[] = [
    { id: 'find', say: 'Find me a menu that feels heavy', tool: 'search_parts', args: { words: 'a menu that feels heavy' }, shows: 'part' },
    { id: 'add', say: 'Put the hanging signs menu on my page', tool: 'add_part', args: { slug: 'hanging-signs', framework: 'html' }, shows: 'part' },
  ];
  if (a) out.push({ id: 'list', say: 'Which finished websites do you have?', tool: 'list_websites', args: {}, shows: 'website' });
  if (a && b) out.push({ id: 'pair', say: `Pair ${a.name} with ${b.name}`, tool: 'pair_websites', args: { a: a.slug, b: b.slug, take: { look: 'a', build: 'b' } }, shows: 'website' });
  if (b && copper) out.push({ id: 'copper', say: `Make ${b.name} in hammered copper`, tool: 'assemble_website', args: { from: b.slug, choices: { materials: 'hammered-copper' } }, shows: 'website' });
  return out;
}

export type Answer = { text: string; structured?: { parts?: { slug: string; name: string }[]; websites?: unknown[] } };

/** Asks the running site's connector, the way an AI tool does (JSON over POST). */
export async function ask(a: Ask, signal: AbortSignal): Promise<Answer> {
  const res = await fetch('/mcp', {
    method: 'POST', signal, headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: a.tool, arguments: a.args } }),
  });
  if (!res.ok) throw new Error(`The connector answered ${res.status}.`);
  const body = (await res.json()) as { error?: { message?: string }; result?: { isError?: boolean; content?: { text?: string }[]; structuredContent?: Answer['structured'] } };
  if (body.error) throw new Error(body.error.message ?? 'The connector refused.');
  const text = (body.result?.content ?? []).map((c) => c.text ?? '').join('\n');
  if (body.result?.isError) throw new Error(text.split('\n')[0] || 'The connector could not do that.');
  return { text, structured: body.result?.structuredContent };
}

/** The first packed website text in an answer: the live website that comes out of it. */
export const packedIn = (text: string) => /#o=([^\s)]+)/.exec(text)?.[1] ?? null;
