// Opens every page of the site at three sizes and looks for what breaks a visit.
// node scripts/smoke.mjs [--url http://localhost:4401] [--pages /,/parts] [--sizes 320x720,768x1024,1440x900]
// For each page and size: it answers, no errors in the console, one h1, nothing wider than the window, Tab shows where you are, axe finds nothing against WCAG A and AA.
// Prints one line per check, then the sum. Exit code 1 when anything failed.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { chromium } from 'playwright-core';

const arg = Object.fromEntries(process.argv.slice(2).join('\u0001').split(/(?:^|\u0001)--/).filter(Boolean).map((s) => { const [k, ...v] = s.split('\u0001'); return [k, v.join(' ') || true]; }));
const url = String(arg.url || 'http://localhost:4401').replace(/\/$/, '');
const pages = String(arg.pages || '/,/parts,/parts/pool-floor,/parts/rotary-selector,/mix,/websites,/connect').split(',');
const sizes = String(arg.sizes || '320x720,768x1024,1440x900').split(',').map((s) => s.split('x').map(Number));
const axe = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
const say = (s) => process.stdout.write(`${s}\n`);
let good = 0; const bad = [];
const check = (name, ok, more = '') => { if (ok) good += 1; else bad.push(`${name}${more ? `: ${more}` : ''}`); say(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok || !more ? '' : `: ${more}`}`); };

const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--mute-audio', '--disable-extensions'] });
const walkOnly = process.argv.includes('--walk'); // only the walk through the links
for (const [w, h] of walkOnly ? [] : sizes) for (const path of pages) {
  const page = await browser.newPage({ viewport: { width: w, height: h } }); const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 160)); }); page.on('pageerror', (e) => errors.push(String(e.message).slice(0, 160)));
  const at = `${path} at ${w}`;
  try {
    const answer = await page.goto(url + path, { waitUntil: 'load', timeout: 60000 }); check(`${at}: answers`, answer?.status() === 200, String(answer?.status()));
    if (answer?.status() !== 200) { await page.close(); continue; }
    await page.waitForTimeout(2500);
    const seen = await page.evaluate(() => ({ h1: document.querySelectorAll('h1').length, wide: document.documentElement.scrollWidth - innerWidth, title: document.title, lang: document.documentElement.lang }));
    check(`${at}: one h1, a title, a language`, seen.h1 === 1 && seen.title.length > 3 && !!seen.lang, JSON.stringify(seen));
    check(`${at}: nothing wider than the window`, seen.wide <= 1, `${seen.wide} px too wide`);
    await page.keyboard.press('Tab');
    const focus = await page.evaluate(() => { const e = document.activeElement; if (!e || e === document.body) return null; const s = getComputedStyle(e); return { who: e.tagName + (e.getAttribute('aria-label') || e.textContent || '').trim().slice(0, 30), ring: s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) >= 2 }; });
    check(`${at}: Tab shows where you are`, !!focus && (focus.ring || focus.who.startsWith('IFRAME')), JSON.stringify(focus));
    await page.evaluate(axe);
    const found = await page.evaluate(() => window.axe.run({ exclude: [['iframe']] }, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'], iframes: false }).then((r) => r.violations.map((v) => `${v.id} (${v.impact}) x${v.nodes.length} ${v.nodes[0].target.join(' ')}`)));
    check(`${at}: axe, WCAG A and AA`, found.length === 0, found.join(' | '));
    check(`${at}: no errors in the console`, errors.length === 0, [...new Set(errors)].slice(0, 3).join(' | '));
  } catch (e) { check(`${at}: visit`, false, String(e.message).split('\n')[0]); }
  await page.close();
}
// A page keeps the style sheets of the pages visited before it. So every page is also reached by pressing links, after all the others, and has to stand
// exactly as when it is opened directly (this once pushed the code panel of a part page under the list beside it).
{
  const boxes = (page) => page.evaluate(() => { const o = {}, seen = {}; document.querySelectorAll('body *').forEach((e) => { if (e.closest('svg, [aria-live], canvas')) return; const r = e.getBoundingClientRect(); if (r.width < 2 || r.height < 2) return; const k = `${e.tagName}.${String(e.className).trim().replace(/\s+/g, '.')}`; seen[k] = (seen[k] || 0) + 1; const s = getComputedStyle(e); o[`${k} ${seen[k]}`] = [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height), parseFloat(s.fontSize), s.color, s.backgroundColor, s.position]; }); return o; });
  const bar = (name) => async (page) => { await page.locator(`header a:has-text("${name}"), nav a:has-text("${name}")`).first().click(); };
  const code = async (page) => { await page.locator('button:visible').filter({ hasText: /Take the/ }).first().click(); await page.waitForTimeout(2200); };
  const own = async (page) => { await bar('Parts')(page); await page.waitForTimeout(3500); await page.locator('button:has-text("Controls")').first().click(); await page.waitForTimeout(2500); await page.locator('a:has-text("Its page")').first().click(); };
  const open = async () => (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  const walker = await open(); walker.setDefaultTimeout(8000); await walker.goto(`${url}/`, { waitUntil: 'load' }); await walker.waitForTimeout(3000);
  for (const go of [(page) => page.locator('a#go').first().click(), bar('Websites'), bar('Connect'), own]) { await go(walker).catch((e) => check('walk through the site', false, String(e.message).split('\n')[0])); await walker.waitForTimeout(3000); }
  for (const [name, path, go, after] of [['a part page, turned over', '/parts/scale-basket', null, code], ['the map', '/parts', bar('Parts')], ['websites', '/websites', bar('Websites')], ['connect', '/connect', bar('Connect')], ['the fitting room', '/mix', bar('Mix')], ['home', '/', bar('MATTER')]]) {
    try {
      if (go) await go(walker); await walker.waitForTimeout(5000); await walker.mouse.move(3, 450); if (after) await after(walker);
      const direct = await open(); direct.setDefaultTimeout(8000); await direct.goto(url + path, { waitUntil: 'load' }); await direct.waitForTimeout(5000); await direct.mouse.move(3, 450); if (after) await after(direct);
      const [A, Z] = [await boxes(direct), await boxes(walker)]; const off = Object.entries(A).filter(([k, v]) => !Z[k] || v.some((x, i) => (typeof x === 'number' ? Math.abs(x - Z[k][i]) > 3 : x !== Z[k][i])));
      check(`${name}: looks the same reached by links and opened directly`, off.length <= Object.keys(A).length * 0.01, `${off.length} of ${Object.keys(A).length} differ: ${off.slice(0, 4).map(([k, v]) => `${k.slice(0, 40)} ${v.join(',')} / ${(Z[k] || ['missing']).join(',')}`).join(' | ')}`);
      await direct.close();
    } catch (e) { check(`${name}: reached by links`, false, String(e.message).split('\n')[0]); }
  }
  await walker.close();
}
// The code people take away has to run outside MATTER. It is taken with real clicks from the site under test, because a finished build is not the
// same program as the development one: it shrinks and renames things, and once that ended up in the copied code.
if (!walkOnly) {
  const { default: esbuild } = await import('esbuild'); const { pack } = await import('../lib/outfit.mjs'); const { readFileSync } = await import('node:fs');
  const site = JSON.parse(readFileSync(new URL('../content/websites.json', import.meta.url), 'utf8'))[0]; const errors = [];
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, permissions: ['clipboard-read', 'clipboard-write'] }); const page = await ctx.newPage();
  try {
    await page.goto(`${url}/mix#o=${pack(site)}`, { waitUntil: 'load', timeout: 60000 }); await page.waitForTimeout(2500);
    await page.locator('button:has-text("Take the code")').first().click(); await page.waitForTimeout(1200);
    const take = async () => { await page.locator('button.copy:visible').first().click(); await page.waitForTimeout(250); return page.evaluate(() => navigator.clipboard.readText()); };
    await page.locator('button:visible:text-is("Plain")').first().click(); await page.waitForTimeout(700); const plain = await take();
    await page.locator('button:visible:text-is("React")').first().click(); await page.waitForTimeout(900); const jsx = await take();
    const other = await ctx.newPage(); other.on('pageerror', (e) => errors.push(String(e.message).slice(0, 160)));
    await other.route('**/copied.html', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: plain })); await other.goto(`${url}/copied.html`, { waitUntil: 'load', timeout: 60000 }); await other.waitForTimeout(3500);
    const blocks = await other.locator('.matter-cell').count(); check('copied website, plain: opens and runs by itself', blocks >= 6 && errors.length === 0, `${blocks} blocks ${errors.join(' | ')}`);
    const wrong = await esbuild.transform(jsx, { loader: 'jsx', logLevel: 'silent' }).then(() => '', (e) => e.errors?.[0]?.text || String(e)); check('copied website, React: is correct code', jsx.includes('export default function') && !wrong, wrong);
  } catch (e) { check('copied website', false, String(e.message).split('\n')[0]); }
  await ctx.close();
}
await browser.close();
say(`\n${good} passed, ${bad.length} failed`); if (bad.length) { say(bad.map((b) => `- ${b}`).join('\n')); process.exitCode = 1; }
