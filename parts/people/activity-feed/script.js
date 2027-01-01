import { calm, parts, say, tell } from 'keys';

const SIGNS = { fire: '{{icon:fire}}', image: '{{icon:image}}', arrow: '{{icon:arrow-right}}', check: '{{icon:check}}', box: '{{icon:box}}', truck: '{{icon:truck}}', pencil: '{{icon:pencil}}', upload: '{{icon:upload}}', user: '{{icon:user}}', flag: '{{icon:flag}}', plus: '{{icon:plus}}', tag: '{{icon:tag}}' };
/** "Cleo / opened the gates / 08:10 / fire; Inés / "Please keep it free." / 08:42" */
const read = (t) => String(t ?? '').split(';').map((s) => s.split(' / ').map((x) => x.trim())).filter(([who]) => who).slice(0, 300).map(([who, what = '', when = '', sign = '']) => { const q = /^["“](.*)["”]$/s.exec(what); return { who, what: q ? q[1] : what, said: !!q, when, sign }; });

/** `me` is the name that stands over a new comment. */
export function mount(root, options = {}) {
  let o = { items: '', write: true, me: 'You', ...options }, all = []; const list = root.querySelector('ol'), form = root.querySelector('form'), field = root.querySelector('input'), off = new AbortController();
  const line = (x) => parts('li', { class: 'mt-activity-feed__line', 'data-said': x.said }, parts('span', { class: 'mt-activity-feed__dot', 'aria-hidden': 'true', svg: x.said ? null : SIGNS[x.sign] ?? '{{icon:clock}}' }, x.said && x.who.slice(0, 1)), parts('span', { class: 'mt-activity-feed__what' }, parts('strong', {}, x.who), x.said ? ' wrote' : ` ${x.what}`), parts('time', { class: 'mt-activity-feed__when' }, x.when), x.said && parts('p', { class: 'mt-activity-feed__said' }, x.what));
  function draw() { all = read(o.items); list.replaceChildren(...all.map(line)); root.toggleAttribute('data-shut', !o.write); list.scrollTop = list.scrollHeight; }
  form.addEventListener('submit', (e) => {
    e.preventDefault(); const what = field.value.trim(); if (!what) { field.focus(); return; } const x = { who: o.me || 'You', what, said: true, when: 'now', sign: '' }, el = line(x); all.push(x); field.value = ''; list.append(el); list.scrollTop = list.scrollHeight; if (!calm()) el.animate([{ opacity: 0, transform: 'translateY(16px)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.2,.8,.3,1)' });
    o.items = all.map((y) => [y.who, y.said ? `"${y.what}"` : y.what, y.when, y.sign].map((z) => z.replace(/;/g, ',').replace(/ \/ /g, ', ')).join(' / ').replace(/(?: \/ ?)+$/, '')).join('; '); say(root, 'Comment added'); tell(root, what, { items: o.items });
  }, { signal: off.signal });
  draw(); return { update(next) { o = { ...o, ...next }; draw(); }, destroy() { off.abort(); list.replaceChildren(); field.value = ''; root.querySelector(':scope > [data-say]')?.remove(); } };
}
