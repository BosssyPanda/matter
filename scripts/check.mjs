// One command for everything: what look.mjs, controls.mjs and look.mjs --close do, with one browser start and whatever is independent running side by side.
//   node scripts/check.mjs <library>/<slug> [--fresh]
// Prints { part, result, look, controls, close, pictures }, where look, controls and close are exactly what the three single commands print.
// Pictures: .cache/look/<slug>.jpg, <slug>-controls.jpg, <slug>-close.jpg, <slug>-versus.jpg. When nothing changed since the last run it answers at once.
import { join } from 'node:path';
import { withBrowser, CACHE } from './browser.mjs';
import { loadPart } from '../lib/parts.mjs';
import { runLook, fingerprint, remembered } from './look.mjs';
import { runControls } from './controls.mjs';

const fresh = process.argv.includes('--fresh');
const id = process.argv.slice(2).find((a) => !a.startsWith('--'));
if (!id) { process.stderr.write('Name a part: node scripts/check.mjs <library>/<slug>\n'); process.exit(2); }
const part = loadPart(id);
const T0 = Date.now();
const key = fingerprint(part);
const stores = [`${part.slug}.json`, `${part.slug}-controls.json`, `${part.slug}-close.json`].map((f) => join(CACHE, 'look', f));
const allKept = !fresh && stores.every((f) => remembered(f, key));
const go = async (browser) => Promise.all([runLook(part, { fresh }, browser), runControls(part, browser, { fresh }), runLook(part, { close: true, fresh }, browser)]);
const [look, controls, close] = allKept ? await go(null) : await withBrowser(go, { limit: 240000 });
const bad = [look, controls, close].some((r) => r.code);
const out = { part: look.result.part, result: bad ? 'FAIL' : 'PASS', look: look.result, controls: controls.result, close: close.result, pictures: [look.result.sheet, controls.result.sheet, close.result.sheet, close.result.versus].filter(Boolean), seconds: Math.round((Date.now() - T0) / 1000), ...(allKept ? { cached: true } : {}) };
process.stdout.write(`${JSON.stringify(out, null, 1)}\n`);
process.exit(bad ? 1 : 0);
