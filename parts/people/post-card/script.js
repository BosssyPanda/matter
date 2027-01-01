import { calm, parts, say, tell } from 'keys';

const TONES = ['#e3e0d8', '#6fb488', '#e0694e', '#5ea7ab', '#d29a72', '#b9c27a'], KNOWN = ['enamel-pots', 'bottles', 'pebbles', 'ammonite', 'crystals', 'citrus', 'dahlia', 'arcade', 'brass-gears', 'desk-lamp', 'dunes', 'folded-cloth', 'heavy-on-soft', 'leaf-shadow', 'peaks', 'pocket-radio', 'raw-stack', 'staircase', 'tube-chair'];
const tone = (n) => TONES[[...n].reduce((h, s) => (h * 15 + s.codePointAt(0)) % 9973, 28) % TONES.length];
const few = (n) => (n >= 10000 ? `${Math.round(n / 1000)}k` : n >= 1000 ? `${(Math.floor(n / 100) / 10).toString()}k` : String(n));
const count = (v) => Math.max(0, Math.round(Number(v)) || 0);
const HEART = '{{icon:heart}}', HEART_FULL = '{{icon:heart-full}}';
/** mt-change says 'like' or 'unlike' (with e.detail.likes), 'answer' (with e.detail.message) and 'share' (with e.detail.url). `likes` is the count without your own like: the part adds one while liked. `when` is the line under the name, `alt` describes the picture, `src` replaces `picture`, `url` is what Share copies (the address of the page if empty), `send(message)` may return a promise. Press the picture twice to like. */
export function mount(root, options = {}) {
  let o = { author: 'Ingrid', when: 'Today, 9:40', text: '', picture: 'None', src: '', alt: '', likes: 0, liked: false, answers: 0, compose: false, url: '', send: null, ...options }, shown = null, own = '', extra = 0, busy = false, tmr = 0, heartAt = 0; const c = 'mt-post-card__', $ = (s) => root.querySelector(`.${c}${s}`), like = $('like'), answer = $('answer'), share = $('share'), form = $('form'), field = $('in'), off = new AbortController(), on = { signal: off.signal }, pic = $('picture'), img = $('img'), burst = $('burst');
  const name = () => String(o.author ?? '').trim().slice(0, 40) || 'Someone', total = () => count(o.likes) + (o.liked ? 1 : 0), says = () => count(o.answers) + extra;
  function roll(text, dir) {
    const el = $('count'), was = [...el.children]; if (was.at(-1)?.textContent === text) return; if (calm() || !was.length) { el.replaceChildren(parts('span', {}, text)); return; }
    const fresh = parts('span', {}, text), ease = { duration: 240, easing: 'cubic-bezier(.2,.8,.3,1)' }; was.slice(0, -1).forEach((x) => x.remove()); el.append(fresh);
    was.at(-1).animate([{ transform: 'none', opacity: 1 }, { transform: `translateY(${-dir * 100}%)`, opacity: 0 }], ease).onfinish = function () { this.effect?.target?.remove(); }; fresh.animate([{ transform: `translateY(${dir * 100}%)`, opacity: 0 }, { transform: 'none', opacity: 1 }], ease);
  }
  function draw() {
    const n = name(), t = total(); $('face').textContent = n.split(/\s+/).slice(0, 2).map((w) => w.charAt(0).toUpperCase()).join(''); root.style.setProperty('--tone', tone(n)); $('name').textContent = n; $('when').textContent = o.when ?? '';
    $('when').hidden = !o.when; like.setAttribute('aria-pressed', String(!!o.liked)); like.setAttribute('aria-label', `Like, ${t} ${t === 1 ? 'like' : 'likes'}`); $('heart').innerHTML = o.liked ? HEART_FULL : HEART; roll(few(t), shown === null || t >= shown ? 1 : -1); shown = t;
    const a = says(); $('tally').textContent = a ? few(a) : ''; answer.setAttribute('aria-label', `Answer, ${a} ${a === 1 ? 'answer' : 'answers'}`);
    const name2 = KNOWN.includes(o.picture) ? o.picture : '', src = o.src || (name2 ? `/assets/pictures/${name2}-800.webp` : ''); pic.hidden = !src; if (src && img.getAttribute('src') !== src) img.src = src; img.alt = o.alt || (name2 ? name2.replace(/-/g, ' ') : '');
  }
  function note(t) { clearTimeout(tmr); $('note').textContent = t; if (t) tmr = setTimeout(() => { $('note').textContent = ''; }, 2600); }
  function pop() { if (calm()) return; burst.innerHTML = HEART_FULL; const n = burst.firstElementChild; burst.animate([{ transform: 'scale(.4)', opacity: 0 }, { transform: 'scale(1)', opacity: 1, offset: .35 }, { transform: 'scale(1.15)', opacity: 0 }], { duration: 620, easing: 'cubic-bezier(.2,.8,.3,1)' }); void n; }
  function setLiked(v, how) { if (!!v === !!o.liked) return; o.liked = !!v; draw(); const t = total(); say(root, o.liked ? `Liked. ${t} likes` : `Like taken back. ${t} likes`); tell(root, o.liked ? 'like' : 'unlike', { liked: o.liked, likes: o.likes }); root.dispatchEvent(new CustomEvent('mt-change', { bubbles: true, detail: { value: o.liked ? 'like' : 'unlike', likes: t, how } })); }
  like.addEventListener('click', () => setLiked(!o.liked, 'key'), on);
  pic.addEventListener('dblclick', () => { pop(); if (!o.liked) setLiked(true, 'picture'); }, on);
  function open(yes, user) { if (!!yes === !form.hidden) return; if (!yes && form.contains(document.activeElement)) answer.focus({ preventScroll: true }); form.hidden = !yes; answer.setAttribute('aria-expanded', String(yes)); o.compose = yes; if (yes && user) { field.focus({ preventScroll: true }); if (!calm()) form.animate([{ opacity: 0, transform: 'translateY(-8px)' }, { opacity: 1, transform: 'none' }], { duration: 200, easing: 'cubic-bezier(.2,.8,.3,1)' }); } }
  answer.addEventListener('click', () => open(form.hidden, true), on);
  form.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); open(false, true); } }, on);
  form.addEventListener('submit', async (e) => {
    e.preventDefault(); const message = field.value.trim(); if (!message || busy) return; busy = true; $('send').disabled = true;
    try { if (o.send) await o.send(message); } catch { note('Not sent. Try again.'); busy = false; $('send').disabled = false; return; }
    busy = false; $('send').disabled = false; extra += 1; own = message; field.value = ''; $('mine').hidden = false; $('mine').lastElementChild.textContent = message; draw(); open(false, true); note('Answer sent.'); say(root, 'Answer sent'); root.dispatchEvent(new CustomEvent('mt-change', { bubbles: true, detail: { value: 'answer', message } }));
  }, on);
  share.addEventListener('click', async () => { const url = o.url || location.href; let ok = false; try { await navigator.clipboard.writeText(url); ok = true; } catch { ok = false; } note(ok ? 'Link copied.' : 'Copy the address from the bar.'); say(root, ok ? 'Link copied' : 'Could not copy'); root.dispatchEvent(new CustomEvent('mt-change', { bubbles: true, detail: { value: 'share', url } })); }, on);
  draw(); open(!!o.compose, false); void own; void heartAt;
  return {
    update(next) { const was = o; o = { ...o, ...next }; if ('answers' in next) { extra = 0; own = ''; $('mine').hidden = true; } if ('liked' in next || 'likes' in next) { /* counts roll */ } draw(); if ('compose' in next && !!next.compose !== !form.hidden) open(!!next.compose, false); void was; },
    destroy() { off.abort(); clearTimeout(tmr); $('count').replaceChildren(); },
  };
}
