// What the water mirrors. A running page cannot be handed to the lake as a picture, so its colours, pictures, drawings and words are painted once more, roughly: the water blurs them anyway.
import { gl } from './lake.js';

const W = 1440, H = 900, clear = (c) => !c || /, 0\)$|transparent/.test(c);
/** Draws a picture into the box `r` the way CSS object-fit does. */
const cover = (g, im, iw, ih, r, fit) => {
  if (!iw || !ih) return;
  if (fit === 'fill') return g.drawImage(im, r.left, r.top, r.width, r.height);
  const k = fit === 'contain' ? Math.min(r.width / iw, r.height / ih) : Math.max(r.width / iw, r.height / ih);
  const sw = Math.min(iw, r.width / k), sh = Math.min(ih, r.height / k), dw = Math.min(r.width, iw * k), dh = Math.min(r.height, ih * k);
  g.drawImage(im, (iw - sw) / 2, (ih - sh) / 2, sw, sh, r.left + (r.width - dw) / 2, r.top + (r.height - dh) / 2, dw, dh);
};

export class Mirror {
  /** scale: how fine the picture is; from: only what lies lower than this many pixels is painted. */
  constructor(scale = 0.5, from = 0) {
    const canvas = () => Object.assign(document.createElement('canvas'), { width: W * scale, height: H * scale });
    Object.assign(this, { scale, from, base: canvas(), all: canvas(), live: [], tex: null, pictures: new Map() });
  }
  /** Paints the page that runs in the frame `f`. */
  paint(f) {
    const d = f.contentDocument, w = f.contentWindow;
    if (!d?.body) return;
    const g = this.base.getContext('2d'), root = w.getComputedStyle(d.documentElement).backgroundColor, body = w.getComputedStyle(d.body).backgroundColor;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1;
    g.fillStyle = clear(body) ? (clear(root) ? '#fff' : root) : body;
    g.fillRect(0, 0, W, H);
    g.scale(this.scale, this.scale);
    this.live = [];
    try { this.walk(g, w, d.body, 1); } catch { /* a page that cannot be read keeps its own picture */ }
    this.show(false);
  }
  walk(g, w, e, above) {
    if (e.dataset?.foot !== undefined || /^(SCRIPT|STYLE|TEMPLATE|LINK)$/.test(e.tagName)) return;
    const c = w.getComputedStyle(e), light = above * +c.opacity;
    if (c.display === 'none' || c.visibility === 'hidden' || light < 0.05) return;
    const r = e.getBoundingClientRect(), seen = r.bottom > this.from && r.top < H && r.right > 0 && r.left < W && r.width > 1 && r.height > 1;
    if (!seen && (c.overflow !== 'visible' || !e.childElementCount)) return;
    const cut = seen && /hidden|clip|scroll|auto/.test(c.overflow + c.overflowX);
    if (cut) {
      g.save();
      g.beginPath();
      g.rect(r.left, r.top, r.width, r.height);
      g.clip();
    }
    if (seen) this.ground(g, c, r, light);
    if (seen && e.tagName === 'IMG' && e.complete) cover(g, e, e.naturalWidth, e.naturalHeight, r, c.objectFit);
    else if (seen && e.tagName === 'CANVAS') {
      try { g.drawImage(e, r.left, r.top, r.width, r.height); } catch { /* it has no picture yet */ }
      if (r.width * r.height > 9000) this.live.push({ e, r, light });
    }
    if (seen && e.tagName === 'svg') this.svg(g, w, e);
    else for (const n of e.childNodes) {
      if (n.nodeType === 1) this.walk(g, w, n, light);
      else if (n.nodeType === 3 && seen && n.data.trim()) this.text(g, c, n, light);
    }
    if (cut) g.restore();
  }
  /** Colour, picture and frame of a box. */
  ground(g, c, r, light) {
    g.globalAlpha = light;
    if (!clear(c.backgroundColor)) {
      g.fillStyle = c.backgroundColor;
      g.fillRect(r.left, r.top, r.width, r.height);
    }
    const url = /url\("([^"]+)"\)/.exec(c.backgroundImage)?.[1];
    if (url) {
      let im = this.pictures.get(url);
      if (!im) this.pictures.set(url, (im = Object.assign(new Image(), { src: url })));
      if (im.complete && im.naturalWidth) cover(g, im, im.naturalWidth, im.naturalHeight, r);
    } else if (c.backgroundImage !== 'none') {
      const cols = c.backgroundImage.match(/(?:rgba?|oklch|oklab|color)\([^()]*\)/g)?.filter((x) => !clear(x)).slice(0, 6) ?? [];
      try {
        const v = g.createLinearGradient(0, r.top, 0, r.bottom);
        cols.forEach((x, i) => v.addColorStop(cols.length > 1 ? i / (cols.length - 1) : 0, x));
        g.globalAlpha = light * 0.6;
        g.fillStyle = v;
        if (cols.length) g.fillRect(r.left, r.top, r.width, r.height);
      } catch { /* a colour the canvas does not know */ }
      g.globalAlpha = light;
    }
    const line = parseFloat(c.borderTopWidth);
    if (line > 1.5 && !clear(c.borderTopColor)) {
      g.strokeStyle = c.borderTopColor;
      g.lineWidth = line;
      g.strokeRect(r.left + line / 2, r.top + line / 2, r.width - line, r.height - line);
    }
  }
  /** The words of a text, line by line where the page breaks them. */
  text(g, c, n, light) {
    const range = n.ownerDocument.createRange();
    range.selectNodeContents(n);
    const lines = [...range.getClientRects()], raw = n.data.trim(), t = c.textTransform === 'uppercase' ? raw.toUpperCase() : raw, size = parseFloat(c.fontSize);
    if (!lines.length || lines[0].width < 1) return;
    g.globalAlpha = light;
    g.fillStyle = c.color;
    g.font = `${c.fontStyle} ${c.fontWeight} ${c.fontSize} ${c.fontFamily}`;
    g.textBaseline = 'alphabetic';
    const words = t.split(/\s+/), all = lines.reduce((s, x) => s + x.width, 0);
    let i = 0;
    for (const x of lines) {
      let s = '';
      const fits = (x.width / all) * t.length + 2;
      while (i < words.length && (lines.length === 1 || !s || s.length + words[i].length <= fits)) s += (s ? ' ' : '') + words[i++];
      g.fillText(s, x.left, x.top + x.height / 2 + size * 0.34, x.width);
    }
  }
  svg(g, w, e) {
    for (const s of e.querySelectorAll('path,rect,circle,ellipse,polygon,text,line')) {
      const c = w.getComputedStyle(s), b = s.getBoundingClientRect(), m = s.getScreenCTM();
      if (!m || b.bottom < this.from || b.width < 2 || b.height < 2 || c.visibility === 'hidden' || +c.opacity < 0.1) continue;
      g.save();
      g.transform(m.a, m.b, m.c, m.d, m.e, m.f);
      try {
        if (s.tagName === 'text') {
          g.fillStyle = c.fill;
          g.font = `${c.fontWeight} ${c.fontSize} ${c.fontFamily}`;
          g.textAlign = c.textAnchor === 'middle' ? 'center' : 'left';
          g.fillText(s.textContent, +s.getAttribute('x') || 0, +s.getAttribute('y') || 0);
        } else {
          const p = shape(s), known = (v) => /^(rgb|#)/.test(v) && !clear(v);
          if (known(c.fill)) {
            g.fillStyle = c.fill;
            g.fill(p);
          }
          if (known(c.stroke)) {
            g.strokeStyle = c.stroke;
            g.lineWidth = parseFloat(c.strokeWidth) || 1;
            g.stroke(p);
          }
        }
      } catch { /* a shape the canvas does not know */ }
      g.restore();
    }
  }
  /** Hands the picture to the water; `fresh` takes the drawings inside the page anew. */
  show(fresh = true) {
    const g = this.all.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1;
    g.drawImage(this.base, 0, 0);
    if (fresh) {
      g.scale(this.scale, this.scale);
      for (const { e, r, light } of this.live) if (e.isConnected) {
        g.globalAlpha = light;
        try { g.drawImage(e, r.left, r.top, r.width, r.height); } catch { /* gone */ }
      }
    }
    if (!this.tex) {
      this.tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, this.tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    }
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE, this.all);
  }
}

/** An SVG shape as a path of the canvas. */
const shape = (s) => {
  if (s.tagName === 'path') return new Path2D(s.getAttribute('d'));
  const p = new Path2D(), n = (k) => s[k]?.baseVal?.value ?? 0;
  if (s.tagName === 'rect') p.rect(n('x'), n('y'), n('width'), n('height'));
  else if (s.tagName === 'circle') p.arc(n('cx'), n('cy'), n('r'), 0, 7);
  else if (s.tagName === 'ellipse') p.ellipse(n('cx'), n('cy'), n('rx'), n('ry'), 0, 0, 7);
  else if (s.tagName === 'polygon') {
    [...s.points].forEach((a, i) => (i ? p.lineTo(a.x, a.y) : p.moveTo(a.x, a.y)));
    p.closePath();
  } else {
    p.moveTo(n('x1'), n('y1'));
    p.lineTo(n('x2'), n('y2'));
  }
  return p;
};
