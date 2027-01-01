import { calm, parts, say } from 'keys';

const TONES = ['#e3e0d8', '#6fb488', '#e0694e', '#5ea7ab', '#d29a72', '#b9c27a'], STANDS = { here: ['Here now', 'var(--good)'], busy: ['Busy', '#d8412a'], away: ['Away', '#6a6b70'] }, WORDS = { going: 'Going', next: 'Next', done: 'Done' }, LAMPS = { going: 'var(--mark)', next: '#6a6b70', done: 'var(--good)' };
const tone = (n) => TONES[[...n].reduce((h, s) => (h * 15 + s.codePointAt(0)) % 9973, 28) % TONES.length];
const few = (n) => (n >= 10000 ? `${Math.round(n / 1000)}k` : n >= 1000 ? `${(Math.floor(n / 100) / 10).toString()}k` : String(n));
/** "Celadon test tiles [going]; Schedule for the second kiln [next]; Recipe cards [done]" */
const read = (t) => String(t ?? '').split(';').map((s) => /^\s*(.*?)\s*(?:\[\s*(going|next|done)\s*\])?\s*$/.exec(s)).filter((m) => m?.[1]).slice(0, 12).map((m) => ({ text: m[1], is: m[2] || 'next' }));

/** mt-change says 'follow', 'unfollow' or 'write', with e.detail.name; 'write' also has e.detail.message. The count you give in `followers` is the count before the person's own press: add one for a follow, take one for an unfollow, and really count on the server. `send(message)` may return a promise; while it waits the key is busy, when it fails the field says so and keeps the words. */
export function mount(root, options = {}) {
  let o = { name: 'Cleo', now: '', status: 'here', followers: 0, following: false, compose: false, send: null, ...options }, shown = null, busy = false, timer = 0; const c = 'mt-profile-card__', $ = (s) => root.querySelector(`.${c}${s}`), off = new AbortController(), on = { signal: off.signal };
  const write = $('write'), follow = $('follow'), form = $('field'), field = $('in'), sent = $('sent'), num = () => Math.max(0, Math.round(Number(o.followers)) || 0), who = () => String(o.name ?? '').trim() || 'This person';
  function roll(text, dir) {
    const el = $('count'), was = [...el.children]; if (was.at(-1)?.textContent === text) return; if (calm() || !was.length) { el.replaceChildren(parts('span', {}, text)); return; }
    const fresh = parts('span', {}, text), ease = { duration: 240, easing: 'cubic-bezier(.2,.8,.3,1)' }; was.slice(0, -1).forEach((x) => x.remove()); el.append(fresh);
    was.at(-1).animate([{ transform: 'none', opacity: 1 }, { transform: `translateY(${-dir * 100}%)`, opacity: 0 }], ease).onfinish = function () { this.effect?.target?.remove(); }; fresh.animate([{ transform: `translateY(${dir * 100}%)`, opacity: 0 }, { transform: 'none', opacity: 1 }], ease);
  }
  function draw() {
    const name = who(), [word, lamp] = STANDS[o.status] ?? STANDS.here, now = read(o.now), n = num(); root.dataset.status = STANDS[o.status] ? o.status : 'here'; root.style.setProperty('--tone', tone(name)); root.style.setProperty('--stand', lamp);
    $('name').textContent = name; $('face').textContent = name.split(/\s+/).slice(0, 2).map((w) => w.charAt(0).toUpperCase()).join('') || '?'; $('stands').lastElementChild.textContent = word;
    $('list').replaceChildren(...now.map((x) => parts('li', { class: `${c}item` }, parts('i', { class: `${c}lamp`, 'aria-hidden': 'true', style: `--lamp: ${LAMPS[x.is]}` }), parts('span', { class: `${c}text` }, x.text), parts('b', { class: `${c}is` }, WORDS[x.is])))); $('now').hidden = !now.length;
    const on2 = !!o.following; follow.setAttribute('aria-pressed', String(on2)); $('verb').textContent = on2 ? 'Following' : 'Follow'; follow.setAttribute('aria-label', `${on2 ? 'Following' : 'Follow'} ${name}, ${n} ${n === 1 ? 'follower' : 'followers'}`);
    const text = few(n); roll(text, shown === null || n >= shown ? 1 : -1); shown = n; $('count').hidden = false; write.setAttribute('aria-label', `Write to ${name}`); field.setAttribute('aria-label', `Message to ${name}`);
    open(!!o.compose, false);
  }
  function open(yes, user) {
    if (!yes && !form.hidden && form.contains(document.activeElement)) write.focus({ preventScroll: true }); const was = form.hidden; form.hidden = !yes; write.setAttribute('aria-expanded', String(yes)); o.compose = yes; sent.textContent = ''; form.removeAttribute('data-sent');
    if (yes && was && user) { field.focus({ preventScroll: true }); if (!calm()) form.animate([{ opacity: 0, transform: 'translateY(-10px)' }, { opacity: 1, transform: 'none' }], { duration: 200, easing: 'cubic-bezier(.2,.8,.3,1)' }); }
    if (user) root.dispatchEvent(new CustomEvent('matter:value', { bubbles: true, detail: { values: { compose: yes }, own: true } }));
  }
  write.addEventListener('click', () => open(form.hidden, true), on);
  follow.addEventListener('click', () => {
    const yes = follow.getAttribute('aria-pressed') !== 'true', n = Math.max(0, num() + (yes ? 1 : -1)); o.following = yes; o.followers = n; draw(); say(root, `${yes ? 'Following' : 'Not following'} ${who()}, ${n} ${n === 1 ? 'follower' : 'followers'}`); root.dispatchEvent(new CustomEvent('mt-change', { bubbles: true, detail: { value: yes ? 'follow' : 'unfollow', name: who(), followers: n } })); root.dispatchEvent(new CustomEvent('matter:value', { bubbles: true, detail: { values: { following: yes, followers: n }, own: true } }));
  }, on);
  form.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); open(false, true); } }, on);
  form.addEventListener('submit', async (e) => {
    e.preventDefault(); const message = field.value.trim(); if (!message) { field.focus(); sent.textContent = 'Write a few words first.'; form.dataset.sent = 'wrong'; return; } if (busy) return;
    busy = true; form.dataset.sent = 'wait'; sent.textContent = 'Sending'; let fail = false; try { await o.send?.(message); } catch { fail = true; } busy = false;
    if (fail) { form.dataset.sent = 'wrong'; sent.textContent = 'This did not go. Try again.'; field.focus(); return; }
    field.value = ''; form.dataset.sent = 'good'; sent.textContent = `Sent to ${who()}.`; say(root, `Message sent to ${who()}`); root.dispatchEvent(new CustomEvent('mt-change', { bubbles: true, detail: { value: 'write', name: who(), message } })); clearTimeout(timer); timer = setTimeout(() => { if (form.dataset.sent === 'good') open(false, true); }, 2600);
  }, on); field.addEventListener('input', () => { if (form.dataset.sent === 'wrong') { form.removeAttribute('data-sent'); sent.textContent = ''; } }, on);
  draw();
  return { update(next) { o = { ...o, ...next }; draw(); }, destroy() { off.abort(); clearTimeout(timer); $('list').replaceChildren(); $('count').replaceChildren(); field.value = ''; root.querySelector(':scope > [data-say]')?.remove(); } };
}
