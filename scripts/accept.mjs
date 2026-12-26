// Takes a finished part into the library after a person has looked at it: its verdict and the hint that stands under it.
// node scripts/accept.mjs <kind>/<slug> --score 8.2 --why "One plain sentence." --hint "Press a card." [--open "small thing|another"] [--near "Name of the award site it came closest to"]
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, lint, loadPart } from '../lib/parts.mjs';

const args = process.argv.slice(2), opt = (k) => { const i = args.indexOf(`--${k}`); return i < 0 ? '' : args[i + 1]; };
const part = loadPart(args[0]), { errors } = lint(part), hints = JSON.parse(readFileSync(join(ROOT, 'content/hints.json'), 'utf8'));
const bar = JSON.parse(readFileSync(join(ROOT, 'content/bar/bar.json'), 'utf8')), five = (bar[part.library] ?? bar.libraries?.[part.library] ?? []);
const names = (Array.isArray(five) ? five : five.sites ?? []).map((x) => x.name ?? x.site ?? x.title).filter(Boolean);
const wrong = [...errors, !part.std && 'no "std" in meta.json', !part.preview?.title && 'no "preview" in meta.json', !opt('why') && 'no --why', !opt('hint') && 'no --hint', !(+opt('score') >= 1) && 'no --score',
  part.library === 'layout' && !JSON.parse(readFileSync(join(ROOT, 'content/plans.json'), 'utf8'))[part.slug] && 'no plan in content/plans.json'].filter(Boolean);
if (wrong.length) { process.stdout.write(`${args[0]} is not taken in:\n- ${wrong.join('\n- ')}\n`); process.exit(1); }
hints[part.slug] = opt('hint');
writeFileSync(join(ROOT, 'content/hints.json'), `${JSON.stringify(hints, null, 2)}\n`);
const file = join(ROOT, 'generated/checked', `${part.slug}.json`), old = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
writeFileSync(file, `${JSON.stringify({ ...old, passed: true, score: +opt('score'), comparedWith: names, closest: opt('near') || old.closest || names[0] || null, failed: [], why: opt('why'), open: opt('open') ? opt('open').split('|') : [], day: new Date().toISOString().slice(0, 10) }, null, 1)}\n`);
process.stdout.write(`${args[0]} taken in with ${opt('score')}\n`);
