import { calm, names, parts, say } from 'keys';

const TONES = ['#e3e0d8', '#6fb488', '#e0694e', '#5ea7ab', '#d29a72', '#b9c27a'], HEART = '{{icon:heart}}', FULL = '{{icon:heart-full}}', UP = '{{icon:up}}', DOWN = '{{icon:down}}';
const tone = (n) => TONES[[...n].reduce((h, s) => (h * 15 + s.codePointAt(0)) % 9973, 28) % TONES.length];
const few = (n) => (n >= 10000 ? `${Math.round(n / 1000)}k` : n >= 1000 ? `${Math.floor(n / 100) / 10}k` : n ? String(n) : '');
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
/** "Nora / 2 h / Words of the comment / 6; > Ravi / 1 h / An answer / 4; >> Nora / 58 min / An answer to the answer". A > in front for every step. Likes at the end are optional. Returns the top ones, each with .kids */
function read(text) {
  const roots = [], stack = []; let order = 0;
  for (const s of String(text ?? '').split(';').slice(0, 400)) {
    const m = /^\s*(>*)\s*([\s\S]*)$/.exec(s), f = m[2].split(' / ').map((x) => x.trim()); if (f.length < 3 || !f[0] || !f[2]) continue;
    const depth = Math.min(m[1].length, stack.length), n = { who: f[0], when: f[1], text: f[2], likes: Math.max(0, parseInt(f[3], 10) || 0), liked: false, kids: [], folded: false, mine: false, order: (order += 1) };
    stack.length = depth; (depth ? stack[depth - 1].kids : roots).push(n); stack.push(n);
  }
  return roots;
}
/** mt-change says 'post' (a new comment), 'answer', 'like', 'unlike', 'fold', 'unfold' or 'sort', with e.detail.who and e.detail.text of the comment it is about. `me` is the name over what the visitor writes. Comments are flat text in your own app: read what 'post' and 'answer' bring and save it on the server. */
export function mount(root, options = {}) {
  let o = { comments: '', sort: 'Best', write: true, answers: true, fold: false, me: 'Ada', ...options }, tree = [], seq = 0, asking = null, flash = 0, order = 0; const made = new Map(), c = 'mt-comments__', $ = (s) => root.querySelector(`.${c}${s}`), list = $('root'), form = $('new'), field = $('in'), off = new AbortController(), on = { signal: off.signal }, base = names('comments'), all = (from = tree) => from.flatMap((n) => [n, ...all(n.kids)]);
  const hear = (value, more = {}, set) => { root.dispatchEvent(new CustomEvent('mt-change', { bubbles: true, detail: { value, ...more } })); if (set) root.dispatchEvent(new CustomEvent('matter:value', { bubbles: true, detail: { values: set, own: true } })); };
  const save = () => { const row = (n, d) => [`${'>'.repeat(d)}${d ? ' ' : ''}${n.who}`, n.when, n.text.replaceAll(';', ',').replaceAll(' / ', ', '), String(n.likes)].join(' / '), walk = (l, d) => l.flatMap((n) => [row(n, d), ...walk(n.kids, d + 1)]); return (o.comments = walk(tree, 0).join('; ')); };
  const sorted = (l) => [...l].sort((a, b) => (o.sort === 'Newest' ? b.order - a.order : b.likes - a.likes || a.order - b.order));
  function roll(el, text, dir) {
    const was = [...el.children]; if (was.at(-1)?.textContent === text) return; if (calm() || dir === 0) { el.replaceChildren(parts('span', {}, text)); return; }
    const fresh = parts('span', {}, text), ease = { duration: 240, easing: 'cubic-bezier(.2,.8,.3,1)' }; was.slice(0, -1).forEach((x) => x.remove()); el.append(fresh);
    const gone = was.at(-1); if (gone) gone.animate([{ transform: 'none', opacity: 1 }, { transform: `translateY(${-dir * 100}%)`, opacity: 0 }], ease).onfinish = () => gone.remove(); fresh.animate([{ transform: `translateY(${dir * 100}%)`, opacity: 0 }, { transform: 'none', opacity: 1 }], ease);
  }
  const foldKey = (n, key, ul) => { const kids = all(n.kids).length, yes = !n.folded; key.setAttribute('aria-expanded', String(yes)); key.replaceChildren(parts('span', { class: `${c}ico`, svg: yes ? UP : DOWN }), parts('span', {}, yes ? 'Fold' : `Show ${plural(kids, 'answer', 'answers')}`)); key.setAttribute('aria-label', yes ? `Fold ${plural(kids, 'answer', 'answers')} to ${n.who}` : `Show ${plural(kids, 'answer', 'answers')} to ${n.who}`); if (ul) ul.hidden = !yes; };
  function shut() { const f = list.querySelector(`.${c}answer`); if (f) { f.closest(`.${c}item`)?.querySelector(`.${c}ask`)?.setAttribute('aria-expanded', 'false'); f.remove(); } asking = null; }
  function ask(n, li, key) {
    if (asking === n) { shut(); key.focus(); return; } shut(); asking = n; key.setAttribute('aria-expanded', 'true');
    const input = parts('input', { class: `${c}in`, type: 'text', autocomplete: 'off', maxlength: '400', placeholder: `Answer ${n.who}` }), f = parts('form', { class: `${c}answer`, 'aria-label': `Answer to ${n.who}` }, parts('label', { class: `${c}well` }, parts('span', { class: `${c}hidden` }, `Your answer to ${n.who}`), input), parts('button', { class: `${c}send`, type: 'submit' }, 'Answer'));
    f.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); shut(); key.focus(); } }); f.addEventListener('submit', (e) => { e.preventDefault(); const t = input.value.trim(); if (!t) { input.focus(); return; } shut(); add(t, n); made.get(n)?.querySelector(`.${c}ask`)?.focus({ preventScroll: true }); });
    li.querySelector(`.${c}acts`).after(f); if (!calm()) f.animate([{ opacity: 0, transform: 'translateY(-8px)' }, { opacity: 1, transform: 'none' }], { duration: 180, easing: 'cubic-bezier(.2,.8,.3,1)' }); input.focus({ preventScroll: true }); f.scrollIntoView({ block: 'nearest' });
  }
  function like(n, key) {
    n.liked = !n.liked; n.likes += n.liked ? 1 : -1; key.setAttribute('aria-pressed', String(n.liked)); key.toggleAttribute('data-zero', !n.likes); key.firstElementChild.innerHTML = n.liked ? FULL : HEART; roll(key.lastElementChild, few(n.likes), n.liked ? 1 : -1);
    key.setAttribute('aria-label', `${n.liked ? 'Unlike' : 'Like'} the comment of ${n.who}, ${plural(n.likes, 'like', 'likes')}`); say(root, `${n.liked ? 'Liked' : 'Like taken back'}: ${plural(n.likes, 'like', 'likes')}`); hear(n.liked ? 'like' : 'unlike', { who: n.who, text: n.text, likes: n.likes }, { comments: save() });
  }
  function item(n, depth) {
    const id = `${base}-${(seq += 1)}`, kids = all(n.kids).length, li = parts('li', { class: `${c}item`, 'data-deep': depth >= 5 ? '' : null, 'data-depth': String(Math.min(depth, 1)), 'data-mine': n.mine || null, 'data-folded': n.folded || null }), ul = kids ? parts('ul', { class: `${c}list`, id, hidden: n.folded }, ...sorted(n.kids).map((k) => item(k, depth + 1))) : null;
    const key = (cls, label, ...inside) => parts('button', { class: `${c}${cls}`, type: 'button', 'aria-label': label }, ...inside);
    const likeKey = key('like', '', parts('span', { class: `${c}ico`, svg: n.liked ? FULL : HEART }), parts('span', { class: `${c}count` }, parts('span', {}, few(n.likes)))), askKey = o.answers ? key('ask', `Answer ${n.who}`, 'Answer') : null, fold = kids ? key('fold', '') : null, rail = kids ? parts('button', { class: `${c}rail`, type: 'button', tabindex: '-1', 'aria-hidden': 'true', title: 'Fold this branch' }) : null;
    likeKey.setAttribute('aria-pressed', String(n.liked)); likeKey.toggleAttribute('data-zero', !n.likes); likeKey.setAttribute('aria-label', `${n.liked ? 'Unlike' : 'Like'} the comment of ${n.who}, ${plural(n.likes, 'like', 'likes')}`); askKey?.setAttribute('aria-expanded', 'false'); if (fold) { fold.setAttribute('aria-controls', id); foldKey(n, fold, null); }
    li.append(parts('span', { class: `${c}face`, 'aria-hidden': 'true', style: `--tone: ${tone(n.who)}` }, n.who.split(/\s+/).slice(0, 2).map((w) => w.charAt(0).toUpperCase()).join('')), parts('article', { class: `${c}one`, tabindex: '-1', 'aria-label': `${n.who}, ${n.when}` }, parts('header', { class: `${c}meta` }, parts('strong', { class: `${c}who` }, n.who), n.mine && parts('b', { class: `${c}you` }, 'You'), parts('span', { class: `${c}when` }, n.when)), parts('p', { class: `${c}text` }, n.text), parts('div', { class: `${c}acts` }, likeKey, askKey, fold)), ...[rail, ul].filter(Boolean));
    likeKey.addEventListener('click', () => like(n, likeKey)); askKey?.addEventListener('click', () => ask(n, li, askKey));
    const toggle = (from) => { n.folded = !n.folded; li.toggleAttribute('data-folded', n.folded); foldKey(n, fold, ul); if (!n.folded && !calm()) ul.animate([{ opacity: 0, transform: 'translateY(-8px)' }, { opacity: 1, transform: 'none' }], { duration: 180, easing: 'cubic-bezier(.2,.8,.3,1)' }); if (from === 'rail') fold.focus({ preventScroll: true }); say(root, n.folded ? `Folded: ${plural(all(n.kids).length, 'answer', 'answers')} to ${n.who}` : `${plural(all(n.kids).length, 'answer', 'answers')} to ${n.who} are shown`); hear(n.folded ? 'fold' : 'unfold', { who: n.who, text: n.text }); };
    fold?.addEventListener('click', () => toggle('key')); rail?.addEventListener('click', () => toggle('rail')); made.set(n, li); return li;
  }
  function build() {
    shut(); const was = list.scrollTop, total = all().length; $('many').textContent = total ? String(total) : ''; $('many').setAttribute('aria-label', plural(total, 'comment', 'comments')); made.clear(); list.replaceChildren(...sorted(tree).map((n) => item(n, 0))); list.scrollTop = was; $('none').hidden = !!total; list.hidden = !total;
    root.dataset.sort = o.sort; for (const b of root.querySelectorAll(`.${c}by`)) b.setAttribute('aria-pressed', String(b.dataset.by === o.sort)); root.toggleAttribute('data-shut', !o.write);
  }
  function add(text, parent) {
    const n = { who: String(o.me || 'You'), when: 'now', text, likes: 0, liked: false, kids: [], folded: false, mine: true, order: (order += 1) }; (parent ? parent.kids : tree).push(n); if (parent) parent.folded = false; build();
    const one = made.get(n)?.querySelector(`.${c}one`);
    if (one) { one.scrollIntoView({ block: 'nearest', behavior: calm() ? 'auto' : 'smooth' }); one.toggleAttribute('data-new', true); clearTimeout(flash); flash = setTimeout(() => one.removeAttribute('data-new'), 1900); }
    say(root, parent ? `Answer to ${parent.who} added` : 'Comment added'); hear(parent ? 'answer' : 'post', { who: n.who, text, to: parent?.who ?? null }, { comments: save() });
  }
  form.addEventListener('submit', (e) => { e.preventDefault(); const t = field.value.trim(); if (!t) { field.focus(); return; } field.value = ''; add(t, null); }, on);
  for (const b of root.querySelectorAll(`.${c}by`)) b.addEventListener('click', () => { if (o.sort === b.dataset.by) return; o.sort = b.dataset.by; build(); say(root, `${o.sort} first`); hear('sort', { sort: o.sort }, { sort: o.sort }); }, on);
  const more = () => root.toggleAttribute('data-more', list.scrollHeight - list.scrollTop - list.clientHeight > 4); list.addEventListener('scroll', more, { ...on, passive: true }); const eye = new ResizeObserver(more); eye.observe(list);
  const first = () => tree.find((n) => n.kids.length);
  function draw(anew, fold) { if (anew) { tree = read(o.comments); order = all().length; } if (anew || fold) { const n = first(); if (n && (fold || o.fold)) n.folded = !!o.fold; } build(); more(); }
  draw(true);
  return { update(next) { const anew = 'comments' in next && next.comments !== o.comments, fold = 'fold' in next && next.fold !== o.fold; o = { ...o, ...next }; draw(anew, fold); }, destroy() { off.abort(); eye.disconnect(); clearTimeout(flash); list.replaceChildren(); field.value = ''; root.querySelector(':scope > [data-say]')?.remove(); } };
}
