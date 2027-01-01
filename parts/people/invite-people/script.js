import { calm, flip, menu, parts, rove, say, tell } from 'keys';

const ROLES = ['Can look', 'Can write', 'Can decide'], TONES = ['#e3e0d8', '#6fb488', '#e0694e', '#5ea7ab', '#d29a72', '#b9c27a'];
const WHAT = { 'Can look': 'sees the timetable and the lanes.', 'Can write': 'sees all that, adds and changes lessons.', 'Can decide': 'all that, and sets prices and who is in.' };
const tone = (n) => TONES[[...n].reduce((h, s) => (h * 15 + s.codePointAt(0)) % 9973, 28) % TONES.length];
const nameOf = (a) => { const w = a.split('@')[0].split(/[._+-]/)[0] || a; return w.charAt(0).toUpperCase() + w.slice(1); };
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
/** Why an address is not good yet, in words; '' when it is. */
function check(a) {
  if (!a.includes('@')) return 'Missing the @ sign.';
  const [who, host = '', ...more] = a.split('@');
  if (more.length || !who) return 'Needs a name before the @.';
  if (!/^[^\s.][^\s]*\.[^\s.]{2,}$/.test(host) || host.endsWith('.')) return 'Needs a site after the @, like example.com.';
  return /\s/.test(a) ? 'No spaces, please.' : '';
}
/** "Marta / marta@example.com / Owner; Ruth / ruth@example.com / Can look / invited" */
const read = (t) => String(t ?? '').split(';').slice(0, 300).map((r) => r.split('/').map((x) => x.trim())).filter(([n, a]) => n && a).map(([name, address, role, state]) => ({ name, address, role: role === 'Owner' || ROLES.includes(role) ? role : 'Can look', invited: /^invited$/i.test(state ?? '') }));

