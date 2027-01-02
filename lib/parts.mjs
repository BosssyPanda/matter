// Reads parts from disk and checks them against docs/PART-CONTRACT.md. Node only.
import { KINDS, ROLES } from './outfit.mjs';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import postcss from 'postcss';
import { FONTS } from './fonts.mjs';
import { expandCss, expandHtml, expandJs } from './keys/expand.mjs';
import { inks, look } from './keys/looks.mjs';
import { APP, HOME } from './keys/kinds.mjs';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export { APP };
export const LIBRARIES = [...KINDS, ...APP];
const read = (f) => (existsSync(f) ? readFileSync(f, 'utf8') : null);

/** In a look every app part stands on the colour of its kind, with the ink that goes with it. */
const ground = ({ css, stage }, library) => { if (!look || !/@keys|@sheet/.test(css)) return stage; const [bg, ink] = inks(library); return { ...stage, bg, ink }; };
/** The typeface of the look stands in for that of the grey kit. */
const worn = ({ css, fonts }) => (look && /@keys|@sheet/.test(css) ? [...new Set((fonts ?? []).map((f) => (f === 'Schibsted Grotesk' ? look.face : f)))] : fonts);
/** Loads one part by "library/slug" or by slug alone. */
export function loadPart(id) {
  const dir = id.includes('/') ? join(ROOT, 'parts', id) : LIBRARIES.map((l) => join(ROOT, 'parts', l, id)).find((d) => existsSync(join(d, 'meta.json')));
  if (!dir || !existsSync(join(dir, 'meta.json'))) throw new Error(`No part at ${dir || id}`);
  const meta = JSON.parse(readFileSync(join(dir, 'meta.json'), 'utf8'));
  const part = { ...meta, dir, html: read(join(dir, 'index.html')) || '', css: read(join(dir, 'style.css')) || '', js: read(join(dir, 'script.js')) || '' };
  return APP.includes(meta.library) ? { ...part, fonts: worn(part), stage: ground(part, meta.library), html: expandHtml(part.html), css: expandCss(part.css, meta.library), js: expandJs(part.js) } : part; // app parts share their look and their helpers (lib/keys)
}

export function listParts({ samples = false } = {}) {
  const out = [];
  for (const l of samples ? ['_sample', ...LIBRARIES] : LIBRARIES) {
    const d = join(ROOT, 'parts', l);
    if (!existsSync(d)) continue;
    for (const s of readdirSync(d)) if (existsSync(join(d, s, 'meta.json')) && statSync(join(d, s)).isDirectory()) out.push(`${l}/${s}`);
  }
  return out;
}

const BANNED_FONTS = /(-apple-system|system-ui|ui-sans-serif|BlinkMacSystemFont|Segoe UI|\bRoboto\b|Helvetica|\bArial\b|\bInter\b|Space Grotesk|\bGeist\b|Times New Roman|\bGeorgia\b|Courier New|Instrument Serif)/;

