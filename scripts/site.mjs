// One part at work in its sample website, exactly as visitors see it: writes the page and photographs it.
// node scripts/site.mjs <library>/<slug> [--steps '[…]'] [--size 1240x780]   (steps as in shoot.mjs)   →  .cache/look/<slug>-site.jpg
//   The words come from "preview" in the part's meta.json: { "interactive": true if people act on the part itself, "title", "text", "action", "inside": a picture for a slot part to work on (optional) }
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, loadPart } from '../lib/parts.mjs';
import { sampleDoc } from '../lib/sample.mjs';

const [id, ...rest] = process.argv.slice(2); const part = loadPart(id);
const listed = join(ROOT, 'content', 'previews.json');
const preview = part.preview ?? (existsSync(listed) ? JSON.parse(readFileSync(listed, 'utf8'))[part.slug] : null);
if (!preview) { process.stdout.write(`${part.slug} has no "preview" in meta.json yet, so there are no words for its sample website.\n`); process.exit(1); }
const dir = join(ROOT, '.cache', 'site', part.slug); mkdirSync(dir, { recursive: true }); writeFileSync(join(dir, 'index.html'), sampleDoc(part, preview));
execFileSync('node', [join(ROOT, 'scripts/shoot.mjs'), '--page', join(dir, 'index.html'), '--out', join(ROOT, '.cache/look', `${part.slug}-site.jpg`), ...(rest.includes('--size') ? [] : ['--size', '1240x780']), ...(rest.includes('--wait') ? [] : ['--wait', '1600']), ...rest], { stdio: 'inherit' });
