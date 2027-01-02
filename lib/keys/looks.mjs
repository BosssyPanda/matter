// The look of the app parts. They wear "signal" since 2 January 2027. MATTER_LOOK names another one for a picture to compare; MATTER_LOOK= (empty) is the grey kit they wore before.
// A look is a sheet of recipes that takes the place of those in recipes.css (looks/<name>.css), a set of colours for every kind, and one pass that takes the shading out of what the parts draw themselves.
export const LOOK = process.env.MATTER_LOOK ?? 'signal';

/** Paper, pen and a loud third colour for every kind. */
const PAIRS = {
  'two-inks': {
    face: 'Hubot Sans',
    of: {
      fields: ['#ffb9cc', '#0a3d2c', '#ff4f1f'], choices: ['#173f35', '#f7b8cf', '#ffd23f'], dates: ['#ffb627', '#3a0f3d', '#ff5a36'], buttons: ['#1e2bd6', '#ffe1c4', '#ff6b3d'],
      tables: ['#bcd9ff', '#4d0c1c', '#ff5533'], dialogs: ['#5c1230', '#ffc39e', '#f6e04b'], messages: ['#b9e08c', '#1c1552', '#ff4b2b'], frames: ['#0f2f4f', '#ffcf5c', '#ff7a59'],
      pieces: ['#ff7f5c', '#10233f', '#fff3c9'], charts: ['#10231c', '#c8ee7a', '#ff8fb1'], chat: ['#f6c9a0', '#6d0f2c', '#1d4fd0'], shop: ['#ffe14d', '#153b2b', '#ff5a36'],
      people: ['#8fd3c7', '#4a1118', '#fff2cf'], media: ['#2a0f2e', '#ff9a62', '#8ee0c8'], screens: ['#f4dcc0', '#123a33', '#ff5a36'], icons: ['#ffc9d6', '#0a3d2c', '#ff4f1f'], sounds: ['#173f35', '#f7b8cf', '#ffd23f'],
    },
  },
  signal: {
    face: 'Saira',
    of: Object.fromEntries(Object.entries({ fields: '#ffcf00', choices: '#ff5a1f', dates: '#19c37d', buttons: '#ff8fb8', tables: '#5ec8ff', dialogs: '#ffcf00', messages: '#ff5a1f', frames: '#c6f04a', pieces: '#ff8fb8', charts: '#5ec8ff', chat: '#19c37d', shop: '#ffcf00', people: '#c6f04a', media: '#ff5a1f', screens: '#ffcf00', icons: '#5ec8ff', sounds: '#ff8fb8' }).map(([k, c]) => [k, [c, '#0b0b0c', c]])),
  },
  bare: {
    face: 'Mona Sans', larger: 1.16,
    of: {
      fields: ['#d8361e', '#ffe6cf', '#ffd400'], choices: ['#0c5a46', '#ffc7d9', '#ffe14d'], dates: ['#f4b6c8', '#8c0f2a', '#1b3fd1'], buttons: ['#ffc800', '#7a1030', '#0a6b57'],
      tables: ['#17367d', '#ffc9a3', '#ffe14d'], dialogs: ['#ff8a3c', '#3c0d2c', '#fff3d6'], messages: ['#8fd0b0', '#5e0f1d', '#1b3fd1'], frames: ['#7a1030', '#ffc2a8', '#ffd400'],
      pieces: ['#bfe3f2', '#a11a12', '#14213d'], charts: ['#3a0f2c', '#ffb38a', '#7fe0c0'], chat: ['#ffdf6b', '#10473a', '#d8361e'], shop: ['#1f6fd6', '#fff0c2', '#ffd400'],
      people: ['#e9a7c4', '#123f35', '#d8361e'], media: ['#123f35', '#ffb9a0', '#ffe14d'], screens: ['#ff8a3c', '#3c0d2c', '#fff3d6'], icons: ['#bfe3f2', '#a11a12', '#14213d'], sounds: ['#8fd0b0', '#5e0f1d', '#1b3fd1'],
    },
  },
};
export const look = PAIRS[LOOK] ?? null;
if (LOOK && !look) throw new Error(`No look "${LOOK}". There are: ${Object.keys(PAIRS).join(', ')}`);
export const inks = (library) => look?.of[library] ?? look?.of.fields ?? null;
/** The colours of a kind as plain custom properties: a page may still set --k-paper, --k-pen and --k-loud for all parts at once. */
export const dye = (library) => { const [paper, pen, loud] = inks(library); return `--paper: var(--k-paper, ${paper}); --pen: var(--k-pen, ${pen}); --loud: var(--k-loud, ${loud});`; };

