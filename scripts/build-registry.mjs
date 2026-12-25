// Turns parts/ into what the site reads. Nothing here is edited by hand.
//   generated/registry.json     every part without its code, plus libraries, pictures, finishes and mashups
//   public/parts/<slug>.json    one part with its code (canvas and code panels)
//   public/parts/<slug>.html       the live preview of a part that is used by hand: the part itself
//   public/parts/<slug>-site.html  the live preview of any part at work in a sample website section
//                                  "preview" in meta.json (or content/previews.json) says whether a part is used by hand and holds the words of its sample website; a part shows on the site once it has one
//   public/vendor/…             local copies of three and gsap for previews
//   public/wear.js              lib/wear.js bundled for the browser: the live website that public/wear.html runs
// node scripts/build-registry.mjs [--strict]   --strict stops on any broken part; without it broken parts are left out and listed.
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { LIBRARIES, ROOT, lint, listParts, loadPart } from '../lib/parts.mjs';
import { build } from 'esbuild';
import { exportPreview } from '../lib/export.mjs';
import { SAMPLE_VIEW, sampleDoc } from '../lib/sample.mjs';

const strict = process.argv.includes('--strict');
const out = join(ROOT, 'public', 'parts');
mkdirSync(out, { recursive: true });
mkdirSync(join(ROOT, 'generated'), { recursive: true });
const readJson = (f, other) => (existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : other);
/** Writes only when something changed, so the dev server does not reload for nothing. */
const put = (f, text) => { if (!existsSync(f) || readFileSync(f, 'utf8') !== text) writeFileSync(f, text); };

const previews = readJson(join(ROOT, 'content', 'previews.json'), {});
const parts = []; const broken = []; const addons = new Set(); const keep = new Set();
for (const id of listParts()) {
  let p;
  try { p = loadPart(id); } catch (e) { broken.push({ id, errors: [e.message] }); continue; }
  const { errors, kb } = lint(p);
  if (errors.length) { broken.push({ id, errors }); continue; }
  const { dir, html, css, js, ...meta } = p;
  const preview = p.preview ?? previews[p.slug]; if (!preview) { broken.push({ id, errors: ['no "preview" in meta.json yet'] }); continue; }
  // alone: the part itself, for the home page and the gallery. site: the part at work in a sample website section, for its own page and for every part nobody uses by hand.
  const alone = preview.interactive && !p.page?.layer ? { src: `/parts/${p.slug}.html`, w: Math.round(p.size.w * 102.67 + (p.size.w - 1) * 16), h: Math.round(p.size.h * 80 + (p.size.h - 1) * 16) } : null;
  const site = { src: `/parts/${p.slug}-site.html`, ...SAMPLE_VIEW };
  const checked = readJson(join(ROOT, 'generated', 'checked', `${p.slug}.json`), null);
  parts.push({ ...meta, kb, scripted: !!js, interactive: preview.interactive, view: { alone: alone ?? site, site }, checked });
  const folder = join(ROOT, 'public', 'assets', 'parts', p.slug); const assets = existsSync(folder) ? readdirSync(folder).filter((f) => /\.\w{3,5}$/.test(f)).sort().map((f) => `/assets/parts/${p.slug}/${f}`) : [];
  put(join(out, `${p.slug}.json`), JSON.stringify({ ...meta, ...(assets.length ? { assets } : {}), html, css, js }));
  put(join(out, `${p.slug}-site.html`), sampleDoc(p, preview)); keep.add(`${p.slug}-site.html`); keep.add(`${p.slug}.json`);
  if (alone) { put(join(out, `${p.slug}.html`), exportPreview(p)); keep.add(`${p.slug}.html`); }
  for (const m of js.matchAll(/from\s+['"]three\/addons\/([^'"]+)['"]/g)) addons.add(m[1]);
}
for (const f of readdirSync(out)) if (!keep.has(f)) rmSync(join(out, f));

