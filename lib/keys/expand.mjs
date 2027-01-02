// Turns the short words of an app part into plain code: `@keys key;` into CSS, `{{icon:check}}` into an SVG, `import { float } from 'keys'` into the functions themselves.
// So every copied part stands on its own, and all parts share one look.
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import postcss from 'postcss';
import { LOOK, dye, flatten, grounded, tone } from './looks.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const cache = new Map();
/** Reads a file again only when it has changed: the site's own tools run for hours. */
function fresh(name, make, as = name) {
  const file = join(HERE, name); if (!existsSync(file)) return make(''); const at = statSync(file).mtimeMs; const hit = cache.get(as);
  if (hit?.at === at) return hit.value; const value = make(readFileSync(file, 'utf8')); cache.set(as, { at, value }); return value;
}
const recipes = () => fresh('recipes.css', (css) => { const map = new Map(); postcss.parse(css || '').walkAtRules('recipe', (n) => { map.set(n.params.trim(), n); }); return map; });
/** The recipes of another look take the place of ours (only while pictures are made to choose from). */
const worn = () => (LOOK ? new Map([...recipes(), ...fresh(`looks/${LOOK}.css`, (css) => { const map = new Map(); postcss.parse(css.replace('DYE', '--dye: here;')).walkAtRules('recipe', (n) => { map.set(n.params.trim(), n); }); return map; })]) : recipes());
/** What a single part needs on top, because it draws something of its own: `@part slug { … }` in the sheet of the look. */
const patches = () => fresh(`looks/${LOOK}.css`, (css) => { const map = new Map(); postcss.parse(css.replace('DYE', '--dye: here;')).walkAtRules('part', (n) => { for (const k of splitList(n.params)) map.set(k, [...(map.get(k) ?? []), n]); }); return map; }, 'patches');
export const recipeNames = () => [...recipes().keys()];
const sheets = () => fresh('sheets.css', (css) => { const map = new Map(); postcss.parse(css || '').walkAtRules('sheet', (n) => { map.set(n.params.trim(), n); }); return map; });
export const sheetNames = () => [...sheets().keys()];
/** `@sheet menu;` at the top level of a style.css: a whole group of rules (a menu, a month), named after the part. */
function layOut(root, cls) {
  root.walkAtRules('sheet', (at) => {
    const sheet = sheets().get(at.params.trim()); if (!sheet) throw at.error(`No sheet "${at.params}". There are: ${sheetNames().join(', ')}`);
    const own = (s) => s.replaceAll('&', `.${cls}`).replaceAll('NAME', cls); const copy = sheet.clone();
    copy.walkRules((r) => { if (r.parent.type !== 'rule') r.selector = own(r.selector); }); copy.walkAtRules((r) => { r.params = own(r.params); }); copy.walkDecls((d) => { d.value = d.value.replaceAll('NAME', cls); });
    at.replaceWith(copy.nodes);
  });
}

const splitList = (s) => postcss.list.comma(s);
const under = (parents, sel) => parents.flatMap((p) => splitList(sel).map((s) => (s.includes('&') ? s.replaceAll('&', p) : `${p} ${s}`))).join(', ');

export function expandCss(css, library) {
  if (!/@keys|@sheet/.test(css)) return css;
  const book = worn(); const root = postcss.parse(tone(css)), cls = css.match(/\.(mt-[a-z0-9]+(?:-[a-z0-9]+)*)/)?.[1] ?? 'mt';
  layOut(root, cls);
  if (LOOK) { root.walkDecls((d) => { d.value = tone(d.value); }); flatten(root); for (const own of patches().get(cls.slice(3)) ?? []) root.append(postcss.parse(own.toString().replace(/^@part[^{]*\{|\}$/g, '').replaceAll('&', `.${cls}`)).nodes); }
  root.walkAtRules('keys', (at) => {
    const rule = at.parent; if (rule?.type !== 'rule') throw at.error('@keys has to stand inside a rule');
    const parents = rule.selectors; let place = rule;                                   // the recipe's states follow the rule, in their own order
    for (const name of splitList(at.params)) {
      const recipe = book.get(name); if (!recipe) throw at.error(`No recipe "${name}". There are: ${[...book.keys()].join(', ')}`);
      recipe.each((n) => {
        if (n.type === 'decl') { at.before(n.clone()); return; }
        if (n.type === 'rule') { const r = n.clone({ selector: under(parents, n.selector) }); place.after(r); place = r; return; }
        if (n.type === 'atrule') { const m = n.clone(); m.walkRules((r) => { r.selector = under(parents, r.selector); }); place.after(m); place = m; }
      });
    }
    at.remove();
  });
  if (LOOK) { root.walkDecls('--dye', (d) => { d.replaceWith(postcss.parse(dye(library)).nodes); }); grounded(root, book.get('board')); }
  return root.toString().replace(/\n\s*\n+/g, '\n');
}

const icons = () => fresh('icons.txt', (t) => new Map(t.split('\n').map((l) => l.match(/^([a-z][\w-]*)\s+(.+)$/)).filter(Boolean).map((m) => [m[1], m[2].trim()])));
export const iconNames = () => [...icons().keys()];
/** One sign, 24 by 24, drawn with the text's colour. Paths of plain lines; "o:" marks a filled shape. */
export function icon(name) {
  const d = icons().get(name); if (!d) throw new Error(`No icon "${name}". There are: ${iconNames().join(', ')}`);
  return `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">${d.split('|').map((p) => (p.startsWith('o:') ? `<path d="${p.slice(2).trim()}" fill="currentColor" stroke="none"/>` : `<path d="${p.trim()}"/>`)).join('')}</svg>`;
}
export const expandHtml = (html) => html.replace(/\{\{icon:([\w-]+)\}\}/g, (_, n) => icon(n));

const helpers = () => fresh('helpers.js', (t) => { const map = new Map(); for (const m of t.matchAll(/^\/\/ == (\w+)(?: needs ([\w, ]+))?\n([\s\S]*?)(?=^\/\/ == |(?![\s\S]))/gm)) map.set(m[1], { needs: m[2] ? m[2].split(',').map((x) => x.trim()) : [], code: m[3].trim() }); return map; });
export const helperNames = () => [...helpers().keys()];
export function expandJs(js) {
  const signs = (t) => t.replace(/['"`]\{\{icon:([\w-]+)\}\}['"`]/g, (_, n) => `'${icon(n)}'`); const out = tone(js);
  const use = out.match(/^import\s*\{([^}]+)\}\s*from\s*['"]keys['"];?[^\n]*\n/m); if (!use) return signs(out);
  const book = helpers(), want = []; const add = (n) => { const h = book.get(n); if (!h) throw new Error(`No helper "${n}". There are: ${helperNames().join(', ')}`); if (want.includes(n)) return; h.needs.forEach(add); want.push(n); };
  use[1].split(',').map((x) => x.trim()).filter(Boolean).forEach(add);
  return signs(out.replace(use[0], () => `${want.map((n) => book.get(n).code).join('\n')}\n`));
}
