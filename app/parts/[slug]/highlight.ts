// A small colouring of code for the black slab: comments, words in quotes, numbers, tags, keywords and property names.
// It works one line at a time (so only the lines that changed are done again) and carries only whether a comment is still open.

export type Piece = [kind: string, text: string];
export type Open = '' | '/*' | '<!--';

const WORDS = '(?:const|let|var|function|return|if|else|for|while|new|import|export|from|default|class|await|async|of|typeof|true|false|null|undefined)';
const TOKEN = new RegExp([
  '(?<c>\\/\\*.*?\\*\\/|<!--.*?-->|\\/\\*.*$|<!--.*$|(?<=^|\\s)\\/\\/.*$)',
  '(?<s>"(?:[^"\\\\]|\\\\.)*"|\'(?:[^\'\\\\]|\\\\.)*\'|`(?:[^`\\\\]|\\\\.)*`)',
  '(?<t><\\/?[a-zA-Z][\\w-]*)',
  '(?<n>#[0-9a-fA-F]{3,8}\\b|-?\\b\\d[\\d.]*(?:px|%|em|rem|vh|vw|cqi|ms|s|deg|fr)?\\b)',
  `(?<k>\\b${WORDS}\\b)`,
  '(?<p>(?<=^\\s*)(?:--)?[a-z][\\w-]*(?=\\s*:(?:\\s|$)))',
].join('|'), 'g');

/** Splits one line into coloured pieces. `open` says whether a comment from an earlier line is still running; the answer says whether one is still running after this line. */
export function paint(line: string, open: Open): { pieces: Piece[]; open: Open } {
  let from = 0;
  const pieces: Piece[] = [];
  if (open) {
    const close = open === '/*' ? '*/' : '-->';
    const end = line.indexOf(close);
    if (end < 0) return { pieces: [['c', line]], open };
    from = end + close.length;
    pieces.push(['c', line.slice(0, from)]);
    open = '';
  }
  const rest = line.slice(from);
  const re = new RegExp(TOKEN.source, 'g');
  let last = 0, m: RegExpExecArray | null;
  while ((m = re.exec(rest))) {
    if (m[0] === '') { re.lastIndex++; continue; }
    if (m.index > last) pieces.push(['', rest.slice(last, m.index)]);
    const g = m.groups!;
    const kind = g.c ? 'c' : g.s ? 's' : g.t ? 't' : g.n ? 'n' : g.k ? 'k' : 'p';
    pieces.push([kind, m[0]]);
    if (g.c) {
      if (m[0].startsWith('/*') && !m[0].endsWith('*/')) open = '/*';
      else if (m[0].startsWith('<!--') && !m[0].endsWith('-->')) open = '<!--';
    }
    last = m.index + m[0].length;
  }
  if (last < rest.length) pieces.push(['', rest.slice(last)]);
  return { pieces, open };
}