/** `url` is the link that is shown; the page gives it. mt-change says { action: 'invite', people: [{ address, role }] }, { action: 'role', address, role }, { action: 'out', address } or { action: 'link', role }. Nothing is sent from here: the page does that. */
export function mount(root, options = {}) {
  let o = { members: '', draft: '', role: 'Can write', links: true, url: 'example.com/join/pool-5kx2', state: 'Ready', ...options };
  const c = 'mt-invite-people__', $ = (s) => root.querySelector(`.${c}${s}`), off = new AbortController(), on = { signal: off.signal };
  const input = $('in'); input.setAttribute('autocapitalize', 'off'); const help = $('help'), list = $('pieces'), go = $('go'), count = $('count'), note = $('note'), roles = [...root.querySelectorAll(`.${c}role`)], copy = $('copy'), linkKey = $('linkrole');
  let people = [], pieces = [], out = null, next = 0, role = 'Can write', linkRole = 'Can look', sending = 0, copied = 0, noteTimer = 0, lastMenu = null;
  const lower = (a) => a.trim().toLowerCase(), has = (a) => people.some((p) => lower(p.address) === lower(a)), problem = (p) => check(p.address) || (has(p.address) ? 'Is already in.' : '');
  const good = () => pieces.filter((p) => !problem(p)), busy = () => o.state !== 'Ready' || sending;
  /** What the note line says, with a key to take it back. */
  function tellNote(text, undo) { clearTimeout(noteTimer); note.replaceChildren(...[parts('span', {}, text), undo && parts('button', { type: 'button', onclick: () => { undo(); note.hidden = true; } }, 'Undo')].filter(Boolean)); note.hidden = false; if (!undo) noteTimer = setTimeout(() => { note.hidden = true; }, 3600); }
  const roleKey = (cls, label, of, at) => parts('button', { class: cls, type: 'button', 'aria-haspopup': 'menu', 'aria-expanded': 'false', 'aria-label': label, onclick: (e) => at(e.currentTarget) }, parts('span', {}, of), parts('span', { svg: '{{icon:down}}' }));
  function choose(key, current, done) {
    if (busy()) return; key.setAttribute('aria-expanded', 'true');
    menu(root, ROLES.map((r) => ({ name: r, on: r === current })), key, { label: 'Role', align: 'start', closed: () => key.setAttribute('aria-expanded', 'false'), pick: (i) => done(i.name) });
  }
  /* ---- the pieces ---- */
  function add(text) {
    const tokens = String(text).replace(/<([^<>]*)>/g, (_, a) => ` ${a} `).replace(/["']/g, '').split(/[\s,;]+/).map((s) => s.trim()).filter(Boolean); let added = 0, twice = 0;
    const brackets = /<[^<>]*@[^<>]*>/.test(text);
    for (const t of tokens) { if (brackets && !t.includes('@')) continue; if (pieces.some((p) => lower(p.address) === lower(t))) { twice += 1; continue; } if (pieces.length >= 60) break; pieces.push({ id: next++, address: t, role, hand: false, fresh: true }); added += 1; }
    drawPieces(); if (added || twice) say(root, `${plural(added, 'address', 'addresses')} added${twice ? `, ${twice} already on the list` : ''}`); if (twice && !added) setHelp(`${twice === 1 ? 'That one is' : 'Those are'} already on the list.`, true); else setHelp();
    return added;
  }
  function setHelp(text, bad) { help.textContent = text ?? 'Type or paste. Split them with a comma, a space or a new line.'; help.toggleAttribute('data-bad', !!bad); }
  function drawPieces() {
    const was = flip([...list.children]), have = new Map([...list.children].map((li) => [li.dataset.id, li]));
    const els = pieces.map((p) => {
      const why = problem(p), li = have.get(String(p.id)) ?? parts('li', { class: `${c}piece`, 'data-id': p.id });
      if (!have.has(String(p.id))) { if (p.fresh && !calm()) li.dataset.fresh = ''; li.append(parts('span', { class: `${c}check`, 'aria-hidden': 'true' }), parts('span', { class: `${c}said` }, parts('b', { class: `${c}addr` }), parts('span', { class: `${c}problem` })), roleKey(`${c}pick`, '', '', (key) => choose(key, p.role, (r) => { p.role = r; p.hand = true; drawPieces(); })), parts('button', { class: `${c}x`, type: 'button', svg: '{{icon:close}}', onclick: () => drop(p) })); li.addEventListener('animationend', () => li.removeAttribute('data-fresh'), { once: true }); }
      p.fresh = false; li.toggleAttribute('data-problem', !!why); li.querySelector(`.${c}check`).innerHTML = why ? '{{icon:exclaim}}' : '{{icon:check}}'; li.querySelector(`.${c}addr`).textContent = p.address; li.querySelector(`.${c}problem`).textContent = why;
      li.setAttribute('aria-label', `${p.address}, ${why || p.role}`); const k = li.querySelector(`.${c}pick`); k.firstChild.textContent = p.role; k.setAttribute('aria-label', `Role for ${p.address}: ${p.role}`); k.disabled = busy(); k.hidden = !!why && false; const x = li.querySelector(`.${c}x`); x.setAttribute('aria-label', `Take ${p.address} off the list`); x.disabled = busy(); return li;
    });
    for (const li of have.values()) if (!els.includes(li)) li.remove(); els.forEach((el, i) => { if (list.children[i] !== el) list.insertBefore(el, list.children[i] ?? null); }); was(); sum();
  }
  function drop(p) {
    if (busy()) return; const at = pieces.indexOf(p), held = list.contains(document.activeElement); pieces.splice(at, 1); drawPieces(); if (held) (list.children[Math.min(at, list.children.length - 1)]?.querySelector(`.${c}x`) ?? input).focus();
    tellNote(`${p.address} is off the list.`, () => { pieces.splice(Math.min(at, pieces.length), 0, p); drawPieces(); }); say(root, `${p.address} is off the list`);
  }
  function sum() {
    const ok = good().length, bad = pieces.length - ok, state = busy();
    count.textContent = !pieces.length ? '' : bad ? `${plural(bad, 'address needs', 'addresses need')} a look.` : `${plural(ok, 'address', 'addresses')} ready.`; count.toggleAttribute('data-bad', bad > 0);
    go.replaceChildren(...(sending ? [parts('span', { class: `${c}wait`, 'aria-hidden': 'true' }, parts('i'), parts('i'), parts('i')), 'Sending'] : [ok ? `Invite ${plural(ok, 'person', 'people')}` : 'Invite'])); go.setAttribute('aria-disabled', String(!ok || state)); go.setAttribute('aria-busy', String(!!sending));
    root.dataset.state = sending ? 'sending' : o.state === 'Switched off' ? 'off' : o.state === 'Sending' ? 'sending' : 'ready';
    input.disabled = o.state === 'Switched off' || !!sending; for (const r of roles) r.disabled = input.disabled; copy.disabled = o.state === 'Switched off'; linkKey.disabled = busy();
    if (o.state === 'Sending' && !sending) go.replaceChildren(parts('span', { class: `${c}wait`, 'aria-hidden': 'true' }, parts('i'), parts('i'), parts('i')), 'Sending');
  }
  function send() {
    if (go.getAttribute('aria-disabled') === 'true') { if (pieces.length) setHelp('Fix or take off the wrong ones first.', true); return; }
    const sent = good().map((p) => ({ address: p.address, role: p.role })); sending = 1; sum(); say(root, 'Sending the invitations');
    setTimeout(() => { if (off.signal.aborted) return; sending = 0; const was = flip([...$('members').children]); people = [...people, ...sent.map((s) => ({ name: nameOf(s.address), address: s.address, role: s.role, invited: true }))]; pieces = pieces.filter((p) => !sent.some((s) => lower(s.address) === lower(p.address))); drawPieces(); drawPeople(); was(); tell(root, { action: 'invite', people: sent }); tellNote(`${plural(sent.length, 'invitation', 'invitations')} sent.`); say(root, `${plural(sent.length, 'invitation', 'invitations')} sent`); input.focus({ preventScroll: true }); }, calm() ? 0 : 650);
  }
  /* ---- who is in ---- */
  function drawPeople(focus) {
    const ul = $('members'); ul.replaceChildren(...people.map((p) => {
      const li = parts('li', { class: `${c}member`, 'data-address': p.address }, parts('span', { class: `${c}face`, 'aria-hidden': 'true', style: `--tone: ${tone(p.name)}` }, p.name.split(/\s+/).slice(0, 2).map((w) => w.charAt(0).toUpperCase()).join('')), parts('span', { class: `${c}who-is` }, parts('b', { class: `${c}name` }, p.name), parts('span', { class: `${c}mail` }, p.address)), p.invited && parts('span', { class: `${c}invited` }, 'Invited'));
      li.append(p.role === 'Owner' ? parts('span', { class: `${c}owner` }, 'Owner') : roleKey(`${c}pick`, p.role, p.role, (key) => menuFor(p, key)));
      if (p.role !== 'Owner') { const k = li.querySelector(`.${c}pick`); k.setAttribute('aria-label', `${p.name}: ${p.role}. Change or take out`); k.disabled = busy(); }
      return li;
    })); $('n').textContent = String(people.length); if (focus) ul.querySelector(`[data-address="${CSS.escape(focus)}"] .${c}pick`)?.focus({ preventScroll: true });
  }
  function menuFor(p, key) {
    if (busy()) return; key.setAttribute('aria-expanded', 'true');
    menu(root, [...ROLES.map((r) => ({ name: r, on: r === p.role })), '-', { name: p.invited ? 'Take back the invitation' : `Take ${p.name} out`, danger: true, sign: '{{icon:trash}}' }], key, { label: `${p.name}'s role`, align: 'end', closed: () => key.setAttribute('aria-expanded', 'false'), pick: (i) => {
      if (ROLES.includes(i.name)) { if (i.name === p.role) return; p.role = i.name; drawPeople(p.address); tell(root, { action: 'role', address: p.address, role: p.role }); say(root, `${p.name} ${p.role.toLowerCase()}`); return; }
      const at = people.indexOf(p), go2 = flip([...$('members').children]); people.splice(at, 1); drawPeople(); go2(); const held = $('members').children[Math.min(at, people.length - 1)]?.querySelector(`.${c}pick`); held?.focus({ preventScroll: true });
      tell(root, { action: 'out', address: p.address }); say(root, `${p.name} is out`); tellNote(`${p.name} is out.`, () => { people.splice(Math.min(at, people.length), 0, p); drawPeople(p.address); tell(root, { action: 'back', address: p.address }); });
    } });
  }
  /* ---- the link and the default role ---- */
  function setRole(r, user) { role = r; for (const k of roles) { k.setAttribute('aria-checked', String(k.dataset.role === r)); k.tabIndex = k.dataset.role === r ? 0 : -1; } $('what').textContent = `${r}: ${WHAT[r]}`; if (user) { for (const p of pieces) if (!p.hand) p.role = r; drawPieces(); } }
  function setLink() { $('link').hidden = !o.links; $('url').textContent = o.url; const k = linkKey; k.replaceChildren(parts('span', {}, linkRole.replace('Can ', 'can ')), parts('span', { svg: '{{icon:down}}' })); k.setAttribute('aria-label', `What the link allows: ${linkRole}`); }
  /* ---- hands ---- */
  const commit = () => { if (input.value.trim()) { add(input.value); input.value = ''; } };
  input.addEventListener('input', () => { const v = input.value; if (/[\s,;]/.test(v.trimStart())) { const tail = /[\s,;]$/.test(v) ? '' : v.split(/[\s,;]+/).pop(); add(v.slice(0, v.length - tail.length)); input.value = tail; } else if (help.hasAttribute('data-bad')) setHelp(); }, on);
  input.addEventListener('paste', (e) => { const t = e.clipboardData?.getData('text'); if (!t) return; e.preventDefault(); add(`${input.value} ${t}`); input.value = ''; }, on);
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); if (input.value.trim()) commit(); else send(); } else if (e.key === 'Backspace' && !input.value && pieces.length) { e.preventDefault(); drop(pieces.at(-1)); } }, on);
  input.addEventListener('blur', commit, on); 
  go.addEventListener('click', send, on);
  roles.forEach((k) => k.addEventListener('click', () => setRole(k.dataset.role, true), on)); rove($('slot'), `.${c}role`, { way: 'across', moved: (el) => setRole(el.dataset.role, true), signal: off.signal });
  linkKey.addEventListener('click', () => choose(linkKey, linkRole, (r) => { linkRole = r; setLink(); tell(root, { action: 'link', role: r }); say(root, `The link now lets people ${r.toLowerCase().replace('can ', '')}`); }), on);
  copy.addEventListener('click', async () => { try { await navigator.clipboard.writeText(`https://${o.url}`); } catch { /* the page may not allow it; the text stays selectable */ } clearTimeout(copied); copy.dataset.done = ''; copy.querySelector('span').textContent = 'Copied'; say(root, 'Link copied'); copied = setTimeout(() => { delete copy.dataset.done; copy.querySelector('span').textContent = 'Copy'; }, 1800); }, on);
  function build() { people = read(o.members); pieces = []; next = 0; list.replaceChildren(); drawPeople(); setRole(ROLES.includes(o.role) ? o.role : 'Can write'); setLink(); if (o.draft) add(o.draft); else drawPieces(); }
  build();
  return { update(next2) { const again = 'members' in next2 || 'draft' in next2; o = { ...o, ...next2 }; if (again) build(); else { if ('role' in next2) setRole(ROLES.includes(o.role) ? o.role : 'Can write', true); setLink(); drawPeople(); drawPieces(); } }, destroy() { off.abort(); clearTimeout(noteTimer); clearTimeout(copied); list.replaceChildren(); } };
}
