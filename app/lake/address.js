// Addresses. Every screen has one of its own; going from one to the next never loads a new page.
//   /                             home                     /parts                        every part
//   /parts/<kind>                 one kind, stepped back   /parts/<part>                 one part in front, its kind in the row
//   /parts/<part>/open#size=64    close, with settings     /parts/<part>/code            its code
//   /mix  /mix/<kind>#o=<website> the fitting room         /mix/start                    what are you making?
//   /mix/alone  /mix/code         your website alone, its code
//   /websites  /websites/<name>   a finished website       /websites/<name>/look         as large as the window
//   /websites/all                 all of them              /websites/pair/<a>+<b>        two made into one
//   /websites/winners/<name>      award winners            /websites/winners/all         all of them
//   /connect  /connect/<question>
// Links that were given out before still work: /#<kind>, /parts#<kind>, /parts#<kind>/<part>, /parts/<part>#size=64, /mix#o=<website>, /mix#wear=<part>, /websites#pair=<a>+<b>, /websites#winners/<name>.
import { kindAt, of } from './site.js';

// The framework listens in on history.pushState and would draw the page again for every step. The plain functions of the browser stay out of its way.
const step = (how, to) => History.prototype[how].call(history, how === 'replaceState' ? history.state : null, '', to);
let arrive = () => {};
/** `f` is called whenever the address has changed. */
export const onArrive = (f) => {
  arrive = f;
  addEventListener('popstate', f);
};
/** Goes to an address of this site. */
export const go = (to) => {
  if (to === location.pathname + location.hash) return;
  step('pushState', to);
  arrive();
};
/** Writes a better address for where you are already. */
export const settle = (to) => to !== location.pathname + location.hash && step('replaceState', to);

/** An address somebody typed can hold anything, also a % that means nothing. */
const plain = (t) => {
  try { return decodeURIComponent(t); } catch { return t; }
};
/** The parts of the address: ['parts', 'pool-floor', 'open']. Old links are turned into new ones first. */
export const read = () => {
  const { pathname, hash } = location, path = pathname.replace(/\/+$/, '') || '/', h = plain(hash.slice(1)), [kind, part] = h.split('/');
  if ((path === '/parts' || path === '/') && kindAt(kind) >= 0) settle(`/parts/${of.has(part) ? part : kind}`);
  else if (path === '/websites' && h.startsWith('pair')) settle(`/websites/pair/${h.split('=')[1] ?? ''}`);
  else if (path === '/websites' && h.startsWith('winners')) settle(`/websites/${h}`);
  else if (/^\/parts\/[a-z0-9-]+$/.test(path) && h.includes('=')) settle(`${path}/open${hash}`);
  return location.pathname.split('/').filter(Boolean).map(plain);
};

/** Plain links inside the site become steps on the lake. Whoever wants a new window gets one. */
export const catchLinks = () => document.addEventListener('click', (e) => {
  const a = e.target.closest?.('a[href]');
  if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || a.target || a.origin !== location.origin || a.closest('#plain')) return;
  if (!/^\/(parts|mix|websites|connect)?(\/|$)/.test(a.pathname) || /\.\w+$/.test(a.pathname)) return;
  e.preventDefault();
  go(a.pathname + a.hash);
});
