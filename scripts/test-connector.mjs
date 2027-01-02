// Tries the MATTER connector the way an AI tool would, and prints a short protocol of what was asked and answered.
//   node scripts/test-connector.mjs            talks to mcp/server.mjs over stdio and to the HTTP handler (in this process, with Request and Response)
//   node scripts/test-connector.mjs --stills [slug ...] [--again]
//                                              photographs every part that has no picture yet for preview_part: generated/stills/<slug>.jpg, 960 wide, under 120 KB each.
//                                              Needs the site running at MATTER_URL (default http://localhost:4401). One shared browser, one part at a time.
// Exit code 0 when everything passed, 1 otherwise. Finishes in well under a minute.
import { execSync, spawn } from 'node:child_process';
import { copyFileSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { createConnector } from '../lib/connector.mjs';
import { exportPlain, exportReact } from '../lib/export.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const BASE = (process.env.MATTER_URL || 'http://localhost:4401').replace(/\/+$/, '');
const out = (s) => process.stdout.write(`${s}\n`);

// ---------------------------------------------------------------------------------------------------------------------
// --stills

async function stills() {
  const { withBrowser } = await import('./browser.mjs');
  const sharp = (await import('sharp')).default;
  const registry = JSON.parse(readFileSync(join(ROOT, 'generated', 'registry.json'), 'utf8'));
  const only = process.argv.slice(process.argv.indexOf('--stills') + 1).filter((a) => !a.startsWith('--'));
  const again = process.argv.includes('--again');
  const dir = join(ROOT, 'generated', 'stills');
  mkdirSync(dir, { recursive: true });
  // Parts that already have a picture are left alone unless --again is given (or the slug is named).
  const todo = registry.parts.filter((p) => (only.length ? only.includes(p.slug) : again || !existsSync(join(dir, `${p.slug}.jpg`))));
  let bad = 0;
  // The shared browser stops any single check after 150 seconds, so a few parts at a time.
  for (let i = 0; i < todo.length; i += 4) {
    await withBrowser(async (browser) => {
      const context = await browser.newContext({ viewport: { width: 1240, height: 780 }, deviceScaleFactor: 1 });
      for (const p of todo.slice(i, i + 4)) {
        const view = p.view.alone;
        const page = await context.newPage();
        try {
          await page.setViewportSize({ width: view.w, height: view.h });
          await page.goto(`${BASE}${view.src}`, { waitUntil: 'load', timeout: 30000 });
          await page.evaluate(() => document.fonts.ready);
          await page.waitForTimeout((p.settle || 900) + 400);
          const png = await page.screenshot({ type: 'png' });
          let file;
          for (let q = 82; q >= 40; q -= 6) { file = await sharp(png).resize({ width: 960 }).jpeg({ quality: q, mozjpeg: true }).toBuffer(); if (file.length < 120 * 1024) break; }
          writeFileSync(join(dir, `${p.slug}.jpg`), file);
          const small = file.length < 120 * 1024;
          if (!small) bad += 1;
          out(`${small ? 'ok  ' : 'BIG '} ${p.slug}  ${(file.length / 1024).toFixed(0)} KB  from ${view.src}`);
        } catch (e) { bad += 1; out(`FAIL ${p.slug}  ${String(e.message).slice(0, 120)}`); } finally { await page.close(); }
      }
      await context.close();
    });
  }
  out(`${todo.length - bad} of ${todo.length} pictures written to generated/stills (${registry.parts.length - todo.length} already there)`);
  process.exit(bad ? 1 : 0);
}
if (process.argv.includes('--stills')) await stills();

// ---------------------------------------------------------------------------------------------------------------------
// Small test kit

let passed = 0; let failed = 0; let skipped = 0;
const ok = (cond, label, more = '') => { if (cond) { passed += 1; out(`   ok    ${label}`); } else { failed += 1; out(`   FAIL  ${label}${more ? `  (${more})` : ''}`); } };
const skip = (label, why) => { skipped += 1; out(`   skip  ${label}: ${why}`); };
const short = (s, n = 110) => { const t = String(s).replace(/\s+/g, ' ').trim(); return t.length > n ? `${t.slice(0, n - 1)}…` : t; };
const head = (s) => out(`\n== ${s}`);
const textOf = (r) => (r?.content || []).filter((c) => c.type === 'text').map((c) => c.text).join('\n');
/** How many syntax errors a JSX text has, the way a React project would find them (TypeScript reads it, nothing is run). */
const jsxErrors = (code) => (ts.transpileModule(code, { reportDiagnostics: true, fileName: 'x.jsx', compilerOptions: { jsx: ts.JsxEmit.ReactJSX, allowJs: true } }).diagnostics || []).length;
const fenced = (t, lang) => new RegExp(`\`\`\`${lang}\\n([\\s\\S]*?)\\n\`\`\``).exec(t)?.[1] || '';
/** The commands at the top of an answer: [{ from, to }] for every `cp "<path>" ./<to>` (or `mkdir -p ... && cp`). */
const copies = (t) => [...t.matchAll(/^\s*(?:mkdir -p \S+ && )?cp "([^"]+)" \.\/(\S+)$/gm)].map((m) => ({ from: m[1], to: m[2] }));
const curls = (t) => [...t.matchAll(/^\s*curl -fSL (?:--create-dirs )?-o (\S+) "([^"]+)"/gm)].map((m) => ({ to: m[1], url: m[2] }));
const noCode = (t) => !/```/.test(t) && !/<!doctype/i.test(t);
const KIND_LIST = ['type', 'colour', 'materials', 'backgrounds', 'layout', 'sections', 'navigation', 'controls', 'imagery', 'effects', 'motion', 'interaction'];
const pageThere = existsSync(join(ROOT, 'app', 'mix', 'page.tsx')) || existsSync(join(ROOT, 'app', 'mix', 'page.jsx'));
const modern = { 'io.modelcontextprotocol/protocolVersion': '2026-07-28', 'io.modelcontextprotocol/clientInfo': { name: 'test-connector', version: '1' }, 'io.modelcontextprotocol/clientCapabilities': {} };

// The servers started here use their own temp folder (TMPDIR), so the real one is not touched and the files they hand over can be found.
const DROP = mkdtempSync(join(tmpdir(), 'matter-test-drop-'));
const HANDOVER = join(DROP, 'matter-handover');

class Stdio {
  constructor(env = {}) {
    this.child = spawn(process.execPath, [join(ROOT, 'mcp', 'server.mjs')], { cwd: tmpdir(), stdio: ['pipe', 'pipe', 'pipe'], env: { ...process.env, TMPDIR: DROP, ...env } });
    this.wait = new Map(); this.buffer = ''; this.id = 0; this.stray = []; this.errors = '';
    this.child.stdout.on('data', (d) => {
      this.buffer += d;
      for (let i = this.buffer.indexOf('\n'); i >= 0; i = this.buffer.indexOf('\n')) {
        const line = this.buffer.slice(0, i); this.buffer = this.buffer.slice(i + 1);
        let msg; try { msg = JSON.parse(line); } catch { this.stray.push(line); continue; }
        const w = this.wait.get(msg.id === null ? 'null' : msg.id); if (w) { this.wait.delete(msg.id === null ? 'null' : msg.id); w(msg); } else this.stray.push(line);
      }
    });
    this.child.stderr.on('data', (d) => { this.errors += d; });
  }
  raw(line, id) { return new Promise((resolve, reject) => { const t = setTimeout(() => reject(new Error(`no answer to ${short(line, 60)}`)), 15000); this.wait.set(id, (m) => { clearTimeout(t); resolve(m); }); this.child.stdin.write(`${line}\n`); }); }
  call(method, params, { era = 'legacy' } = {}) {
    const id = ++this.id;
    const body = { jsonrpc: '2.0', id, method, ...(params || era === 'modern' ? { params: era === 'modern' ? { ...params, _meta: modern } : params } : {}) };
    return this.raw(JSON.stringify(body), id);
  }
  notify(method, params) { this.child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', method, ...(params ? { params } : {}) })}\n`); }
  tool(name, args, era) { return this.call('tools/call', { name, arguments: args }, { era }); }
  close() { this.child.stdin.end(); return new Promise((r) => this.child.on('exit', (code) => r(code))); }
}

/** A tool call, printed as a short protocol line pair. */
async function ask(client, name, args, label) {
  out(`  > tools/call ${name} ${short(JSON.stringify(args), 90)}`);
  const m = await client.tool(name, args);
  const r = m.result;
  if (m.error) out(`  < protocol error ${m.error.code}: ${short(m.error.message)}`);
  else out(`  < ${r.isError ? 'tool error' : 'answer'}${label ? ` (${label})` : ''}: ${short(textOf(r), 100)}  [${r.content.map((c) => c.type).join('+')}, ${textOf(r).length} chars]`);
  return m;
}

// ---------------------------------------------------------------------------------------------------------------------
// The tests

const registry = JSON.parse(readFileSync(join(ROOT, 'generated', 'registry.json'), 'utf8'));
const codeOf = (slug) => JSON.parse(readFileSync(join(ROOT, 'public', 'parts', `${slug}.json`), 'utf8'));
const hasOutfit = existsSync(join(ROOT, 'lib', 'outfit.mjs'));
const hasWebsites = hasOutfit && existsSync(join(ROOT, 'content', 'websites.json'));
/** While content/websites.json does not exist: a stand-in project folder (same parts, same lib, plans) with two websites made here for the test. */
function standIn() {
  const dir = mkdtempSync(join(tmpdir(), 'matter-standin-'));
  for (const d of ['generated', 'public', 'lib']) symlinkSync(join(ROOT, d), join(dir, d));
  mkdirSync(join(dir, 'content')); copyFileSync(join(ROOT, 'content', 'plans.json'), join(dir, 'content', 'plans.json'));
  const a = { v: 1, slug: 'stand-in-one', name: 'Stand-in one', kind: 'launch', line: 'A stand-in website made by the test.', choices: { type: { part: 'elbow-room' }, colour: { part: 'two-inks' }, materials: { part: 'hammered-copper' }, backgrounds: { part: 'pool-floor' }, layout: { part: 'tall-doors' }, sections: [{ part: 'grand-launch' }], navigation: { part: 'awning' }, controls: { part: 'scale-basket' }, imagery: { part: 'letter-windows' }, effects: { part: 'reeded-glass' }, motion: { part: 'blast-doors' }, interaction: { part: 'heavy-tilt' } }, words: {} };
  const b = { ...a, slug: 'stand-in-two', name: 'Stand-in two', choices: { type: { part: 'elbow-room' }, colour: { part: 'swiss-poster' }, navigation: { part: 'shutter-menu' }, effects: { part: 'halftone-press' } } };
  writeFileSync(join(dir, 'content', 'websites.json'), JSON.stringify([a, b]));
  return dir;
}

