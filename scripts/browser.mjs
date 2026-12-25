// Shared browser access with a small queue: a few checks at a time, or one alone when speed is being measured.
import { chromium } from 'playwright-core';
import sharp from 'sharp';
import { spawn, execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, utimesSync, writeFileSync, openSync, statSync, statfsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const CACHE = join(ROOT, '.cache');
/** Set MATTER_TIME=1 to see where the seconds go. */
const T0 = Date.now();
export const lap = (name) => { if (process.env.MATTER_TIME) process.stderr.write(`  [${((Date.now() - T0) / 1000).toFixed(2)}s] ${name}\n`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
mkdirSync(join(CACHE, 'slots'), { recursive: true });

const alive = (dir) => { try { process.kill(Number(readFileSync(join(dir, 'pid'), 'utf8')), 0); return true; } catch { return false; } };
const take = (dir) => { try { mkdirSync(dir); writeFileSync(join(dir, 'pid'), String(process.pid)); return true; } catch { return false; } };
const mine = (dir) => { try { return readFileSync(join(dir, 'pid'), 'utf8') === String(process.pid); } catch { return false; } };
const held = new Set();
const release = () => { for (const d of held) if (mine(d)) rmSync(d, { recursive: true, force: true }); held.clear(); };
process.on('exit', release);
process.on('SIGINT', () => process.exit(130));
process.on('SIGTERM', () => process.exit(143));

/** Waits for a lock folder; clears it when its owner has died. */
export async function lock(dir, maxMs = 900000) {
  const start = Date.now();
  for (;;) {
    if (take(dir)) { held.add(dir); return; }
    if (!alive(dir)) { await sleep(300); if (!alive(dir)) rmSync(dir, { recursive: true, force: true }); continue; }
    if (Date.now() - start > maxMs) throw new Error(`Still busy after ${Math.round(maxMs / 60000)} minutes: ${dir}`);
    await sleep(150 + Math.random() * 150);
  }
}
export const unlock = (dir) => { if (mine(dir)) rmSync(dir, { recursive: true, force: true }); held.delete(dir); };

/** How many checks each kind of work may run at once. Change .cache/lanes.json while things run. */
const lanes = () => { try { return JSON.parse(readFileSync(join(CACHE, 'lanes.json'), 'utf8')); } catch { return { study: 1, parts: 2, site: 1 }; } };

/** Megabytes of memory pushed out to the disk. Too much of it slows everything and eats disk space. */
let swapAt = 0, swapMb = 0;
export const swap = () => { if (Date.now() - swapAt > 4000) { swapAt = Date.now(); try { swapMb = parseFloat(execFileSync('/usr/sbin/sysctl', ['-n', 'vm.swapusage'], { encoding: 'utf8' }).match(/used = ([\d.]+)M/)[1]); } catch { swapMb = 0; } } return swapMb; };

/** How tight it is on this Mac: its own signal for memory (1 calm, 2 tight, 4 critical) and the free space on the disk, because full memory spills onto it. */
let tightAt = 0, tight = 1;
const pressure = () => { if (Date.now() - tightAt > 3000) { tightAt = Date.now(); try { const free = statfsSync('/'); tight = Math.max(Number(execFileSync('/usr/sbin/sysctl', ['-n', 'kern.memorystatus_vm_pressure_level'], { encoding: 'utf8' })) || 1, (free.bavail * free.bsize) / 2 ** 30 < 40 || swap() > 6000 ? 2 : 1); } catch { tight = 2; } } return tight; };
/** How many heavy programs (checks, own browsers, 3D renders) may run at once, all lanes together. */
const most = () => (pressure() >= 4 ? 1 : pressure() >= 2 ? 2 : 4);
/** A place held for more than ten minutes belongs to a program that hangs: it does not count any more. */
const working = (d) => { try { return alive(d) && Date.now() - statSync(d).mtimeMs < 600000; } catch { return false; } };
const busy = () => { const all = join(CACHE, 'slots'); let n = 0; for (const d of readdirSync(all)) if (/-\d+$/.test(d) && working(join(all, d))) n++; return n; };

/** Everybody who waits for a lane leaves a ticket with a time stamp; the oldest alive ticket goes first, and a ticket knows how many are ahead. */
const WAIT_LIMIT = 420000;
async function slot(alone, lane, first = false) {
  const quiet = join(CACHE, 'slots', 'alone');
  if (alone) {
    await lock(quiet, WAIT_LIMIT);
    for (const [name, n] of Object.entries(lanes())) for (let i = 0; i < n; i++) await lock(join(CACHE, 'slots', `${name}-${i}`), WAIT_LIMIT);
    return;
  }
  const start = Date.now();
  const tickets = join(CACHE, 'slots', `queue-${lane}`); mkdirSync(tickets, { recursive: true });
  const mineName = `${String(first ? start - 900000 : start).padStart(14, '0')}-${process.pid}`; writeFileSync(join(tickets, mineName), '');
  const stale = (f) => { try { process.kill(Number(f.split('-')[1]), 0); return false; } catch { return true; } };
  const ahead = () => { let n = 0; for (const f of readdirSync(tickets)) { if (f < mineName) { if (stale(f)) rmSync(join(tickets, f), { force: true }); else n++; } } return n; };
  let told = -1, toldAt = 0;
  try {
    for (;;) {
      const before = ahead();
      if (before === 0 && (!existsSync(quiet) || !alive(quiet)) && busy() < most()) {
        for (let i = 0; i < (lanes()[lane] ?? 1); i++) { const d = join(CACHE, 'slots', `${lane}-${i}`); if (take(d)) { held.add(d); process.env.MATTER_TURN = lane; return; } if (!working(d)) rmSync(d, { recursive: true, force: true }); }
      }
      if (Date.now() - start > WAIT_LIMIT) throw new Error(`Gave up after ${WAIT_LIMIT / 1000} seconds in the queue (${before} checks ahead, swap ${Math.round(swap())} MB). The Mac is busy: run it again in a minute, nothing is broken.`);
      if (Date.now() - start > 1500 && (before !== told || Date.now() - toldAt > 20000)) { process.stderr.write(`Waiting in the queue: ${before} ahead of this check${before ? '' : pressure() > 1 ? ' (memory is nearly full, so fewer checks run at once)' : ' (all places are busy)'}, waited ${Math.round((Date.now() - start) / 1000)} s. Do not add sleep, it will start by itself.\n`); told = before; toldAt = Date.now(); }
      await sleep(120 + Math.random() * 120);
    }
  } finally { rmSync(join(tickets, mineName), { force: true }); }
}

/** For tools that start a browser of their own (shoot.mjs, film.mjs): wait for a place, keep it until the program ends. */
export const turn = async (lane = 'site') => {
  if (held.size || process.env.MATTER_TURN) return;
  const words = process.argv.join(' ');
  const forFounder = /\/choices\/|sites-\d/.test(words); // somebody waits for these: they go first
  await slot(/film\.mjs/.test(words) && /\/choices\/|\/evidence\//.test(words), lane, forFounder); // a film to keep is taken with nothing else running
  process.env.MATTER_TURN = lane;
};

async function connect() {
  const file = join(CACHE, 'browser.json');
  for (let tries = 0; tries < 3; tries++) {
    if (existsSync(file)) { try { return await chromium.connect(JSON.parse(readFileSync(file, 'utf8')).ws, { timeout: 8000 }); } catch { rmSync(file, { force: true }); } }
    const start = join(CACHE, 'browser.start');
    await lock(start, 60000);
    try {
      if (!existsSync(file)) {
        const log = openSync(join(CACHE, 'browser.log'), 'a');
        spawn(process.execPath, [join(ROOT, 'scripts', 'browser-server.mjs')], { detached: true, stdio: ['ignore', log, log] }).unref();
        for (let i = 0; i < 100 && !existsSync(file); i++) await sleep(150);
      }
    } finally { unlock(start); }
  }
  throw new Error('Could not start the shared Chrome. See .cache/browser.log');
}

/** Runs fn(browser) while holding a place in the queue. Gives up with a clear message after 150 s of waiting, and 150 s (or `limit`) of running. */
export async function withBrowser(fn, { alone = false, lane = 'parts', limit = 150000 } = {}) {
  await slot(alone, lane); lap('queue passed');
  let browser; let dog;
  try {
    browser = await connect(); lap('connected');
    try { utimesSync(join(CACHE, 'browser.beat'), new Date(), new Date()); } catch { /* the server writes it on start */ }
    const timeout = new Promise((_, no) => { dog = setTimeout(() => no(new Error(`This check ran longer than ${limit / 1000} seconds and was stopped (the Mac is probably overloaded). Run it again; nothing in the part is judged by this.`)), limit); });
    return await Promise.race([fn(browser), timeout]);
  } finally { clearTimeout(dog); await browser?.close().catch(() => {}); release(); }
}

/** At most `n` pages of one check are open at the same time. */
export const limitPages = (n) => { let free = n; const line = []; return { async get() { if (free > 0) { free--; return; } await new Promise((r) => line.push(r)); }, put() { const next = line.shift(); if (next) next(); else free++; } }; };

/** All tabs of one run share this: at most 4 pages are open at the same time, whatever mix of checks runs. */
export const pagePool = limitPages(4);

/** Waits until the picture has stopped changing for `hold` ms (and at least `least` ms have passed), at most `max` ms. */
export async function settled(page, max, hold = 700, least = 0) {
  const t0 = Date.now(); let prev = null; let still = Date.now();
  while (Date.now() - t0 < max) {
    const raw = await sharp(await page.screenshot({ scale: 'css', type: 'jpeg', quality: 40, timeout: 15000 })).resize(64, 40, { fit: 'fill' }).greyscale().raw().toBuffer();
    if (prev) { let s = 0; for (let i = 0; i < raw.length; i++) s += Math.abs(raw[i] - prev[i]); if ((s / raw.length / 255) * 100 > 0.15) still = Date.now(); else if (Date.now() - still >= hold && Date.now() - t0 >= least) return; }
    prev = raw; await page.waitForTimeout(70);
  }
}

/** Frames of whatever `run` does, picked evenly over `ms`. Returns jpeg buffers. Every third frame is enough and keeps the page fast. */
export async function filmstrip(page, run, { ms = 900, frames = 6 } = {}) {
  const cdp = await page.context().newCDPSession(page);
  const got = [];
  cdp.on('Page.screencastFrame', (e) => { got.push({ t: e.metadata.timestamp * 1000, data: e.data }); cdp.send('Page.screencastFrameAck', { sessionId: e.sessionId }).catch(() => {}); });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 72, everyNthFrame: 3, maxWidth: 1000, maxHeight: 1000 });
  await page.waitForTimeout(80);
  const t0 = Date.now();
  await run?.();
  const spent = Date.now() - t0;
  await page.waitForTimeout(Math.max(120, ms - spent));
  await cdp.send('Page.stopScreencast');
  await cdp.detach();
  const total = Date.now() - t0;
  const out = [];
  for (let i = 0; i < frames; i++) {
    const want = t0 + (total * (i + 0.35)) / frames;
    const best = got.reduce((a, f) => (Math.abs(f.t - want) < Math.abs((a?.t ?? Infinity) - want) ? f : a), null);
    if (best) out.push({ at: Math.round(best.t - t0), buf: Buffer.from(best.data, 'base64') });
  }
  return { frames: out, seen: got.length };
}
