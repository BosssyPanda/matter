// Words stay words. A link can carry any text, and that text ends up in the files a visitor copies: it may never turn into code there.
// node scripts/test-hostile.mjs      gives every text setting of every part, and every word of a website, a hostile sentence, writes the copies and reads them with the TypeScript parser.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import * as X from '../lib/export.mjs';
import * as O from '../lib/outfit.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..'), read = (f) => JSON.parse(readFileSync(join(ROOT, f), 'utf8'));
const BAD = ['x{{uid}}`+evil()+`', '{{uid}}${evil()}', '\\{{uid}}\\`${evil()}', '"\'><evil a={evil()}>{evil()}</evil>', "';evil();'", '*/evil()/*', '</script><script>evil()</script>'];
const parts = read('generated/registry.json').parts.map((p) => (p.html ? p : read(`public/parts/${p.slug}.json`))), find = (s) => parts.find((p) => p.slug === s) ?? null, plans = read('content/plans.json');
let looked = 0; const wrong = [];

/** Every place where a hostile word is code and not text. */
const evil = (name, jsx) => {
  looked++;
  const file = ts.createSourceFile('x.jsx', jsx, ts.ScriptTarget.Latest, true, ts.ScriptKind.JSX), hits = [];
  if (file.parseDiagnostics.length) hits.push(`does not parse: ${file.parseDiagnostics[0].messageText}`);
  const walk = (n) => { if (ts.isIdentifier(n) && (n.text === 'evil' || (n.text === 'uid' && !jsx.includes('const uid = ')))) hits.push(jsx.slice(Math.max(0, n.pos - 50), n.end + 20).replace(/\s+/g, ' ')); ts.forEachChild(n, walk); };
  walk(file);
  if (hits.length) wrong.push(`${name}: ${hits[0]}`);
};
/** Closing tags of its own would end the page's script. */
const plain = (name, html) => { looked++; if (/<script>evil|<evil/.test(html)) wrong.push(`${name}: a tag of its own in the page`); };

for (const bad of BAD) {
  for (const p of parts) {
    const values = Object.fromEntries(p.controls.filter((c) => c.type === 'text').map((c) => [c.key, bad]));
    for (const c of p.controls) if (c.type === 'image') values[c.key] = { src: typeof c.default === 'string' ? c.default : c.default.src, alt: bad };
    evil(`${p.slug} ${bad}`, X.exportReact(p, values).jsx);
    plain(`${p.slug} ${bad}`, X.exportPlain(p, values));
  }
  for (const kind of ['launch', 'shop', 'portfolio']) {
    const o = O.starter(kind);
    o.name = bad;
    for (const k of Object.keys(o.words)) if (typeof o.words[k] === 'string' && k !== 'image') o.words[k] = bad;
    const page = X.exportPage(O.toPage(o, find, plans), O.pieces(find), {});
    evil(`website ${kind} ${bad}`, page.react.jsx);
    plain(`website ${kind} ${bad}`, page.doc);
  }
}
for (const w of wrong.slice(0, 12)) console.log(`BAD  ${w}`);
console.log(`${looked} copies with hostile words, ${wrong.length} wrong`);
process.exit(wrong.length ? 1 : 0);