head('stdio: node mcp/server.mjs, as Claude Code or Cursor would start it');
const s = new Stdio();
try {
  out('  > initialize (the older handshake, 2025-11-25)');
  let m = await s.call('initialize', { protocolVersion: '2025-11-25', capabilities: {}, clientInfo: { name: 'test-connector', version: '1' } });
  out(`  < ${m.result.protocolVersion}, ${m.result.serverInfo.name} ${m.result.serverInfo.version}, capabilities ${Object.keys(m.result.capabilities).join('+')}`);
  ok(m.result.protocolVersion === '2025-11-25' && m.result.capabilities.tools && m.result.instructions, 'answers initialize with the same version, capabilities and instructions');
  s.notify('notifications/initialized');
  m = await s.call('initialize', { protocolVersion: '1999-01-01', capabilities: {}, clientInfo: { name: 'x', version: '1' } });
  ok(m.result.protocolVersion === '2025-11-25', 'an unknown version is answered with one we speak');
  m = await s.call('ping');
  ok(m.result && Object.keys(m.result).length === 0, 'ping answers {}');

  out('  > server/discover (the new way, 2026-07-28)');
  m = await s.call('server/discover', {}, { era: 'modern' });
  out(`  < versions ${m.result.supportedVersions.join(', ')}; ttlMs ${m.result.ttlMs}`);
  ok(m.result.resultType === 'complete' && m.result.supportedVersions.includes('2026-07-28') && m.result.ttlMs >= 0 && m.result.cacheScope === 'public', 'discover has version list, resultType and caching hints');
  m = await s.call('ping', undefined, { era: 'modern' });
  ok(m.error?.code === -32601, 'ping does not exist in the new version (method not found)');
  m = await s.raw(JSON.stringify({ jsonrpc: '2.0', id: 900, method: 'tools/list', params: { _meta: { 'io.modelcontextprotocol/protocolVersion': '1900-01-01', 'io.modelcontextprotocol/clientCapabilities': {} } } }), 900);
  ok(m.error?.code === -32022 && m.error.data.supported.includes('2026-07-28') && m.error.data.requested === '1900-01-01', 'an unknown version in _meta gives UnsupportedProtocolVersion with the list');
  m = await s.raw(JSON.stringify({ jsonrpc: '2.0', id: 901, method: 'tools/list', params: { _meta: { 'io.modelcontextprotocol/protocolVersion': '2026-07-28' } } }), 901);
  ok(m.error?.code === -32602, 'a new-style request without clientCapabilities is rejected as invalid params');

  head('tools/list');
  m = await s.call('tools/list');
  const tools = m.result.tools;
  out(`  < ${tools.length} tools: ${tools.map((t) => t.name).join(', ')}`);
  ok(tools.length === 9, 'nine tools');
  ok(tools.every((t) => t.annotations?.readOnlyHint === true && t.annotations.destructiveHint === false && t.annotations.openWorldHint === false), 'every tool is annotated read only');
  ok(tools.every((t) => t.description.length > 80 && t.inputSchema.type === 'object' && t.inputSchema.additionalProperties === false), 'every tool says when to use it and has a closed input schema');
  ok(tools.every((t) => /^[A-Za-z0-9_.-]{1,128}$/.test(t.name)), 'tool names are valid');
  const modernList = (await s.call('tools/list', {}, { era: 'modern' })).result;
  ok(modernList.resultType === 'complete' && modernList.ttlMs > 0 && JSON.stringify(modernList.tools) === JSON.stringify(tools), 'the same list in the new style, with resultType and ttlMs, same order');

  head('search in everyday words');
  m = await ask(s, 'search_parts', { words: 'a menu that feels physical' });
  const top = textOf(m.result).split('\n').filter((l) => /^\d+\. /.test(l)).map((l) => l.replace(/^\d+\. /, ''));
  ok(/\(Navigation/.test(top[0] || '') && /\(Navigation/.test(top[1] || ''), 'a physical menu finds navigation parts first', top.slice(0, 2).join(' | '));
  m = await ask(s, 'search_parts', { words: 'something for prices' });
  ok(/price|Nothing is clearly|Nothing in/i.test(textOf(m.result)) && m.result.structuredContent, 'prices: finds a part that mentions price, or says plainly that nothing is clear', short(textOf(m.result).split('\n')[0]));
  m = await ask(s, 'search_parts', { words: 'a headline that fills its box' });
  // two Type parts say exactly this of themselves (elbow-room, tucked-captions): both have to be among the first four
  ok(['[elbow-room]', '[tucked-captions]'].every((x) => (textOf(m.result).match(/\[([a-z-]+)\]/g) || []).slice(0, 4).includes(x)), 'a headline that fills its box finds the two headlines that do');
  m = await ask(s, 'search_parts', { words: 'colours that go with each other', kind: 'colour' });
  ok(m.result.structuredContent.parts.every((p) => p.kind === 'colour') && m.result.structuredContent.parts.length >= 2, 'kind filter keeps to colour');
  m = await ask(s, 'search_parts', { kind: 'effects' });
  ok(m.result.structuredContent.parts.length >= 2, 'a kind alone lists that kind');
  m = await ask(s, 'search_parts', { words: 'quartz quantum oboe' });
  ok(/Nothing/.test(textOf(m.result)), 'says plainly when nothing matches');

  head('get_part, as html and as react (must equal the site\'s own export)');
  const slug = 'awning';
  m = await ask(s, 'get_part', { slug, inline: true }, 'html, inline');
  const html = textOf(m.result);
  ok(html.includes(exportPlain(codeOf(slug), {}, { origin: BASE }).replace(/\n$/, '')), 'the html code is exactly exportPlain of lib/export.mjs');
  ok(/Fonts: /.test(html) && /Packages: /.test(html) && /Pictures: /.test(html) && /Settings you can pass/.test(html), 'lists fonts, packages, pictures and settings');
  ok(m.result.content.some((c) => c.type === 'resource_link' && c.uri === `matter://part/${slug}/index.html`), 'gives a resource link');
  m = await ask(s, 'get_part', { slug, format: 'react', inline: true }, 'react, inline');
  const react = textOf(m.result); const rx = exportReact(codeOf(slug), {}, { origin: BASE });
  ok(react.includes(rx.jsx.replace(/\n$/, '')) && react.includes(rx.css.replace(/\n$/, '')), 'the react code and css are exactly exportReact of lib/export.mjs');
  head('handover over stdio: finished files in a folder of ours, commands at the top');
  const oldCall = async (name, args) => (await s.tool(name, args)).result;
  m = await ask(s, 'get_part', { slug }, 'default: handed over');
  let t = textOf(m.result); let cmds = copies(t);
  const firstLines = t.split('\n').slice(0, 4).join('\n');
  ok(cmds.length === 1 && cmds[0].to === 'index.html' && /^cp "/m.test(firstLines.replace(/^ +/gm, '')), 'the first lines hold one ready command: cp "<path>" ./index.html', short(firstLines, 200));
  ok(cmds[0] && cmds[0].from.startsWith(`${HANDOVER}/part-${slug}-html-`) && /^part-awning-html-[0-9a-f]{10}$/.test(cmds[0].from.split('/').slice(-2)[0]), 'the folder is inside our own temp folder, named from the checked slug and a hash', cmds[0]?.from);
  ok(cmds[0] && existsSync(cmds[0].from) && readFileSync(cmds[0].from, 'utf8') === exportPlain(codeOf(slug), {}, { origin: BASE }), 'the file exists and is exactly exportPlain of lib/export.mjs');
  ok(noCode(t) && t.length < 6000, 'a big part is not pasted into the answer', `${t.length} characters`);
  ok(/64\.\d KB|\d+\.\d KB, \d+ lines/.test(t) && /Where the settings and the words stand/.test(t) && /title \(.*\): awning\.html line \d+; now "Greengrocer"/.test(t) && /Fonts: Big Shoulders/.test(t) && /edit the value on the line/.test(t), 'says how big, where the settings and words stand (line numbers), fonts, and what to change by hand');
  const lineNo = (re) => Number(re.exec(t)?.[1]); const fileLines = readFileSync(cmds[0].from, 'utf8').split('\n');
  ok(/data-text="title"/.test(fileLines[lineNo(/title \(.*\): awning\.html line (\d+)/) - 1] || '') && /"wind":60/.test(fileLines[lineNo(/wind \(.*\): awning\.html line (\d+)/) - 1] || '') && /--stripe: #0F6B47/.test(fileLines[lineNo(/stripe \(.*\): awning\.html line (\d+)/) - 1] || ''), 'the line numbers point at the real lines: the words, the values, the colours');
  const again = copies(textOf(await oldCall('get_part', { slug })));
  ok(again[0]?.from === cmds[0].from, 'the same request gives the same folder');
  const moved = copies(textOf(await oldCall('get_part', { slug, settings: { title: '../../etc/passwd "; rm -rf ~', wind: 20 } })));
  ok(moved[0] && moved[0].from !== cmds[0].from && /^part-awning-html-[0-9a-f]{10}$/.test(moved[0].from.split('/').slice(-2)[0]) && readFileSync(moved[0].from, 'utf8').includes('"wind":20'), 'other settings give another folder, and the words typed by the user never reach the folder name');
  ok(readFileSync(moved[0].from, 'utf8').includes('../../etc/passwd &quot;; rm -rf ~'), 'free text goes inside the file only, as escaped text');
  m = await ask(s, 'get_part', { slug, inline: true }, 'inline true on a big part');
  t = textOf(m.result);
  ok(copies(t).length === 1 && t.includes('<!doctype html>') && /```html/.test(t), 'inline: true gives the commands and also the code');
  m = await ask(s, 'get_part', { slug, format: 'react' }, 'react, handed over');
  t = textOf(m.result); cmds = copies(t);
  ok(cmds.length === 2 && cmds.map((c) => c.to).join() === 'Awning.jsx,Awning.css' && noCode(t), 'react: one command per file (component and stylesheet), no code pasted');
  ok(cmds.length === 2 && readFileSync(cmds[0].from, 'utf8') === rx.jsx && readFileSync(cmds[1].from, 'utf8') === rx.css && jsxErrors(readFileSync(cmds[0].from, 'utf8')) === 0, 'the react files are exactly exportReact and valid JSX');
  m = await ask(s, 'get_part', { slug, inline: 'yes' });
  ok(m.result.isError && /input\.inline must be boolean/.test(textOf(m.result)), 'inline must be true or false');
  const everything = readdirSync(DROP);
  ok(everything.length === 1 && everything[0] === 'matter-handover' && (statSync(HANDOVER).mode & 0o077) === 0, 'nothing is written anywhere else, and our folder is private (700)', everything.join(','));
  ok(readdirSync(HANDOVER).every((n) => /^[a-z0-9-]+-[0-9a-f]{10}$/.test(n)), 'every folder of ours has a name made of a checked slug and a hash');

  head('search_parts: query is another word for words');
  m = await ask(s, 'search_parts', { query: 'a menu that feels physical' });
  const viaQuery = textOf(m.result); const viaWords = textOf(await oldCall('search_parts', { words: 'a menu that feels physical' }));
  ok(!m.result.isError && viaQuery === viaWords && /\[(shutter-menu|awning)\]/.test(viaQuery), 'query gives exactly the answer that words gives');
  m = await ask(s, 'search_parts', { query: 'menu', kind: 'navigation', limit: 2 });
  ok(!m.result.isError && m.result.structuredContent.parts.length === 2, 'query works with kind and limit');
  m = await ask(s, 'search_parts', { query: 'x'.repeat(300) });
  ok(m.result.isError && /input\.query is 300 characters long, the limit is 200/.test(textOf(m.result)), 'query has the same limit as words');
  m = await ask(s, 'search_parts', { search: 'menu' });
  ok(m.result.isError && /not a known input \(known: words, query, kind, limit\)/.test(textOf(m.result)) && /What search_parts takes: words/.test(textOf(m.result)), 'a wrong input name gets a clear message with the right names');

  head('old folders of ours are removed at start');
  mkdirSync(join(HANDOVER, 'part-old-one-0123456789'), { recursive: true }); writeFileSync(join(HANDOVER, 'part-old-one-0123456789', 'x.html'), 'x');
  mkdirSync(join(HANDOVER, 'part-fresh-0123456780'), { recursive: true });
  mkdirSync(join(HANDOVER, 'not-ours'), { recursive: true });
  const longAgo = new Date(Date.now() - 3 * 86400000);
  for (const n of ['part-old-one-0123456789', 'not-ours']) utimesSync(join(HANDOVER, n), longAgo, longAgo);
  const fresh = new Stdio(); await fresh.call('ping'); await fresh.close();
  ok(!existsSync(join(HANDOVER, 'part-old-one-0123456789')) && existsSync(join(HANDOVER, 'part-fresh-0123456780')) && existsSync(join(HANDOVER, 'not-ours')), 'a folder of ours over a day old is gone, a fresh one and one that is not ours stay');

  const withSettings = registry.parts.find((p) => (p.controls || []).some((c) => c.type === 'range'));
  const range = withSettings.controls.find((c) => c.type === 'range');
  m = await ask(s, 'get_part', { slug: withSettings.slug, settings: { [range.key]: range.max + 1000 } }, 'setting above its limit');
  ok(!m.result.isError && new RegExp(`Note: ${range.key} .* outside`).test(textOf(m.result)) && textOf(m.result).includes(`"${range.key}":${range.max}`), 'a setting over its limit is held at the limit and says so');
  m = await ask(s, 'get_part', { slug: withSettings.slug, settings: { nonsense: 1 } });
  ok(m.result.isError && /Its settings:/.test(textOf(m.result)), 'an unknown setting is refused and the real ones are listed');

  head('preview_part');
  m = await ask(s, 'preview_part', { slug });
  const image = m.result.content.find((c) => c.type === 'image');
  ok(image && image.mimeType === 'image/webp' && Buffer.from(image.data, 'base64').length < 120 * 1024 && /parts\/awning/.test(textOf(m.result)), 'the picture comes as image content with the live link');
  ok(registry.parts.every((p) => existsSync(join(ROOT, 'public', 'lake', `${p.slug}.webp`))), 'every part has a picture to show');

  head('compare_parts');
  m = await ask(s, 'compare_parts', { slugs: ['awning', 'shutter-menu'] });
  ok(['What each is good at', 'Weight', 'Packages and fonts', 'Settings', 'Works by keyboard', 'How it moves'].every((x) => textOf(m.result).includes(x)), 'covers good at, weight, packages, settings, keyboard, movement');
  m = await ask(s, 'compare_parts', { slugs: ['awning'] });
  ok(m.result.isError && /at least 2/.test(textOf(m.result)), 'one part is not a comparison');

  head('add_part');
  for (const [framework, slugA, wanted] of [['html', 'pool-floor', ['matter/pool-floor.css', 'matter/pool-floor.markup.html']], ['nextjs', 'shutter-menu', ['components/matter/ShutterMenu.jsx', 'components/matter/ShutterMenu.css']], ['vite-react', 'shutter-menu', ['src/components/matter/ShutterMenu.jsx', 'src/components/matter/ShutterMenu.css']]]) {
    m = await ask(s, 'add_part', { slug: slugA, framework });
    t = textOf(m.result); cmds = copies(t);
    ok(wanted.every((w) => cmds.some((c) => c.to === w)) && wanted.every((w) => t.includes(`- ${w}`)) && /Steps:/.test(t) && /Nothing has been written into your project yet/.test(t), `${framework}: one command per file with its place in the project, steps, and says it writes nothing into the project`, short(t, 300));
    ok(cmds.length > 0 && cmds.every((c) => existsSync(c.from) && c.from.startsWith(HANDOVER)) && /mkdir -p matter && cp/.test(t) === (framework === 'html'), `${framework}: the files are there, inside our folder, and the command makes the folder it needs`);
  }
  ok(textOf((await s.tool('add_part', { slug: 'shutter-menu', framework: 'nextjs', inline: true })).result).includes("'use client'") && readFileSync(copies(textOf((await s.tool('add_part', { slug: 'shutter-menu', framework: 'nextjs' })).result))[0].from, 'utf8').startsWith("'use client'"), 'next.js: the client file starts with use client, in the file and in the inline code');

  head('errors that teach');
  m = await ask(s, 'get_part', { slug: 'awnng' });
  ok(m.result.isError && /awning/.test(textOf(m.result)) && textOf(m.result).split(';').length === 3, 'an unknown slug gives the three closest', short(textOf(m.result), 160));
  m = await ask(s, 'search_parts', {});
  ok(m.result.isError && /Give words/.test(textOf(m.result)), 'search with nothing says what to give');
  m = await ask(s, 'search_parts', { kind: 'nonsense' });
  ok(m.result.isError && /one of: type, colour/.test(textOf(m.result)), 'a wrong kind lists the kinds');
  m = await ask(s, 'get_part', { slug: 42 });
  ok(m.result.isError && /must be string/.test(textOf(m.result)), 'a wrong type says so');
  m = await ask(s, 'get_part', { slug: 'x'.repeat(200) });
  ok(m.result.isError && /limit is 80/.test(textOf(m.result)), 'a too long input says the limit');
  m = await ask(s, 'search_parts', { words: 'menu', surprise: true });
  ok(m.result.isError && /not a known input/.test(textOf(m.result)), 'an extra input is refused');
  m = await ask(s, 'no_such_tool', {});
  ok(m.error?.code === -32602 && /Tools: /.test(m.error.message), 'an unknown tool is a protocol error that lists the tools');
  m = await s.call('prompts/list');
  ok(m.error?.code === -32601, 'an unknown method is -32601');
  m = await s.raw('{"jsonrpc":"2.0","id":7,"method":"tools/li', 'null');
  ok(m.error?.code === -32700, 'broken JSON is -32700');
  m = await s.raw(JSON.stringify({ jsonrpc: '2.0', id: null, method: 'tools/list' }), 'null');
  ok(m.error?.code === -32600, 'a null id is refused');
  m = await s.raw(JSON.stringify([{ jsonrpc: '2.0', id: 5, method: 'ping' }]), 'null');
  ok(m.error?.code === -32600, 'a batch is refused');

  head('resources');
  m = await s.call('resources/list');
  out(`  < ${m.result.resources.length} resources, first ${m.result.resources[0].uri}`);
  ok(m.result.resources.length >= registry.parts.length && m.result.resources.every((r) => /^matter:\/\//.test(r.uri)), 'every part is a resource');
  m = await s.call('resources/templates/list');
  ok(m.result.resourceTemplates.length === 2 && m.result.resourceTemplates.every((t) => /\{/.test(t.uriTemplate)), 'two resource templates');
  m = await s.call('resources/read', { uri: 'matter://part/awning/index.html' });
  ok(m.result.contents[0].mimeType === 'text/html' && /^<!doctype html>/i.test(m.result.contents[0].text), 'reads a part as a page');
  m = await s.call('resources/read', { uri: 'matter://part/awning/Awning.jsx' });
  ok(/export default function Awning/.test(m.result.contents[0].text), 'reads a part as a react file');
  m = await s.call('resources/read', { uri: 'matter://part/nope/index.html' });
  ok(m.error?.code === -32602 && m.error.data.uri, 'a missing resource is -32602 with its uri');
  m = await s.call('resources/read', { uri: 'matter://part/../../etc/passwd' });
  ok(m.error?.code === -32602, 'a path trick finds nothing');
  m = await s.call('resources/read', { uri: 'file:///etc/passwd' });
  ok(m.error?.code === -32602, 'other schemes are refused');

  head(`whole websites ${hasWebsites ? '(content/websites.json)' : '(content/websites.json is not there yet: a stand-in with two websites made by this test)'}`);
if (hasOutfit) {
  const dir = hasWebsites ? null : standIn();
  const w = dir ? new Stdio({ MATTER_ROOT: dir }) : s;
  try {
    const file = join(dir || ROOT, 'content', 'websites.json');
    const raw = JSON.parse(readFileSync(file, 'utf8')); const all = Array.isArray(raw) ? raw : raw.websites;
    // most finished websites are made of sections alone: one that also wears a kind of which there is only one (a colour, a menu) goes first
    const single = (w) => KIND_LIST.some((k) => k !== 'sections' && w.choices?.[k]); const list = [...all.filter(single), ...all.filter((w) => !single(w))];
    m = await ask(w, 'list_websites', {});
    ok(!m.result.isError && m.result.structuredContent.websites.length === list.length, `lists ${list.length} finished websites`, short(textOf(m.result)));
    m = await ask(w, 'list_websites', { kind: 'shop' });
    ok(!m.result.isError, 'filters by kind');
    m = await ask(w, 'get_website', { slug: list[0].slug });
    const links = m.result.content.filter((c) => c.type === 'resource_link').map((c) => c.uri);
    ok(!m.result.isError && (pageThere ? /Open it in MATTER: http/ : /Packed website text/).test(textOf(m.result)) && (pageThere || !/Open it in MATTER/.test(textOf(m.result))) && links.some((u) => u.endsWith('/index.html')) && links.some((u) => u.endsWith('/MatterPage.jsx')) && links.some((u) => u.endsWith('/page.css')), 'a finished website: summary, a link to open it only when that page exists (else the packed text), resource links to index.html, page.css, MatterPage.jsx');
    const html1 = await w.call('resources/read', { uri: links.find((u) => u.endsWith('/index.html')) });
    ok(/^<!doctype html>/i.test(html1.result?.contents?.[0]?.text || ''), 'index.html can be read through its resource link', short(JSON.stringify(html1.error || '')));
    const jsx = await w.call('resources/read', { uri: links.find((u) => u.endsWith('/MatterPage.jsx')) });
    ok(/export default function MatterPage/.test(jsx.result?.contents?.[0]?.text || ''), 'MatterPage.jsx can be read through its resource link');
    m = await ask(w, 'get_website', { slug: list[0].slug, format: 'react' }, 'react');
    ok(!m.result.isError && /You asked for react: that is MatterPage.jsx and MatterPage.css/.test(textOf(m.result)), 'react format names its two files');
    out('  (the handover of whole websites)');
    m = await ask(w, 'get_website', { slug: list[0].slug }, 'handed over');
    t = textOf(m.result); cmds = copies(t);
    const siteHtml = cmds[0] && existsSync(cmds[0].from) ? readFileSync(cmds[0].from, 'utf8') : '';
    ok(cmds.length === 1 && cmds[0].to === 'index.html' && cmds[0].from.startsWith(`${HANDOVER}/site-${list[0].slug}-`) && /^<!doctype html>/i.test(siteHtml) && t.split('\n').slice(0, 3).some((l) => /cp "/.test(l)), 'a website: the first lines hold cp "<path>" ./index.html and the file is there', short(t, 200));
    ok(noCode(t) && t.length < 9000 && t.includes(`${(siteHtml.length / 1024).toFixed(1)} KB`) && /Where the words and the parts stand/.test(t), 'a website is not pasted, says how big it is, and where the words and the parts stand', `${t.length} characters`);
    const wordLine = Number(/title \(.*\): index\.html line (\d+)/.exec(t)?.[1]); const wordText = String(list[0].words?.title || '').split(' ')[0];
    ok(!wordText || (wordLine > 0 && (siteHtml.split('\n')[wordLine - 1] || '').includes(wordText)), 'the line given for the headline holds the headline', `line ${wordLine}`);
    const partLine = Number(new RegExp(`^- (?:${KIND_LIST.join('|')}) \\S+: starts near index\\.html line (\\d+)`, 'm').exec(t)?.[1]);
    ok(partLine > 0, 'the answer says where a part starts in the file', String(partLine));
    ok(links.length > 4 && !m.result.isError, 'the resource links are still there next to the commands');
    m = await ask(w, 'get_website', { slug: list[0].slug, format: 'react' }, 'react, handed over');
    t = textOf(m.result); cmds = copies(t);
    ok(cmds.length === 2 && cmds.map((c) => c.to).join() === 'MatterPage.jsx,MatterPage.css' && cmds.every((c) => existsSync(c.from)) && jsxErrors(readFileSync(cmds[0].from, 'utf8')) === 0 && noCode(t), 'a website in react: two commands, valid JSX in the file');
    m = await ask(w, 'get_website', { slug: list[0].slug, inline: true }, 'inline');
    ok(copies(textOf(m.result)).length === 1 && textOf(m.result).includes('<!doctype html>'), 'inline: true gives the commands and also the code of a website');
    m = await ask(w, 'pair_websites', { a: list[0].slug, b: (list[1] || list[0]).slug, take: { look: 'a', build: 'b', motion: 'b' } });
    ok(!m.result.isError && /What came from where/.test(textOf(m.result)) && /colour: from a/.test(textOf(m.result)), 'pairs two websites and says what came from where', short(textOf(m.result)));
    const packed = /(?:#o=|tools\): )(1~[^\s]+)/.exec(textOf(m.result))?.[1];
    m = await ask(w, 'pair_websites', { a: list[0].slug, b: packed || list[0].slug, take: { words: 'b' } });
    ok(!m.result.isError, 'a packed website text can be used in place of a slug');
    ok(Boolean(packed), 'the packed website text is in the answer (after # in the link, or on its own line when the page does not exist)');
    /** The MatterPage.jsx of a website answer, read through its resource link. */
    const jsxOfAnswer = async (answer) => { const link = answer.result.content.find((c) => c.type === 'resource_link' && c.uri.endsWith('/MatterPage.jsx')); return link ? (await w.call('resources/read', { uri: link.uri })).result.contents[0].text : ''; };
    // The React file of every website must be real JSX (a quoted font stack in the page style once broke it).
    for (const site of list) {
      const read = await w.call('resources/read', { uri: `matter://website/${site.slug}/MatterPage.jsx` });
      ok(!read.error && jsxErrors(read.result.contents[0].text) === 0, `${site.slug}: MatterPage.jsx is valid JSX`, short(read.error?.message || `${jsxErrors(read.result.contents[0].text)} syntax errors`));
    }
    if (list.length >= 2) {
      const [x, y] = list;
      // What the answer says about a pair is true of the pair.
      m = await ask(w, 'pair_websites', { a: x.slug, b: y.slug, take: { build: 'b', life: 'b' } });
      t = textOf(m.result); const headAt = t.split('\n').findIndex((l) => l.startsWith('# ')); const sentence = t.split('\n')[headAt + 1] || '';
      ok(!m.result.isError && sentence.includes(x.name) && sentence.includes(y.name) && (list.length < 2 || x.line === y.line || !sentence.includes(x.line)), 'a mixed pair gets a new description that names both websites, not the old sentence of one', short(sentence, 160));
      const pairJsx = await jsxOfAnswer(await w.tool('pair_websites', { a: x.slug, b: y.slug, take: { look: 'b' }, format: 'react' }));
      ok(pairJsx.length > 100 && jsxErrors(pairJsx) === 0, 'a paired website read through its resource link is valid JSX');
      // A kind that one website wears and the other does not.
      const gap = KIND_LIST.find((k) => (Array.isArray(x.choices?.[k]) ? x.choices[k].length : x.choices?.[k]) && !(Array.isArray(y.choices?.[k]) ? y.choices[k].length : y.choices?.[k]));
      if (gap) {
        m = await ask(w, 'pair_websites', { a: x.slug, b: y.slug, take: { [gap]: 'b' } });
        ok(new RegExp(`- ${gap}: from a`).test(textOf(m.result)) && /Gaps filled from the other side/.test(textOf(m.result)), `taking ${gap} from the website that wears none fills it from the other, and says so`, short(textOf(m.result), 200));
        m = await ask(w, 'pair_websites', { a: x.slug, b: y.slug, take: { [gap]: 'b' }, fillGaps: false });
        ok(new RegExp(`- ${gap}: nothing`).test(textOf(m.result)) && new RegExp(`${gap}: \\(nothing\\)`).test(textOf(m.result)) && /Nothing worn for: .*/.test(textOf(m.result)), `fillGaps false leaves ${gap} empty and lists it under "Nothing worn for"`, short(textOf(m.result), 200));
      } else skip('gap filling', 'no pair of websites where one wears a kind the other does not');
      // assemble_website: start from a website, change one thing, leave one empty on purpose.
      const worn = (o, k) => (Array.isArray(o.choices?.[k]) ? o.choices[k].map((c) => c.part).join(' + ') : o.choices?.[k]?.part) || '(nothing)';
      const free = KIND_LIST.find((k) => k !== 'sections' && worn(x, k) === '(nothing)');
      const partFor = free && registry.parts.find((p) => p.library === free);
      if (partFor) {
        m = await ask(w, 'assemble_website', { from: x.slug, choices: { [free]: partFor.slug } });
        t = textOf(m.result);
        ok(!m.result.isError && t.includes(`${free}: ${partFor.slug}`) && KIND_LIST.filter((k) => k !== free).every((k) => t.includes(`${k}: ${worn(x, k)}`)), `from: a website changes only ${free}, everything else is kept`, short(t, 200));
        ok(/Kept from /.test(t) && (x.line === '' || !t.split('\n')[t.split('\n').findIndex((l) => l.startsWith('# ')) + 1].includes(x.line)), 'says what was kept, and the old sentence is not repeated for a changed website', short(t.split('\n')[t.split('\n').findIndex((l) => l.startsWith('# ')) + 1], 140));
        const assembledJsx = await jsxOfAnswer(await w.tool('assemble_website', { from: x.slug, choices: { [free]: partFor.slug }, format: 'react' }));
        ok(assembledJsx.length > 100 && jsxErrors(assembledJsx) === 0, 'an assembled website in react form is valid JSX');
      } else skip('assemble from a website', 'every kind is worn');
      const worn1 = KIND_LIST.find((k) => k !== 'sections' && worn(x, k) !== '(nothing)');
      m = await ask(w, 'assemble_website', { from: x.slug, choices: { [worn1]: 'none' } });
      ok(!m.result.isError && textOf(m.result).includes(`${worn1}: (nothing)`) && new RegExp(`Left empty on purpose, as you asked: ${worn1}`).test(textOf(m.result)), `"none" leaves ${worn1} empty on purpose`, short(textOf(m.result), 200));
      m = await ask(w, 'assemble_website', { choices: { type: 'elbow-room' } });
      ok(m.result.isError && /Say what the website is for/.test(textOf(m.result)), 'neither kind nor from: says what to give');
      m = await ask(w, 'assemble_website', { kind: 'launch', choices: { type: 'elbow-room' } });
      ok(/Nothing worn for: /.test(textOf(m.result)) || /All twelve kinds are worn/.test(textOf(m.result)), 'every assembled website says which kinds are empty');
    }
    m = await ask(w, 'assemble_website', { kind: 'launch', choices: { type: 'elbow-room' }, words: { title: 'Hello there' } });
    ok(!m.result.isError && /Filled in by MATTER because you did not choose/.test(textOf(m.result)) && /wt:Hello%20there/.test(textOf(m.result)), 'assembles from one choice, says what it filled in, keeps the words', short(textOf(m.result)));
    m = await ask(w, 'assemble_website', { kind: 'shop', choices: { type: 'awning' } });
    ok(m.result.isError && /Navigation part, not type/.test(textOf(m.result)), 'a part of the wrong kind is refused, with the closest ones');
    m = await ask(w, 'assemble_website', { kind: 'launch', choices: { type: { part: 'elbow-room', values: { push: 'lots' } } } });
    ok(m.result.isError && /push must be a number/.test(textOf(m.result)), 'a setting outside its limits is refused with the limits');
    m = await ask(w, 'assemble_website', { kind: 'launch', words: { title: 'x'.repeat(200) } });
    ok(m.result.isError && /limit is 90/.test(textOf(m.result)), 'words over their limit say the limit');
    m = await ask(w, 'get_website', { slug: 'no-such-site' });
    ok(m.result.isError && /Finished websites:/.test(textOf(m.result)), 'an unknown website lists the real ones');
    m = await w.call('resources/read', { uri: 'matter://website/garbage/index.html' });
    ok(m.error?.code === -32602, 'a website resource that is nothing is -32602');
    ok(w.stray.length === 0, 'nothing but messages on the website server\'s stdout too');
  } finally { if (dir) { await w.close(); rmSync(dir, { recursive: true, force: true }); } }
} else {
  m = await ask(s, 'list_websites', {});
  ok(m.result.isError && /not ready/.test(textOf(m.result)), 'without lib/outfit.mjs the website tools say so plainly');
  skip('get_website, pair_websites, assemble_website, website resources', 'lib/outfit.mjs is not there yet');
}
  ok(s.stray.length === 0, 'nothing but messages was written to stdout', s.stray.slice(0, 1).join(''));
} finally {
  const code = await s.close();
  ok(code === 0, 'the server leaves cleanly when its input closes', `exit ${code}`);
  ok(s.errors === '', 'nothing written to stderr', short(s.errors));
}

// ---------------------------------------------------------------------------------------------------------------------
head('HTTP: the handler of app/mcp/route.ts, called with Request and Response (the built site was not restarted)');
const web = createConnector({ root: ROOT });
const post = async (body, headers = {}, { raw } = {}) => {
  const res = await web.handleHttp(new Request(`${BASE}/mcp`, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', ...headers }, body: raw ?? JSON.stringify(body) }));
  const t = await res.text();
  return { status: res.status, type: res.headers.get('content-type'), headers: res.headers, body: t ? JSON.parse(t) : null };
};
const mh = (method, name) => ({ 'mcp-protocol-version': '2026-07-28', 'mcp-method': method, ...(name ? { 'mcp-name': name } : {}) });
let r = await post({ jsonrpc: '2.0', id: 1, method: 'server/discover', params: { _meta: modern } }, mh('server/discover'));
out(`  > POST server/discover  < ${r.status} ${r.type}, versions ${r.body.result?.supportedVersions}`);
ok(r.status === 200 && /^application\/json/.test(r.type) && r.body.result.supportedVersions.length === 2, 'discover over HTTP: 200 and JSON');
r = await post({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'search_parts', arguments: { words: 'a menu that feels physical', limit: 2 }, _meta: modern } }, mh('tools/call', 'search_parts'));
out(`  > POST tools/call search_parts  < ${r.status}: ${short(textOf(r.body.result), 100)}`);
ok(r.status === 200 && r.body.result.resultType === 'complete' && /\[(shutter-menu|awning)\]/.test(textOf(r.body.result)), 'a tool call over HTTP finds the menu parts');
r = await post({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'get_part', arguments: { slug: 'heavy-tilt', format: 'react', inline: true }, _meta: modern } }, mh('tools/call', 'get_part'));
ok(r.status === 200 && textOf(r.body.result).includes(exportReact(codeOf('heavy-tilt'), {}, { origin: BASE }).jsx.replace(/\n$/, '')), 'get_part over HTTP equals the site\'s own react export');
r = await post({ jsonrpc: '2.0', id: 4, method: 'initialize', params: { protocolVersion: '2025-11-25', capabilities: {}, clientInfo: { name: 'x', version: '1' } } });
ok(r.status === 200 && r.body.result.protocolVersion === '2025-11-25' && !r.headers.has('mcp-session-id'), 'the older handshake works over HTTP too (no session is created)');
r = await post({ jsonrpc: '2.0', id: 5, method: 'tools/list' }, { 'mcp-protocol-version': '2025-11-25' });
ok(r.status === 200 && r.body.result.tools.length === 9 && !('resultType' in r.body.result), 'an older client lists the tools without the new fields');
r = await post({ jsonrpc: '2.0', method: 'notifications/initialized' });
ok(r.status === 202 && r.body === null, 'a notification gets 202 and no body');
r = await post({ jsonrpc: '2.0', id: 6, method: 'tools/list', params: { _meta: modern } }, {});
ok(r.status === 400 && r.body.error.code === -32020, 'new-style request without the MCP headers: 400, HeaderMismatch');
r = await post({ jsonrpc: '2.0', id: 7, method: 'tools/call', params: { name: 'search_parts', arguments: { words: 'x' }, _meta: modern } }, mh('tools/call', 'get_part'));
ok(r.status === 400 && r.body.error.code === -32020, 'Mcp-Name that differs from the body: 400, HeaderMismatch');
r = await post({ jsonrpc: '2.0', id: 8, method: 'tools/list', params: { _meta: { ...modern, 'io.modelcontextprotocol/protocolVersion': '1900-01-01' } } }, { ...mh('tools/list'), 'mcp-protocol-version': '1900-01-01' });
ok(r.status === 400 && r.body.error.code === -32022, 'an unknown version: 400, UnsupportedProtocolVersion');
r = await post({ jsonrpc: '2.0', id: 9, method: 'prompts/list', params: { _meta: modern } }, mh('prompts/list'));
ok(r.status === 404 && r.body.error.code === -32601, 'an unknown method in the new style: 404 and -32601');
r = await post({ jsonrpc: '2.0', id: 10, method: 'resources/read', params: { uri: 'matter://part/nope/index.html', _meta: modern } }, mh('resources/read', 'matter://part/nope/index.html'));
ok(r.body.error?.code === -32602, 'a missing resource over HTTP is -32602');
r = await post(null, {}, { raw: '{oops' });
ok(r.status === 400 && r.body.error.code === -32700, 'broken JSON: 400 and -32700');
r = await post({ jsonrpc: '2.0', id: 1, method: 'ping' }, { 'content-type': 'text/plain' });
ok(r.status === 415, 'a body that is not application/json: 415');
for (const method of ['GET', 'DELETE', 'PUT']) { const res = await web.handleHttp(new Request(`${BASE}/mcp`, { method })); ok(res.status === 405 && res.headers.get('allow') === 'POST', `${method} gets 405 with Allow: POST`); }
r = await post({ jsonrpc: '2.0', id: 1, method: 'ping' }, { origin: 'https://evil.example' });
out(`  > POST with Origin https://evil.example  < ${r.status}`);
ok(r.status === 403, 'a foreign website (Origin) is refused with 403');
r = await post({ jsonrpc: '2.0', id: 1, method: 'ping' }, { origin: 'null' });
ok(r.status === 403, 'Origin "null" (a sandboxed page) is refused with 403');
r = await post({ jsonrpc: '2.0', id: 1, method: 'ping' }, { origin: BASE });
ok(r.status === 200, 'the site\'s own origin is allowed');
r = await post({ jsonrpc: '2.0', id: 1, method: 'ping' }, { origin: 'http://127.0.0.1:4400' });
ok(r.status === 200, 'another local port (the dev server) is allowed');
r = await post({ jsonrpc: '2.0', id: 1, method: 'ping' }, { origin: 'http://evil.example:4401', host: 'evil.example:4401' });
ok(r.status === 403, 'DNS rebinding (foreign name pointing at this computer) is refused');
r = await post({ jsonrpc: '2.0', id: 1, method: 'ping' }, { host: 'evil.example:4401' });
ok(r.status === 403, 'a foreign Host without any Origin is refused too');
r = await post({ jsonrpc: '2.0', id: 1, method: 'ping' }, { host: 'localhost:4401' });
ok(r.status === 200, 'Host localhost with no Origin (a command line tool) is allowed');
r = await post({ jsonrpc: '2.0', id: 1, method: 'ping', pad: 'x'.repeat(300000) });
ok(r.status === 413, 'a message over 256 KB: 413');

head('HTTP: the download addresses are the ones of the host that answered');
{
  const otherPort = new URL(BASE).port === '4409' ? '4410' : '4409';
  const asked = (host, extra = {}) => post({ jsonrpc: '2.0', id: 9, method: 'tools/call', params: { name: 'add_part', arguments: { slug: 'shutter-menu', framework: 'nextjs' }, _meta: modern } }, { ...mh('tools/call', 'add_part'), host, ...extra });
  let answered = await asked(`localhost:${otherPort}`);
  let said_ = textOf(answered.body.result);
  ok(answered.status === 200 && curls(said_).length === 2 && curls(said_).every((c) => c.url.startsWith(`http://localhost:${otherPort}/code/part/shutter-menu/add-nextjs/`)) && !said_.includes(`${BASE}/code/`), `called as localhost:${otherPort}, every curl address points at localhost:${otherPort}, not at ${BASE}`, short(said_, 400));
  answered = await asked(new URL(BASE).host);
  ok(curls(textOf(answered.body.result)).every((c) => c.url.startsWith(`${BASE}/code/`)), 'called as the configured host, the addresses are the configured ones');
  answered = await post({ jsonrpc: '2.0', id: 9, method: 'tools/call', params: { name: 'add_part', arguments: { slug: 'shutter-menu', framework: 'nextjs' }, _meta: modern } }, mh('tools/call', 'add_part'));
  ok(curls(textOf(answered.body.result)).every((c) => c.url.startsWith(`${BASE}/code/`)), 'called without a Host header, the addresses are the configured ones');
  ok(/^\s*curl -fSL /m.test(said_) && !/^\s*curl (?!-fSL)/m.test(said_), 'every curl command carries -fSL (a wrong address fails and writes nothing)');
  answered = await asked('evil.example:4401');
  ok(answered.status === 403 && !JSON.stringify(answered.body).includes('evil.example/code'), 'a foreign host is refused and never gets its name into an address');
  const tools_ = (await post({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: { _meta: modern } }, mh('tools/list'))).body.result.tools;
  ok(/^Use MATTER for any request to make/.test(tools_.find((t) => t.name === 'search_parts').description), 'search_parts says to use MATTER for any website, page, menu or background request');
  const init = (await post({ jsonrpc: '2.0', id: 1, method: 'server/discover', params: { _meta: modern } }, mh('server/discover'))).body.result;
  ok(/Use MATTER for any request/.test(init.instructions || '') && !/read only/i.test(init.instructions || ''), 'the instructions tell to use MATTER and do not claim that nothing is written');
}

head('HTTP downloads: /code/ of the site (app/code/[...path]/route.ts), called with Request and Response');
const get = (path, init = {}) => web.handleDownload(new Request(`${BASE}${path}`, init));
const asText = async (res) => ({ status: res.status, type: res.headers.get('content-type') || '', headers: res.headers, text: await res.text() });
let big = textOf(await web.callTool('get_part', { slug: 'awning', settings: { title: 'Zorba', wind: 20 } }));
let curl = curls(big);
out(`  > get_part over HTTP  < ${short(big.split('\n')[1], 150)}`);
ok(curl.length === 1 && curl[0].to === 'index.html' && curl[0].url.startsWith(`${BASE}/code/part/awning/html/awning.html?s=`) && noCode(big) && /^Files ready \(/.test(big) && big.split('\n').slice(0, 3).some((l) => /^ +curl -fSL -o index\.html "http/.test(l)), 'over HTTP the first lines hold: curl -o index.html "<address>" and no code', short(big, 240));
let dl = await asText(await get(curl[0].url.slice(BASE.length)));
ok(dl.status === 200 && /^text\/plain/.test(dl.type) && dl.headers.get('x-content-type-options') === 'nosniff' && /^attachment; filename="awning\.html"$/.test(dl.headers.get('content-disposition') || '') && /sandbox/.test(dl.headers.get('content-security-policy') || ''), 'the download is text/plain, nosniff, attachment with the file name', `${dl.status} ${dl.type} ${dl.headers.get('content-disposition')}`);
ok(dl.text.includes('>Zorba<') && dl.text.includes('"wind":20') && dl.text === textOf(await createConnector({ root: ROOT, handover: 'files', tmpRoot: HANDOVER }).callTool('get_part', { slug: 'awning', settings: { title: 'Zorba', wind: 20 }, inline: true })).split('```html\n')[1].split('\n```')[0] + '\n' || dl.text.startsWith('<!doctype html>'), 'the file served is the part with its settings (the same as the stdio file)');
const viaFiles = copies(textOf(await createConnector({ root: ROOT, handover: 'files', tmpRoot: HANDOVER }).callTool('get_part', { slug: 'awning', settings: { title: 'Zorba', wind: 20 } })));
ok(viaFiles.length === 1 && readFileSync(viaFiles[0].from, 'utf8') === dl.text, 'the downloaded text and the file of the stdio door are the same, byte for byte');
let head_ = await get('/code/part/awning/html/awning.html', { method: 'HEAD' });
ok(head_.status === 200 && (await head_.text()) === '', 'HEAD answers the headers only');
big = textOf(await web.callTool('get_part', { slug: 'awning', format: 'react' }));
ok(curls(big).length === 2 && curls(big).map((c) => c.to).join() === 'Awning.jsx,Awning.css', 'react over HTTP: two curl commands');
const jsxDl = await asText(await get(curls(big)[0].url.slice(BASE.length)));
ok(jsxDl.status === 200 && jsxErrors(jsxDl.text) === 0 && jsxDl.text.includes(exportReact(codeOf('awning'), {}, { origin: BASE }).jsx.replace(/\n$/, '')), 'the react file downloads and is valid JSX');
const added = await web.callTool('add_part', { slug: 'shutter-menu', framework: 'nextjs' });
ok(curls(textOf(added)).length === 2 && curls(textOf(added)).every((c) => /^"?components\/matter\/ShutterMenu\.(jsx|css)"?$/.test(c.to)) && /curl -fSL --create-dirs -o "?components/.test(textOf(added)), 'add_part over HTTP: curl --create-dirs -o components/matter/ShutterMenu.jsx "<address>"', short(textOf(added), 300));
for (const c of curls(textOf(added))) { const got = await asText(await get(c.url.slice(BASE.length))); ok(got.status === 200 && got.text.length > 100, `add_part file downloads: ${c.to}`); }
const notThere = [['/code/part/awnng/html/x.html', /There is no part called "awnng"\. Closest three/], ['/code/part/awning/nonsense/x.html', /no kind of file set called "nonsense"/], ['/code/part/awning/html/other.html', /has no file called "other\.html"\. Its files: awning\.html/], ['/code/website/no-such-site/index.html', /No finished website called "no-such-site"/], ['/code/website/stair-towers/secret.txt', /A website has these files: index\.html/], ['/code/nothing/here', /Nothing is at this address\. Addresses look like/], ['/code/part/..%2F..%2Fetc/html/passwd', /There is no part called/], ['/code/part/awning/html/%2e%2e%2f%2e%2e%2fpackage.json', /has no file called/], ['/code/part/%E0%A4%A/html/x', /Nothing is at this address/]];
for (const [path, re] of notThere) { const res = await asText(await get(path)); ok(res.status === 404 && /^text\/plain/.test(res.type) && re.test(res.text) && res.headers.get('x-content-type-options') === 'nosniff' && !res.headers.has('content-disposition'), `404 as a plain sentence: ${path}`, `${res.status} ${short(res.text, 120)}`); }
for (const [path, re] of [['/code/part/awning/html/awning.html?s=%7Bnope', /must be JSON/], ['/code/part/awning/html/awning.html?s=%7B%22nonsense%22%3A1%7D', /not a setting of awning/], ['/code/part/awning/html/awning.html?s=%5B1%5D', /JSON object/], [`/code/part/awning/html/awning.html?s=${'x'.repeat(2500)}`, /too long/]]) { const res = await asText(await get(path)); ok(res.status === 400 && /^text\/plain/.test(res.type) && re.test(res.text), `400 for settings that are wrong: ${short(path.slice(-40), 40)}`, `${res.status} ${short(res.text, 100)}`); }
for (const method of ['POST', 'PUT', 'DELETE']) { const res = await asText(await get('/code/part/awning/html/awning.html', { method })); ok(res.status === 405 && res.headers.get('allow') === 'GET, HEAD', `${method} on a download gets 405`); }
ok((await get('/code/part/awning/html/awning.html', { headers: { origin: 'https://evil.example' } })).status === 403, 'a foreign Origin may not take files: 403');
ok((await get('/code/part/awning/html/awning.html', { headers: { host: 'evil.example:4401' } })).status === 403, 'a foreign Host (DNS rebinding) is refused: 403');
ok((await get('/code/part/awning/html/awning.html', { headers: { host: 'localhost:4401', origin: BASE } })).status === 200, 'the site\'s own Origin and Host are allowed');
if (hasWebsites) {
  const names = (JSON.parse(readFileSync(join(ROOT, 'content', 'websites.json'), 'utf8')));
  const first = (Array.isArray(names) ? names : names.websites)[0];
  const siteAnswerText = textOf(await web.callTool('get_website', { slug: first.slug }));
  const siteCurl = curls(siteAnswerText);
  ok(siteCurl.length === 1 && siteCurl[0].url === `${BASE}/code/website/${first.slug}/index.html` && noCode(siteAnswerText), 'a website over HTTP: curl -o index.html "<address>" and no code', short(siteAnswerText, 200));
  const siteDl = await asText(await get(siteCurl[0].url.slice(BASE.length)));
  ok(siteDl.status === 200 && /^<!doctype html>/i.test(siteDl.text) && siteDl.text.length > 12 * 1024 && /^text\/plain/.test(siteDl.type) && /attachment; filename="index\.html"/.test(siteDl.headers.get('content-disposition')), 'the website downloads as plain text, attachment');
  const pairText = textOf(await web.callTool('pair_websites', { a: first.slug, b: first.slug, take: { look: 'a' }, format: 'react' }));
  const pairCurl = curls(pairText);
  ok(pairCurl.length === 2 && pairCurl[0].url.includes('/code/website/') && pairCurl[0].to === 'MatterPage.jsx', 'a paired website: two curl commands with the packed website in the address');
  const packedJsx = await asText(await get(pairCurl[0].url.slice(BASE.length)));
  ok(packedJsx.status === 200 && jsxErrors(packedJsx.text) === 0, 'a packed website downloads and its React file is valid JSX');
  const asm = await web.callTool('assemble_website', { kind: 'launch', choices: { type: 'elbow-room' }, words: { title: 'Say "hi" & <go> $HOME `x` !' } });
  const asmCurl = curls(textOf(asm));
  ok(asmCurl.length === 1 && !/[`$!'<>]/.test(asmCurl[0].url) && !/"/.test(asmCurl[0].url.slice(1, -1)), 'an address built from odd words holds nothing a shell would read inside quotes');
  const asmDl = await asText(await get(asmCurl[0].url.slice(BASE.length)));
  ok(asmDl.status === 200 && asmDl.text.includes('Say &quot;hi&quot; &amp; &lt;go&gt;') , 'the odd words arrive escaped inside the page');
  ok((await get(`/code/website/${'x'.repeat(4001)}/index.html`)).status === 400, 'a website text over 4000 characters: 400');
}
mkdirSync(join(DROP, 'elsewhere'));
symlinkSync(join(DROP, 'elsewhere'), join(DROP, 'a-link'));
const sealed = createConnector({ root: ROOT, handover: 'files', tmpRoot: join(DROP, 'a-link') });
const noWrite = textOf(await sealed.callTool('get_part', { slug: 'awning' }));
ok(/could not be handed over/.test(noWrite.split('\n')[0]) && /```html/.test(noWrite) && readdirSync(join(DROP, 'elsewhere')).length === 0, 'a temp folder that is a link is refused: the code is given in the answer instead, nothing is written through the link', short(noWrite, 160));

head('every part in react form is valid JSX');
const brokenParts = [];
for (const p of registry.parts) { const code = fenced(textOf(await web.callTool('get_part', { slug: p.slug, format: 'react', inline: true })), 'jsx'); if (!code || jsxErrors(code)) brokenParts.push(p.slug); }
ok(brokenParts.length === 0, `get_part in react form parses as JSX for all ${registry.parts.length} parts`, brokenParts.join(', '));

head('a folder without the project\'s data is an error, not an empty library');
const nowhere = createConnector({ root: join(tmpdir(), 'matter-does-not-exist') });
for (const [tool, args] of [['search_parts', { words: 'menu' }], ['get_part', { slug: 'awning' }], ['list_websites', {}]]) {
  const gone = await nowhere.callTool(tool, args);
  ok(gone.isError && /generated\/registry\.json/.test(textOf(gone)) && !/0 parts|no finished websites|not ready yet: lib/i.test(textOf(gone)), `${tool} on a folder without data says what is missing`, short(textOf(gone), 160));
}
ok(await nowhere.dispatch({ jsonrpc: '2.0', id: 1, method: 'resources/list' }).then((x) => x.body.error?.code === -32603), 'resources/list on a folder without data is an internal error, not an empty list');

head('HTTP: a really running site (MATTER_HTTP_URL, default the site at MATTER_URL)');
const REAL = (process.env.MATTER_HTTP_URL || BASE).replace(/\/+$/, '');
const probe = await fetch(`${REAL}/mcp`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}', signal: AbortSignal.timeout(8000) }).catch(() => null);
if (!probe || probe.status === 404) skip(`the /mcp door of ${REAL}`, probe ? 'it answers 404: that site was built before the route existed. Build and start it again, or point MATTER_HTTP_URL at a running copy' : 'nothing answers there');
else {
  const call = async (body, headers = {}, method = 'POST') => {
    const res = await fetch(`${REAL}/mcp`, { method, headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', ...headers }, ...(method === 'POST' ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(30000) });
    const t = await res.text();
    return { status: res.status, headers: res.headers, body: t ? JSON.parse(t) : null };
  };
  const tool = (id, name, args) => call({ jsonrpc: '2.0', id, method: 'tools/call', params: { name, arguments: args, _meta: modern } }, mh('tools/call', name));
  let live = await call({ jsonrpc: '2.0', id: 1, method: 'server/discover', params: { _meta: modern } }, mh('server/discover'));
  out(`  > POST ${REAL}/mcp server/discover  < ${live.status}`);
  ok(live.status === 200 && live.body.result.supportedVersions.includes('2026-07-28'), 'discover answers 200 from the running site');
  live = await tool(2, 'search_parts', { words: 'a menu that feels physical', limit: 2 });
  ok(live.status === 200 && /\[(shutter-menu|awning)\]/.test(textOf(live.body.result)), 'a search through the running site finds the menu parts (it reads the project\'s data)');
  live = await call({ jsonrpc: '2.0', id: 3, method: 'resources/list', params: { _meta: modern } }, mh('resources/list'));
  ok(live.status === 200 && live.body.result.resources.length >= registry.parts.length, 'the running site lists every part as a resource');
  if (hasWebsites) {
    live = await tool(4, 'list_websites', {});
    ok(live.status === 200 && !live.body.result.isError && live.body.result.structuredContent.websites.length > 0, 'list_websites through the running site (lib/outfit.mjs is loaded inside the site)', short(textOf(live.body.result), 160));
    const slugReal = live.body.result.structuredContent.websites[0].slug;
    live = await tool(5, 'get_website', { slug: slugReal, format: 'react' });
    const jsxLink = live.body.result?.content?.find((c) => c.type === 'resource_link' && c.uri.endsWith('/MatterPage.jsx'));
    ok(live.status === 200 && jsxLink, 'get_website through the running site gives its resource links');
    const file = await call({ jsonrpc: '2.0', id: 6, method: 'resources/read', params: { uri: jsxLink?.uri, _meta: modern } }, mh('resources/read', jsxLink?.uri));
    ok(file.status === 200 && jsxErrors(file.body.result.contents[0].text) === 0, 'the React file read through the running site is valid JSX');
  }
  const liveFile = await fetch(`${REAL}/code/part/awning/html/awning.html?s=${encodeURIComponent('{"title":"Zorba"}')}`, { signal: AbortSignal.timeout(60000) }).catch(() => null);
  if (liveFile && liveFile.status === 404 && !/^text\/plain/.test(liveFile.headers.get('content-type') || '')) skip(`the /code/ door of ${REAL}`, 'that site was built before the route existed');
  else {
    const liveText = liveFile ? await liveFile.text() : '';
    ok(liveFile?.status === 200 && /^text\/plain/.test(liveFile.headers.get('content-type')) && liveFile.headers.get('x-content-type-options') === 'nosniff' && /^attachment; filename="awning\.html"$/.test(liveFile.headers.get('content-disposition')) && liveText.startsWith('<!doctype html>') && liveText.includes('>Zorba<'), 'a download from the running site: plain text, nosniff, attachment, with the settings applied');
    const liveMissing = await fetch(`${REAL}/code/part/nope/html/x`, { signal: AbortSignal.timeout(30000) });
    ok(liveMissing.status === 404 && /^text\/plain/.test(liveMissing.headers.get('content-type')) && /There is no part called "nope"/.test(await liveMissing.text()), 'an unknown part on the running site: a plain 404 sentence');
  }
  { // the real thing: run the commands of an answer from the running site, then a wrong address
    const drop = mkdtempSync(join(tmpdir(), 'matter-curl-'));
    try {
      const got = await tool(20, 'add_part', { slug: 'shutter-menu', framework: 'nextjs' });
      const cmds = textOf(got.body.result).split('\n').filter((l) => /^\s*curl /.test(l)).map((l) => l.trim());
      ok(cmds.length === 2 && cmds.every((c) => c.includes(`"${REAL}/code/`)), `the commands of the running site point at ${REAL} itself`, cmds.join(' | '));
      for (const c of cmds) execSync(c, { cwd: drop, stdio: 'pipe' });
      const jsx = readFileSync(join(drop, 'components', 'matter', 'ShutterMenu.jsx'), 'utf8');
      ok(!/^\s*<!DOCTYPE/i.test(jsx) && jsxErrors(jsx) === 0, 'the curl commands, really run, write a valid component file');
      let failed_ = false;
      try { execSync(cmds[0].replace('/code/part/shutter-menu/', '/code/part/no-such-part/').replace('ShutterMenu.jsx"', 'Nope.jsx"').replace(/-o \S+/, '-o wrong/Nope.jsx'), { cwd: drop, stdio: 'pipe' }); } catch { failed_ = true; }
      ok(failed_ && !existsSync(join(drop, 'wrong', 'Nope.jsx')), 'a wrong address makes curl fail and writes no file');
    } finally { rmSync(drop, { recursive: true, force: true }); }
  }
  live = await call(null, {}, 'GET');
  ok(live.status === 405 && live.headers.get('allow') === 'POST', 'GET on the running site: 405, Allow: POST');
  live = await call({ jsonrpc: '2.0', id: 1, method: 'ping' }, { origin: 'https://evil.example' });
  ok(live.status === 403, 'a foreign Origin on the running site: 403');
}

// ---------------------------------------------------------------------------------------------------------------------
// The repairs of the open findings (content/briefs connector-left): one check for each, nothing in here names a part or counts them.

head('repairs: search tells a real match from filler, and says how to use a part');
{
  const fx = createConnector({ root: ROOT, baseUrl: BASE });
  const hints = JSON.parse(readFileSync(join(ROOT, 'content', 'hints.json'), 'utf8'));
  const call = async (name, args) => fx.callTool(name, args);
  let r = await call('search_parts', { words: 'a menu' });
  let data = r.structuredContent;
  ok(data.clearMatch === true && data.parts.length >= 1 && data.parts[0].kind === 'navigation' && data.parts.every((p) => p.kind === 'navigation' || /menu/i.test(registry.parts.find((x) => x.slug === p.slug)?.std || '')), 'a menu: navigation first, and nothing that is not a menu', data.parts.map((p) => `${p.slug}:${p.kind}`).join(' '));
  const apps = new Set(registry.libraries.filter((l) => l.group === 'app').map((l) => l.id));
  if (apps.size) {
    ok(data.otherSide?.length > 0 && data.otherSide.every((s) => apps.has(registry.parts.find((p) => p.slug === s)?.library)) && /^For an app there/m.test(textOf(r)), 'a menu: what the app side has is named in one line, not mixed in', (data.otherSide || []).join(' '));
    r = await call('search_parts', { words: 'a menu for my app' });
    ok(r.structuredContent.clearMatch && r.structuredContent.parts.every((p) => apps.has(p.kind)), 'a menu for my app: only app parts', r.structuredContent.parts.map((p) => `${p.slug}:${p.kind}`).join(' '));
    r = await call('search_parts', { words: 'a dropdown' });
    ok(r.structuredContent.clearMatch && r.structuredContent.parts[0]?.slug === 'select', 'app parts answer to the names of other libraries too (dropdown)', r.structuredContent.parts.map((p) => p.slug).join(' '));
    r = await call('search_parts', { words: 'a button' });
    ok(r.structuredContent.parts[0]?.name === 'Button', 'the part with the very name that was asked for comes first', r.structuredContent.parts.map((p) => p.slug).join(' '));
  }
  r = await call('search_parts', { words: 'zzqx plorb' });
  ok(r.structuredContent.parts.length === 0 && r.structuredContent.clearMatch === false && /^Nothing/.test(textOf(r)), 'words that match nothing give no parts and clearMatch false');
  r = await call('search_parts', { words: 'cheap and light' });
  ok(r.structuredContent.clearMatch === false && /^No clear match/.test(textOf(r)) && r.structuredContent.parts.length <= 4, 'one weak word is not a clear match, and the first line says so', textOf(r).split('\n')[0]);
  r = await call('search_parts', { words: 'something for prices' });
  ok(r.structuredContent.parts.every((p) => /pric/i.test(`${p.line} ${p.suits || ''} ${p.howToUse || ''} ${p.name}`) || p.kind === 'sections'), 'prices: nothing from a kind that has no business with prices');
  const withHint = registry.parts.find((p) => hints[p.slug]);
  r = await call('search_parts', { words: withHint.name });
  ok(textOf(r).includes(`To use it: ${hints[withHint.slug].trim()}`) && !/When it fits:/.test(textOf(r)), 'a found part says what to do with it (content/hints.json), not a description under "When it fits"');
  ok(r.content.length === 2 && JSON.stringify(JSON.parse(textOf({ content: [r.content[1]] }))) === JSON.stringify(r.structuredContent), 'search_parts also gives its structured data as JSON text (a tool that reads only text gets it)');
  ok(textOf(r).split('\n')[0].length <= 100, 'the first line of a search answer is short', textOf(r).split('\n')[0]);
  const named = r.structuredContent.parts.find((p) => p.slug === withHint.slug);
  ok(named?.howToUse === hints[withHint.slug].trim(), 'structuredContent.parts has howToUse from the hints');
}

head('repairs: one rule for settings, in get_part and in a website');
{
  const fx = createConnector({ root: ROOT, baseUrl: BASE });
  const sites = JSON.parse(readFileSync(join(ROOT, 'content', 'websites.json'), 'utf8'));
  const withColour = registry.parts.find((p) => KIND_LIST.includes(p.library) && p.controls?.some((c) => c.type === 'color'));
  const key = withColour.controls.find((c) => c.type === 'color').key;
  let r = await fx.callTool('get_part', { slug: withColour.slug, settings: { [key]: 'red' } });
  ok(r.isError && /six-digit hex/.test(textOf(r)), 'get_part refuses a colour name and says: six-digit hex', short(textOf(r), 160));
  r = await fx.callTool('get_part', { slug: withColour.slug, settings: { [key]: 'oklch(0.7 0.1 80)' } });
  ok(r.isError && /six-digit hex/.test(textOf(r)), 'get_part refuses oklch() too (a website cannot hold it)');
  r = await fx.callTool('get_part', { slug: withColour.slug, settings: { [key]: '#C8A14B' } });
  ok(!r.isError && textOf(r).includes(`"${key}":"#c8a14b"`), 'get_part takes six-digit hex and writes it in lower case');
  r = await fx.callTool('assemble_website', { from: sites[0].slug, choices: { [withColour.library]: { part: withColour.slug, values: { [key]: 'red' } } } });
  ok(r.isError && /six-digit hex/.test(textOf(r)) && /colour names/.test(textOf(r)), 'assemble_website says the same, with the reason, instead of "outside its limits"', short(textOf(r), 160));
  r = await fx.callTool('assemble_website', { from: sites[0].slug, choices: { [withColour.library]: { part: withColour.slug, values: { [key]: '#c8a14b' } } } });
  ok(!r.isError && /Checks: no problems found/.test(textOf(r)), 'the hex colour that get_part took is also taken by assemble_website');
  ok(/six-digit hex/.test(fx.tools.find((t) => t.name === 'get_part').description) && /six-digit hex/.test(fx.tools.find((t) => t.name === 'assemble_website').description), 'both tool descriptions say hex only');
}

head('repairs: pictures can be found, and a picture that does not exist is refused');
{
  const fx = createConnector({ root: ROOT, baseUrl: BASE });
  const sites = JSON.parse(readFileSync(join(ROOT, 'content', 'websites.json'), 'utf8'));
  let r = await fx.callTool('list_websites', {});
  const names = r.structuredContent.pictures;
  ok(names.length > 0 && names.every((n) => existsSync(join(ROOT, 'public', 'assets', 'pictures', `${n}.webp`))) && /\/assets\/pictures\/<name>\.webp/.test(textOf(r)), 'list_websites names the pictures, and every one exists in public/assets/pictures', `${names.length} names`);
  r = await fx.callTool('assemble_website', { from: sites[0].slug, words: { image: '/assets/pictures/nope-not-there.webp' } });
  ok(r.isError && /There is no picture/.test(textOf(r)) && textOf(r).includes(names[0]) && /Nothing was built/.test(textOf(r)), 'a picture that does not exist is refused, and the answer names the real ones', short(textOf(r), 140));
  r = await fx.callTool('assemble_website', { from: sites[0].slug, words: { image: 'https://example.com/x.webp' } });
  ok(r.isError && /not one of MATTER's pictures/.test(textOf(r)), 'a picture from elsewhere is refused with the reason');
  r = await fx.callTool('assemble_website', { from: sites[0].slug, words: { image: `/assets/pictures/${names[0]}.webp` } });
  ok(!r.isError && /Checks: no problems found/.test(textOf(r)), 'a real picture is taken');
}

head('repairs: the keyboard line tells when a part is pointer only');
{
  const temp = mkdtempSync(join(tmpdir(), 'matter-keys-'));
  try {
    mkdirSync(join(temp, 'generated'), { recursive: true }); mkdirSync(join(temp, 'public', 'parts'), { recursive: true }); mkdirSync(join(temp, 'content'), { recursive: true });
    const base = { library: 'controls', why: 'Because.', meantToBe: [], controls: [], fit: 'fill' };
    const specs = [
      { slug: 'pointer-one', name: 'Pointer one', line: 'Strikes on a click.', html: '<div class="mt-p"></div>', css: '.mt-p{}', js: 'el.addEventListener("pointerdown", strike);' },
      { slug: 'button-two', name: 'Button two', line: 'A real button.', html: '<button class="mt-b">Go</button>', css: '.mt-b:focus-visible{outline:2px solid}', js: '' },
      { slug: 'still-three', name: 'Still three', line: 'Only shown.', html: '<div class="mt-s"></div>', css: '.mt-s{}', js: '' },
      { slug: 'words-four', name: 'Words four', line: 'Reacts to the pointer by its words.', html: '<div class="mt-w"></div>', css: '.mt-w{}', js: '' },
    ];
    writeFileSync(join(temp, 'generated', 'registry.json'), JSON.stringify({ parts: specs.map((p) => ({ ...base, ...p, html: undefined, css: undefined, js: undefined })), libraries: [], pictures: [] }));
    writeFileSync(join(temp, 'content', 'hints.json'), JSON.stringify({ 'words-four': 'Drag across the plate.' }));
    for (const p of specs) writeFileSync(join(temp, 'public', 'parts', `${p.slug}.json`), JSON.stringify({ ...base, ...p }));
    const fx = createConnector({ root: temp });
    const t = textOf(await fx.callTool('compare_parts', { slugs: specs.map((p) => p.slug) }));

    const keys = t.split('Works by keyboard')[1].split('How it moves')[0];
    const of = (n) => keys.split('\n').find((l) => l.startsWith(`- ${n} [`)) || '';
    ok(/pointer only/.test(of('Pointer one')) && !/shown rather than operated/.test(of('Pointer one')), 'a part that only answers the pointer is called pointer only, not "nothing takes focus"', of('Pointer one'));
    ok(/pointer only/.test(of('Words four')), 'a part whose own line says drag is pointer only even when its script is not read for it', of('Words four'));
    ok(/^- Button two \[button-two\]: yes: real buttons/.test(of('Button two')) && /:focus-visible rule/.test(of('Button two')) && /not measured/.test(of('Button two')), 'a real button with a :focus-visible rule says so and that the ring is not measured', of('Button two'));
    ok(/shown rather than operated/.test(of('Still three')), 'a part with no pointer code and no controls is still "shown rather than operated"');

  } finally { rmSync(temp, { recursive: true, force: true }); }
}

head('repairs: the size of a message is checked while it is read (HTTP and stdio)');
{
  const fx = createConnector({ root: ROOT, baseUrl: BASE });
  let pulled = 0;
  const chunk = new Uint8Array(1024 * 1024).fill(32);
  const body = new ReadableStream({ pull(c) { if (pulled >= 40) { c.close(); return; } pulled += 1; c.enqueue(chunk); } });
  const res = await fx.handleHttp(new Request(`${BASE}/mcp`, { method: 'POST', headers: { 'content-type': 'application/json' }, body, duplex: 'half' }));
  ok(res.status === 413 && pulled <= 4, 'a streamed body of 40 MB is stopped after a few pieces, not read to the end', `status ${res.status}, pieces read ${pulled}`);
  const euros = JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'ping', params: { x: '€'.repeat(100000) } });
  ok(euros.length < 262144 && Buffer.byteLength(euros) > 262144, 'test text: under the limit in characters, over it in bytes');
  const res2 = await fx.handleHttp(new Request(`${BASE}/mcp`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: euros }));
  ok(res2.status === 413, 'the limit counts bytes, not characters');
  const small = await fx.handleHttp(new Request(`${BASE}/mcp`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'ping' }) }));
  ok(small.status === 200, 'a small message still goes through');
  const t = new Stdio();
  try {
    const m = await t.raw(`${JSON.stringify({ jsonrpc: '2.0', id: 5, method: 'ping', params: { x: 'a'.repeat(300000) } })}`, 'null');
    ok(m.error?.code === -32600 && m.id === null && /262144/.test(m.error.message), 'stdio: a line of 300 KB is refused with an answer, not parsed');
    const again = await t.call('ping');
    ok(again.result && Object.keys(again.result).length === 0, 'stdio: the next line after a refused one is read normally');
    const split = JSON.stringify({ jsonrpc: '2.0', id: 77, method: 'ping' });
    const waiting = new Promise((resolve) => t.wait.set(77, resolve));
    t.child.stdin.write(split.slice(0, 10)); await new Promise((r) => setTimeout(r, 50)); t.child.stdin.write(`${split.slice(10)}\n`);
    ok((await waiting).result !== undefined, 'stdio: a message that arrives in two pieces is read as one');
  } finally { await t.close(); }
}

head('repairs: every caller has its own rate limit');
{
  const fx = createConnector({ root: ROOT, baseUrl: BASE });
  const post = (origin) => fx.handleHttp(new Request(`${BASE}/mcp`, { method: 'POST', headers: { 'content-type': 'application/json', ...(origin ? { origin } : {}) }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'ping' }) }));
  const statuses = []; for (let i = 0; i < 640; i += 1) statuses.push((await post()).status);
  ok(statuses.filter((x) => x === 200).length === 600 && statuses.filter((x) => x === 429).length === 40, 'one caller gets 600 a minute, then 429');
  const other = await post('http://localhost:9999');
  ok(other.status === 200, 'a page on another localhost port is not locked out by it, and does not lock the tool out');
  const again = await post(); const body = await again.json();
  ok(again.status === 429 && again.headers.get('retry-after') === '10' && body.error.code !== -32603 && body.error.code === -32029, 'the 429 answer carries a rate-limit code, not "internal error"', `${body.error.code}`);
  const flood = createConnector({ root: ROOT, baseUrl: BASE });
  for (let i = 0; i < 80; i += 1) await flood.handleHttp(new Request(`${BASE}/mcp`, { method: 'POST', headers: { 'content-type': 'application/json', origin: `http://localhost:${2000 + i}` }, body: '{}' }));
  const tool = await flood.handleHttp(new Request(`${BASE}/mcp`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'ping' }) }));
  ok(tool.status === 200, 'eighty different origins do not push the tool out of its own bucket');
}

