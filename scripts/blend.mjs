// Runs one Blender job at a time for the picture studio and one for parts (8 GB of memory). node scripts/blend.mjs studio/<file>.py [arguments for the script]
import { spawn } from 'node:child_process';
import { join, resolve } from 'node:path';
import { lock, unlock, swap, CACHE } from './browser.mjs';
import { existsSync } from 'node:fs';

const [file, ...rest] = process.argv.slice(2);
if (!file) { process.stderr.write('Need a Python file\n'); process.exit(2); }
const place = join(CACHE, /studio\/parts\//.test(resolve(file)) ? 'blender-parts.lock' : 'blender.lock');
const asked = Date.now();
await lock(place, 3600000);
// While memory is short, only one Blender runs at all.
const other = join(CACHE, place.includes('parts') ? 'blender.lock' : 'blender-parts.lock');
for (const t = Date.now(); swap() > 6000 && existsSync(other) && Date.now() - t < 420000;) await new Promise((r) => setTimeout(r, 2000));
const started = Date.now();
const job = spawn('/Applications/Blender.app/Contents/MacOS/Blender', ['-b', '--factory-startup', '-P', resolve(file), '--', ...rest], { stdio: ['ignore', 'pipe', 'pipe'] });
let log = '';
const keep = (d) => { log = (log + d).slice(-60000); };
job.stdout.on('data', keep);
job.stderr.on('data', keep);
const code = await new Promise((done) => job.on('close', done));
unlock(place);
const lines = log.split('\n').filter((l) => /error|traceback|exception|warning: |^\s+File|^MATTER|Saved|NameError|TypeError|AttributeError|KeyError/i.test(l) && !/ALSA|Color management/i.test(l));
process.stdout.write(`${lines.slice(-40).join('\n')}\nwaited ${Math.round((started - asked) / 1000)}s, ran ${Math.round((Date.now() - started) / 1000)}s, exit ${code}\n`);
process.exit(/Traceback/.test(log) ? 1 : code ?? 1);
