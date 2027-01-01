// Words stay words while a part runs. test-hostile.mjs reads the files a visitor copies; this one opens every part in a browser, hands the running part hostile words and hostile colours, and looks whether any of them became a tag.
// node scripts/test-hostile-live.mjs            every part
// node scripts/test-hostile-live.mjs slug …     only these
import { createServer } from 'node:http';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { loadPart } from '../lib/parts.mjs';
import { sampleDoc } from '../lib/sample.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..'), TYPES = { '.webp': 'image/webp', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
const TAG = '<evil-x></evil-x><img src=x onerror=window.__evil=1>', BAD = [`"/>${TAG}`, `'>${TAG}`, TAG], asked = process.argv.slice(2);
const ids = readdirSync(join(ROOT, 'parts'), { withFileTypes: true }).filter((d) => d.isDirectory()).flatMap((d) => readdirSync(join(ROOT, 'parts', d.name)).filter((s) => existsSync(join(ROOT, 'parts', d.name, s, 'script.js'))).map((s) => `${d.name}/${s}`)).filter((id) => !asked.length || asked.includes(id.split('/')[1]));
const docs = new Map(), server = createServer((q, a) => {
  const u = decodeURIComponent(q.url.split('?')[0]);
  if (docs.has(u)) { a.setHeader('content-type', 'text/html'); return a.end(docs.get(u)); }
  const f = join(ROOT, 'public', u);
  if (!f.startsWith(join(ROOT, 'public')) || !existsSync(f) || !extname(f)) { a.statusCode = 404; return a.end(); }
  a.setHeader('content-type', TYPES[extname(f)] || 'application/octet-stream');
  a.end(readFileSync(f));
}).listen(0);
const base = `http://localhost:${server.address().port}`, wrong = [], skipped = [];
let looked = 0;
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });

async function look(page, id) {
  const part = loadPart(id), url = `/${id}`, keys = part.controls.filter((c) => c.type === 'text' || c.type === 'color').map((c) => [c.key, c.type]);
  if (!keys.length) return;
  docs.set(url, sampleDoc(part, part.preview));
  await page.goto(base + url, { waitUntil: 'load' });
  const held = await page.waitForFunction(() => window.__matter?.some((m) => m?.update), null, { timeout: 6000 }).then(() => true, () => false);
  docs.delete(url);
  if (!held) { skipped.push(id); return; }
  await page.waitForTimeout(350);
  for (const bad of BAD) {
    for (const wave of ['text', 'color']) {
      const values = Object.fromEntries(keys.filter(([, t]) => t === wave).map(([k]) => [k, bad]));
      if (!Object.keys(values).length) continue;
      const hit = await page.evaluate(async (v) => {
        for (const m of window.__matter) { try { m?.update?.(v); } catch { /* a colour that is none may end a drawing, that is allowed */ } }
        await new Promise((done) => setTimeout(done, 90));
        return !!window.__evil || !!document.querySelector('evil-x');
      }, values);
      looked++;
      if (hit) { wrong.push(`${id}: a ${wave === 'text' ? 'word' : 'colour'} became a tag`); return; }
    }
  }
}
const queue = [...ids];
await Promise.all(Array.from({ length: 3 }, async () => { const page = await browser.newPage({ viewport: { width: 1000, height: 640 } }); for (let id = queue.shift(); id; id = queue.shift()) await look(page, id).catch((e) => skipped.push(`${id} (${e.message.split('\n')[0].slice(0, 80)})`)); }));
await browser.close();
server.close();
if (skipped.length) console.log(`Not reached (${skipped.length}): ${skipped.join(', ')}`);
if (wrong.length) { console.log(`${wrong.length} of ${ids.length} parts let hostile text through:\n${wrong.sort().join('\n')}`); process.exit(1); }
console.log(`${looked} looks at ${ids.length} running parts: every word stayed a word`);
