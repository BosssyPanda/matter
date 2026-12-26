// Connect: one address for an AI tool, and what it answers. The answers are real: the same connector is asked, and what it finds runs here.
import { TALL, W0, H0 } from './view.js';
import { page, put, at, CX, LOW, spot } from './lake.js';
import { of, want, has, large, pic } from './site.js';
import { $, $$, esc, title, copy } from './words.js';
import { go } from './address.js';
import { screen, was, pg, run, HILL, tabAt, name, lost } from './scenes.js';
import { SITES } from './webs.js';

/** The address of the connector is the address this site runs on, so what is copied here is what really answers. */
const ADDRESS = `${location.origin}/mcp`;
const TOOLS = [['Any tool', ADDRESS], ['Claude Code', `claude mcp add --transport http matter ${ADDRESS}`], ['Cursor', `{"mcpServers":{"matter":{"url":"${ADDRESS}"}}}`]];
const site = (slug) => SITES.find((s) => s.slug === slug), loud = site('radio-launch'), crate = site('fruit-shop');
/** What you can say. picture: what the answer looks like, until it runs. */
const ASKS = [
  { id: 'find', tab: 'Find a part', say: 'Find me a menu that feels heavy', tool: 'search_parts', args: { words: 'a menu that feels heavy' } },
  { id: 'add', tab: 'Add it', say: 'Put the hanging signs menu on my page', tool: 'add_part', args: { slug: 'hanging-signs', framework: 'html' } },
  { id: 'list', tab: 'See websites', say: 'Which finished websites do you have?', tool: 'list_websites', args: {}, picture: `site-${SITES[0].slug}-big` },
  { id: 'pair', tab: 'Pair two', say: `Pair ${loud.name} with ${crate.name}`, tool: 'pair_websites', args: { a: loud.slug, b: crate.slug, take: { look: 'a', build: 'b' } }, picture: 'answer-pair' },
  { id: 'copper', tab: 'Change one', say: `Make ${crate.name} in hammered copper`, tool: 'assemble_website', args: { from: crate.slug, choices: { materials: 'hammered-copper' } }, picture: 'answer-copper' },
];
const ask = async (q) => {
  const r = await fetch('/mcp', { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: q.tool, arguments: q.args } }) });
  if (!r.ok) throw new Error(`${r.status}`);
  const { result } = await r.json();
  return { text: (result?.content ?? []).map((c) => c.text ?? '').join('\n'), data: result?.structuredContent };
};
/** The website that an answer carries. Its settings stand in brackets, so the text ends at a blank or at a bracket that was never opened. */
const packed = (t) => {
  const s = /#o=(\S+)/.exec(t)?.[1] ?? '';
  for (let i = 0, open = 0; i < s.length; i++) {
    if (s[i] === '(') open++;
    else if (s[i] === ')' && --open < 0) return s.slice(0, i);
  }
  return s;
};
/** The large page on the right, on a phone at the lower edge. */
const right = () => (TALL ? spot(CX, H0 - 166, Math.min(W0 - 40, (H0 - 466) * 1.6), HILL) : { x: CX + (1010 - 720) * 0.88, z: 240, w: 780 * 0.88, h: 487.5 * 0.88 });
let tool = 0;

export const connect = (id) => {
  if (id && !ASKS.some((x) => x.id === id)) return lost();
  const q = ASKS.find((x) => x.id === id) ?? ASKS[0], same = was.name === 'connect', answer = ask(q).catch(() => null);
  const web = page('answer', { tex: () => q.picture && has(pic(q.picture)) });
  if (q.picture) want(pic(q.picture), true);
  const S = screen({ name: 'connect', at: 'connect', ask: q.id }, {
    list: [], eye: TALL ? HILL : LOW, late: same ? 300 : 420, rest: 700,
    tabs: ASKS.map((x, i) => ({ id: `c:${x.id}`, name: x.tab, ...(TALL ? tabAt(i, 5, 3) : { x: 692 + i * 159, w: 144 }), look: x === q ? 'on' : 'shut', tall: x === q })), tabWord: 'What you can say', pull: (t) => go(`/connect/${t.slice(2)}`),
    html: `<div class="half">${title('Your AI tool can fetch any part.')}<div class="tools f" role="group" aria-label="Your tool">${TOOLS.map(([n]) => `<button type="button" class="plain">${n}</button>`).join('')}</div><div class="addr f" style="--d:60ms"><code tabindex="0"></code><button type="button" class="key">Copy</button></div></div><div class="cap f" style="--d:100ms"><span>“${esc(q.say)}”</span><small></small></div>`,
  });
  const keys = $$('.tools .plain', S.e), key = $('.addr .key', S.e), small = $('.cap small', S.e);
  const show = (i) => {
    tool = i;
    $('.addr code', S.e).textContent = TOOLS[i][1];
    keys.forEach((b, n) => b.setAttribute('aria-pressed', n === i));
  };
  show(tool);
  keys.forEach((b, i) => { b.onclick = () => show(i); });
  key.onclick = () => copy(key, TOOLS[tool][1]);
  answer.then((r) => {
    if (!S.alive()) return;
    const pack = packed(r?.text ?? ''), slug = r?.data?.parts?.[0]?.slug ?? r?.data?.slug ?? /\[([a-z0-9-]+)\]/.exec(r?.text ?? '')?.[1] ?? q.args.slug, part = !q.picture && of.get(slug);
    small.textContent = !r ? 'The connector did not answer' : part ? part.name : q.id === 'list' ? `${SITES.length} websites. The first: ${SITES[0].name}` : 'This is what comes back';
    if (!r) return;
    const p = part ? pg(part) : web;
    if (part) want(large(part.slug), true);
    put(p, right(), { delay: same ? 120 : 300, power: 1.2, when: () => p.tex(p) });
    at(1250, () => S.alive() && (part ? run.seat(p, part.site, { slug: part.slug }) : pack && run.seat(p, `/wear.html#${pack}`, { first: 500 })));
  });
  name('Connect', `Connect your AI tool. You can say: ${q.say}.`);
};
