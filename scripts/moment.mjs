// The moment that matters, filmed as it happens and laid out picture by picture (30 a second), so a landing, a snap or a swap can be judged.
// node scripts/moment.mjs <library>/<slug> --steps '[{"click":".mt-slug__key"}]' [--ms 1000] [--from 0.0] [--crop x,y,w,h] [--size 1240x780] [--wait 1800]
//   Films the part in its sample website. Steps are those of film.mjs: hover, click, press, type, drag, eval, wait.
//   → .cache/look/<slug>-moment.jpg (read it like a comic: left to right, six in a row, 33 ms from one to the next) and -moment.mp4
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, loadPart } from '../lib/parts.mjs';
import { sampleDoc } from '../lib/sample.mjs';

const [id, ...rest] = process.argv.slice(2), arg = {};
for (let i = 0; i < rest.length; i += 2) arg[rest[i].replace(/^--/, '')] = rest[i + 1];
const part = loadPart(id), listed = join(ROOT, 'content', 'previews.json');
const words = part.preview ?? (existsSync(listed) ? JSON.parse(readFileSync(listed, 'utf8'))[part.slug] : null) ?? {};
const dir = join(ROOT, '.cache', 'site', part.slug); mkdirSync(dir, { recursive: true }); writeFileSync(join(dir, 'index.html'), sampleDoc(part, words));
const ms = Number(arg.ms || 1000), from = Number(arg.from || 0), [w, h] = String(arg.size || '1240x780').split('x').map(Number);
const film = join(ROOT, '.cache/look', `${part.slug}-moment.mp4`), sheet = film.replace(/mp4$/, 'jpg');
process.stdout.write(execFileSync('node', [join(ROOT, 'scripts/film.mjs'), '--page', join(dir, 'index.html'), '--out', film, '--size', `${w}x${h}`, '--wait', String(arg.wait || 1800), '--steps', JSON.stringify([...JSON.parse(arg.steps || '[]'), { wait: ms + from * 1000 }])], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }));
const [cx, cy, cw, ch] = arg.crop ? arg.crop.split(',').map(Number) : [0, 0, w, h], n = Math.min(48, Math.ceil(ms / 33.33)), cols = 6;
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-ss', String(from), '-i', film, '-vf', `fps=30,crop=${cw}:${ch}:${cx}:${cy},scale=${Math.min(410, cw)}:-2,tile=${cols}x${Math.ceil(n / cols)}:padding=4`, '-frames:v', '1', '-q:v', '3', sheet]);
process.stdout.write(`${sheet}  ${n} pictures, 33 ms apart\n`);