// Local libraries, only the files that are really used.
const copy = (from, to) => { if (existsSync(to)) return; mkdirSync(dirname(to), { recursive: true }); cpSync(from, to); };
if (parts.some((p) => p.deps?.three)) for (const f of ['three.module.min.js', 'three.core.min.js']) copy(join(ROOT, 'node_modules/three/build', f), join(ROOT, 'public/vendor/three/build', f));
const follow = (f) => { const src = join(ROOT, 'node_modules/three/examples/jsm', f); copy(src, join(ROOT, 'public/vendor/three/examples/jsm', f)); for (const m of readFileSync(src, 'utf8').matchAll(/from\s+['"](\.{1,2}\/[^'"]+)['"]/g)) { const next = join(dirname(f), m[1]); if (!existsSync(join(ROOT, 'public/vendor/three/examples/jsm', next))) follow(next); } };
for (const a of addons) follow(a);
if (parts.some((p) => p.deps?.gsap)) for (const f of readdirSync(join(ROOT, 'node_modules/gsap')).filter((x) => /\.js$/.test(x))) copy(join(ROOT, 'node_modules/gsap', f), join(ROOT, 'public/vendor/gsap', f));

const pictureDir = join(ROOT, 'public', 'assets', 'pictures');
const pictures = existsSync(pictureDir) ? readdirSync(pictureDir).filter((f) => f.endsWith('.json') && f !== 'index.json').map((f) => readJson(join(pictureDir, f), null)).filter(Boolean).sort((a, b) => a.slug.localeCompare(b.slug)) : [];
if (pictures.length) put(join(pictureDir, 'index.json'), JSON.stringify(pictures, null, 1));
const finishes = readJson(join(ROOT, 'public', 'assets', 'finishes', 'index.json'), []);
const { libraries } = readJson(join(ROOT, 'content', 'libraries.json'), { libraries: [] });
const mashups = readJson(join(ROOT, 'content', 'mashups.json'), []);
const known = new Set(parts.map((p) => p.slug));
const usable = mashups.filter((m) => [...(m.state.page || []), ...m.state.items.flatMap((i) => [i, ...(i.wrap || [])])].every((x) => known.has(x.part)));
const order = readJson(join(ROOT, 'content', 'order.json'), []);
const place = (s) => { const i = order.indexOf(s); return i < 0 ? 999 : i; };
// best first: the lead's score, then the planned order. A part that has not passed yet stands last in its kind.
const rank = (p) => (p.checked?.passed ? p.checked.score : 0);
parts.sort((a, b) => LIBRARIES.indexOf(a.library) - LIBRARIES.indexOf(b.library) || rank(b) - rank(a) || place(a.slug) - place(b.slug) || a.name.localeCompare(b.name));
put(join(ROOT, 'generated', 'registry.json'), JSON.stringify({ parts, libraries, pictures, finishes, mashups: usable }));

// The scripts of the page's own pieces as text, before anything that imports lib/outfit.mjs is bundled.
const pieces = await import('../lib/page-pieces.mjs');
put(join(ROOT, 'lib', 'page-scripts.mjs'), `// Written by scripts/build-registry.mjs from lib/page-pieces.mjs. Do not edit.\nexport default ${JSON.stringify(Object.fromEntries(Object.entries(pieces).map(([k, f]) => [k, String(f).replace(/^function\s+\w+/, 'function mount')])), null, 1)};\n`);

// The live website (public/wear.html): lib/wear.js with lib/outfit.mjs, lib/export.mjs and content/plans.json in one file.
const wear = await build({ entryPoints: [join(ROOT, 'lib', 'wear.js')], bundle: true, write: false, format: 'esm', target: 'es2022', minify: true, legalComments: 'none', logLevel: 'silent' });
put(join(ROOT, 'public', 'wear.js'), wear.outputFiles[0].text);

const count = LIBRARIES.map((l) => `${l} ${parts.filter((p) => p.library === l).length}`).join(', ');
process.stdout.write(`${parts.length} parts ready (${count}). ${pictures.length} pictures, ${finishes.length} finishes, ${usable.length} mashups.\n`);
for (const b of broken) process.stdout.write(`Left out ${b.id}: ${b.errors.slice(0, 3).join(' · ')}${b.errors.length > 3 ? ` · and ${b.errors.length - 3} more` : ''}\n`);
if (mashups.length !== usable.length) process.stdout.write(`${mashups.length - usable.length} mashups wait for missing parts\n`);
process.exit(strict && broken.length ? 1 : 0);
