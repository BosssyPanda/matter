// From everyone: the list of parts anybody can add, one part large, the page to add one, and the owner's desk.
// What strangers wrote is only ever set as text here. Their code runs in frame.html, a sealed room with rules of its own. The limits and the checks sit in the store (docs/EVERYONE.md).
const STORE = 'https://ktdbcjzrttzpslaltafz.supabase.co/rest/v1/rpc/', KEY = 'sb_publishable_k1UtQwghz4rWlnRgPx35rw_ghfCJ3EJ'; // this key is made to be public: it opens the eight functions and nothing else
const main = document.querySelector('#main'), count = document.querySelector('#count'), said = document.querySelector('#said'), narrow = matchMedia('(max-width: 1000px)');
const say = (t) => { said.textContent = ''; setTimeout(() => { said.textContent = t; }, 60); };

/** Builds an element: el('p', { class: 'quiet', onclick }, 'text', child). Text is always text. */
const el = (tag, set = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(set)) if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (v === true) e.setAttribute(k, ''); else if (v !== false && v != null) e.setAttribute(k, v);
  e.append(...kids.filter((x) => x != null && x !== false)); return e;
};
/** Asks the store. Gives its answer, or throws a plain sentence. */
async function ask(what, body = {}) {
  let r;
  try { r = await fetch(STORE + what, { method: 'POST', headers: { apikey: KEY, 'content-type': 'application/json' }, body: JSON.stringify(body) }); } catch { throw new Error('The store cannot be reached. Try again in a minute.'); }
  if (!r.ok) throw new Error('The store did not answer. Try again in a minute.');
  const a = await r.json(); if (a?.wrong) throw new Error(a.wrong); return a;
}
const when = (d) => { const t = new Date(d), n = new Date(), days = Math.round((new Date(n).setHours(0, 0, 0, 0) - new Date(t).setHours(0, 0, 0, 0)) / 864e5); return days <= 0 ? 'today' : days === 1 ? 'yesterday' : t.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', ...(t.getFullYear() === n.getFullYear() ? {} : { year: 'numeric' }) }); };
const by = (p) => `${p.maker || 'no name'}, ${when(p.made)}`;

// ---- a part, running ----
let rooms = [];
const quit = () => { for (const r of rooms) r.end(); rooms = []; };
/** Runs a part in a sealed frame inside `box`. small: drawn at 960 by 600 and made to fit. fault(text) hears about errors in its script. */
function run(box, part, { small = false, fault } = {}) {
  const f = el('iframe', { sandbox: 'allow-scripts', src: '/everyone/frame.html', title: part.name || 'Your part', referrerpolicy: 'no-referrer', allow: '' }), way = new MessageChannel(); let last = 0, timer = 0;
  const fit = () => { if (small) f.style.transform = `scale(${box.clientWidth / 960})`; }, eye = new ResizeObserver(fit); eye.observe(box);
  const room = (e) => { if (e.source !== f.contentWindow || e.data?.type !== 'room') return; removeEventListener('message', room); last = performance.now(); f.contentWindow.postMessage({ type: 'part', html: part.html, css: part.css, js: part.js }, '*', [way.port2]); };
  const end = () => { removeEventListener('message', room); clearInterval(timer); eye.disconnect(); way.port1.close(); f.remove(); };
  way.port1.onmessage = (e) => { last = performance.now(); if (e.data?.type === 'fault') fault?.(e.data.text); };
  addEventListener('message', room); timer = setInterval(() => { if (!document.hidden && last && performance.now() - last > 6000) { end(); box.append(el('p', { class: 'stop' }, 'This part stopped answering, so it was closed.')); } else if (document.hidden) last = performance.now(); }, 1000);
  box.replaceChildren(f); fit(); const me = { end }; rooms.push(me); return me;
}
/** One file with everything in it, as people paste it. */
const file = (p) => `<!-- ${p.name.replace(/--+/g, '-')}. Added to MATTER by ${(p.maker || 'somebody without a name').replace(/--+/g, '-')}, MIT licence. Nobody has looked through this code: read it before you use it. -->\n<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width">\n<title>${p.name.replace(/[<&]/g, '')}</title>\n<style>\n${p.css}\n</style>\n</head>\n<body>\n${p.html}\n${p.js ? `<script>\n${p.js}\n</script>\n` : ''}</body>\n</html>\n`;
const whole = new Map(), get = async (id) => { if (!whole.has(id)) { const p = await ask('everyone_part', { p_id: id }); if (p) whole.set(id, p); return p; } return whole.get(id); };
const take = (p) => el('button', { class: 'plain', type: 'button', async onclick(e) { const b = e.currentTarget; try { await navigator.clipboard.writeText(file(p)); b.textContent = 'Copied. Read it before you use it'; say('Copied. Nobody has looked through this code. Read it before you use it.'); } catch { b.textContent = 'Your browser did not allow it'; } setTimeout(() => { b.textContent = 'Take the code'; }, 3200); } }, 'Take the code');

function report(p) {
  const why = ['It is stolen', 'It does not work', 'It is harmful or rude', 'Something else'], note = el('p', { class: 'wrong', role: 'alert' });
  const form = el('form', { method: 'dialog' }, el('h2', {}, 'What is wrong with it?'), ...why.map((w, i) => el('label', {}, el('input', { type: 'radio', name: 'why', value: w, checked: i === 0 }), w)), note, el('div', { class: 'do' }, el('button', { class: 'key', type: 'submit' }, 'Report it'), el('button', { class: 'plain', type: 'button', onclick: () => box.close() }, 'Cancel')));
  const box = el('dialog', { 'aria-label': `Report ${p.name}` }, form); box.addEventListener('close', () => box.remove());
  form.addEventListener('submit', async (e) => { e.preventDefault(); try { await ask('everyone_report', { p_id: p.id, p_why: new FormData(form).get('why') }); form.replaceChildren(el('h2', {}, 'Thank you.'), el('p', {}, 'Three reports from different people take a part out of sight.'), el('div', { class: 'do' }, el('button', { class: 'key', type: 'button', onclick: () => box.close() }, 'Close'))); form.querySelector('button').focus(); } catch (x) { note.textContent = x.message; } });
  document.body.append(box); box.showModal();
}
const doing = (p, large) => el('div', { class: 'do' }, !large && el('a', { class: 'plain', href: `/everyone/${p.id}` }, 'Open it large'), take(p), el('button', { class: 'plain', type: 'button', onclick: () => report(p) }, 'Report'));

// ---- the list ----
async function list() {
  document.title = 'From everyone, MATTER'; let d;
  try { d = await ask('everyone_list'); } catch (x) { return trouble(x.message, list); }
  if (route() !== 'list') return; count.textContent = d.count ? `${d.count} from everyone` : 'From everyone';
  if (!d.parts.length) { main.replaceChildren(el('div', { class: 'none' }, el('h1', {}, 'Nobody has added a part yet.'), el('a', { class: 'key red', href: '/everyone/add' }, 'Be the first'))); return; }
  const rows = el('ul', { class: 'list' }), side = el('div', { class: 'beside' }), more = el('button', { class: 'key more', type: 'button', hidden: true }, 'Show older ones'); let open = null, turn = 0, last = d.parts.at(-1).made, seen = d.parts.length;
  const show = async (p, key) => {
    if (open === p.id) { if (narrow.matches) { quit(); rows.querySelector('.beside')?.remove(); key.removeAttribute('aria-current'); open = null; } return; }
    open = p.id; const me = ++turn; quit(); rows.querySelector('[aria-current]')?.removeAttribute('aria-current'); rows.querySelector('.beside')?.remove(); key.setAttribute('aria-current', 'true');
    const page = el('div', { class: 'page' }), under = el('div', { class: 'under' }, el('p', {}, p.what)), box = narrow.matches ? el('div', { class: 'beside' }) : side; box.replaceChildren(page, under); if (box !== side) key.after(box);
    try { const w = await get(p.id); if (me !== turn) return; if (!w) { page.append(el('p', { class: 'stop' }, 'This part is not here any more.')); return; } run(page, w, { small: true }); under.append(doing(w)); } catch (x) { if (me === turn) page.append(el('p', { class: 'stop' }, x.message)); }
  };
  let wait = 0, spot = ''; addEventListener('pointermove', (e) => { if (!e.target.closest?.('.name')) spot = `${e.clientX} ${e.clientY}`; }); // the browser also reports moves when only the page moved: those keep the same spot
  const add = (l) => { for (const p of l) { const key = el('button', { class: `name${p.name.length > 16 ? ' long' : ''}`, type: 'button', onclick: () => { clearTimeout(wait); wait = 0; show(p, key); }, onpointermove: (e) => { if (e.pointerType !== 'mouse' || narrow.matches || open === p.id || wait || spot === (spot = `${e.clientX} ${e.clientY}`)) return; wait = setTimeout(() => { wait = 0; show(p, key); }, 160); }, onpointerleave: () => { clearTimeout(wait); wait = 0; } }, el('b', {}, p.name), el('span', {}, by(p))); rows.append(el('li', {}, key)); } more.hidden = seen >= d.count; };
  add(d.parts); more.addEventListener('click', async () => { try { const n = await ask('everyone_list', { p_before: last }); seen += n.parts.length; if (n.parts.length) last = n.parts.at(-1).made; else seen = d.count; const first = rows.children.length; add(n.parts); rows.children[first]?.firstChild.focus(); } catch (x) { say(x.message); more.textContent = x.message; } });
  main.replaceChildren(el('h1', { class: 'vh' }, 'From everyone'), el('div', { class: 'two' }, el('div', {}, rows, more, el('p', { class: 'quiet', style: 'margin-top:26px' }, 'Anybody can add a part. Nobody has looked through these.')), side));
  if (!narrow.matches) show(d.parts[0], rows.querySelector('.name'));
}
const trouble = (t, again) => main.replaceChildren(el('div', { class: 'none' }, el('h1', {}, t), el('button', { class: 'key', type: 'button', onclick: again }, 'Try again')));

// ---- one part, large ----
async function one(id) {
  let p; try { p = await get(id); } catch (x) { return trouble(x.message, () => one(id)); } if (route() !== id) return;
  if (!p) { document.title = 'Not here, MATTER'; main.replaceChildren(el('div', { class: 'none' }, el('h1', {}, 'This part is not here.'), el('a', { class: 'key', href: '/everyone' }, 'All from everyone'))); return; }
  document.title = `${p.name}, MATTER`; const page = el('div', { class: 'page' });
  main.replaceChildren(el('div', { class: 'large' }, el('div', { class: 'head' }, el('h1', {}, p.name), el('p', {}, `${p.what}. ${by(p)}`), el('div', { class: 'do' }, el('a', { class: 'plain', href: '/everyone' }, 'All of them'), ...doing(p, true).children)), page, el('p', { class: 'quiet' }, 'Somebody added this. Nobody has looked through it.'))); run(page, p);
}

// ---- adding one ----
/** Takes a whole page apart into HTML, CSS and script. Nothing in it runs here. */
function split(t) {
  if (/\bclassName=|\bexport\s+default\b|^\s*import\s.+from\s/m.test(t)) throw new Error('This looks like React. Only plain HTML, CSS and a script work here.');
  const d = new DOMParser().parseFromString(t, 'text/html'), css = [...d.querySelectorAll('style')], js = [...d.querySelectorAll('script')];
  if (js.some((s) => s.hasAttribute('src')) || d.querySelector('link[rel~="stylesheet"]')) throw new Error('It loads files from elsewhere. Put everything into the one file.');
  const own = js.filter((s) => !s.type || /javascript|module/.test(s.type)), out = { css: css.map((s) => s.textContent.trim()).join('\n\n'), js: own.map((s) => s.textContent.trim()).join('\n\n') };
  for (const x of [...css, ...js, ...d.querySelectorAll('link, meta, title, base')]) x.remove(); out.html = d.body.innerHTML.trim(); return out;
}
function adding() {
  document.title = 'Add a part, MATTER'; count.textContent = 'Add a part';
  const part = { html: '', css: '', js: '' }, KINDS = { html: 'HTML', css: 'CSS', js: 'Script' }; let now = 'html', wait = 0, busy = false;
  const rule = el('span', { class: 'vh', 'aria-hidden': 'true', style: 'white-space:pre;width:auto' }), size = (i) => { rule.textContent = i.value || i.placeholder; i.style.width = `${Math.ceil(rule.getBoundingClientRect().width) + 3}px`; };
  const field = (name, label, hint, most) => el('input', { name, 'aria-label': label, placeholder: hint, maxlength: most, autocomplete: 'off', spellcheck: 'false', oninput: (e) => { size(e.target); if (name === 'name') paint(); } });
  const name = field('name', 'Name of the part', 'its name', 40), what = field('what', 'What it is', 'a round button', 60), maker = field('maker', 'Made by, may stay empty', 'you', 30);
  const area = el('textarea', { 'aria-label': 'The code', placeholder: 'Drop your file here, or paste the code', spellcheck: 'false', autocapitalize: 'off', autocomplete: 'off' }), tabs = el('div', { class: 'tabs', role: 'tablist', 'aria-label': 'Code', hidden: true }), wrong = el('p', { class: 'wrong', role: 'alert' }), page = el('div', { class: 'page' }, el('div', { class: 'blank' }, 'Yours'));
  const send = el('button', { class: 'key red', type: 'submit' }, 'Add it for everyone'), pick = el('span', { class: 'plain file' }, 'Pick a file', el('input', { type: 'file', multiple: true, accept: '.html,.htm,.css,.js,text/html,text/css,text/javascript', 'aria-label': 'Pick a file', onchange: (e) => files(e.target.files) }));
  const has = () => !!(part.html || part.css || part.js);
  function paint() { quit(); if (has()) run(page, { ...part, name: name.value }, { small: true, fault: (t) => { wrong.textContent = `The script says: ${t}`; } }); else page.replaceChildren(el('div', { class: 'blank' }, 'Yours')); }
  function draw() { form.classList.toggle('has', has()); tabs.hidden = !has(); area.value = has() ? part[now] : ''; area.setAttribute('aria-label', has() ? `The ${KINDS[now]}` : 'The code'); tabs.replaceChildren(...Object.entries(KINDS).map(([k, t]) => el('button', { type: 'button', role: 'tab', 'aria-selected': String(k === now), tabindex: k === now ? '0' : '-1', onclick: () => { now = k; draw(); tabs.querySelector('[aria-selected="true"]').focus(); } }, t)), el('button', { class: 'away', type: 'button', onclick: () => { part.html = part.css = part.js = ''; now = 'html'; wrong.textContent = ''; draw(); paint(); area.focus(); } }, 'Start again')); }
  tabs.addEventListener('keydown', (e) => { const l = Object.keys(KINDS), i = l.indexOf(now), to = { ArrowRight: i + 1, ArrowLeft: i - 1 }[e.key]; if (to == null) return; e.preventDefault(); now = l[(to + 3) % 3]; draw(); tabs.querySelector('[aria-selected="true"]').focus(); });
  function put(t) { wrong.textContent = ''; try { Object.assign(part, /<[a-z!]/i.test(t) ? split(t) : { [now]: t }); } catch (x) { wrong.textContent = x.message; return; } draw(); paint(); }
  async function files(l) { wrong.textContent = ''; const all = [...l]; if (!all.length) return; if (all.some((f) => f.size > 120000)) { wrong.textContent = 'It is too large. 120 KB is the most.'; return; } if (all.some((f) => !/\.(html?|css|js)$/i.test(f.name))) { wrong.textContent = 'Only .html, .css and .js files work here.'; return; } try { for (const f of all.sort((a) => (/html?$/i.test(a.name) ? -1 : 1))) { const t = await f.text(); if (/html?$/i.test(f.name)) Object.assign(part, split(t)); else { const k = /css$/i.test(f.name) ? 'css' : 'js'; part[k] = [part[k], t.trim()].filter(Boolean).join('\n\n'); } } } catch (x) { wrong.textContent = x.message; } draw(); paint(); }
  area.addEventListener('input', () => { clearTimeout(wait); if (!has()) { const t = area.value; if (t.trim().length < 3) return; if (/<[a-z!][^>]*>/i.test(t)) put(t); else wait = setTimeout(() => { if (!/</.test(t)) wrong.textContent = 'Start with the HTML, for example <button>Hello</button>.'; }, 900); if (has()) { area.focus(); area.setSelectionRange(area.value.length, area.value.length); } return; } part[now] = area.value; wrong.textContent = ''; wait = setTimeout(paint, 600); });
  const form = el('form', { novalidate: true, class: 'say' }, el('div', {}, el('h1', { class: 'vh' }, 'Add a part'), el('div', { class: 'line' }, el('label', {}, 'This is ', name, ','), el('br'), el('label', {}, what), el('br'), el('label', {}, 'made by ', maker, '.'), rule), el('div', { class: 'drop' }, tabs, area, pick), wrong, el('div', { class: 'send' }, send, el('small', {}, 'It is online at once. You made it yourself, and everybody may use it (MIT).'))), page);
  for (const t of ['dragenter', 'dragover']) form.addEventListener(t, (e) => { if (![...e.dataTransfer.types].includes('Files')) return; e.preventDefault(); form.classList.add('over'); }); for (const t of ['dragleave', 'drop']) form.addEventListener(t, (e) => { if (t === 'drop' || !form.contains(e.relatedTarget)) form.classList.remove('over'); }); form.addEventListener('drop', (e) => { if (!e.dataTransfer.files.length) return; e.preventDefault(); files(e.dataTransfer.files); });
  form.addEventListener('submit', async (e) => {
    e.preventDefault(); if (busy) return; const miss = [[name, 'Give it a name.'], [what, 'Say what it is.']].find(([i]) => i.value.trim().length < 2); if (miss) { wrong.textContent = miss[1]; miss[0].focus(); return; } if (!part.html.trim()) { wrong.textContent = 'There is no HTML in it yet.'; now = 'html'; draw(); area.focus(); return; }
    busy = true; send.setAttribute('aria-disabled', 'true'); send.textContent = 'Adding it'; wrong.textContent = '';
    try { const { id } = await ask('everyone_add', { p_name: name.value, p_what: what.value, p_maker: maker.value, p_html: part.html, p_css: part.css, p_js: part.js }); say('It is online.'); go(`/everyone/${id}`); } catch (x) { wrong.textContent = x.message; busy = false; send.removeAttribute('aria-disabled'); send.textContent = 'Add it for everyone'; }
  });
  main.replaceChildren(form); for (const i of [name, what, maker]) size(i); document.fonts.ready.then(() => { for (const i of [name, what, maker]) if (i.isConnected) size(i); }); draw(); name.focus({ preventScroll: true });
}

// ---- the owner's desk ----
const PASS = 'matter:everyone';
async function desk() {
  document.title = 'The desk, MATTER'; count.textContent = 'The desk'; let token = null; try { token = sessionStorage.getItem(PASS); } catch { /* no storage: enter every time */ }
  if (token) try { return drawers(token, await ask('everyone_desk', { p_token: token })); } catch { try { sessionStorage.removeItem(PASS); } catch { /* nothing kept */ } }
  const wrong = el('p', { class: 'wrong', role: 'alert' }), pass = el('input', { type: 'password', 'aria-label': 'Password', autocomplete: 'current-password', required: true });
  const enter = async () => { const { token: t } = await ask('everyone_enter', { p_pass: pass.value }); try { sessionStorage.setItem(PASS, t); } catch { /* this visit only */ } drawers(t, await ask('everyone_desk', { p_token: t })); };
  const form = el('form', { class: 'enter' }, el('h1', {}, 'The desk'), el('p', { class: 'quiet' }, 'Only for the owner of this site.'), pass, wrong, el('div', { class: 'send' }, el('button', { class: 'key', type: 'submit' }, 'Enter'), el('button', { class: 'plain', type: 'button', async onclick() { wrong.textContent = ''; try { await ask('everyone_claim', { p_pass: pass.value }); await enter(); } catch (x) { wrong.textContent = x.message; } } }, 'Set the password')));
  form.addEventListener('submit', async (e) => { e.preventDefault(); wrong.textContent = ''; try { await enter(); } catch (x) { wrong.textContent = x.message; pass.select(); } }); main.replaceChildren(form); pass.focus();
}
function drawers(token, d) {
  const n = d.parts.filter((p) => p.hidden_by === 'reports').length;
  main.replaceChildren(el('h1', {}, n ? `${n} to look at` : 'Nothing waits for you'), el('div', { class: 'desk', style: 'margin-top:30px' }, ...d.parts.map((p) => {
    const page = el('div', { class: 'page' }), row = el('article', { class: p.hidden ? 'out' : '' }), state = el('p', { class: 'quiet' }), key = el('button', { class: 'key', type: 'button' }), fill = () => { row.classList.toggle('out', !!p.hidden); state.textContent = [p.hidden ? (p.hidden_by === 'reports' ? 'Hidden by three reports' : 'Hidden by you') : 'In sight', p.reports ? `${p.reports} ${p.reports === 1 ? 'report' : 'reports'}${p.why.length ? `: ${[...new Set(p.why)].join(', ')}` : ''}` : ''].filter(Boolean).join('. '); key.textContent = p.hidden ? 'Bring it back' : 'Hide it'; };
    page.append(el('button', { type: 'button', onclick: () => run(page, p, { small: true }) }, 'Show it')); key.addEventListener('click', async () => { try { await ask('everyone_hide', { p_token: token, p_id: p.id, p_hide: !p.hidden }); p.hidden = p.hidden ? null : new Date().toISOString(); p.hidden_by = p.hidden ? 'owner' : null; if (!p.hidden) { p.reports = 0; p.why = []; } whole.delete(p.id); fill(); say(state.textContent); } catch (x) { state.textContent = x.message; } });
    fill(); row.append(page, el('div', {}, el('h2', {}, p.name), el('p', {}, `${p.what}. ${by(p)}`), state), key); return row;
  })));
}

// ---- where you are ----
const route = () => { const p = location.pathname.split('/').filter(Boolean)[1]; return !p ? 'list' : p; };
function draw() { quit(); for (const d of document.querySelectorAll('dialog')) d.close(); const r = route(), add = document.querySelector('.marks .add'); add.toggleAttribute('aria-current', r === 'add'); if (r === 'list') return list(); if (r === 'add') return adding(); if (r === 'owner') return desk(); if (/^[A-Za-z0-9]{6,16}$/.test(r)) return one(r); return trouble('This page is not here.', () => go('/everyone')); }
const go = (to) => { history.pushState(null, '', to); scrollTo(0, 0); draw(); };
addEventListener('popstate', draw);
document.addEventListener('click', (e) => { const a = e.target.closest?.('a[href^="/everyone"]'); if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; e.preventDefault(); go(a.getAttribute('href')); if (route() !== 'add') main.focus({ preventScroll: true }); });
draw();