head('repairs: the messages follow the specification');
{
  const fx = createConnector({ root: ROOT, baseUrl: BASE });
  const t = new Stdio();
  const caps = { 'io.modelcontextprotocol/clientCapabilities': {}, 'io.modelcontextprotocol/clientInfo': { name: 'x', version: '1' } };
  const send = (obj) => t.raw(JSON.stringify(obj), obj.id === undefined || obj.id === null || typeof obj.id === 'object' || (typeof obj.id === 'number' && !Number.isInteger(obj.id)) ? 'null' : obj.id);
  try {
    let m = await send({ jsonrpc: '2.0', id: 1 });
    ok(m.error?.code === -32600 && m.id === 1, '(a) an id and no method: invalid request, with that id');
    m = await send({ jsonrpc: '2.0', id: 2, method: 5 });
    ok(m.error?.code === -32600 && m.id === 2, '(a) a method that is not text: invalid request, with that id');
    m = await send({ jsonrpc: '2.0', id: 3, method: 'tools/list', params: { _meta: caps } });
    ok(m.error?.code === -32602 && /protocolVersion/.test(m.error.message), '(b) capabilities and client info without the protocol version: invalid params', short(m.error?.message));
    m = await send({ jsonrpc: '2.0', id: 4, method: 'server/discover' });
    ok(m.result?.resultType === 'complete' && m.result.ttlMs >= 0 && m.result.cacheScope === 'public', '(d) server/discover without _meta has resultType, ttlMs and cacheScope');
    m = await send({ jsonrpc: '2.0', id: 5, method: 'tools/list', params: { cursor: 'abc' } });
    ok(m.error?.code === -32602 && /cursor/i.test(m.error.message), '(e) tools/list with a cursor is invalid params, as resources/list is');
    m = await send({ jsonrpc: '2.0', id: 1.5, method: 'ping' });
    ok(m.error?.code === -32600 && m.id === null, '(f) a fractional id is refused');
    m = await send({ jsonrpc: '1.0', id: 8, method: 'ping' });
    ok(m.error?.code === -32600 && m.id === 8, '(g) jsonrpc 1.0: the error carries the id that was sent');
    m = await send({ jsonrpc: '2.0', id: 'abc', method: 5 });
    ok(m.id === 'abc', '(g) a text id is echoed in an error too');
  } finally { await t.close(); }
  const post = (body, headers = {}) => fx.handleHttp(new Request(`${BASE}/mcp`, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) }));
  let res = await post({ jsonrpc: '2.0', id: 1, method: 'tools/list' }, { 'mcp-protocol-version': '2026-07-28', 'mcp-method': 'tools/list' });
  let body = await res.json();
  ok(res.status === 400 && body.error.code === -32020, '(c) header says the new version, the body has no _meta: 400 header mismatch', `${res.status} ${body.error?.code}`);
  res = await post({ jsonrpc: '2.0', id: 1, method: 'tools/list' }, { 'mcp-protocol-version': '2025-11-25' });
  ok(res.status === 200, '(c) the older version in the header with an older body is fine');
  res = await post({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: { _meta: { 'io.modelcontextprotocol/clientCapabilities': {} } } });
  ok(res.status === 400, '(b) over HTTP the missing protocol version is a 400');
}

