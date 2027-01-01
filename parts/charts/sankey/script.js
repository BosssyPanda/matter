import { chart, figure, tell } from 'keys';

/** From your own page: { flows: 'Tickets > Takings: 3100; Takings > Rent: 1400', unit: '$' }. The column of a block is the longest way to it, so any number of columns works; a flow that would close a circle is left out. `follow` names the block whose path starts lit. */
export function mount(root, options = {}) {
  let o = { flows: '', unit: '', bend: 70, colour: 'Where it starts', numbers: true, follow: '', ...options }, g = { nodes: [], links: [], cols: [] }, geo = null, key = '', mark = '', by = 'key', ptr = [0, 0], lit = { nodes: new Set(), links: new Set() }, taken = -1, takenLink = -1, began = false, plan = new Map(), want = String(options.follow ?? '').trim().toLowerCase();
  const clamp = (x) => Math.max(0, Math.min(1, x)), PALETTE = ['var(--c3)', 'var(--c4)', 'var(--c5)', 'var(--c6)'];
  /** "From > To: amount; …" → blocks, flows and the columns. */
  function read(text) {
    const names = [], at = new Map(), pairs = new Map(), id = (name) => { const k = name.toLowerCase(); if (!at.has(k)) { at.set(k, names.length); names.push(name); } return at.get(k); };
    for (const part of String(text ?? '').split(/;|\n/)) {
      const m = /^\s*(.+?)\s*>\s*(.+?)\s*:\s*(\d[\d,]*\.?\d*|\.\d+)\s*$/.exec(part); if (!m) continue; const v = parseFloat(m[3].replaceAll(',', '')), s = id(m[1]), t = id(m[2]); if (!(v > 0) || s === t) continue; pairs.set(`${s}>${t}`, (pairs.get(`${s}>${t}`) ?? 0) + v);
    }
    let links = [...pairs].map(([k, v]) => ({ s: +k.split('>')[0], t: +k.split('>')[1], v })), depth = names.map(() => 0);
    /** A flow that runs back to a block already on its way is left out, so that there is a left and a right. */
    const next = names.map(() => []), state = names.map(() => 0), cut = new Set(); links.forEach((l, j) => next[l.s].push(j));
    const walk = (n) => { state[n] = 1; for (const j of next[n]) { const t = links[j].t; if (state[t] === 1) cut.add(j); else if (!state[t]) walk(t); } state[n] = 2; }; names.forEach((_, i) => { if (!state[i]) walk(i); }); links = links.filter((_, j) => !cut.has(j));
    for (let pass = 0; pass < names.length; pass++) { let moved = false; for (const l of links) if (depth[l.s] + 1 > depth[l.t]) { depth[l.t] = depth[l.s] + 1; moved = true; } if (!moved) break; }
    const used = names.map((_, i) => i).filter((i) => links.some((l) => l.s === i || l.t === i)), back = new Map(used.map((old, i) => [old, i]));
    const nodes = used.map((old) => ({ name: names[old], col: depth[old], in: 0, out: 0, ins: [], outs: [], val: 0, tone: 'var(--c2)', y: 0, h: 0, x: 0 }));
    links = links.map((l) => ({ ...l, s: back.get(l.s), t: back.get(l.t) })); links.forEach((l, j) => { nodes[l.s].out += l.v; nodes[l.s].outs.push(j); nodes[l.t].in += l.v; nodes[l.t].ins.push(j); }); nodes.forEach((n) => { n.val = Math.max(n.in, n.out); });
    const top = nodes.length ? Math.max(...nodes.map((n) => n.col)) : -1, cols = Array.from({ length: top + 1 }, (_, c) => nodes.map((_, i) => i).filter((i) => nodes[i].col === c)), rank = new Map();
    const place = () => cols.forEach((col) => col.forEach((i, q) => rank.set(i, q / Math.max(1, col.length - 1))));
    const sweep = (c, side) => { const mean = (i) => { const list = side === 'ins' ? nodes[i].ins : nodes[i].outs; if (!list.length) return rank.get(i); let sum = 0, all = 0; for (const j of list) { const o2 = side === 'ins' ? links[j].s : links[j].t; sum += rank.get(o2) * links[j].v; all += links[j].v; } return sum / all; }; const keys = new Map(cols[c].map((i) => [i, mean(i)])); cols[c].sort((a, b) => keys.get(a) - keys.get(b) || a - b); cols[c].forEach((i, q) => rank.set(i, q / Math.max(1, cols[c].length - 1))); };
    place(); for (let r = 0; r < 4; r++) { for (let c = 1; c < cols.length; c++) sweep(c, 'ins'); for (let c = cols.length - 2; c >= 0; c--) sweep(c, 'outs'); }
    return { nodes, links, cols };
  }
  /** Colour belongs to the thing: the blocks where it starts (or ends) keep one colour each, in the order they were written. */
  function tones() {
    const end = o.colour === 'Where it ends', start = o.colour === 'Where it starts', ones = g.nodes.filter((n) => (end ? !n.outs.length : start && !n.ins.length));
    g.nodes.forEach((n) => { n.tone = 'var(--c2)'; }); ones.forEach((n, i) => { n.tone = PALETTE[i] ?? 'var(--c7)'; });
    g.links.forEach((l) => { const a = g.nodes[l.s].tone, b = g.nodes[l.t].tone; l.tone = start && a !== 'var(--c2)' ? a : end && b !== 'var(--c2)' ? b : 'var(--c2)'; });
  }
  /** Everything a block touches, going back to where it starts and on to where it ends; for a flow, that flow with both ways. */
  function route() {
    const N = g.nodes.length, flows = new Set(), seen = new Set(); if (taken < 0 && takenLink < 0) return { nodes: seen, links: flows };
    const back = [], on = []; if (taken >= 0) { back.push(taken); on.push(taken); seen.add(taken); } else { const l = g.links[takenLink]; flows.add(takenLink); back.push(l.s); on.push(l.t); seen.add(l.s); seen.add(l.t); }
    const upSeen = new Set(back), downSeen = new Set(on); while (back.length) { const n = back.pop(); for (const j of g.nodes[n].ins) { flows.add(j); const s = g.links[j].s; seen.add(s); if (!upSeen.has(s)) { upSeen.add(s); back.push(s); } } } while (on.length) { const n = on.pop(); for (const j of g.nodes[n].outs) { flows.add(j); const t = g.links[j].t; seen.add(t); if (!downSeen.has(t)) { downSeen.add(t); on.push(t); } } } return N ? { nodes: seen, links: flows } : { nodes: seen, links: flows };
  }
  const pct = (a, b) => (b > 0 ? `${a / b < 0.005 ? '<1' : Math.round((a / b) * 100)}%` : '–'), money = (n) => figure(n, o.unit);
  const fresh = () => { lit = route(); };
  const c = chart(root, 'mt-sankey__', {
    count: () => g.nodes.length + g.links.length,
    near: (x, y) => {
      by = 'pointer'; ptr = [x, y]; if (!geo) return -1; const N = g.nodes.length, s = geo.u;
      for (let i = 0; i < N; i++) { const n = g.nodes[i]; if (x >= n.x - 5 * s && x <= n.x + geo.nw + 5 * s && y >= n.y - 3 * s && y <= n.y + n.h + 3 * s) return i; }
      for (let j = g.links.length - 1; j >= 0; j--) { const l = geo.links[j], xs = l.xs; if (x < xs[0] || x > xs.at(-1)) continue; let q = 0; while (q < xs.length - 2 && x > xs[q + 1]) q++; const f = (x - xs[q]) / (xs[q + 1] - xs[q] || 1), top = l.tops[q] + (l.tops[q + 1] - l.tops[q]) * f, th = Math.max(l.th, 6 * s), mid = top + l.th / 2; if (y >= mid - th / 2 - 1 * s && y <= mid + th / 2 + 1 * s) return N + j; }
      return -1;
    },
    spot: (i) => { if (by === 'pointer') return ptr; const N = g.nodes.length; if (i < N) { const n = g.nodes[i]; return [n.x + geo.nw + 8, n.y + n.h / 2]; } const l = geo.links[i - N], q = Math.floor(l.xs.length / 2); return [l.xs[q], l.tops[q] + l.th / 2]; },
    step: (k, i) => {
      by = 'key'; const N = g.nodes.length; if (!N) return undefined; const l = i >= N ? g.links[i - N] : null; let n = l ? (k === 'ArrowLeft' ? l.s : k === 'ArrowRight' ? l.t : l.s) : i; if (l && (k === 'ArrowLeft' || k === 'ArrowRight')) return n;
      const col = g.cols[g.nodes[n].col], q = col.indexOf(n);
      if (k === 'ArrowDown') return col[Math.min(col.length - 1, q + 1)]; if (k === 'ArrowUp') return col[Math.max(0, q - 1)];
      if (k === 'ArrowRight') { const best = [...g.nodes[n].outs].sort((a, b) => g.links[b].v - g.links[a].v)[0]; return best === undefined ? n : g.links[best].t; }
      if (k === 'ArrowLeft') { const best = [...g.nodes[n].ins].sort((a, b) => g.links[b].v - g.links[a].v)[0]; return best === undefined ? n : g.links[best].s; }
      if (k === 'Home') return g.cols[0][0]; if (k === 'End') return g.cols.at(-1).at(-1); return undefined;
    },
    press: (i) => {
      const N = g.nodes.length, same = i < N ? taken === i : takenLink === i - N; taken = -1; takenLink = -1; if (!same) { if (i < N) taken = i; else takenLink = i - N; }
      want = taken >= 0 ? g.nodes[taken].name.toLowerCase() : ''; fresh(); c.show(); const who = taken >= 0 ? g.nodes[taken].name : takenLink >= 0 ? `${g.nodes[g.links[takenLink].s].name} to ${g.nodes[g.links[takenLink].t].name}` : ''; tell(root, who ? { action: 'follow', name: who } : { action: 'release' });
    },
    words: (i) => {
      const N = g.nodes.length; if (i < N) {
        const n = g.nodes[i], list = [...n.ins.map((j) => [j, `from ${g.nodes[g.links[j].s].name}`]), ...n.outs.map((j) => [j, `to ${g.nodes[g.links[j].t].name}`])].sort((a, b) => (n.ins.includes(a[0]) ? 0 : 1) - (n.ins.includes(b[0]) ? 0 : 1) || g.links[b[0]].v - g.links[a[0]].v), rows = list.slice(0, 7).map(([j, t]) => [g.links[j].tone, money(g.links[j].v), t]);
        if (list.length > 7) rows.push([null, `${list.length - 7} more`, '']); return { title: taken === i ? `${n.name}, followed` : n.name, rows: [[n.tone, money(n.val), n.ins.length && n.outs.length ? 'passes through' : n.ins.length ? 'arrives' : 'leaves'], ...rows] };
      }
      const l = g.links[i - N], a = g.nodes[l.s], b = g.nodes[l.t]; return { title: `${a.name} to ${b.name}`, rows: [[l.tone, money(l.v), ''], [null, pct(l.v, a.out), `of what ${a.name} sends`], [null, pct(l.v, b.in), `of what ${b.name} takes in`]] };
    },
    table: () => ({ head: ['From', 'To', o.unit ? `Amount (${o.unit})` : 'Amount'], rows: g.links.map((l) => [g.nodes[l.s].name, g.nodes[l.t].name, money(l.v)]) }),
    numbers: () => [1, taken >= 0 || takenLink >= 0 ? 1 : 0, ...g.links.map((_, j) => (lit.links.has(j) ? 1 : 0)), ...g.nodes.map((_, i) => (lit.nodes.has(i) ? 1 : 0))], rest: (aim) => { const done = began; began = true; return aim.map((_, i) => (i === 0 && done ? 1 : 0)); },
    lit: (i) => {
      const N = g.nodes.length, l = i >= N ? g.links[i - N] : null;
      c.view.querySelectorAll('[data-j]').forEach((el) => { const j = +el.dataset.j; el.toggleAttribute('data-hot', i >= 0 && (l ? j === i - N : g.links[j].s === i || g.links[j].t === i)); });
      c.view.querySelectorAll('[data-n]').forEach((el) => { const n = +el.dataset.n; el.toggleAttribute('data-hot', i >= 0 && (l ? l.s === n || l.t === n : n === i)); });
    },
    draw({ w, h, u, v, pen, wide }) {
      const N = g.nodes.length, L = g.links.length, C = g.cols.length; if (!N) { geo = null; pen('text', { x: w / 2, y: h / 2, 'text-anchor': 'middle' }, 'Nothing flows yet.'); return; }
      const narrow = w < 520 * u, nw = (narrow ? 11 : 15) * u, top = 8 * u, foot = 36 * u, H = Math.max(40 * u, h - top - foot), names = g.nodes.map((n) => n.name), val = g.nodes.map((n) => figure(n.val, o.unit));
      const sig = [w, h, u, names.join('|'), g.links.map((l) => l.v).join(','), o.numbers, o.unit].join('/');
      if (sig !== key) {
        key = sig; const maxLen = Math.max(...g.cols.map((cc) => cc.length)), gap = Math.min(14 * u, (H * 0.35) / Math.max(1, maxLen - 1));
        const k = Math.min(...g.cols.map((cc) => (H - gap * (cc.length - 1)) / cc.reduce((t, i) => t + g.nodes[i].val, 0)));
        g.nodes.forEach((n) => { n.h = Math.max(n.val * k, 2 * u); });
        g.cols.forEach((cc) => { const total = cc.reduce((t, i) => t + g.nodes[i].h, 0) + gap * (cc.length - 1); let y = top + (H - total) / 2; cc.forEach((i) => { g.nodes[i].y = y; y += g.nodes[i].h + gap; }); });
        const settle = (cc) => { let y = top; for (const i of cc) { g.nodes[i].y = Math.max(g.nodes[i].y, y); y = g.nodes[i].y + g.nodes[i].h + gap; } let end = top + H; for (let q = cc.length - 1; q >= 0; q--) { const n = g.nodes[cc[q]]; n.y = Math.min(n.y, end - n.h); end = n.y - gap; } };
        const pull = (cc, side) => { for (const i of cc) { const n = g.nodes[i], list = side === 'ins' ? n.ins : n.outs; if (!list.length) continue; let sum = 0, all = 0; for (const j of list) { const o2 = g.nodes[side === 'ins' ? g.links[j].s : g.links[j].t]; sum += (o2.y + o2.h / 2) * g.links[j].v; all += g.links[j].v; } n.y += (sum / all - n.h / 2 - n.y) * 0.6; } settle(cc); };
        for (let r = 0; r < 8; r++) { for (let c2 = 1; c2 < C; c2++) pull(g.cols[c2], 'ins'); for (let c2 = C - 2; c2 >= 0; c2--) pull(g.cols[c2], 'outs'); }
        const sy = new Map(), ty = new Map();
        g.nodes.forEach((n) => { let y = n.y; [...n.outs].sort((a2, b2) => g.nodes[g.links[a2].t].y - g.nodes[g.links[b2].t].y || a2 - b2).forEach((j) => { sy.set(j, y); y += g.links[j].v * k; }); y = n.y; [...n.ins].sort((a2, b2) => g.nodes[g.links[a2].s].y - g.nodes[g.links[b2].s].y || a2 - b2).forEach((j) => { ty.set(j, y); y += g.links[j].v * k; }); });
        /** Which names get two lines, one line, or none: the first that does not sit on the one before it. */
        plan = new Map(); g.cols.forEach((cc) => { let last = -1e9, before = -1; const sorted = [...cc].sort((a2, b2) => g.nodes[a2].y - g.nodes[b2].y), mid = (i) => g.nodes[i].y + g.nodes[i].h / 2, room = (how, i) => [mid(i) - (how === 'two' ? 19 : 10) * u, mid(i) + (how === 'two' ? 21 : 10) * u];
          sorted.forEach((i) => { const hows = o.numbers ? ['two', 'one'] : ['one']; let done = false; for (let pass = 0; pass < 2 && !done; pass++) { for (const how of hows) { const [a0, a1] = room(how, i); if (a0 >= last + 2 * u) { plan.set(i, how); last = a1; before = i; done = true; break; } } if (!done && pass === 0 && before >= 0 && plan.get(before) === 'two') { plan.set(before, 'one'); last = room('one', before)[1]; } } if (!done) plan.set(i, 'none'); }); });
        geo = { u, nw, k, links: g.links.map((l, j) => ({ th: l.v * k, y0: sy.get(j), y1: ty.get(j), x0: 0, x1: 0, xs: [], tops: [] })) };
      }
      const long = (i) => (plan.get(i) === 'two' ? Math.max(wide(names[i], 700), wide(val[i], 500)) : plan.get(i) === 'one' ? wide(o.numbers ? `${names[i]}  ${val[i]}` : names[i], 700) : 0), span = (col) => Math.max(0, ...g.cols[col].map(long));
      const left = 12 * u + Math.min(w * (narrow ? 0.24 : 0.3), span(0) + 10 * u), right = 12 * u + Math.min(w * (narrow ? 0.24 : 0.3), span(C - 1) + 10 * u), step = Math.max(1, (w - left - right - nw) / Math.max(1, C - 1));
      g.nodes.forEach((n) => { n.x = left + n.col * step; }); geo.nw = nw; geo.u = u; g.links.forEach((l, j) => { geo.links[j].x0 = g.nodes[l.s].x + nw; geo.links[j].x1 = g.nodes[l.t].x; });
      geo.bend = o.bend; const bend = clampBend(o.bend), grow = (col) => clamp(v[0] * (C + 1) - col), follow = v[1];
      geo.links.forEach((l) => { const dx = l.x1 - l.x0, cx = dx * 0.5 * bend; l.cx = cx; l.xs = []; l.tops = []; for (let q = 0; q <= 24; q++) { const t = q / 24, m = 1 - t; l.xs.push(m ** 3 * l.x0 + 3 * m * m * t * (l.x0 + cx) + 3 * m * t * t * (l.x1 - cx) + t ** 3 * l.x1); l.tops.push(m ** 3 * l.y0 + 3 * m * m * t * l.y0 + 3 * m * t * t * l.y1 + t ** 3 * l.y1); } });
      const band = (l) => `M${l.x0} ${l.y0}C${l.x0 + l.cx} ${l.y0} ${l.x1 - l.cx} ${l.y1} ${l.x1} ${l.y1}v${l.th}C${l.x1 - l.cx} ${l.y1 + l.th} ${l.x0 + l.cx} ${l.y0 + l.th} ${l.x0} ${l.y0 + l.th}Z`;
      g.links.forEach((l, j) => { const a = geo.links[j], on = v[2 + j], col = g.nodes[l.s].col, fade = grow(col); pen('path', { 'data-k': 'band', 'data-i': N + j, 'data-j': j, style: `--c:${l.tone}`, d: band(a), opacity: fade * (1 - 0.72 * follow * (1 - on)) }); if (on > 0.01) pen('path', { 'data-k': 'path', d: band(a), opacity: fade * on, 'pointer-events': 'none' }); });
      g.nodes.forEach((n, i) => { const on = v[2 + L + i], fade = grow(n.col), rad = Math.min(4 * u, n.h / 2), op = fade * (1 - 0.6 * follow * (1 - on)); pen('rect', { 'data-k': 'block', 'data-i': i, 'data-n': i, x: n.x, y: n.y, width: nw, height: n.h, rx: rad, style: `--c:${n.tone}`, opacity: op }); if (on > 0.01) pen('rect', { 'data-k': 'lit', x: n.x, y: n.y, width: nw, height: n.h, rx: rad, opacity: op * on }); if (n.h > 12 * u) pen('rect', { 'data-k': 'shine', x: n.x + 2 * u, y: n.y + 2.4 * u, width: nw - 4 * u, height: 1.8 * u, rx: 0.9 * u, opacity: op * 0.34 }); });
      /** Names and numbers: first column outside on the left, last outside on the right, the ones between just right of their block. A name that would sit on the one before it is left out. */
      const trim = (t, room, weight) => { let s = t; while (s.length > 2 && wide(s, weight) > room) s = `${s.replace(/…$/, '').slice(0, -1)}…`; return s; };
      g.cols.forEach((cc, ci) => {
        const side = ci === 0 ? 'left' : 'right', room = ci === 0 ? left - 12 * u - 4 * u : ci === C - 1 ? right - 12 * u - 2 * u : step - nw - 12 * u - 14 * u; if (room < 26 * u) return;
        cc.forEach((i) => {
          const how = plan.get(i); if (how === 'none') return; const n = g.nodes[i], mid = n.y + n.h / 2, x = side === 'left' ? n.x - 10 * u : n.x + nw + 10 * u, anchor = side === 'left' ? 'end' : 'start', op = grow(n.col) * (1 - 0.55 * follow * (1 - v[2 + L + i]));
          if (ci > 0 && ci < C - 1 && g.links.some((l) => l.s === i)) { const one = trim(o.numbers && how !== 'two' ? `${names[i]}  ${val[i]}` : names[i], room, 700), pw = Math.max(wide(one, 700), how === 'two' ? wide(val[i], 500) : 0) + 15 * u, ph = (how === 'two' ? 42 : 25) * u; pen('rect', { 'data-k': 'plate', x: x - 7.5 * u, y: mid - ph / 2, width: pw, height: ph, rx: 5 * u, opacity: grow(n.col) }); } // a name on top of a band stands on its own plate
          if (how === 'two') { pen('text', { 'data-k': 'label', x, y: mid - 2.4 * u, 'text-anchor': anchor, opacity: op, style: 'font-weight:700;fill:var(--ink)' }, trim(names[i], room, 700)); pen('text', { 'data-k': 'label', x, y: mid + 17 * u, 'text-anchor': anchor, opacity: op }, trim(val[i], room, 500)); } else pen('text', { 'data-k': 'label', x, y: mid + 5.2 * u, 'text-anchor': anchor, opacity: op, style: 'font-weight:700;fill:var(--ink)' }, trim(o.numbers ? `${names[i]}  ${val[i]}` : names[i], room, 700));
        });
      });
      const who = taken >= 0 ? names[taken] : takenLink >= 0 ? `${names[g.links[takenLink].s]} to ${names[g.links[takenLink].t]}` : ''; pen('text', { 'data-k': 'hint', ...(who ? { 'data-following': '' } : {}), x: 4 * u, y: h - 12 * u }, trim(who ? `Following ${who}. Press it again to let go.` : 'Press a block to follow its path.', w - 8 * u, 500));
    },
  });
  const clampBend = (b) => clamp(Number(b) / 100);
  function draw() {
    g = read(o.flows); taken = want ? g.nodes.findIndex((n) => n.name.toLowerCase() === want) : -1; takenLink = -1; key = ''; tones(); fresh(); c.show();
  }
  const tip = () => root.querySelector('.mt-sankey__tip'), near = (e) => { const t = tip(); if (!t || t.hidden || by !== 'pointer') return; const r = c.view.getBoundingClientRect(), k = c.view.clientWidth / (r.width || 1), x = (e.clientX - r.left) * k, y = (e.clientY - r.top) * k, gap = 18, W = c.view.clientWidth, H = c.view.clientHeight, w = t.offsetWidth, hh = t.offsetHeight, a = x + gap + w < W - 6 ? x + gap : x - gap - w; t.style.transform = `translate(${Math.max(6, Math.min(a, W - w - 6))}px, ${Math.max(6, Math.min(y - hh / 2, H - hh - 6))}px)`; };
  const off = new AbortController(); c.view.addEventListener('pointermove', near, { signal: off.signal });
  c.view.addEventListener('keydown', (e) => { if (e.key === 'Escape' && (taken >= 0 || takenLink >= 0)) { taken = -1; takenLink = -1; want = ''; fresh(); c.show(); tell(root, { action: 'release' }); } }, { signal: off.signal });
  draw();
  return { update(next) { const was = o.follow; o = { ...o, ...next }; if ('follow' in next && next.follow !== was) want = String(o.follow ?? '').trim().toLowerCase(); draw(); }, destroy() { off.abort(); c.stop(); } };
}
