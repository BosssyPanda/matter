import { names, unit } from 'keys';

/** Your own content goes in place of the picture. The mark lies above everything in the part. */
export function mount(root, options = {}) {
  let o = { word: '', strength: 34, size: 40, turn: -24, apart: 150, ...options }, mark = null, held = false; const NS = 'http://www.w3.org/2000/svg', id = names('mark'), make = (tag, at) => { const el = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(at)) el.setAttribute(k, v); return el; };
  function draw() {
    held = true; mark?.remove(); const word = String(o.word).trim(), s = o.size * unit(root); mark = make('svg', { 'aria-hidden': 'true', width: '100%', height: '100%', style: `position:absolute;inset:0;z-index:2;pointer-events:none;opacity:${o.strength / 100}` });
    if (word) {
      const probe = document.createElement('canvas').getContext('2d'); probe.font = `800 ${s}px ${getComputedStyle(root).fontFamily}`; const w = probe.measureText(word).width, far = o.apart / 100, a = w + s * far, b = s * (0.9 + far * 0.75), pattern = make('pattern', { id, patternUnits: 'userSpaceOnUse', width: a, height: b * 2, patternTransform: `rotate(${o.turn})` });
      for (const [px, py] of [[0, 0], [a / 2, b], [-a / 2, b]]) { const t = make('text', { x: px + (a - w) / 2, y: py + b * 0.5 + s * 0.35, 'font-size': s, 'font-weight': 800, fill: '#fff', stroke: '#000', 'stroke-opacity': 0.55, 'stroke-width': Math.max(1, s * 0.045), 'paint-order': 'stroke', 'letter-spacing': '-.01em' }); t.textContent = word; pattern.append(t); }
      const defs = make('defs', {}); defs.append(pattern); mark.append(defs, make('rect', { width: '100%', height: '100%', fill: `url(#${id})` }));
    }
    root.append(mark); queueMicrotask(() => { held = false; });
  }
  const watch = new MutationObserver(() => { if (!held && !root.contains(mark)) draw(); }), eye = new ResizeObserver(() => draw()); watch.observe(root, { childList: true }); eye.observe(root); document.fonts?.ready.then(() => { if (mark) draw(); });
  return { update(next) { o = { ...o, ...next }; draw(); }, destroy() { watch.disconnect(); eye.disconnect(); mark?.remove(); mark = null; } };
}
