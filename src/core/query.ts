/**
 * The search syntax.
 *
 *   word word        every word must occur (in any order)
 *   a OR b, a | b    one of them must occur; OR joins the terms next to it
 *   -word            slides with this word are left out
 *   "two words"      these words next to each other, spelled exactly
 *   -"two words"     slides with this phrase are left out
 *
 * `wheat OR rye bread -exam` reads: (wheat or rye) and bread, but not exam.
 */

export interface Term {
  /** The word, or the words of a phrase, as typed. */
  text: string;
  /** True for a quoted phrase: matched exactly and in order. */
  phrase: boolean;
}

export interface ParsedQuery {
  /** Every group must match; a group matches when one of its terms does. */
  groups: Term[][];
  /** Frames matching any of these are left out. */
  excluded: Term[];
}

type Token = { kind: 'term'; term: Term; negated: boolean } | { kind: 'or' };

function tokenize(input: string): Token[] {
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
      if (text !== '' && text !== '-') tokens.push({ kind: 'term', term: { text, phrase: false }, negated });
    }
  }
  return tokens;
}

export function parseQuery(input: string): ParsedQuery {
  const groups: Term[][] = [];
  const excluded: Term[] = [];
  let join = false;
  for (const token of tokenize(input)) {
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
