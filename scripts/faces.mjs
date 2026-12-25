// Takes a photograph of every finished website (content/websites.json) for the wall on /websites: a website that sleeps there shows it until it is pointed at.
// node scripts/faces.mjs [slug …] [--url http://localhost:4401]
// Writes public/assets/websites/<slug>.webp: the first 1900 px of the page at 1280 px wide (the width the wall runs it at), saved at 960 px wide.
import { mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { chromium } from 'playwright-core';
import { pack } from '../lib/outfit.mjs';

const args = process.argv.slice(2); const at = args.indexOf('--url');
const url = at >= 0 ? args.splice(at, 2)[1] : 'http://localhost:4401';
const ROOT = join(import.meta.dirname, '..'); const out = join(ROOT, 'public', 'assets', 'websites'); mkdirSync(out, { recursive: true });
const sites = JSON.parse(readFileSync(join(ROOT, 'content', 'websites.json'), 'utf8')).filter((w) => !args.length || args.includes(w.slug));
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--hide-scrollbars'] });
for (const w of sites) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 820 } }); const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${url}/wear.html#${pack(w)}`, { waitUntil: 'load' }); await page.waitForTimeout(5500);
  const shot = await page.screenshot({ fullPage: true, type: 'png' });
  const high = (await sharp(shot).metadata()).height;
  const file = join(out, `${w.slug}.webp`);
  writeFileSync(file, await sharp(shot).extract({ left: 0, top: 0, width: 1280, height: Math.min(1900, high) }).resize({ width: 960 }).webp({ quality: 72 }).toBuffer());
  process.stdout.write(`${w.slug} ${Math.round(statSync(file).size / 1024)} KB${errors.length ? ` errors: ${errors.join(' | ')}` : ''}\n`);
  await page.close();
}
await browser.close();
