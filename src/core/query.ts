/**
 * The search syntax.
 *
 *   word word        every word must occur (in any order)
 *   a OR b, a | b    one of them must occur; OR joins the terms next to it
 *   -word            slides with this word are left out
 *   "two words"      these words next to each other, spelled exactly
 *   -"two words"     slides with this phrase are left out
 *   #tag, -#tag      in a deck with tags: frames that carry the tag, or not (see `search.ts`)
 *
 * `wheat OR rye bread -exam` reads: (wheat or rye) and bread, but not exam.
 */

export interface Term {
  /** The word, or the words of a phrase, as typed. */
  text: string;
  /** True for a quoted phrase: matched exactly and in order. */
  phrase: boolean;
  /** True for `#key` in a deck with tags: `text` is the key as typed, without the `#`. */
  tag?: boolean;
}

export interface ParseOptions {
  /** Read words that begin with `#` as tag terms. Off for a deck without tags. */
  tags?: boolean;
}

export interface ParsedQuery {
  /** Every group must match; a group matches when one of its terms does. */
  groups: Term[][];
  /** Frames matching any of these are left out. */
  excluded: Term[];
}

type Token = { kind: 'term'; term: Term; negated: boolean } | { kind: 'or' };

function tokenize(input: string, options: ParseOptions): Token[] {
  const tokens: Token[] = [];
  // A term: optional minus, then a quoted phrase (the closing quote may be missing) or a word.
  const pattern = /(-?)"([^"]*)"?|(\|)|(\S+)/g;
  for (let match = pattern.exec(input); match; match = pattern.exec(input)) {
    if (match[3] !== undefined) {
      tokens.push({ kind: 'or' });
    } else if (match[2] !== undefined) {
      const text = match[2].trim().replace(/\s+/g, ' ');
      if (text !== '') tokens.push({ kind: 'term', term: { text, phrase: true }, negated: match[1] === '-' });
    } else {
      const word = match[4];
      if (word === 'OR') {
        tokens.push({ kind: 'or' });
        continue;
      }
      // A word may carry a quote in its middle (-"a b" is handled above; a"b is two parts).
      const negated = word.startsWith('-') && word.length > 1;
      const text = (negated ? word.slice(1) : word).replace(/"/g, '');
      if (options.tags && text.startsWith('#')) {
        // A # alone, or -# alone, asks for nothing yet.
        const key = text.slice(1);
        if (key !== '') tokens.push({ kind: 'term', term: { text: key, phrase: false, tag: true }, negated });
        continue;
      }
      if (text !== '' && text !== '-') tokens.push({ kind: 'term', term: { text, phrase: false }, negated });
    }
  }
  return tokens;
}

export function parseQuery(input: string, options: ParseOptions = {}): ParsedQuery {
  const groups: Term[][] = [];
  const excluded: Term[] = [];
  let join = false;
  for (const token of tokenize(input, options)) {
    if (token.kind === 'or') {
      // OR needs a term before it; a leading or doubled OR means nothing.
      join = groups.length > 0;
      continue;
    }
    if (token.negated) {
      excluded.push(token.term);
      continue;
    }
    if (join) groups[groups.length - 1].push(token.term);
    else groups.push([token.term]);
    join = false;
  }
  return { groups, excluded };
}

/** True when the query asks for nothing. */
export function isEmptyQuery(query: ParsedQuery): boolean {
  return query.groups.length === 0 && query.excluded.length === 0;
}

/** How a query asks for a tag: required (also as one of several), left out, or not at all. */
export function tagState(query: ParsedQuery, key: string): 'required' | 'excluded' | null {
  const on = (term: Term) => term.tag === true && term.text.toLowerCase() === key;
  if (query.groups.some((group) => group.some(on))) return 'required';
  return query.excluded.some(on) ? 'excluded' : null;
}

/** Appends `#key`, or `-#key` when `leaveOut`, to a query. */
export function addTagTerm(input: string, key: string, leaveOut = false): string {
  const term = `${leaveOut ? '-' : ''}#${key}`;
  const rest = input.trim();
  return rest === '' ? term : `${rest} ${term}`;
}

/**
 * Removes every term on the tag `key` from a query, required or left out, each with the `OR`
 * or `|` that joined it to a neighbour. The other terms keep their text; runs of spaces
 * become one.
 */
export function removeTagTerms(input: string, key: string): string {
  const pieces: { text: string; or: boolean; drop: boolean }[] = [];
  const pattern = /(-?)"([^"]*)"?|(\|)|(\S+)/g;
  for (let match = pattern.exec(input); match; match = pattern.exec(input)) {
    const text = match[0];
    const or = match[3] !== undefined || match[4] === 'OR';
    const word = match[4] === undefined ? '' : match[4].replace(/"/g, '');
    const bare = word.startsWith('-') ? word.slice(1) : word;
    pieces.push({ text, or, drop: !or && bare.startsWith('#') && bare.slice(1).toLowerCase() === key });
  }
  pieces.forEach((piece, i) => {
    if (!piece.drop || piece.or) return;
    // The OR before the term joined it; else the one after it.
    const before = pieces[i - 1];
    const after = pieces[i + 1];
    if (before?.or && !before.drop) before.drop = true;
    else if (after?.or && !after.drop) after.drop = true;
  });
  return pieces.filter((piece) => !piece.drop).map((piece) => piece.text).join(' ');
}