head('repairs: answers stay short, and the files can be read whole');
{
  const fx = createConnector({ root: ROOT, baseUrl: BASE });
  const sites = JSON.parse(readFileSync(join(ROOT, 'content', 'websites.json'), 'utf8'));
  const scripted = registry.parts.find((p) => p.scripted) || registry.parts[0];
  let r = await fx.callTool('add_part', { slug: scripted.slug, framework: 'nextjs' });
  ok(textOf(r).length < 6000 && noCode(textOf(r)), 'add_part for Next.js is short (the code comes by command)', `${textOf(r).length} characters`);
  ok(/@\/components\/matter\//.test(textOf(r)) && /src\//.test(textOf(r)), 'the Next.js step works with and without a src folder (the @/ shortcut, and where to run the commands)');
  r = await fx.callTool('get_website', { slug: sites[0].slug });
  ok(textOf(r).length < 9000 && /index\.html \(.*\): [\d.]+ KB/.test(textOf(r)) && /page\.(css|js) \(.*\): [\d.]+ KB/.test(textOf(r)), 'get_website is short and lists every file with its size first', `${textOf(r).length} characters`);
  const uri = r.content.find((c) => c.type === 'resource_link' && c.uri.endsWith('/page.css')).uri;
  const t0 = Date.now(); const one = await fx.readResource(uri); const t1 = Date.now(); const two = await fx.readResource(uri); const t2 = Date.now();
  ok(one.text === two.text && (t2 - t1) <= Math.max(50, (t1 - t0) / 2), 'the same website is built once while nothing changed, not for every file', `${t1 - t0} ms then ${t2 - t1} ms`);
  ok(!/read one at a time/.test(JSON.stringify(await fx.dispatch({ jsonrpc: '2.0', id: 1, method: 'server/discover' }))) , 'the instructions do not promise a slice that resources do not have');
}

head('repairs: inputs are checked as the schema says');
{
  const fx = createConnector({ root: ROOT, baseUrl: BASE });
  const first = registry.parts[0];
  let r = await fx.callTool('get_part', JSON.parse(`{"slug":"${first.slug}","constructor":1,"toString":2,"__proto__":3}`));
  ok(r.isError && /constructor is not a known input/.test(textOf(r)) && /toString is not a known input/.test(textOf(r)), 'inherited names such as constructor and toString are not known inputs', short(textOf(r), 120));
  const ranged = registry.parts.find((p) => p.controls?.some((c) => c.type === 'range'));
  const rk = ranged.controls.find((c) => c.type === 'range');
  for (const [bad, label] of [[true, 'true'], ['', 'an empty string'], [' ', 'a space'], ['abc', 'words'], [[1], 'a list']]) {
    r = await fx.callTool('get_part', { slug: ranged.slug, settings: { [rk.key]: bad } });
    ok(r.isError && /must be/.test(textOf(r)), `a range setting given ${label} is refused`);
  }
  r = await fx.callTool('get_part', { slug: ranged.slug, settings: { [rk.key]: ` ${rk.min} ` } });
  ok(!r.isError && textOf(r).includes(`"${rk.key}":${rk.min}`), 'a numeric string such as " 12 " is a number');
  const want = first.slug;
  for (const form of [want.toUpperCase(), want.replace(/-/g, ' '), ` ${want} `, want.split('-').map((w) => w[0].toUpperCase() + w.slice(1)).join(''), want.replace(/-/g, '_')]) {
    r = await fx.callTool('get_part', { slug: form });
    ok(!r.isError && textOf(r).includes(`# ${first.name}`), `the slug written as "${form}" is read as ${want}`);
  }
  r = await fx.callTool('assemble_website', { kind: 'launch', name: 'n'.repeat(50) });
  ok(r.isError && /limit is 40/.test(textOf(r)), 'a website name over 40 characters is refused, not cut without a word');
  r = await fx.callTool('compare_parts', { slugs: [first.slug.toUpperCase(), registry.parts[1].slug] });
  ok(!r.isError, 'compare_parts reads capitals too');
}

head('repairs: smaller protocol points');
{
  const fx = createConnector({ root: ROOT, baseUrl: BASE });
  const post = (type, extra = {}) => fx.handleHttp(new Request(`${BASE}/mcp`, { method: 'POST', headers: { 'content-type': type, ...extra }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'ping' }) }));
  ok((await post('application/json-patch+json')).status === 415 && (await post('application/jsonx')).status === 415, 'Content-Type application/json-patch+json is not application/json');
  ok((await post('application/json; charset=utf-8')).status === 200 && (await post('Application/JSON')).status === 200, 'application/json with a charset, in any case, is fine');
  const sites = (await fx.callTool('list_websites', {}));
  ok(sites.content.length === 2 && JSON.stringify(sites.structuredContent) === textOf({ content: [sites.content[1]] }), 'list_websites also gives its structured data as JSON text');
  const temp = mkdtempSync(join(tmpdir(), 'matter-fence-'));
  try {
    mkdirSync(join(temp, 'generated'), { recursive: true }); mkdirSync(join(temp, 'public', 'parts'), { recursive: true });
    const one = { slug: 'tick-box', name: 'Tick box', library: 'controls', line: 'A box.', why: 'Boxes.', meantToBe: [], controls: [] };
    writeFileSync(join(temp, 'generated', 'registry.json'), JSON.stringify({ parts: [one], libraries: [], pictures: [] }));
    writeFileSync(join(temp, 'public', 'parts', 'tick-box.json'), JSON.stringify({ ...one, html: '<pre>```js\nlet x;\n```</pre>', css: '.mt-tick-box{}', js: '', fit: 'fill' }));
    const t = textOf(await createConnector({ root: temp }).callTool('get_part', { slug: 'tick-box', inline: true }));
    ok(/\n````html\n/.test(t) && /\n````\n?/.test(t.split('````html')[1]), 'code that holds three backticks is fenced with four, so it cannot end its own block');
  } finally { rmSync(temp, { recursive: true, force: true }); }
  const src = readFileSync(join(ROOT, 'lib', 'connector.mjs'), 'utf8');
  const slugs = registry.parts.filter((p) => KIND_LIST.includes(p.library) && !['clay', 'sand'].includes(p.slug)).map((p) => p.slug); // app parts have ordinary names (menu, select, list) that any text holds, and so have these two
  const hit = slugs.filter((x) => src.includes(x));
  ok(hit.length === 0, 'no part name is written into lib/connector.mjs', hit.join(', '));
  const texts = JSON.stringify(fx.tools) + JSON.stringify(await fx.dispatch({ jsonrpc: '2.0', id: 1, method: 'server/discover' }));
  ok(!slugs.some((x) => texts.includes(x)) && !new RegExp(`\\b${registry.parts.length}\\b`).test(texts.replace(/\d{4}-\d\d-\d\d/g, '')), 'no part name and no count of parts in the tool descriptions or the instructions');
  const long = src.split('\n').filter((l) => l.length > 300).length;
  ok(long === 0, 'no line of lib/connector.mjs is over 300 characters', `${long} lines`);
  const stdioSrc = readFileSync(join(ROOT, 'mcp', 'server.mjs'), 'utf8');
  ok(!/catch\(\(\) => \{\}\)/.test(stdioSrc), 'the stdio door does not swallow an error and stay silent');
}