/** The soft colours of people and of rows of numbers become the loud ones of the house. */
const TONES = { signal: { '#e3e0d8': '#ffffff', '#6fb488': '#19c37d', '#e0694e': '#ff5a1f', '#5ea7ab': '#5ec8ff', '#d29a72': '#ff8fb8', '#b9c27a': '#c6f04a', '#e6c230': '#ffcf00', '#5590ec': '#ff8fb8', '#e8603a': '#ff5a1f', '#2fa37a': '#19c37d', '#b98ae6': '#ffcf00', '#8a8b90': '#98989d' } }[LOOK];
export const tone = (code) => (TONES ? code.replace(/#[0-9a-f]{6}\b/gi, (h) => TONES[h.toLowerCase()] ?? h) : code);

/** An edge without any blur: two lengths, a nought, perhaps a spread. */
const HARD = /^(inset )?(0|calc\([^()]*(\([^()]*\)[^()]*)*\)|-?[\d.]+px) (0|calc\([^()]*(\([^()]*\)[^()]*)*\)|-?[\d.]+px) 0( |$)/;
const MEANT = /var\(--(ink|focus|bad|good|mark|wait|danger|pen|loud|lamp|c|c\d|key|strong)\b/;
const commas = (v) => { const out = []; let depth = 0, at = 0; for (let i = 0; i < v.length; i++) { if (v[i] === '(') depth++; else if (v[i] === ')') depth--; else if (v[i] === ',' && !depth) { out.push(v.slice(at, i).trim()); at = i + 1; } } out.push(v.slice(at).trim()); return out; };
/** A gradient that only shades becomes its own colour. One that shows something (a share, a fade to nothing) stays. */
const plain = (layer) => {
  if (!/gradient\(/.test(layer)) return layer;
  const all = [...new Set([...layer.matchAll(/var\((--[\w-]+)/g)].map((m) => m[1]).filter((n) => n !== '--u'))]; if (all.length === 1 && /^linear/.test(layer) && /#fff|#000/.test(layer) && !/transparent/.test(layer)) return `var(${all[0]})`;
  if (!/gradient\(/.test(layer) || /transparent|conic|var\(--(at|share|p|x|y|from|to|w|done|value|fill|pos|part)\b/.test(layer) || (/^linear/.test(layer) && /\d%\s+\d+%/.test(layer))) return layer;
  if (/^repeating/.test(layer)) return /var\(--(?!u\b)|#[0-9a-f]{3}/i.test(layer) ? layer : null; // fine stripes of light and shade go
  const names = [...layer.matchAll(/var\((--[\w-]+)/g)].map((m) => m[1]).filter((n) => !['--u', '--lift', '--glint'].includes(n));
  return names.length ? `var(${names[0]})` : null;
};
const BOARD = /^(var\(--(well|panel)\)|color-mix\(in oklab, var\(--(well|panel)\).*)$/;
/** Takes lamps, edges and soft shadows out of a whole style sheet. White and black veils become veils of the pen. */
export function flatten(root) {
  root.walkDecls('--face', (d) => { if (/#000|#fff/.test(d.value)) d.remove(); }); // the pressed shade of a key belongs to the old lamp
  root.walkDecls((d) => {
    if (/^--(up|down|sunk|slab|glint)$/.test(d.prop)) return;
    if (d.prop === 'box-shadow') { const keep = commas(d.value).filter((s) => (HARD.test(s) && MEANT.test(s)) || /\b\d{4,}px\b|\d{3}v(max|w)\b/.test(s)); d.value = keep.length ? keep.join(', ') : 'none'; return; }
    if (!/^--(?!lamp)/.test(d.prop)) { const word = /^(color|fill|stroke|caret-color|text-decoration-color|scrollbar-color)$/.test(d.prop); d.value = d.value.replace(/#([0-9a-f]{6})\b/gi, (m, h) => { const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)), top = Math.max(r, g, b), low = Math.min(r, g, b); if (top - low > 18 || d.parent?.parent?.name === 'recipe') return m; return top > 210 ? (word ? 'var(--ink)' : 'var(--key)') : top < 60 ? (word ? 'var(--key-ink)' : 'var(--well)') : word ? 'color-mix(in oklab, currentColor 74%, transparent)' : 'var(--quiet)'; }); } // greys of the old kit, by what they paint
    if (look?.larger && d.prop === 'font-size') { d.value = d.value.replace(/calc\((\d+(?:\.\d+)?) \* var\(--u\)\)/g, (m, n) => (d.parent?.parent?.name === 'recipe' ? m : `calc(${Math.round(n * look.larger * 10) / 10} * var(--u))`)); return; }
    if (/^border(-\w+)*-radius$/.test(d.prop)) { if (/calc\(|\dpx/.test(d.value) && !/%/.test(d.value)) d.value = 'var(--r)'; return; }
    if (d.prop === 'clip-path') d.value = d.value.replace(/ round calc\([^()]*(\([^()]*\)[^()]*)*\)/g, '');
    if (d.prop === 'text-shadow' || (d.prop === 'filter' && /drop-shadow/.test(d.value))) { d.value = 'none'; return; }
    if (/^background(-image)?$/.test(d.prop) && /gradient\(/.test(d.value)) { const layers = commas(d.value).map(plain).filter(Boolean); const last = layers.findIndex((l) => /^var\(--[\w-]+\)$/.test(l)); d.value = (last < 0 ? layers : layers.slice(0, last + 1)).join(', ') || 'none'; if (d.prop === 'background-image' && /^var\(--[\w-]+\)$/.test(d.value)) d.prop = 'background'; }
    d.value = d.value.replace(/rgb\(255 255 255 \/ (\.?\d*\.?\d+)\)/g, (_, a) => `color-mix(in oklab, var(--ink) ${Math.round(Math.min(1, Number(a) * 1.25) * 100)}%, transparent)`).replace(/rgb\(0 0 0 \/ (\.?\d*\.?\d+)\)/g, (_, a) => `color-mix(in oklab, var(--ink) ${Math.round(Number(a) * 45)}%, transparent)`);
  });
}
/** What a part paints black itself brings the colours for black along. */
export function grounded(root, board) {
  if (board) root.walkRules((r) => { const paints = r.nodes.some((n) => n.type === 'decl' && /^background(-color)?$/.test(n.prop) && BOARD.test(n.value)); if (paints && !r.nodes.some((n) => n.prop === '--ink')) r.prepend(board.nodes.map((n) => n.clone())); });
}
