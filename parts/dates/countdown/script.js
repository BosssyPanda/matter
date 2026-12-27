import { calm, parts, tell } from 'keys';

const UNITS = [['days', 86400], ['hours', 3600], ['minutes', 60], ['seconds', 1]];
/** mt-change says 'over' when the time has come. `state: 'Over'` shows the closing words at once, to look at them; leave it at 'Running' in an app. */
export function mount(root, options = {}) {
  let o = { to: '60', state: 'Running', parts: 'days', done: '', ...options }, end = 0, timer = 0, over = false, said = ''; const line = root.querySelector('.mt-countdown__line'), done = root.querySelector('.mt-countdown__done'), words = root.querySelector('.mt-countdown__said');
  const used = () => UNITS.slice(UNITS.findIndex(([n]) => n === o.parts)), split = (s) => { const u = used(); return u.map(([name, n], i) => [name, i ? Math.floor(s % u[i - 1][1] / n) : Math.floor(s / n)]); };
  /** The digit that changes runs up and out, the new one comes in from below. */
  function put(box, d) { const old = box.lastElementChild; if (old?.textContent === d) return; const now = parts('span', {}, d); if (!old || calm()) { box.replaceChildren(now); return; } box.replaceChildren(old, now); const how = { duration: 320, easing: 'cubic-bezier(.3,.9,.3,1)' }; old.animate([{ transform: 'none', opacity: 1 }, { transform: 'translateY(-72%)', opacity: 0 }], { ...how, fill: 'forwards' }); now.animate([{ transform: 'translateY(72%)', opacity: 0 }, { transform: 'none', opacity: 1 }], how); }
  function draw() {
    const left = Math.max(0, Math.ceil((end - Date.now()) / 1000)), list = split(left); [...line.children].forEach((box, i) => { const text = String(list[i][1]).padStart(2, '0'), win = box.firstElementChild; while (win.children.length < text.length) win.prepend(parts('span', { class: 'mt-countdown__digit' })); while (win.children.length > text.length) win.firstElementChild.remove(); [...text].forEach((d, k) => put(win.children[k], d)); box.lastElementChild.textContent = list[i][1] === 1 ? list[i][0].slice(0, -1) : list[i][0]; });
    const now = left ? list.slice(0, -1).filter(([, n]) => n).map(([name, n]) => `${n} ${n === 1 ? name.slice(0, -1) : name}`).join(', ') || 'less than a minute' : o.done; if (now !== said) { said = now; words.textContent = now; } line.hidden = !left; done.hidden = !!left; done.textContent = o.done;
    if (!left) { if (!over) { over = true; tell(root, 'over'); } return; } timer = setTimeout(draw, (end - Date.now()) % 1000 + 12);
  }
  function start() { clearTimeout(timer); over = false; const t = String(o.to).trim(); end = o.state === 'Over' ? 0 : /^\d+([.,]\d+)?$/.test(t) ? Date.now() + parseFloat(t.replace(',', '.')) * 60000 : Date.parse(t.replace(' ', 'T')) || 0; line.replaceChildren(...used().map(([n]) => parts('div', { class: 'mt-countdown__one' }, parts('div', { class: 'mt-countdown__window' }), parts('span', { class: 'mt-countdown__name' }, n)))); draw(); } start();
  const wake = () => { if (!document.hidden) { clearTimeout(timer); draw(); } }; document.addEventListener('visibilitychange', wake);
  return { update(next) { o = { ...o, ...next }; start(); }, destroy() { clearTimeout(timer); document.removeEventListener('visibilitychange', wake); line.replaceChildren(); line.hidden = false; done.hidden = true; done.textContent = ''; words.textContent = ''; } };
}