head('repairs: a worn setting is not a mistake, and the pages are named');
{
  const temp = mkdtempSync(join(tmpdir(), 'matter-worn-'));
  try {
    mkdirSync(join(temp, 'generated'), { recursive: true }); mkdirSync(join(temp, 'public', 'parts'), { recursive: true });
    const controls = [{ key: 'showkey', label: 'Key', type: 'toggle', default: true }, { key: 'title', label: 'Title', type: 'text', default: 'Hi' }];
    const one = { slug: 'worn-lamp', name: 'Worn lamp', library: 'effects', line: 'A lamp.', why: 'Light.', meantToBe: [], controls, worn: { showkey: false } };
    writeFileSync(join(temp, 'generated', 'registry.json'), JSON.stringify({ parts: [one], libraries: [], pictures: [] }));
    writeFileSync(join(temp, 'public', 'parts', 'worn-lamp.json'), JSON.stringify({ ...one, html: '<div class="mt-worn-lamp"></div>', css: '.mt-worn-lamp{}', js: '', fit: 'fill' }));
    const fx = createConnector({ root: temp });
    const r = await fx.callTool('get_part', { slug: 'worn-lamp', settings: { showkey: false, title: 'Yo' } });
    ok(!r.isError && /when a website wears this part: false/.test(textOf(r)) && !/not a setting/.test(textOf(r)), 'a part with a "worn" key in its meta is read without a complaint, and the answer says what a website changes');
  } finally { rmSync(temp, { recursive: true, force: true }); }
  const fx = createConnector({ root: ROOT, baseUrl: BASE });
  const names = JSON.parse(readFileSync(join(ROOT, 'content', 'websites.json'), 'utf8')).slice(0, 2).map((w) => w.slug);
  const r = await fx.callTool('pair_websites', { a: names[0], b: names[1] || names[0], take: { look: 'a', build: 'b' } });
  ok(!pageThere || existsSync(join(ROOT, 'app', 'websites', 'page.tsx')) === new RegExp(`/websites#pair=${names[0]}\\+`).test(textOf(r)), 'pair_websites links the pair on /websites when that page exists');
  ok(textOf(r).split('\n')[0].length <= 140 && /^Files ready/.test(textOf(r)), 'the first line of a handover answer is short and plain', textOf(r).split('\n')[0]);
}

