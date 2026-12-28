/*
 * The texts of a source file: what stands in its strings and templates, without its code,
 * its comments and its regular expressions. For tests of the words a person reads.
 */

/** After these a slash begins a regular expression, not a division. */
const BEFORE_REGEX = /(^|[(,=:[!&|?{};\n]|\breturn)\s*$/;

/** Where the regular expression that begins at `from` ends. */
function afterRegex(code: string, from: number): number {
  let inClass = false;
  for (let at = from + 1; at < code.length; at++) {
    const char = code[at];
    if (char === '\\') at++;
    else if (char === '\n') return from + 1;
    else if (char === '[') inClass = true;
    else if (char === ']') inClass = false;
    else if (char === '/' && !inClass) return at + 1;
  }
  return code.length;
}

/** Where what begins at `at` ends, if it is no text: a comment, a regular expression, or one character of the code. */
function past(code: string, at: number): number {
  const until = (mark: string) => (code.indexOf(mark, at) < 0 ? code.length : code.indexOf(mark, at));
  if (code.startsWith('//', at)) return until('\n');
  if (code.startsWith('/*', at)) return Math.min(code.length, until('*/') + 2);
  if (code[at] === '/' && BEFORE_REGEX.test(code.slice(Math.max(0, at - 40), at))) return afterRegex(code, at);
  return at + 1;
}

export function textsOf(code: string): string[] {
  const texts: string[] = [];
  /** One entry per open template: the braces open in the code of its `${}`. */
  const open: number[] = [];
  let inTemplate = false;
  let text = '';
  let at = 0;
  const quoted = (quote: string) => {
    let end = at + 1;
    while (end < code.length && code[end] !== quote && code[end] !== '\n') end += code[end] === '\\' ? 2 : 1;
    texts.push(code.slice(at + 1, end));
    at = end + 1;
  };
  /** One step within a template: a character of its text, or its end, at a backtick or where code begins. */
  const template = (char: string) => {
    const ends = char === '`' ? 1 : code.startsWith('${', at) ? 2 : 0;
    const size = ends || (char === '\\' ? 2 : 1);
    if (ends === 0) text += code.slice(at, at + size);
    else { texts.push(text); text = ''; inTemplate = false; }
    if (ends === 1) open.pop();
    at += size;
  };
  /** A brace in the code of a template: the one that closes its `${}` goes on with the text. */
  const brace = (char: string) => {
    const last = open.length - 1;
    if (char === '{') open[last]++;
    else if (open[last] === 0) inTemplate = true;
    else open[last]--;
    at++;
  };
  while (at < code.length) {
    const char = code[at];
    if (inTemplate) template(char);
    else if (char === '\'' || char === '"') quoted(char);
    else if (char === '`') { open.push(0); inTemplate = true; at++; }
    else if ((char === '{' || char === '}') && open.length > 0) brace(char);
    else at = past(code, at);
  }
  // What a template holds beside its words: comments of HTML and CSS, and the names of classes and data attributes.
  return texts.map((each) => each.replace(/<!--[\s\S]*?(-->|$)|\/\*[\s\S]*?(\*\/|$)/g, ' ').replace(/\b(class|data-[\w-]+)="[^"]*"?/g, ' '));
}
