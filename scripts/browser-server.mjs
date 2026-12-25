// One shared headless Chrome for every script and agent. Started on demand by browser.mjs, closes itself after 20 idle minutes.
import { chromium } from 'playwright-core';
import { mkdirSync, statSync, writeFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const CACHE = join(dirname(fileURLToPath(import.meta.url)), '..', '.cache');
mkdirSync(CACHE, { recursive: true });
const server = await chromium.launchServer({
  channel: 'chrome', headless: true,
  args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--autoplay-policy=no-user-gesture-required', '--hide-scrollbars', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', '--disable-background-timer-throttling'],
});
const beat = join(CACHE, 'browser.beat');
writeFileSync(beat, '');
writeFileSync(join(CACHE, 'browser.json'), JSON.stringify({ ws: server.wsEndpoint(), pid: process.pid }));
const stop = async () => { rmSync(join(CACHE, 'browser.json'), { force: true }); await server.close().catch(() => {}); process.exit(0); };
server.process().on('exit', () => { rmSync(join(CACHE, 'browser.json'), { force: true }); process.exit(0); });
setInterval(() => { if (Date.now() - statSync(beat).mtimeMs > 20 * 60000) stop(); }, 60000);
process.on('SIGTERM', stop);
process.on('SIGINT', stop);