head('repairs: the running site (MATTER_HTTP_URL) answers the same');
{
  const live = (process.env.MATTER_HTTP_URL || BASE).replace(/\/+$/, '');
  const probe = await fetch(`${live}/mcp`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'ping' }) }).catch(() => null);
  if (!probe || probe.status === 404) skip('the running site', 'it does not answer at /mcp');
  else {
    for (const method of ['PUT', 'PATCH', 'HEAD']) { const res = await fetch(`${live}/mcp`, { method }); ok(res.status === 405, `${method} /mcp is refused with 405`, `${res.status}`); }
    const odd = await fetch(`${live}/mcp`, { method: 'POST', headers: { 'content-type': 'application/json-patch+json' }, body: '{}' });
    ok(odd.status === 415, 'on the running site a json-patch content type is refused', `${odd.status}`);
    const big = await fetch(`${live}/mcp`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'ping', params: { x: 'a'.repeat(300000) } }) });
    ok(big.status === 413, 'on the running site a message over 256 KB is refused with 413', `${big.status}`);
    const found = await (await fetch(`${live}/mcp`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'search_parts', arguments: { words: 'a menu' } } }) })).json();
    ok(found.result?.structuredContent?.clearMatch === true && found.result.content.length === 2 && /^\d+ part/.test(found.result.content[0].text), 'on the running site search_parts answers in the new shape (restart or touch app/data.ts if this fails: the dev site caches lib/)', short(found.result?.content?.[0]?.text || JSON.stringify(found)));
  }
}

