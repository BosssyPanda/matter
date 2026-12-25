// Does a part still have the right size when it was built while its block was flying in?
//   node scripts/moving.mjs [<slug> …]     without names: every part in public/parts
// Blocks fly, stretch and turn on this site (fitting room, intro). A part that measures itself with getBoundingClientRect() at that moment keeps the wrong size
// for good, because nothing tells it that the movement is over. This opens each part twice, once calm and once while its page is squeezed, lets go, and compares
// the size of every canvas and every line of text. Measure with the layout size instead: getComputedStyle(root).width / .height, offsetWidth, or the size a
// ResizeObserver hands over. For the width of words: divide by root.getBoundingClientRect().width / root.offsetWidth.
import { chromium } from 'playwright-core';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, turn } from './browser.mjs';

const BASE = process.env.MATTER_BASE || 'http://localhost:4401';
const files = new Set(readdirSync(join(ROOT, 'public', 'parts')).filter((f) => f.endsWith('.html')).map((f) => f.slice(0, -5)));
const all = [...new Set([...files].map((f) => f.replace(/-site$/, '')))].sort();
const address = (slug) => `${BASE}/parts/${files.has(slug) ? slug : `${slug}-site`}.html`; // some parts only exist inside a sample website
const slugs = process.argv.slice(2).length ? process.argv.slice(2) : all;
await turn('site');
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--hide-scrollbars'] });

const read = () => [...document.querySelectorAll('canvas, [data-matter] *, body *')].filter((e, i, l) => l.indexOf(e) === i).flatMap((e) => {
  if (e.tagName === 'CANVAS') return e.isConnected && e.offsetWidth ? [`canvas ${String(e.className).split(' ')[0] || ''} ${e.width}x${e.height}`] : [];
  const own = [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()); if (!own || !e.offsetWidth) return [];
  return [`text "${e.textContent.trim().slice(0, 18)}" ${parseFloat(getComputedStyle(e).fontSize).toFixed(1)}px ${e.offsetWidth} wide`];
});

let bad = 0;
for (const slug of slugs) {
  const seen = [];
  for (const squeezed of [false, true]) {
    const context = await browser.newContext({ viewport: { width: 1200, height: 700 }, reducedMotion: 'reduce' }); const page = await context.newPage();
    if (squeezed) await page.addInitScript(() => {
      const put = () => { if (!document.head || document.getElementById('squeeze')) return false; const s = document.createElement('style'); s.id = 'squeeze'; s.textContent = 'body { transform: scale(.62, 1.3) !important; transform-origin: 0 0 !important; }'; document.head.append(s); return true; };
      const seen = new MutationObserver(() => { if (put()) seen.disconnect(); }); seen.observe(document, { childList: true, subtree: true });
    });
    await page.goto(address(slug), { waitUntil: 'load' }); await page.waitForTimeout(1500);
    if (squeezed) { await page.evaluate(() => document.getElementById('squeeze')?.remove()); await page.waitForTimeout(500); }
    let lines = await page.evaluate(read);
    for (let i = 0; i < 4 && !squeezed && !lines.length; i++) { await page.waitForTimeout(700); lines = await page.evaluate(read); }
    seen.push(lines); await context.close();
  }
  const near = (a, b) => { const x = a.match(/\d+(\.\d+)?/g) || [], y = b.match(/\d+(\.\d+)?/g) || []; return a.replace(/\d+(\.\d+)?/g, '#') === b.replace(/\d+(\.\d+)?/g, '#') && x.every((v, i) => Math.abs(v - y[i]) <= Math.max(2, Math.abs(v) * 0.012)); };
  const wrong = seen[0].map((l, i) => (near(l, seen[1][i] ?? '') ? '' : `${l}  →  ${seen[1][i] ?? 'gone'}`)).filter(Boolean);
  if (wrong.length) bad++;
  process.stdout.write(`${wrong.length ? 'WRONG' : 'ok   '} ${slug} (${seen[0].length} sizes)\n${wrong.slice(0, 4).map((w) => `        ${w}\n`).join('')}`);
}
await browser.close();
process.stdout.write(bad ? `${bad} of ${slugs.length} parts keep a wrong size after moving\n` : `All ${slugs.length} parts keep their size\n`);
process.exit(bad ? 1 : 0);