/** Returns { errors, warnings } as plain sentences. */
export function lint(p) {
  const errors = []; const warnings = [];
  const no = (m) => errors.push(m); const hmm = (m) => warnings.push(m);
  const cls = `mt-${p.slug}`;
  const folder = p.dir.split('/').slice(-2);
  if (folder[1] !== p.slug) no(`meta.slug is "${p.slug}" but the folder is "${folder[1]}"`);
  if (folder[0] !== '_sample' && folder[0] !== p.library) no(`meta.library is "${p.library}" but the folder is "${folder[0]}"`);
  if (p.shelf && HOME[p.shelf] !== p.library) no(`meta.shelf: ${Object.entries(HOME).map(([k, v]) => `"${k}" belongs to ${v}`).join(', ')}`);
  if (!/^[a-z][a-z0-9]*(-[a-z0-9]+)*$/.test(p.slug)) no('slug must be lower-case words joined by hyphens');
  for (const k of ['name', 'line', 'why']) if (!p[k] || typeof p[k] !== 'string') no(`meta.${k} is missing`);
  if (p.line?.length > 140) no(`meta.line is ${p.line.length} characters, the limit is 140`);
  if (!Array.isArray(p.meantToBe) || p.meantToBe.length < 3 || p.meantToBe.length > 6) no('meta.meantToBe needs three to six statements');
  if (!['fill', 'hug'].includes(p.fit)) no('meta.fit must be "fill" or "hug"');
  if (!(p.size?.w >= 1 && p.size.w <= 12 && p.size?.h >= 1 && p.size.h <= 12)) no('meta.size needs w 1 to 12 and h 1 to 12');
  if (!p.stage?.bg || !p.stage?.ink) no('meta.stage needs bg and ink');
  for (const l of p.links || []) if (!LIBRARIES.includes(l) || l === p.library) no(`meta.links: "${l}" is not another library`);
  for (const f of p.fonts || []) if (!FONTS[f]) no(`Typeface "${f}" is not in lib/fonts.mjs`);
  for (const d of Object.keys(p.deps || {})) if (!['three', 'gsap'].includes(d)) no(`Dependency "${d}" is not allowed`);
  const s = p.source || {};
  if (!['observed', 'original'].includes(s.kind)) no('meta.source.kind must be "observed" or "original"');
  if (!s.observation) no('meta.source.observation is missing');
  if (s.kind === 'observed') for (const k of ['site', 'url', 'evidence', 'changed']) if (!s[k]) no(`meta.source.${k} is missing for an observed part`);
  if (s.award && !/^https:\/\//.test(s.award.proof || '')) no('meta.source.award needs a proof link');
  if (!p.views) no('meta.views is missing (use null for the ones that do not apply)');

  const cs = p.controls || [];
  if (cs.length < 3 || cs.length > 8) no(`${cs.length} controls, expected 3 to 7`);
  for (const c of cs) {
    if (!/^[a-z][a-z0-9-]*$/.test(c.key || '')) no(`Control key "${c.key}" must be lower-case letters, digits or hyphens`);
    if (!c.label) no(`Control "${c.key}" has no label`);
    if (!['range', 'color', 'select', 'toggle', 'text', 'image'].includes(c.type)) no(`Control "${c.key}" has unknown type "${c.type}"`);
    if (c.default === undefined) no(`Control "${c.key}" has no default`);
    if (c.type === 'range' && !(c.min < c.max && c.default >= c.min && c.default <= c.max)) no(`Control "${c.key}": min, max and default do not fit together`);
    if (c.type === 'select' && !(c.options || []).map(String).includes(String(c.default))) no(`Control "${c.key}": default is not one of the options`);
    if (c.type === 'color' && !/^#[0-9a-f]{6}$/i.test(c.default)) no(`Control "${c.key}": use a six-digit hex colour`);
    const used = c.target === 'attr' ? p.css.includes(`[data-${c.key}`) || p.js.includes(`data-${c.key}`) || p.js.includes(`dataset`) : c.target === 'text' ? p.html.includes(`data-text="${c.key}"`) : c.target === 'image' ? p.html.includes(`data-image="${c.key}"`) : c.target === 'js' ? new RegExp(`\\b${c.key.replace(/-/g, '\\-')}\\b`).test(p.js) : p.css.includes(`var(--${c.key}`) || p.js.includes(`--${c.key}`);
    if (!used) no(`Control "${c.key}" is never used by the part`);
    if (c.type === 'text' && c.target !== 'text' && c.target !== 'js') hmm(`Text control "${c.key}" usually needs "target": "text"`);
    if (c.type === 'image' && c.target !== 'image') no(`Image control "${c.key}" needs "target": "image"`);
  }
  if (new Set(cs.map((c) => c.key)).size !== cs.length) no('Two controls share a key');

  const html = p.html.trim();
  if (!html) no('index.html is empty');
  if (!new RegExp(`^<[a-z][\\w-]*[^>]*class="[^"]*\\b${cls}(?=[\\s"])`).test(html)) no(`The first element of index.html needs class="${cls}"`);
  if (/<(style|script|link|iframe)\b/i.test(html)) no('index.html must not contain style, script, link or iframe');
  if (/\son[a-z]+="/i.test(html)) no('index.html has an inline event handler');
  if (/<h1\b/i.test(html)) no('Use h2 or lower, the page owns h1');
  for (const m of html.matchAll(/<!--([\s\S]*?)-->/g)) if (!/^\/?slot$/.test(m[1])) no(`Remove the comment in index.html: ${m[1].slice(0, 40)}`);
  for (const m of html.matchAll(/\sid="([^"]*)"/g)) if (!m[1].startsWith('{{uid}}')) no(`id="${m[1]}" must start with {{uid}}-`);
  for (const m of html.matchAll(/<img\b[^>]*>/g)) { if (!/\salt="/.test(m[0])) no('An img has no alt text'); if (!/\ssrc="(\/assets\/|data:)/.test(m[0])) no(`Picture must come from /assets/: ${m[0].slice(0, 80)}`); if (p.js && /(texImage2D|drawImage)/.test(p.js) && !/crossorigin="anonymous"/.test(m[0])) no('An img that a script draws from needs crossorigin="anonymous"'); }
  for (const m of html.matchAll(/\/assets\/[\w./-]+/g)) if (!existsSync(join(ROOT, 'public', m[0]))) no(`File does not exist: ${m[0]}`);
  if (p.slot && !/<!--slot-->[\s\S]*<!--\/slot-->/.test(html)) no('meta.slot is true but index.html has no slot markers');
  if (!p.slot && /<!--slot-->/.test(html)) no('index.html has slot markers but meta.slot is not true');
  if (p.slug !== 'emoji-picker' && /[\u{1F000}-\u{1FAFF}\u2728\u2B50]/u.test(html + JSON.stringify(cs))) no('No emoji'); // the emoji picker is made of them
  if (/lorem ipsum/i.test(html)) no('No lorem ipsum');

  if (!p.css.trim()) no('style.css is empty');
  let hasMotion = false;
  try {
    postcss.parse(p.css).walk((n) => {
      if (n.type === 'atrule') {
        if (['import', 'font-face', 'charset'].includes(n.name)) no(`@${n.name} is not allowed`);
        if (/keyframes$/.test(n.name) && !n.params.startsWith(cls)) no(`Keyframes "${n.params}" must be named ${cls}-…`);
        if (n.name === 'counter-style' && !n.params.startsWith(cls)) no(`Counter style "${n.params}" must be named ${cls}-…`);
      }
      if (n.type === 'rule' && !/keyframes$/.test(n.parent?.name || '')) for (const sel of n.selectors) if (!new RegExp(`^\\.${cls}(?![\\w])`).test(sel) && !sel.startsWith(`.${cls}__`) && !sel.startsWith(`.${cls}--`) && !sel.startsWith('&') && !sel.startsWith(`:where(.${cls}`)) no(`Selector must start with .${cls}: ${sel.slice(0, 60)}`);
      if (n.type === 'decl') {
        if (/(^|[\s(,])[\d.]+(vw|vh|vmin|vmax|svh|dvh|lvh|svw|dvw)\b/.test(n.value)) no(`Viewport unit in "${n.prop}: ${n.value.slice(0, 50)}". Use cqi or cqb`);
        if (/backdrop-filter/.test(n.prop) && p.shelf !== 'styles') no('backdrop-filter is banned (frosted glass): only a part of the shelf Styles may show it');
        if (/url\(\s*['"]?https?:/.test(n.value)) no(`Outside address in "${n.prop}"`);
        if (/^(font|font-family|--[\w-]*font[\w-]*|--display|--text|--mono)$/.test(n.prop)) { if (BANNED_FONTS.test(n.value)) no(`Banned typeface in "${n.value.slice(0, 60)}"`); for (const m of n.value.matchAll(/["']([^"']+)["']/g)) if (FONTS[m[1]] && !(p.fonts || []).includes(m[1])) no(`"${m[1]}" is used but not listed in meta.fonts`); else if (!FONTS[m[1]]) no(`"${m[1]}" is not an approved typeface`); }
        if (/^(transition|animation)/.test(n.prop) && n.value !== 'none') { hasMotion = true; if (/(^|[\s,])ease([\s,]|$)/.test(n.value)) hmm(`Default "ease" in "${n.prop}: ${n.value.slice(0, 60)}". Choose the curve by hand`); }
        if (n.prop === 'border-radius' && /9{3,}px/.test(n.value)) hmm('Pill shape: make sure it is meant');
        if (n.prop === 'background-clip' && n.value === 'text' || n.prop === '-webkit-background-clip' && n.value === 'text') hmm('Gradient or picture text: fine for a real material, banned as a plain gradient');
      }
    });
  } catch (e) { no(`style.css does not parse: ${e.message}`); }
  if ((hasMotion || /requestAnimationFrame|\.animate\(/.test(p.js)) && !/prefers-reduced-motion/.test(p.css + p.js)) no('It moves but has no prefers-reduced-motion version');
  if (/<(button|a|input|select|textarea|summary)\b|tabindex="0"/.test(html) && !/:focus-visible/.test(p.css)) no('It can be focused but has no :focus-visible style');

  if (p.js) {
    if (!/export function mount\s*\(\s*root\s*,\s*options/.test(p.js)) no('script.js must have: export function mount(root, options = {})');
    if (!/destroy\s*[(:]/.test(p.js) || !/update\s*[(:]/.test(p.js)) no('mount must return update and destroy');
    if (/\bconsole\./.test(p.js)) no('Remove console calls');
    if (/\b(fetch\(|XMLHttpRequest|WebSocket|importScripts|eval\(|new Function)/.test(p.js)) no('Network or eval is not allowed in script.js');
    if (/\bwindow\.[A-Za-z_$][\w$]*\s*=[^=]/.test(p.js)) no('script.js writes a global variable');
    if (/document\.(querySelector|getElementById)/.test(p.js)) no('Look inside root, not in the whole document');
    if (/requestAnimationFrame/.test(p.js) && !/cancelAnimationFrame/.test(p.js)) no('requestAnimationFrame without cancelAnimationFrame');
    if (/setInterval/.test(p.js) && !/clearInterval/.test(p.js)) no('setInterval without clearInterval');
    if (/<form(?![^>]*\bmethod=)/.test(p.html)) no('a form needs method="post": without it a press before the script is there puts what was typed (also a password) into the address');
    if (/\.href\s*=\s*(\w+\.)?(href|link|url|to)\b|setAttribute\('href',\s*(\w+\.)(href|link|url|to)\b|\.href\s*=\s*\w+\.(href|link|url|to)\s*\|\|/.test(p.js) && !/javascript/i.test(p.js) && !/\^\(https\?:/.test(p.js)) no('A link that comes from data needs a guard: javascript: and data: must never reach href');
    if (/innerHTML\s*=/.test(p.js)) hmm('innerHTML: make sure no visitor text goes through it');
    if (/getContext\(['"]webgl/.test(p.js) && !/WEBGL_lose_context/.test(p.js)) no('Free the WebGL context in destroy (WEBGL_lose_context)');
    if (/requestAnimationFrame/.test(p.js) && !/IntersectionObserver/.test(p.js)) hmm('A frame loop without IntersectionObserver keeps running off screen');
    for (const m of p.js.matchAll(/from\s+['"]([^'"]+)['"]/g)) { const d = m[1].split('/')[0]; if (!(d in (p.deps || {}))) no(`"${m[1]}" is imported but "${d}" is not in meta.deps`); }
  }
  for (const c of cs) for (const [option, set] of Object.entries(c.sets || {})) { if (!(c.options || []).map(String).includes(option)) no(`"sets" of "${c.key}" names an unknown option "${option}"`); for (const k of Object.keys(set)) if (!k.startsWith('_') && !cs.some((x) => x.key === k)) no(`"sets" of "${c.key}" names an unknown setting "${k}"`); }
  if (p.page && typeof p.page.tokens !== 'object') no('meta.page.tokens is missing');
  for (const [k, v] of Object.entries(p.page?.tokens || {})) { if (!k.startsWith('--mt-')) no(`Page token "${k}" must start with --mt-`); for (const m of String(v).matchAll(/\{([\w-]+)\}/g)) if (!cs.some((c) => c.key === m[1] || (m[1].startsWith('_') && c.sets && Object.values(c.sets).every((s) => m[1] in s)))) no(`Page token "${k}" uses {${m[1]}}, which is not a control`); }
  if (['type', 'colour'].includes(p.library) && !p.page) no('Type and colour parts must dress a whole page (meta.page)');
  if (p.library === 'colour') for (const k of ['why', 'feeling', 'fits']) if (!p.mix?.[k]) no(`meta.mix.${k} is missing: a colour part says why its colours work together, what they feel like and what they suit`);
  if (p.library === 'sections' && !ROLES.includes(p.role)) no(`meta.role is missing: ${ROLES.join(', ')}`);
  if (!(p.demo || []).length && p.js) hmm('No demo steps: add the action that shows it at its best');
  // Signs of machine-made design. Errors are never right here; warnings need a reason a designer would accept.
  const words = `${html.replace(/<[^>]+>/g, ' ')} ${cs.filter((c) => c.type === 'text').map((c) => c.default).join(' ')} ${p.line} ${p.why}`;
  const phrase = words.match(/\b(elevate|seamless(ly)?|unlock|empower\w*|effortless(ly)?|curated|timeless|reimagin\w+|game-?chang\w+|cutting-edge|next-level|unleash|supercharge|meet the future|discover the|experience the|where \w+ meets|look no further|crafted with|in today's|not just an? [\w ]+, it's|say goodbye|transform your)\b/i); if (phrase) no(`Slogan language: "${phrase[0]}". Say the plain, specific thing`);
  if (/[—–]\s|\s[—–]/.test(words)) no('Dash used as punctuation in the words. Use a full stop, a comma or a colon');
  const kit = `${p.css} ${html} ${p.js}`.match(/#(3b82f6|2563eb|6366f1|4f46e5|8b5cf6|7c3aed|a855f7|9333ea|d946ef|ec4899|f43f5e|10b981|14b8a6|06b6d4|0ea5e9|f59e0b|f97316|ef4444|22c55e|1f2937|111827|374151|4b5563|6b7280|9ca3af|d1d5db|e5e7eb|f3f4f6|f9fafb|0f172a|1e293b|334155|475569|64748b|94a3b8|cbd5e1|e2e8f0|f1f5f9|f8fafc)\b/i); if (kit) no(`${kit[0]} is a stock framework colour. Mix your own`);
  if (/transition:\s*all\b/.test(p.css)) no('transition: all. Name what moves');
  if (/translateY\(-[1-6]px\)/.test(p.css) && /:hover/.test(p.css)) hmm('A small lift on hover is the most common template gesture. What would this material really do?');
  if (/letter-spacing:\s*0?\.(0[6-9]|[1-9])\d*em/.test(p.css) && /text-transform:\s*uppercase/.test(p.css)) hmm('Small spaced capitals: a template habit. Keep them only where the real object has them');
  if (/box-shadow:[^;]*\b0 (1|2|4|8|10|20)px (2|3|4|6|10|15|20|24|25|30|32|40)px[^;]*rgba?\(0[, ]+0[, ]+0[, /]+0?\.(0\d|1\d?)\)/.test(p.css)) hmm('Stock soft grey shadow. Give the shadow the direction, length and colour of the light in this scene');
  if (/filter:\s*blur\(/.test(p.css) && !['effects', 'imagery', 'backgrounds'].includes(p.library)) hmm('Blur: only when light or a lens would cause it');
  if ((p.css.match(/border-radius:\s*(8|10|12|14|16|20|24)px/g) || []).length > 2) hmm('Many rounded boxes of the kit kind. Check that the corners belong to the object');
  if (/font-size:\s*(9|10|10\.5)px/.test(p.css)) hmm('Text of 10 px or less: too small to read on a laptop');
  const kb = (p.html.length + p.css.length + p.js.length) / 1024;
  if (kb > 60) hmm(`${kb.toFixed(0)} KB of code is a lot to paste`);
  return { errors: [...new Set(errors)], warnings: [...new Set(warnings)], kb: +kb.toFixed(1) };
}