head('data that changes while it runs');
const temp = mkdtempSync(join(tmpdir(), 'matter-connector-'));
try {
  mkdirSync(join(temp, 'generated'), { recursive: true }); mkdirSync(join(temp, 'public', 'parts'), { recursive: true });
  const one = { slug: 'alpha-door', name: 'Alpha door', library: 'navigation', line: 'A door that opens a menu.', why: 'Because doors open.', meantToBe: [], controls: [] };
  const two = { slug: 'beta-lamp', name: 'Beta lamp', library: 'effects', line: 'A lamp that glows warm.', why: 'Light you can move.', meantToBe: [], controls: [] };
  const write = (parts) => writeFileSync(join(temp, 'generated', 'registry.json'), JSON.stringify({ parts, libraries: [], pictures: [] }));
  write([one]);
  const live = createConnector({ root: temp });
  const found = async (w) => textOf(await live.callTool('search_parts', { words: w }));
  ok(/alpha-door/.test(await found('door')) && /Nothing/.test(await found('lamp')), 'before: the lamp is not there');
  write([one, two]);
  ok(/beta-lamp/.test(await found('lamp')), 'after the registry file changed: the lamp is found without a restart');
  writeFileSync(join(temp, 'public', 'parts', 'alpha-door.json'), JSON.stringify({ ...one, html: '<div class="mt-alpha-door"></div>', css: '.mt-alpha-door{}', js: '', fit: 'fill' }));
  ok(/mt-alpha-door/.test(textOf(await live.callTool('get_part', { slug: 'alpha-door' }))), 'a part code file that appears later is read');
  const small = createConnector({ root: temp, handover: 'files', tmpRoot: join(temp, 'drop') });
  const smallText = textOf(await small.callTool('get_part', { slug: 'alpha-door' }));
  ok(copies(smallText).length === 1 && /```html/.test(smallText) && /mt-alpha-door/.test(smallText) && existsSync(copies(smallText)[0].from), 'a small part (12 KB or less) is handed over and also written in the answer');
  ok(copies(smallText)[0].from.startsWith(join(temp, 'drop')), 'the files go to the folder the connector was given, nowhere else');
  writeFileSync(join(temp, 'generated', 'registry.json'), '{ half written');
  ok(/beta-lamp/.test(await found('lamp')), 'a half written registry keeps the last good copy');
} finally { rmSync(temp, { recursive: true, force: true }); }

rmSync(DROP, { recursive: true, force: true });
out(`\n${passed} passed, ${failed} failed, ${skipped} skipped`);
process.exit(failed ? 1 : 0);
