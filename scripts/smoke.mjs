// Opens the site like a visitor and looks for what breaks a visit. The site has to run, best as the finished build (it shrinks and renames things, so it can break where the development version works).
// node scripts/smoke.mjs [--url http://localhost:4401] [--only pages,plain,walk,links,copies] [--sizes 320x720,768x1024,1440x900] [--pages /,/parts]
//   pages   every kind of screen at three sizes: it answers, one title, nothing wider than the window, Tab shows where you are, axe finds nothing against WCAG A and AA, no errors
//   plain   the same addresses without scripts: real words and links, no errors
//   walk    a visit with real clicks, from the entrance to the copied code, and all the way back with the Back button
//   links   addresses that were given out before, and addresses that lead nowhere
//   copies  the code of a finished website, taken with real clicks, runs outside MATTER
// Prints one line per check, then the sum. Exit code 1 when anything failed. The five groups can run side by side.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { chromium } from 'playwright-core';

const arg = Object.fromEntries(process.argv.slice(2).join('\u0001').split(/(?:^|\u0001)--/).filter(Boolean).map((s) => { const [k, ...v] = s.split('\u0001'); return [k, v.join(' ') || true]; }));
const url = String(arg.url || 'http://localhost:4401').replace(/\/$/, ''), only = String(arg.only || 'pages,plain,walk,links,copies').split(',');
const sizes = String(arg.sizes || '320x720,768x1024,1440x900').split(',').map((s) => s.split('x').map(Number));
const PAGES = String(arg.pages || '/,/parts,/parts/sections,/parts/pool-floor,/parts/scale-basket/open,/parts/awning/code,/mix/start,/mix#wear=awning,/websites,/websites/all,/websites/pair/stair-towers+farm-shop,/websites/winners,/websites/winners/all,/connect').split(',');
const site = JSON.parse(readFileSync(new URL('../content/websites.json', import.meta.url), 'utf8'))[0];
const say = (s) => process.stdout.write(`${s}\n`), bad = [];
let good = 0;
const check = (name, ok, more = '') => {
  if (ok) good += 1; else bad.push(`${name}${more ? `: ${more}` : ''}`);
  say(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok || !more ? '' : `: ${more}`}`);
};
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--disable-extensions'] });
/** A new window that collects its errors. */
const open = async (more = {}) => {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, permissions: ['clipboard-read', 'clipboard-write'], ...more }), page = await ctx.newPage(), errors = [];
  page.setDefaultTimeout(12000);
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text().slice(0, 160)));
  page.on('pageerror', (e) => errors.push(String(e.message).slice(0, 160)));
  return { page, errors, close: () => ctx.close() };
};
/** Waits until the screen stands: its words are there and nothing moves any more. */
const still = async (page) => {
  await page.waitForFunction(() => {
    const w = document.querySelector('#words .w:not(.off)'), quiet = w?.classList.contains('on') && !(globalThis.matter?.state.moving > 0);
    globalThis.quietSince = quiet ? globalThis.quietSince ?? performance.now() : null;
    return quiet && performance.now() - globalThis.quietSince > 350;
  }, null, { timeout: 20000, polling: 50 });
};
const title = (page) => page.evaluate(() => document.querySelector('#words .w:not(.off) h1')?.innerText.trim() ?? '');
const path = (page) => page.evaluate(() => location.pathname + location.hash);

if (only.includes('pages')) {
  const axe = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
  for (const [w, h] of sizes) for (const at of PAGES) {
    const { page, errors, close } = await open({ viewport: { width: w, height: h }, hasTouch: w < 700, isMobile: w < 700 }), name = `${at} at ${w}`;
    try {
      const answer = await page.goto(url + at, { waitUntil: 'load', timeout: 60000 });
      check(`${name}: answers`, answer.status() === 200, String(answer.status()));
      await still(page);
      const seen = await page.evaluate(() => ({ h1: [...document.querySelectorAll('h1')].filter((e) => e.checkVisibility()).length, wide: document.documentElement.scrollWidth - innerWidth, title: document.title, lang: document.documentElement.lang, awake: document.documentElement.classList.contains('awake'), said: document.querySelector('#said').textContent.length > 3 }));
      check(`${name}: one title, a name, a language, and it says where you are`, seen.h1 === 1 && seen.title.length > 3 && !!seen.lang && seen.awake && seen.said, JSON.stringify(seen));
      check(`${name}: nothing wider than the window`, seen.wide <= 1, `${seen.wide} px too wide`);
      const words = await page.evaluate(() => [...document.querySelectorAll('#words .w:not(.off) :is(h1, p, a, button, code, label, output, small, span)')].filter((e) => e.checkVisibility() && e.textContent.trim() && !e.closest('.set, .sheet')).map((e) => [e.textContent.trim().slice(0, 30), e.getBoundingClientRect()]).filter(([, r]) => r.width && (r.right > innerWidth + 2 || r.left < -2)).map(([t]) => t));
      check(`${name}: every word is inside the window`, !words.length, words.join(' | '));
      await page.keyboard.press('Tab');
      const focus = await page.evaluate(() => { const e = document.activeElement; if (!e || e === document.body) return null; const s = getComputedStyle(e); return { who: e.tagName + (e.getAttribute('aria-label') || e.textContent || '').trim().slice(0, 30), ring: s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) >= 2 }; });
      check(`${name}: Tab shows where you are`, !!focus?.ring, JSON.stringify(focus));
      await page.evaluate(axe);
      const found = await page.evaluate(() => globalThis.axe.run({ exclude: [['iframe']] }, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'], iframes: false }).then((r) => r.violations.map((v) => `${v.id} (${v.impact}) x${v.nodes.length} ${v.nodes[0].target.join(' ')}`)));
      check(`${name}: axe, WCAG A and AA`, !found.length, found.join(' | '));
      check(`${name}: no errors in the console`, !errors.length, [...new Set(errors)].slice(0, 3).join(' | '));
    } catch (e) { check(`${name}: visit`, false, String(e.message).split('\n')[0]); }
    await close();
  }
}

if (only.includes('plain')) for (const at of [...PAGES.filter((p) => !p.includes('#')), '/mix']) {
  const { page, errors, close } = await open({ viewport: { width: 320, height: 720 }, javaScriptEnabled: false });
  await page.goto(url + at, { waitUntil: 'load', timeout: 60000 });
  const box = page.locator('#plain'), text = await box.innerText().catch(() => ''), links = await box.locator('main a, nav a').count(), wide = await page.locator('#plain h1').evaluate((e) => e.getBoundingClientRect().right).catch(() => 999);
  check(`${at} without scripts: words and links`, text.length > 60 && links >= 5 && wide <= 320 && !errors.length, JSON.stringify({ letters: text.length, links, wide, errors }));
  await close();
}

if (only.includes('walk')) {
  const { page, errors, close } = await open();
  const lake = JSON.parse(readFileSync(new URL('../generated/lake.json', import.meta.url), 'utf8')), kindOf = (p) => lake.kinds[p.kind], menu = lake.parts.find((p) => kindOf(p).id === 'navigation'), other = lake.parts.find((p) => p.slug === 'raked-sand'), // names change when a part is drawn again, addresses do not
     website = (slug) => lake.parts.some((p) => p.slug === slug && !kindOf(p).app);
  const tap = async (label) => { await page.locator(`#hits .hit[aria-label="${label}"]`).click(); await still(page); };
  const pull = async (name) => { await page.locator(`#marks .mk[aria-label="${name}"]`).click(); await still(page); };
  const press = async (text) => { await page.locator(`#words .w:not(.off) :is(a, button):text-is("${text}")`).first().click(); await still(page); };
  const stands = async (what, t, p) => { const [a, b] = [await title(page), await path(page)]; check(`walk: ${what}`, (t === null || a === t) && (p instanceof RegExp ? p.test(b) : b === p), `${a} at ${b}`); };
  const frame = () => page.evaluate(() => { const f = [...document.querySelectorAll('#live iframe')].filter((x) => x.style.visibility === 'visible'); return f.map((x) => x.contentWindow.location.pathname).join(); });
  const step = async (what, f) => { try { await f(); } catch (e) { check(`walk: ${what}`, false, String(e.message).split('\n')[0]); } };
  await page.goto(`${url}/`, { waitUntil: 'load', timeout: 60000 });
  await step('the entrance', async () => {
    await page.waitForFunction(() => document.body.classList.contains('shout'), null, { timeout: 20000 });
    check('walk: the entrance says how many parts there are', /^\d+ website parts\.$/.test(await page.locator('#shout').innerText()));
    await still(page);
    await stands('after it the first part stands there', 'Pool floor', '/');
    await page.waitForTimeout(900);
    check('walk: the first part runs', (await frame()) === '/parts/pool-floor-site.html', await frame());
  });
  await step('the row', async () => { await tap(other.name); await stands('a tap in the row brings that part', other.name, '/parts/raked-sand'); });
  await step('a bookmark', async () => { await pull('Navigation'); await stands('a bookmark brings the first part of its kind', menu.name, `/parts/${menu.slug}`); });
  await step('stepping back', async () => { await pull('Navigation'); await stands('the open bookmark shows the whole kind', 'Navigation', '/parts/navigation'); await tap('Awning'); await stands('a tap there brings the part', 'Awning', '/parts/awning'); });
  await step('all parts', async () => { await page.locator('#top a:text-is("Parts")').click(); await still(page); await stands('Parts shows everything', /\d/.test(await title(page)) ? await title(page) : '', '/parts'); const far = await page.locator('#hits .hit[aria-label$=", Layout"]').nth(1).getAttribute('aria-label'); await tap(far); await stands('a tap there brings the part', far.replace(', Layout', ''), /^\/parts\/[a-z-]+$/); });
  await step('settings', async () => {
    await page.goto(`${url}/parts/pool-floor`, { waitUntil: 'load' });
    await still(page);
    await press('Open it');
    await stands('Open it brings the settings', 'Pool floor', '/parts/pool-floor/open');
    await page.locator('.set input[type="range"], .set input[type="color"]').first().waitFor();
    const key = await page.evaluate(() => { const i = document.querySelector('.set input[type="color"]'); i.value = '#d94f2b'; i.dispatchEvent(new Event('input', { bubbles: true })); return i.dataset.k; });
    await page.waitForTimeout(700);
    check('walk: a setting stands in the address', (await path(page)) === `/parts/pool-floor/open#${key}=d94f2b`, await path(page));
    const worn = () => page.evaluate((k) => document.querySelector('#live iframe').contentWindow.__matter?.length + JSON.stringify(document.querySelector(`.set [data-k="${k}"]`).value), key);
    check('walk: the reset key is there', await page.locator('.reset').isVisible());
    await page.reload({ waitUntil: 'load' });
    await still(page);
    await page.locator('.set input[type="color"]').first().waitFor();
    check('walk: after a reload the setting is still there', (await worn()).includes('#d94f2b'), await worn());
    await press('Take the code');
    await stands('Take the code brings the sheet', 'Pool floor', `/parts/pool-floor/code#${key}=d94f2b`);
    await page.locator('.sheet pre').waitFor();
    await page.locator('.sheet .copy').click();
    const plain = await page.evaluate(() => navigator.clipboard.readText());
    check('walk: the copied code carries the setting', plain.startsWith('<!doctype html>') && plain.toLowerCase().includes('d94f2b'), plain.slice(0, 80));
    await page.locator('.sheet [data-s="react"]').click();
    await page.locator('.files button').first().waitFor();
    check('walk: React gives two files', (await page.locator('.files button').count()) === 2);
    await page.goBack();
    await still(page);
    await page.locator('.reset').click();
    await page.waitForTimeout(500);
    check('walk: "As it came" takes the setting back', (await path(page)) === '/parts/pool-floor/open' && !(await page.locator('.reset').isVisible()), await path(page));
  });
  await step('the fitting room', async () => {
    await press('Wear it');
    await stands('Wear it puts the part on a website', null, /^\/mix\/backgrounds#o=.*ba:pool-floor/);
    await page.waitForFunction(() => [...document.querySelectorAll('#live iframe')].some((f) => f.style.visibility === 'visible' && f.contentWindow.location.pathname === '/wear.html'), null, { timeout: 15000 });
    const on = (name) => page.locator(`#hits .hit[aria-label="${name}"]`).getAttribute('aria-pressed'), worn = () => page.evaluate(() => [...document.querySelectorAll('#live iframe')].find((f) => f.style.visibility === 'visible').contentDocument.querySelector('.mt-raked-sand, [class*="mt-raked-sand"]') !== null);
    check('walk: it is marked as worn', (await on('Pool floor')) === 'true');
    await page.locator(`#hits .hit[aria-label="${other.name}"]`).click();
    await page.waitForTimeout(1900);
    check('walk: tap it, and the website wears it', (await on(other.name)) === 'true' && (await on('Pool floor')) === 'false' && (await path(page)).includes('ba:raked-sand') && (await worn()), await path(page));
    await page.locator(`#hits .hit[aria-label="${other.name}"]`).click();
    await page.waitForTimeout(1900);
    check('walk: tap it again, and it comes off', (await on(other.name)) === 'false' && !(await path(page)).includes('ba:'), await path(page));
    await pull('Type');
    await tap('Wood type broadside').catch(() => {});
    const kept = await path(page);
    await page.goto(`${url}/mix`, { waitUntil: 'load' });
    await still(page);
    check('walk: the website is remembered', (await path(page)).split('#')[1] === kept.split('#')[1], `${await path(page)} / ${kept}`);
    await press('See it alone');
    await stands('See it alone fills the window', null, /^\/mix\/alone#o=/);
    await page.locator('.hang').click();
    await still(page);
    await stands('and Back leads back', null, /^\/mix\/type#o=/);
  });
  await step('websites', async () => {
    await page.locator('#top a:text-is("Websites")').click();
    await still(page);
    await stands('Websites brings a finished website', site.name, '/websites');
    await tap('Ice swimming');
    await stands('a tap in the row brings the next one', 'Ice swimming', '/websites/ice-swimming');
    await press('Pair it');
    await stands('Pair it makes two into one', null, /^\/websites\/pair\/ice-swimming\+/);
    await pull('Type');
    check('walk: a pulled bookmark turns pale', await page.evaluate(() => globalThis.matter ? matter.tabs.get('k:type').look === 'away' : true));
    await page.goto(`${url}/websites`, { waitUntil: 'load' });
    await still(page);
    await pull('Award winners');
    await stands('the award winners stand behind their own bookmark', null, '/websites/winners');
    check('walk: every winner is linked, in a new window', (await page.locator('.half .key').getAttribute('target')) === '_blank');
  });
  await step('connect', async () => {
    await page.locator('#top a:text-is("Connect")').click();
    await still(page);
    check('walk: Connect shows the address this site runs on', (await page.locator('.addr code').innerText()) === `${url}/mcp`, await page.locator('.addr code').innerText());
    await page.waitForFunction(() => document.querySelector('.w:not(.off) .cap small')?.textContent.length > 3, null, { timeout: 15000 });
    check('walk: the connector answers with a part', !/did not/.test(await page.locator('.w:not(.off) .cap small').last().innerText()), await page.locator('.w:not(.off) .cap small').last().innerText());
    await page.goBack();
    await still(page);
    await stands('Back leads back', null, '/websites/winners');
    await page.goBack();
    await still(page);
    await stands('and back again', site.name, '/websites');
  });
  await step('the app side', async () => {
    await page.goto(`${url}/parts`, { waitUntil: 'load' });
    await still(page);
    if (!(await page.locator('#marks .mk[aria-label="App parts"]').count())) return;
    await pull('App parts');
    await stands('the pale bookmark leads to the app parts', null, '/parts/app');
    check('walk: and says how many there are', /^\d+ app parts\.$/.test(await title(page)), await title(page));
    await pull('Dates');
    await stands('a bookmark there shows a kind', 'Dates', '/parts/dates');
    await tap('Time picker');
    await stands('a tap brings the part', 'Time picker', '/parts/time-picker');
    await page.waitForFunction(() => [...document.querySelectorAll('#live iframe')].some((f) => f.style.visibility === 'visible' && f.contentWindow.location.pathname === '/parts/time-picker-site.html'), null, { timeout: 15000 });
    check('walk: an app part is not offered to a website', (await page.locator('#words .w:not(.off) :is(a, button):text-is("Wear it")').count()) === 0);
    await press('Open it');
    await stands('Open it brings its settings', 'Time picker', '/parts/time-picker/open');
    const box = page.locator('.set input[type="text"], .set textarea').first();
    await box.fill('Opens at');
    await page.waitForTimeout(700);
    check('walk: a setting reaches the running part', await page.evaluate(() => [...document.querySelectorAll('#live iframe')].find((f) => f.style.visibility === 'visible').contentDocument.body.innerText.includes('Opens at')));
    await press('Take the code');
    await page.locator('.sheet pre').waitFor();
    await page.locator('.sheet .copy').click();
    const code = await page.evaluate(() => navigator.clipboard.readText());
    check('walk: its code carries the setting and nothing of ours', code.startsWith('<!doctype html>') && code.includes('Opens at') && !/@keys|from 'keys'|\{\{icon/.test(code), code.slice(0, 80));
    await page.goto(`${url}/parts/event-calendar/open`, { waitUntil: 'load' });
    await still(page);
    await page.locator('.set button:text-is("Words")').click();
    const long = page.locator('.set textarea').first(), all = await long.inputValue();
    await long.click();
    await page.keyboard.press('ControlOrMeta+ArrowDown');
    await page.keyboard.type('x');
    await page.waitForTimeout(700);
    await page.reload({ waitUntil: 'load' });
    await still(page);
    await page.locator('.set button:text-is("Words")').click();
    const again = await page.locator('.set textarea').first().inputValue();
    check('walk: a long text can be written in and survives a reload whole', all.length > 160 && again === `${all}x`, `${all.length} letters became ${again.length}`);
    await page.goto(`${url}/parts/time-picker`, { waitUntil: 'load' });
    await still(page);
    await pull('Website parts');
    const back = (await path(page)).split('/').pop();
    check('walk: the pale bookmark leads back to the website part you saw last', website(back), await path(page));
    await page.goto(`${url}/parts/app`, { waitUntil: 'load' });
    await still(page);
    await pull('Website parts');
    await stands('and from all app parts to all website parts', null, '/parts');
  });
  check('walk: no errors in the console', !errors.length, [...new Set(errors)].slice(0, 3).join(' | '));
  await close();
}

if (only.includes('links')) {
  const { page, errors, close } = await open();
  for (const [from, to, name] of [
    ['/parts#navigation', '/parts/navigation', 'Navigation'], ['/parts#type/elbow-room', '/parts/elbow-room', 'Elbow room'], ['/parts/pool-floor#size=64&nonsense=1', /^\/parts\/pool-floor\/open#size=64/, 'Pool floor'],
    ['/websites#pair=stair-towers+farm-shop', '/websites/pair/stair-towers+farm-shop', null], ['/websites#winners/igloo', '/websites/winners/igloo', 'Igloo'], ['/mix#wear=scale-basket', /^\/mix\/controls#o=.*scale-basket/, null], ['/#colour', '/parts/colour', 'Colour'],
    ['/nothing', '/nothing', 'Nothing stands here.'], ['/parts/nothing', '/parts/nothing', 'Nothing stands here.'], ['/websites/nothing', '/websites/nothing', 'Nothing stands here.'],
  ]) {
    await page.goto('about:blank');
    await page.goto(url + from, { waitUntil: 'load', timeout: 60000 });
    await still(page).catch(() => {});
    const [t, p] = [await title(page), await path(page)];
    check(`${from} leads to ${name ?? to}`, (name === null || t === name) && (to instanceof RegExp ? to.test(p) : p === to), `${t} at ${p}`);
  }
  check('links: no errors in the console', !errors.filter((e) => !/404/.test(e)).length, [...new Set(errors)].slice(0, 3).join(' | '));
  await close();
}

// The code people take away has to run outside MATTER. It is taken with real clicks from the site under test.
if (only.includes('copies')) {
  const { default: esbuild } = await import('esbuild'), { pack } = await import('../lib/outfit.mjs'), { page, close } = await open(), errors = [];
  try {
    await page.goto(`${url}/mix#o=${pack(site)}`, { waitUntil: 'load', timeout: 60000 });
    await still(page);
    await page.locator('#words .w:not(.off) a:text-is("Take the code")').click();
    await still(page);
    const take = async () => { await page.locator('.sheet pre').waitFor(); await page.locator('.sheet .copy').click(); await page.waitForTimeout(250); return page.evaluate(() => navigator.clipboard.readText()); };
    const plain = await take();
    await page.locator('.sheet [data-s="react"]').click();
    await page.locator('.files button').first().waitFor();
    const jsx = await take(), other = await page.context().newPage();
    other.on('pageerror', (e) => errors.push(String(e.message).slice(0, 160)));
    await other.route('**/copied.html', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: plain }));
    await other.goto(`${url}/copied.html`, { waitUntil: 'load', timeout: 60000 });
    await other.waitForTimeout(3500);
    const blocks = await other.locator('.matter-cell').count();
    check('copied website, plain: opens and runs by itself', blocks >= 4 && !errors.length, `${blocks} blocks ${errors.join(' | ')}`);
    const wrong = await esbuild.transform(jsx, { loader: 'jsx', logLevel: 'silent' }).then(() => '', (e) => e.errors?.[0]?.text || String(e));
    check('copied website, React: is correct code', jsx.includes('export default function') && !wrong, wrong || jsx.slice(0, 80));
  } catch (e) { check('copied website', false, String(e.message).split('\n')[0]); }
  await close();
}
await browser.close();
say(`\n${good} passed, ${bad.length} failed`);
if (bad.length) {
  say(bad.map((b) => `- ${b}`).join('\n'));
  process.exitCode = 1;
}
